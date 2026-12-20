/**
 * DropbazarBD Partner API v1 — Production Node.js / Express Server
 * Official API Docs: https://dropbazarbd.com/api-docs
 *
 * Run in development: npm run dev
 * Run in production:  npm run build && npm start
 */

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  DEFAULT_BASE_URL,
  DropbazarApiError,
  ORDER_STATUS_MAP,
  RATE_LIMITS,
  TOKEN_SCOPES,
  createDropbazarClientFromEnv,
} from './server/dropbazarClient.ts';
import type { OrderInput, PostQuery, ProductQuery, OrderQuery } from './server/dropbazarClient.ts';
import {
  WEBHOOK_EVENTS,
  WebhookEventStore,
  signWebhookPayload,
  verifyWebhookSignature,
} from './server/webhook.ts';
import type { WebhookPayload } from './server/webhook.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const NODE_ENV = process.env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';

const dropbazar = createDropbazarClientFromEnv();
const webhookStore = new WebhookEventStore();

// Sliding-window rate limiter matching DropbazarBD Partner API quotas
class SlidingWindowLimiter {
  windows: Map<string, number[]>;

  constructor() {
    this.windows = new Map<string, number[]>();
  }

  check(bucket: string, limit: number, windowMs: number): { allowed: boolean; remaining: number; resetSeconds: number } {
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (this.windows.get(bucket) || []).filter((ts) => ts > cutoff);

    if (timestamps.length >= limit) {
      const oldest = timestamps[0];
      const resetSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      this.windows.set(bucket, timestamps);
      return { allowed: false, remaining: 0, resetSeconds };
    }

    timestamps.push(now);
    this.windows.set(bucket, timestamps);
    return { allowed: true, remaining: Math.max(0, limit - timestamps.length), resetSeconds: 0 };
  }
}

const limiter = new SlidingWindowLimiter();

function rateLimit(groupName: string, limit: number, windowSeconds = 60) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const result = limiter.check(groupName, limit, windowSeconds * 1000);
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.resetSeconds));
      res.status(429).json({
        success: false,
        message: `Rate limit exceeded for ${groupName} (${limit}/min). Retry in ${result.resetSeconds}s.`,
      });
      return;
    }
    next();
  };
}

function parsePositiveIntParam(raw: string | undefined, name: string): number | null {
  if (!raw || !/^\d+$/.test(raw)) {
    return null;
  }
  const n = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(n) || n <= 0) {
    return null;
  }
  void name;
  return n;
}

function parseOptionalIntQuery(raw: unknown): number | undefined {
  if (typeof raw !== 'string' || raw.trim() === '') return undefined;
  if (!/^\d+$/.test(raw.trim())) return undefined;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

function parseOptionalStringQuery(raw: unknown, maxLen = 150): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

function asyncHandler(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

// Strict allowlist of public server files exposed for copy/download in the GitHub Deploy tab
const EXPORTABLE_FILES = [
  { id: 'server.ts', path: 'server.ts', label: 'server.ts', description: 'Main Express server with all API proxy & webhook routes' },
  { id: 'server/dropbazarClient.ts', path: 'server/dropbazarClient.ts', label: 'server/dropbazarClient.ts', description: 'Typed DropbazarBD Partner API v1 client' },
  { id: 'server/webhook.ts', path: 'server/webhook.ts', label: 'server/webhook.ts', description: 'HMAC-SHA256 webhook verifier & deduplication store' },
  { id: 'package.json', path: 'package.json', label: 'package.json', description: 'Scripts & dependencies for dev and production' },
  { id: 'Dockerfile', path: 'Dockerfile', label: 'Dockerfile', description: 'Production multi-stage container for Node 22' },
  { id: 'render.yaml', path: 'render.yaml', label: 'render.yaml', description: 'One-click Render Blueprint configuration' },
  { id: '.env.example', path: '.env.example', label: '.env.example', description: 'Environment variable template (no secrets)' },
  { id: 'README.md', path: 'README.md', label: 'README.md', description: 'GitHub deployment & integration guide' },
] as const;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Baseline security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Optional explicit CORS allowlist (same-origin by default)
const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

if (allowedOrigins.length > 0) {
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,Idempotency-Key');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
}

// =========================================================================
// 1. Webhook Receiver (MUST be registered BEFORE express.json())
//    DropbazarBD signs the exact raw request body with HMAC-SHA256.
// =========================================================================
app.post(
  '/api/webhooks/dropbazar',
  express.raw({ type: 'application/json', limit: '1mb' }),
  (req: Request, res: Response) => {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const signatureHeader = req.header('X-Webhook-Signature');
    const webhookId = req.header('X-Webhook-Id') || '';
    const secret = process.env.DROPBAZAR_WEBHOOK_SECRET || '';
    const tolerance = Number.parseInt(process.env.WEBHOOK_TOLERANCE_SECONDS || '300', 10);

    const verification = verifyWebhookSignature(
      rawBody,
      signatureHeader,
      secret,
      Number.isFinite(tolerance) && tolerance >= 0 ? tolerance : 300
    );

    if (!verification.valid) {
      res.status(401).json({
        success: false,
        message: verification.reason || 'Invalid webhook signature.',
      });
      return;
    }

    let payload: WebhookPayload = {};
    try {
      payload = JSON.parse(rawBody.toString('utf8')) as WebhookPayload;
    } catch {
      res.status(400).json({ success: false, message: 'Malformed JSON webhook body.' });
      return;
    }

    // Deduplicate using X-Webhook-Id and respond within the 10-second SLA
    const { duplicate, entry } = webhookStore.record(webhookId, payload, {
      verified: true,
      source: 'live',
    });

    // Place custom business logic here (e.g., update your database, notify customer via SMS).
    // Always keep processing fast (<10s) or offload heavy work to a background queue.

    res.status(200).json({
      success: true,
      duplicate,
      webhook_id: entry.webhookId,
      event: entry.event,
    });
  }
);

// Parse JSON for all other API routes
app.use(express.json({ limit: '1mb' }));

// =========================================================================
// 2. Health, Status & Webhook Diagnostics
// =========================================================================
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    status: 'ok',
    uptime_seconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/status', (req, res) => {
  const configuredToken = Boolean((process.env.DROPBAZAR_API_TOKEN || '').trim());
  const configuredWebhookSecret = Boolean((process.env.DROPBAZAR_WEBHOOK_SECRET || '').trim());
  const baseUrl = (process.env.DROPBAZAR_BASE_URL || DEFAULT_BASE_URL).trim();

  const forwardedProto = req.header('x-forwarded-proto');
  const proto = forwardedProto ? forwardedProto.split(',')[0].trim() : req.protocol;
  const host = req.header('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '') || `${proto}://${host}`;

  res.json({
    success: true,
    data: {
      nodeVersion: process.version,
      environment: NODE_ENV,
      baseUrl,
      webhookUrl: `${appUrl}/api/webhooks/dropbazar`,
      apiTokenConfigured: configuredToken,
      webhookSecretConfigured: configuredWebhookSecret,
      corsOriginsConfigured: allowedOrigins.length,
      webhookToleranceSeconds: Number.parseInt(process.env.WEBHOOK_TOLERANCE_SECONDS || '300', 10),
      timeoutMs: dropbazar.timeoutMs,
      scopes: TOKEN_SCOPES,
      rateLimits: RATE_LIMITS,
      statusMap: ORDER_STATUS_MAP,
      webhookEvents: WEBHOOK_EVENTS,
      receivedWebhooksCount: webhookStore.list().length,
    },
  });
});

app.get('/api/webhooks/events', (_req, res) => {
  res.json({
    success: true,
    data: webhookStore.list(),
  });
});

app.post('/api/webhooks/events/clear', (_req, res) => {
  webhookStore.clear();
  res.json({ success: true, data: [] });
});

// Safe local HMAC-SHA256 verification test (never leaks the real secret)
app.post('/api/webhooks/test-dispatch', (req, res) => {
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const rawEvent = typeof body.event === 'string' ? body.event : 'order.status_changed';
  const event = (WEBHOOK_EVENTS as readonly string[]).includes(rawEvent)
    ? rawEvent
    : 'order.status_changed';

  const samplePayload: WebhookPayload = {
    delivery_id: Math.floor(100 + Math.random() * 900),
    event,
    occurred_at: new Date().toISOString(),
    data: {
      id: 8123,
      order_number: '10278123',
      external_order_id: 'SHOP-10293',
      source: 'api',
      status: event === 'order.placed' ? 'placed' : 'shipped',
      order_process: event === 'order.placed' ? 'pending' : 'courier_pending',
      previous_order_process: event === 'order.placed' ? null : 'packed',
      payment_status: event === 'order.payment_status_changed' ? 'paid' : 'pending',
      cod_amount: 1900,
      courier: {
        name: 'steadfast',
        consignment_id: 'SF-123',
        tracking_code: 'T-9',
        collected_amount: 1500,
        charge_bear: null,
      },
      items: [{ product_id: 42, quantity: 2, price: 900 }],
    },
  };

  const rawBuffer = Buffer.from(JSON.stringify(samplePayload), 'utf8');
  const configuredSecret = (process.env.DROPBAZAR_WEBHOOK_SECRET || '').trim();
  const ephemeralSecret = configuredSecret || crypto.randomBytes(24).toString('hex');
  const { signatureHeader, timestamp } = signWebhookPayload(rawBuffer, ephemeralSecret);
  const verification = verifyWebhookSignature(rawBuffer, signatureHeader, ephemeralSecret, 300);
  const webhookId = `wh_test_${crypto.randomUUID().slice(0, 8)}`;

  const { duplicate, entry } = webhookStore.record(webhookId, samplePayload, {
    verified: verification.valid,
    source: 'test',
  });

  res.json({
    success: true,
    data: {
      usedConfiguredSecret: Boolean(configuredSecret),
      verified: verification.valid,
      timestamp,
      duplicate,
      signaturePreview: `${signatureHeader.slice(0, 26)}…`,
      entry,
    },
  });
});

// Allowlisted read-only source file viewer for GitHub deployment
app.get('/api/source-files', (_req, res) => {
  const files = EXPORTABLE_FILES.map((item) => {
    const resolved = path.resolve(__dirname, item.path);
    const insideRoot = resolved.startsWith(__dirname + path.sep);
    let content = '';
    if (insideRoot && fs.existsSync(resolved)) {
      content = fs.readFileSync(resolved, 'utf8');
    }
    return {
      id: item.id,
      label: item.label,
      description: item.description,
      content,
      bytes: Buffer.byteLength(content, 'utf8'),
    };
  });
  res.json({ success: true, data: files });
});

// =========================================================================
// 3. DropbazarBD Partner API v1 Proxy Routes
//    Keep DROPBAZAR_API_TOKEN strictly on the server.
// =========================================================================

// --- Catalog (catalog:read) ---
app.get(
  '/api/dropbazar/categories',
  rateLimit('read', 60),
  asyncHandler(async (_req, res) => {
    const data = await dropbazar.getCategories();
    res.json(data);
  })
);

app.get(
  '/api/dropbazar/categories/:id/products',
  rateLimit('read', 60),
  asyncHandler(async (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!id) {
      res.status(400).json({ success: false, message: 'Category id must be a positive integer.' });
      return;
    }
    const data = await dropbazar.getCategoryProducts(id, {
      page: parseOptionalIntQuery(req.query.page),
      per_page: parseOptionalIntQuery(req.query.per_page),
    });
    res.json(data);
  })
);

app.get(
  '/api/dropbazar/products',
  rateLimit('read', 60),
  asyncHandler(async (req, res) => {
    const query: ProductQuery = {
      category_id: parseOptionalIntQuery(req.query.category_id),
      search: parseOptionalStringQuery(req.query.search),
      updated_since: parseOptionalStringQuery(req.query.updated_since, 64),
      page: parseOptionalIntQuery(req.query.page),
      per_page: parseOptionalIntQuery(req.query.per_page),
    };
    const data = await dropbazar.getProducts(query);
    res.json(data);
  })
);

app.get(
  '/api/dropbazar/products/:id',
  rateLimit('read', 60),
  asyncHandler(async (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!id) {
      res.status(400).json({ success: false, message: 'Product id must be a positive integer.' });
      return;
    }
    const data = await dropbazar.getProduct(id);
    res.json(data);
  })
);

app.get(
  '/api/dropbazar/posts',
  rateLimit('read', 60),
  asyncHandler(async (req, res) => {
    const query: PostQuery = {
      category_id: parseOptionalIntQuery(req.query.category_id),
      search: parseOptionalStringQuery(req.query.search),
      boost: req.query.boost === '1' || req.query.boost === 'true' ? 1 : undefined,
      updated_since: parseOptionalStringQuery(req.query.updated_since, 64),
      page: parseOptionalIntQuery(req.query.page),
      per_page: parseOptionalIntQuery(req.query.per_page),
    };
    const data = await dropbazar.getPosts(query);
    res.json(data);
  })
);

app.get(
  '/api/dropbazar/posts/:groupId',
  rateLimit('read', 60),
  asyncHandler(async (req, res) => {
    const groupId = parsePositiveIntParam(req.params.groupId, 'groupId');
    if (!groupId) {
      res.status(400).json({ success: false, message: 'Post groupId must be a positive integer.' });
      return;
    }
    const data = await dropbazar.getPost(groupId);
    res.json(data);
  })
);

// --- Locations (catalog:read) ---
app.get(
  '/api/dropbazar/districts',
  rateLimit('read', 60),
  asyncHandler(async (_req, res) => {
    const data = await dropbazar.getDistricts();
    res.json(data);
  })
);

app.get(
  '/api/dropbazar/districts/:id/thanas',
  rateLimit('read', 60),
  asyncHandler(async (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!id) {
      res.status(400).json({ success: false, message: 'District id must be a positive integer.' });
      return;
    }
    const data = await dropbazar.getThanas(id);
    res.json(data);
  })
);

// --- Orders (orders:read / orders:write) ---
app.post(
  '/api/dropbazar/orders/preview',
  rateLimit('orders_preview', 30),
  asyncHandler(async (req, res) => {
    const data = await dropbazar.previewOrder(req.body as OrderInput);
    res.json(data);
  })
);

app.post(
  '/api/dropbazar/orders',
  rateLimit('orders_write', 20),
  asyncHandler(async (req, res) => {
    const idempotencyKey = req.header('Idempotency-Key') || undefined;
    const data = await dropbazar.placeOrder(req.body as OrderInput, idempotencyKey);
    res.status(201).json(data);
  })
);

app.get(
  '/api/dropbazar/orders',
  rateLimit('read', 60),
  asyncHandler(async (req, res) => {
    const query: OrderQuery = {
      status: parseOptionalStringQuery(req.query.status, 40),
      search: parseOptionalStringQuery(req.query.search),
      date_from: parseOptionalStringQuery(req.query.date_from, 32),
      date_to: parseOptionalStringQuery(req.query.date_to, 32),
      page: parseOptionalIntQuery(req.query.page),
    };
    const data = await dropbazar.getOrders(query);
    res.json(data);
  })
);

app.get(
  '/api/dropbazar/orders/:id',
  rateLimit('read', 60),
  asyncHandler(async (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!id) {
      res.status(400).json({ success: false, message: 'Order id must be a positive integer.' });
      return;
    }
    const data = await dropbazar.getOrder(id);
    res.json(data);
  })
);

app.post(
  '/api/dropbazar/orders/:id/cancel',
  rateLimit('orders_cancel', 10),
  asyncHandler(async (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!id) {
      res.status(400).json({ success: false, message: 'Order id must be a positive integer.' });
      return;
    }
    const reason =
      req.body && typeof req.body === 'object' && typeof (req.body as { reason?: unknown }).reason === 'string'
        ? (req.body as { reason: string }).reason
        : undefined;
    const data = await dropbazar.cancelOrder(id, reason);
    res.json(data);
  })
);

// --- Wallet (wallet:read) ---
app.get(
  '/api/dropbazar/wallet',
  rateLimit('read', 60),
  asyncHandler(async (_req, res) => {
    const data = await dropbazar.getWallet();
    res.json(data);
  })
);

// Unknown /api route handler
app.all('/api/*', (_req, res) => {
  res.status(404).json({ success: false, message: 'API route not found.' });
});

// Centralized error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof DropbazarApiError) {
    if (err.retryAfterSeconds) {
      res.setHeader('Retry-After', String(err.retryAfterSeconds));
    }
    res.status(err.status).json({
      success: false,
      message: err.message,
      details: err.payload ?? undefined,
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({ success: false, message: 'Invalid JSON request body.' });
    return;
  }

  const message = err instanceof Error ? err.message : 'Internal server error.';
  console.error('[server error]', message);
  res.status(500).json({ success: false, message: isProd ? 'Internal server error.' : message });
});

// =========================================================================
// 4. Frontend Serving (Vite dev middleware in dev, dist/ in production)
// =========================================================================
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      app.get('/', (_req, res) => {
        res.json({
          success: true,
          service: 'DropbazarBD Partner API v1 Server',
          health: '/api/health',
          status: '/api/status',
          webhook: '/api/webhooks/dropbazar',
        });
      });
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`DropbazarBD API Server listening on http://0.0.0.0:${PORT} (${NODE_ENV})`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
