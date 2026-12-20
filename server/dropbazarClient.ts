/**
 * DropbazarBD Partner API v1 Client
 * Official docs: https://dropbazarbd.com/api-docs
 * Base URL: https://dropbazarbd.com/api/v1
 *
 * Compatible with Node.js 22 native TypeScript execution (no enums or parameter properties).
 */

export const DEFAULT_BASE_URL = 'https://dropbazarbd.com/api/v1';

const ALLOWED_BASE_HOSTS = new Set(['dropbazarbd.com', 'www.dropbazarbd.com']);

export const ORDER_STATUS_MAP = {
  placed: ['pending'],
  processing: ['accepted', 'collected', 'booked', 'packed'],
  shipped: ['courier_pending'],
  delivered: ['delivered', 'courier_delivered', 'partial_delivered'],
  returned: ['courier_returned'],
  cancelled: ['cancelled', 'courier_cancelled'],
  refunded: ['refunded'],
} as const;

export const RATE_LIMITS = [
  { group: 'Read requests (GET)', limit: 60, windowSeconds: 60, description: 'Catalog, locations, orders list/detail, wallet' },
  { group: 'POST /orders', limit: 20, windowSeconds: 60, description: 'Place a new order (supports Idempotency-Key)' },
  { group: 'POST /orders/preview', limit: 30, windowSeconds: 60, description: 'Calculate totals without creating an order' },
  { group: 'POST /orders/{id}/cancel', limit: 10, windowSeconds: 60, description: 'Cancel an order before fulfillment begins' },
] as const;

export const TOKEN_SCOPES = [
  { scope: 'catalog:read', description: 'Browse categories, products, posts, districts, and thanas' },
  { scope: 'orders:read', description: 'View your own orders and tracking details' },
  { scope: 'orders:write', description: 'Preview, place, and cancel orders' },
  { scope: 'wallet:read', description: 'View your reseller wallet balance' },
] as const;

export type ApiResponse<T = unknown> = {
  success: boolean;
  data: T;
  meta?: Record<string, unknown>;
  message?: string;
  duplicate?: boolean;
};

export interface CartItemInput {
  product_id: number;
  quantity: number;
  reseller_price: number;
  variant?: Record<string, string>;
}

export interface OrderInput {
  external_order_id?: string;
  shipping_name: string;
  shipping_phone: string;
  shipping_address: string;
  district_id: number;
  thana_id: number;
  shipping_charge: number;
  adv_charge?: number;
  discount_amount?: number;
  reseller_note?: string;
  cart_items: CartItemInput[];
}

export interface ProductQuery {
  category_id?: number;
  search?: string;
  updated_since?: string;
  page?: number;
  per_page?: number;
}

export interface PostQuery extends ProductQuery {
  boost?: 1;
}

export interface OrderQuery {
  status?: string;
  search?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
}

export class DropbazarApiError extends Error {
  status: number;
  payload: unknown;
  retryAfterSeconds: number | null;

  constructor(message: string, status: number, payload: unknown = null, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = 'DropbazarApiError';
    this.status = status;
    this.payload = payload;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface DropbazarClientConfig {
  token: string;
  baseUrl?: string;
  timeoutMs?: number;
}

function normalizeBaseUrl(rawUrl: string | undefined): string {
  const candidate = (rawUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new DropbazarApiError('Invalid DROPBAZAR_BASE_URL configuration.', 500);
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_BASE_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new DropbazarApiError(
      'DROPBAZAR_BASE_URL must use https://dropbazarbd.com.',
      500
    );
  }
  return candidate;
}

function assertPositiveInt(value: number, fieldName: string): number {
  if (!Number.isInteger(value) || value <= 0) {
    throw new DropbazarApiError(`${fieldName} must be a positive integer.`, 400);
  }
  return value;
}

function buildQueryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function validateOrderPayload(raw: unknown): OrderInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new DropbazarApiError('Order payload must be a JSON object.', 400);
  }
  const input = raw as Record<string, unknown>;

  const shipping_name = typeof input.shipping_name === 'string' ? input.shipping_name.trim() : '';
  const shipping_phone = typeof input.shipping_phone === 'string' ? input.shipping_phone.trim() : '';
  const shipping_address = typeof input.shipping_address === 'string' ? input.shipping_address.trim() : '';

  if (!shipping_name) throw new DropbazarApiError('shipping_name is required.', 400);
  if (!shipping_phone || !/^[0-9+\-\s]{7,20}$/.test(shipping_phone)) {
    throw new DropbazarApiError('shipping_phone must be a valid phone number.', 400);
  }
  if (!shipping_address) throw new DropbazarApiError('shipping_address is required.', 400);

  const district_id = assertPositiveInt(Number(input.district_id), 'district_id');
  const thana_id = assertPositiveInt(Number(input.thana_id), 'thana_id');

  const shipping_charge = Number(input.shipping_charge);
  if (!Number.isInteger(shipping_charge) || shipping_charge < 0) {
    throw new DropbazarApiError('shipping_charge must be a non-negative integer (BDT).', 400);
  }

  const adv_charge = input.adv_charge === undefined ? 0 : Number(input.adv_charge);
  if (!Number.isInteger(adv_charge) || adv_charge < 0) {
    throw new DropbazarApiError('adv_charge must be a non-negative integer.', 400);
  }

  const discount_amount = input.discount_amount === undefined ? 0 : Number(input.discount_amount);
  if (!Number.isInteger(discount_amount) || discount_amount < 0) {
    throw new DropbazarApiError('discount_amount must be a non-negative integer.', 400);
  }

  if (!Array.isArray(input.cart_items) || input.cart_items.length === 0) {
    throw new DropbazarApiError('cart_items must be a non-empty array.', 400);
  }
  if (input.cart_items.length > 100) {
    throw new DropbazarApiError('cart_items cannot exceed 100 items per order.', 400);
  }

  const cart_items: CartItemInput[] = input.cart_items.map((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      throw new DropbazarApiError(`cart_items[${idx}] must be an object.`, 400);
    }
    const item = rawItem as Record<string, unknown>;
    const product_id = assertPositiveInt(Number(item.product_id), `cart_items[${idx}].product_id`);
    const quantity = assertPositiveInt(Number(item.quantity), `cart_items[${idx}].quantity`);
    const reseller_price = Number(item.reseller_price);
    if (!Number.isInteger(reseller_price) || reseller_price <= 0) {
      throw new DropbazarApiError(`cart_items[${idx}].reseller_price must be a positive integer (BDT).`, 400);
    }

    let variant: Record<string, string> | undefined;
    if (item.variant && typeof item.variant === 'object' && !Array.isArray(item.variant)) {
      variant = {};
      for (const [k, v] of Object.entries(item.variant as Record<string, unknown>)) {
        if (typeof v === 'string' || typeof v === 'number') {
          variant[k] = String(v);
        }
      }
    }

    return variant
      ? { product_id, quantity, reseller_price, variant }
      : { product_id, quantity, reseller_price };
  });

  const payload: OrderInput = {
    shipping_name,
    shipping_phone,
    shipping_address,
    district_id,
    thana_id,
    shipping_charge,
    adv_charge,
    discount_amount,
    cart_items,
  };

  if (typeof input.external_order_id === 'string' && input.external_order_id.trim()) {
    payload.external_order_id = input.external_order_id.trim().slice(0, 120);
  }
  if (typeof input.reseller_note === 'string' && input.reseller_note.trim()) {
    payload.reseller_note = input.reseller_note.trim().slice(0, 500);
  }

  return payload;
}

export class DropbazarClient {
  token: string;
  baseUrl: string;
  timeoutMs: number;

  constructor(config: DropbazarClientConfig) {
    this.token = config.token.trim();
    this.baseUrl = normalizeBaseUrl(config.baseUrl);
    this.timeoutMs = config.timeoutMs ?? 15000;
  }

  private async request<T>(
    method: 'GET' | 'POST',
    endpoint: string,
    options?: { body?: unknown; idempotencyKey?: string }
  ): Promise<ApiResponse<T>> {
    if (!this.token) {
      throw new DropbazarApiError(
        'DROPBAZAR_API_TOKEN is not configured on the server. Add it in your environment variables.',
        503
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      Accept: 'application/json',
    };

    if (options?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (options?.idempotencyKey) {
      headers['Idempotency-Key'] = options.idempotencyKey;
    }

    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        method,
        headers,
        body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      const rawText = await response.text();
      let parsed: unknown = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = { raw: rawText.slice(0, 500) };
        }
      }

      if (!response.ok) {
        const retryHeader = response.headers.get('retry-after');
        const retryAfterSeconds = retryHeader ? Number.parseInt(retryHeader, 10) : null;
        const message =
          parsed && typeof parsed === 'object' && 'message' in parsed && typeof (parsed as { message: unknown }).message === 'string'
            ? (parsed as { message: string }).message
            : `DropbazarBD API returned HTTP ${response.status}`;
        throw new DropbazarApiError(
          message,
          response.status,
          parsed,
          Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : null
        );
      }

      return parsed as ApiResponse<T>;
    } catch (error) {
      if (error instanceof DropbazarApiError) {
        throw error;
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw new DropbazarApiError(`Upstream request timed out after ${this.timeoutMs}ms.`, 504);
      }
      throw new DropbazarApiError(
        error instanceof Error ? error.message : 'Failed to reach DropbazarBD API.',
        502
      );
    } finally {
      clearTimeout(timer);
    }
  }

  // --- Catalog (catalog:read) ---

  getCategories() {
    return this.request('GET', '/categories');
  }

  getCategoryProducts(categoryId: number, query: { page?: number; per_page?: number } = {}) {
    const id = assertPositiveInt(categoryId, 'categoryId');
    const perPage = query.per_page !== undefined ? Math.min(Math.max(1, Math.trunc(query.per_page)), 100) : undefined;
    const qs = buildQueryString({ page: query.page, per_page: perPage });
    return this.request('GET', `/categories/${id}/products${qs}`);
  }

  getProducts(query: ProductQuery = {}) {
    const perPage = query.per_page !== undefined ? Math.min(Math.max(1, Math.trunc(query.per_page)), 100) : undefined;
    const qs = buildQueryString({
      category_id: query.category_id,
      search: query.search,
      updated_since: query.updated_since,
      page: query.page,
      per_page: perPage,
    });
    return this.request('GET', `/products${qs}`);
  }

  getProduct(productId: number) {
    const id = assertPositiveInt(productId, 'productId');
    return this.request('GET', `/products/${id}`);
  }

  getPosts(query: PostQuery = {}) {
    const perPage = query.per_page !== undefined ? Math.min(Math.max(1, Math.trunc(query.per_page)), 50) : undefined;
    const qs = buildQueryString({
      category_id: query.category_id,
      search: query.search,
      boost: query.boost,
      updated_since: query.updated_since,
      page: query.page,
      per_page: perPage,
    });
    return this.request('GET', `/posts${qs}`);
  }

  getPost(groupId: number) {
    const id = assertPositiveInt(groupId, 'groupId');
    return this.request('GET', `/posts/${id}`);
  }

  // --- Locations (catalog:read) ---

  getDistricts() {
    return this.request('GET', '/districts');
  }

  getThanas(districtId: number) {
    const id = assertPositiveInt(districtId, 'districtId');
    return this.request('GET', `/districts/${id}/thanas`);
  }

  // --- Orders (orders:read / orders:write) ---

  previewOrder(input: OrderInput) {
    const validated = validateOrderPayload(input);
    return this.request('POST', '/orders/preview', { body: validated });
  }

  placeOrder(input: OrderInput, idempotencyKey?: string) {
    const validated = validateOrderPayload(input);
    const key = idempotencyKey?.trim() || validated.external_order_id;
    return this.request('POST', '/orders', {
      body: validated,
      idempotencyKey: key ? key.slice(0, 128) : undefined,
    });
  }

  getOrders(query: OrderQuery = {}) {
    const qs = buildQueryString({
      status: query.status,
      search: query.search,
      date_from: query.date_from,
      date_to: query.date_to,
      page: query.page,
    });
    return this.request('GET', `/orders${qs}`);
  }

  getOrder(orderId: number) {
    const id = assertPositiveInt(orderId, 'orderId');
    return this.request('GET', `/orders/${id}`);
  }

  cancelOrder(orderId: number, reason?: string) {
    const id = assertPositiveInt(orderId, 'orderId');
    const body = reason && reason.trim() ? { reason: reason.trim().slice(0, 300) } : {};
    return this.request('POST', `/orders/${id}/cancel`, { body });
  }

  // --- Wallet (wallet:read) ---

  getWallet() {
    return this.request('GET', '/wallet');
  }
}

export function createDropbazarClientFromEnv(): DropbazarClient {
  const rawTimeout = Number.parseInt(process.env.DROPBAZAR_TIMEOUT_MS || '15000', 10);
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout >= 1000 && rawTimeout <= 60000 ? rawTimeout : 15000;
  return new DropbazarClient({
    token: process.env.DROPBAZAR_API_TOKEN || '',
    baseUrl: process.env.DROPBAZAR_BASE_URL || DEFAULT_BASE_URL,
    timeoutMs,
  });
}
