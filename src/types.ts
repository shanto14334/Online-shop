export type NavSection = 'overview' | 'catalog' | 'orders' | 'webhooks' | 'deploy';

export interface ScopeItem {
  scope: string;
  description: string;
}

export interface RateLimitItem {
  group: string;
  limit: number;
  windowSeconds: number;
  description: string;
}

export interface ServerStatus {
  nodeVersion: string;
  environment: string;
  baseUrl: string;
  webhookUrl: string;
  apiTokenConfigured: boolean;
  webhookSecretConfigured: boolean;
  corsOriginsConfigured: number;
  webhookToleranceSeconds: number;
  timeoutMs: number;
  scopes: ScopeItem[];
  rateLimits: RateLimitItem[];
  statusMap: Record<string, string[]>;
  webhookEvents: string[];
  receivedWebhooksCount: number;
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
  payload: Record<string, unknown>;
}

export interface ExportableFile {
  id: string;
  label: string;
  description: string;
  content: string;
  bytes: number;
}

export interface ApiCallResult {
  endpoint: string;
  method: 'GET' | 'POST';
  status: number;
  durationMs: number;
  ok: boolean;
  data: unknown;
  timestamp: string;
}
