/**
 * DropbazarBD Webhook Verification & Event Store
 * Official docs: https://dropbazarbd.com/api-docs#webhooks
 *
 * Signature header: X-Webhook-Signature: t=<ts>,v1=<hex>
 * Formula: v1 = HMAC-SHA256(t + "." + raw_body, secret)
 * Dedup header: X-Webhook-Id
 * Supported events: order.placed, order.status_changed, order.payment_status_changed
 */

import crypto from 'node:crypto';

export const WEBHOOK_EVENTS = [
  'order.placed',
  'order.status_changed',
  'order.payment_status_changed',
] as const;

export type WebhookEventName = (typeof WEBHOOK_EVENTS)[number];

export interface WebhookPayload {
  delivery_id?: number;
  event?: string;
  occurred_at?: string;
  data?: Record<string, unknown>;
}

export interface StoredWebhookEvent {
  webhookId: string;
  event: string;
  deliveryId: number | null;
  occurredAt: string | null;
  receivedAt: string;
  verified: boolean;
  duplicate: boolean;
  source: 'live' | 'test';
  summary: {
    orderId: number | string | null;
    orderNumber: string | null;
    externalOrderId: string | null;
    status: string | null;
    orderProcess: string | null;
    previousOrderProcess: string | null;
    paymentStatus: string | null;
    codAmount: number | null;
  };
  payload: WebhookPayload;
}

export interface VerifyResult {
  valid: boolean;
  timestamp: number | null;
  reason?: string;
}

export function parseSignatureHeader(header: string | undefined): { t: string; v1: string } | null {
  if (!header || typeof header !== 'string') return null;
  const parts = header.split(',').map((p) => p.trim());
  let t = '';
  let v1 = '';
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key === 't') t = val;
    if (key === 'v1') v1 = val;
  }
  if (!t || !v1) return null;
  return { t, v1 };
}

export function signWebhookPayload(
  rawBody: string | Buffer,
  secret: string,
  timestampSeconds: number = Math.floor(Date.now() / 1000)
): { signatureHeader: string; timestamp: number; digestHex: string } {
  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const digestHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestampSeconds}.${bodyStr}`)
    .digest('hex');
  return {
    signatureHeader: `t=${timestampSeconds},v1=${digestHex}`,
    timestamp: timestampSeconds,
    digestHex,
  };
}

export function verifyWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
  toleranceSeconds: number = 300
): VerifyResult {
  if (!secret) {
    return { valid: false, timestamp: null, reason: 'DROPBAZAR_WEBHOOK_SECRET is not configured on the server.' };
  }

  const parsed = parseSignatureHeader(signatureHeader);
  if (!parsed) {
    return { valid: false, timestamp: null, reason: 'Missing or malformed X-Webhook-Signature header.' };
  }

  const timestamp = Number.parseInt(parsed.t, 10);
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return { valid: false, timestamp: null, reason: 'Invalid timestamp in signature header.' };
  }

  if (toleranceSeconds > 0) {
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
      return { valid: false, timestamp, reason: 'Webhook signature timestamp is outside tolerance window.' };
    }
  }

  if (!/^[a-fA-F0-9]{64}$/.test(parsed.v1)) {
    return { valid: false, timestamp, reason: 'Invalid HMAC digest format.' };
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${parsed.t}.`)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(parsed.v1, 'hex');

  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { valid: false, timestamp, reason: 'Signature mismatch.' };
  }

  return { valid: true, timestamp };
}

const MAX_SEEN_IDS = 5000;
const MAX_STORED_EVENTS = 100;

export class WebhookEventStore {
  seenIds: Map<string, number>;
  events: StoredWebhookEvent[];

  constructor() {
    this.seenIds = new Map<string, number>();
    this.events = [];
  }

  hasProcessed(webhookId: string): boolean {
    if (!webhookId) return false;
    return this.seenIds.has(webhookId);
  }

  record(
    webhookId: string,
    payload: WebhookPayload,
    options: { verified: boolean; source: 'live' | 'test' }
  ): { duplicate: boolean; entry: StoredWebhookEvent } {
    const duplicate = this.hasProcessed(webhookId);
    const data = payload.data && typeof payload.data === 'object' ? payload.data : {};

    const entry: StoredWebhookEvent = {
      webhookId: webhookId || `local-${Date.now()}`,
      event: typeof payload.event === 'string' ? payload.event : 'unknown',
      deliveryId: typeof payload.delivery_id === 'number' ? payload.delivery_id : null,
      occurredAt: typeof payload.occurred_at === 'string' ? payload.occurred_at : null,
      receivedAt: new Date().toISOString(),
      verified: options.verified,
      duplicate,
      source: options.source,
      summary: {
        orderId: typeof data.id === 'number' || typeof data.id === 'string' ? data.id : null,
        orderNumber: typeof data.order_number === 'string' ? data.order_number : null,
        externalOrderId: typeof data.external_order_id === 'string' ? data.external_order_id : null,
        status: typeof data.status === 'string' ? data.status : null,
        orderProcess: typeof data.order_process === 'string' ? data.order_process : null,
        previousOrderProcess:
          typeof data.previous_order_process === 'string' ? data.previous_order_process : null,
        paymentStatus: typeof data.payment_status === 'string' ? data.payment_status : null,
        codAmount: typeof data.cod_amount === 'number' ? data.cod_amount : null,
      },
      payload,
    };

    if (!duplicate && webhookId) {
      if (this.seenIds.size >= MAX_SEEN_IDS) {
        const oldestKey = this.seenIds.keys().next().value;
        if (oldestKey !== undefined) {
          this.seenIds.delete(oldestKey);
        }
      }
      this.seenIds.set(webhookId, Date.now());
    }

    this.events.unshift(entry);
    if (this.events.length > MAX_STORED_EVENTS) {
      this.events.length = MAX_STORED_EVENTS;
    }

    return { duplicate, entry };
  }

  list(): StoredWebhookEvent[] {
    return this.events;
  }

  clear(): void {
    this.events = [];
    this.seenIds.clear();
  }
}
