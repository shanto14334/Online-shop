import { Play, AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import type { ApiCallResult } from '../types';
import { ResponseViewer } from './ResponseViewer';

type OrderAction = 'wallet' | 'list' | 'detail' | 'preview' | 'place' | 'cancel';

const DEFAULT_ORDER_JSON = JSON.stringify(
  {
    external_order_id: 'SHOP-10293',
    shipping_name: 'Rahim Uddin',
    shipping_phone: '01700000000',
    shipping_address: 'House 12, Road 5, Dhanmondi',
    district_id: 1,
    thana_id: 12,
    shipping_charge: 100,
    adv_charge: 0,
    discount_amount: 0,
    reseller_note: 'Call before delivery',
    cart_items: [
      {
        product_id: 42,
        quantity: 2,
        reseller_price: 900,
        variant: { size: '38' },
      },
    ],
  },
  null,
  2
);

const ACTION_TABS: { id: OrderAction; label: string }[] = [
  { id: 'wallet', label: 'Wallet' },
  { id: 'list', label: 'Orders List' },
  { id: 'detail', label: 'Order Detail' },
  { id: 'preview', label: 'Order Preview' },
  { id: 'place', label: 'Place Order' },
  { id: 'cancel', label: 'Cancel Order' },
];

export function OrdersTab() {
  const [action, setAction] = useState<OrderAction>('preview');
  const [orderId, setOrderId] = useState('8123');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState('1');
  const [idempotencyKey, setIdempotencyKey] = useState('SHOP-10293');
  const [cancelReason, setCancelReason] = useState('');
  const [orderJson, setOrderJson] = useState(DEFAULT_ORDER_JSON);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiCallResult | null>(null);

  const executeRequest = async () => {
    setJsonError(null);
    setConfirming(false);

    let endpoint = '';
    let method: 'GET' | 'POST' = 'GET';
    let body: string | undefined;
    const headers: Record<string, string> = {};

    if (action === 'wallet') {
      endpoint = '/api/dropbazar/wallet';
    } else if (action === 'list') {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      if (dateFrom.trim()) qs.set('date_from', dateFrom.trim());
      if (dateTo.trim()) qs.set('date_to', dateTo.trim());
      if (page.trim()) qs.set('page', page.trim());
      endpoint = `/api/dropbazar/orders${qs.toString() ? `?${qs}` : ''}`;
    } else if (action === 'detail') {
      endpoint = `/api/dropbazar/orders/${encodeURIComponent(orderId.trim() || '1')}`;
    } else if (action === 'preview' || action === 'place') {
      try {
        JSON.parse(orderJson);
      } catch (err) {
        setJsonError(err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON payload.');
        return;
      }
      method = 'POST';
      endpoint = action === 'preview' ? '/api/dropbazar/orders/preview' : '/api/dropbazar/orders';
      headers['Content-Type'] = 'application/json';
      if (action === 'place' && idempotencyKey.trim()) {
        headers['Idempotency-Key'] = idempotencyKey.trim();
      }
      body = orderJson;
    } else if (action === 'cancel') {
      method = 'POST';
      endpoint = `/api/dropbazar/orders/${encodeURIComponent(orderId.trim() || '1')}/cancel`;
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({ reason: cancelReason.trim() });
    }

    setLoading(true);
    const start = performance.now();
    try {
      const response = await fetch(endpoint, { method, headers, body });
      const data = await response.json();
      setResult({
        endpoint,
        method,
        status: response.status,
        durationMs: Math.round(performance.now() - start),
        ok: response.ok,
        data,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      setResult({
        endpoint,
        method,
        status: 0,
        durationMs: Math.round(performance.now() - start),
        ok: false,
        data: { success: false, message: err instanceof Error ? err.message : 'Network error' },
        timestamp: new Date().toISOString(),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((action === 'place' || action === 'cancel') && !confirming) {
      setConfirming(true);
      return;
    }
    void executeRequest();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">অর্ডার ও ওয়ালেট টেস্টার</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          অর্ডার প্রিভিউ, প্লেস, ট্র্যাকিং, বাতিল এবং ওয়ালেট ব্যালেন্স টেস্ট করুন (<code>orders:read</code>, <code>orders:write</code>, <code>wallet:read</code>)।
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg w-fit max-w-full">
        {ACTION_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setAction(tab.id);
              setConfirming(false);
              setJsonError(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              action === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="border border-slate-200 rounded-lg bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="font-mono text-xs text-slate-800">
            <span className={`font-semibold mr-2 ${['preview', 'place', 'cancel'].includes(action) ? 'text-amber-700' : 'text-teal-700'}`}>
              {['preview', 'place', 'cancel'].includes(action) ? 'POST' : 'GET'}
            </span>
            {action === 'wallet' && '/api/dropbazar/wallet'}
            {action === 'list' && '/api/dropbazar/orders'}
            {action === 'detail' && `/api/dropbazar/orders/${orderId || '{id}'}`}
            {action === 'preview' && '/api/dropbazar/orders/preview'}
            {action === 'place' && '/api/dropbazar/orders'}
            {action === 'cancel' && `/api/dropbazar/orders/${orderId || '{id}'}/cancel`}
          </div>

          <div className="flex items-center gap-2">
            {confirming && (
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-md disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                confirming
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-teal-700 hover:bg-teal-800'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              {loading
                ? 'রিকোয়েস্ট পাঠানো হচ্ছে…'
                : confirming
                ? action === 'place'
                  ? 'নিশ্চিত করে অর্ডার প্লেস করুন'
                  : 'নিশ্চিত করে বাতিল করুন'
                : 'রিকোয়েস্ট পাঠান'}
            </button>
          </div>
        </div>

        {(action === 'place' || action === 'cancel') && (
          <div className="flex items-start gap-2.5 p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              {action === 'place'
                ? 'এটি একটি আসল অর্ডার তৈরি করবে। আগে Order Preview ব্যবহার করে মোট হিসাব যাচাই করে নিন।'
                : 'ফুলফিলমেন্ট শুরু হওয়ার আগে কেবলমাত্র অর্ডার বাতিল করা যাবে। নিশ্চিত হলে আবার বাটনে ক্লিক করুন।'}
            </span>
          </div>
        )}

        {action === 'list' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">status</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              >
                <option value="">সব স্ট্যাটাস</option>
                <option value="placed">placed</option>
                <option value="processing">processing</option>
                <option value="shipped">shipped</option>
                <option value="delivered">delivered</option>
                <option value="returned">returned</option>
                <option value="cancelled">cancelled</option>
                <option value="refunded">refunded</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">search</span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Order # / Phone"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">date_from</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">date_to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">page</span>
              <input
                type="number"
                min={1}
                value={page}
                onChange={(e) => setPage(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </label>
          </div>
        )}

        {(action === 'detail' || action === 'cancel') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Order ID</span>
              <input
                type="number"
                min={1}
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </label>

            {action === 'cancel' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">বাতিলের কারণ (ঐচ্ছিক)</span>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Customer requested cancellation"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </label>
            )}
          </div>
        )}

        {(action === 'preview' || action === 'place') && (
          <div className="space-y-3">
            {action === 'place' && (
              <label className="block space-y-1.5 max-w-sm">
                <span className="text-xs font-medium text-slate-700">Idempotency-Key হেডার (২৪ ঘণ্টা ক্যাশ থাকে)</span>
                <input
                  type="text"
                  value={idempotencyKey}
                  onChange={(e) => setIdempotencyKey(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">JSON পেলোড</span>
              <textarea
                rows={13}
                value={orderJson}
                onChange={(e) => setOrderJson(e.target.value)}
                spellCheck={false}
                className="w-full px-3 py-2.5 text-xs font-mono leading-relaxed text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </label>

            {jsonError && <p className="text-xs text-red-700 font-medium">{jsonError}</p>}
          </div>
        )}
      </form>

      <ResponseViewer
        result={result}
        loading={loading}
        emptyMessage="ওয়ালেট ব্যালেন্স দেখতে বা অর্ডার প্রিভিউ/প্লেস করতে 'রিকোয়েস্ট পাঠান' বাটনে ক্লিক করুন।"
      />
    </div>
  );
}
