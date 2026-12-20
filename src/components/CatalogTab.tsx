import { Play } from 'lucide-react';
import { useState } from 'react';
import type { ApiCallResult } from '../types';
import { ResponseViewer } from './ResponseViewer';

type CatalogAction =
  | 'categories'
  | 'categoryProducts'
  | 'products'
  | 'productDetail'
  | 'posts'
  | 'postDetail'
  | 'districts'
  | 'thanas';

const ACTION_OPTIONS: { id: CatalogAction; label: string; route: string }[] = [
  { id: 'categories', label: 'Categories', route: 'GET /categories' },
  { id: 'categoryProducts', label: 'Category Products', route: 'GET /categories/{id}/products' },
  { id: 'products', label: 'Products Search', route: 'GET /products' },
  { id: 'productDetail', label: 'Product Detail', route: 'GET /products/{id}' },
  { id: 'posts', label: 'Posts Feed', route: 'GET /posts' },
  { id: 'postDetail', label: 'Post Detail', route: 'GET /posts/{groupId}' },
  { id: 'districts', label: 'Districts', route: 'GET /districts' },
  { id: 'thanas', label: 'Thanas', route: 'GET /districts/{id}/thanas' },
];

export function CatalogTab() {
  const [action, setAction] = useState<CatalogAction>('products');
  const [idInput, setIdInput] = useState('42');
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [updatedSince, setUpdatedSince] = useState('');
  const [page, setPage] = useState('1');
  const [perPage, setPerPage] = useState('20');
  const [boostOnly, setBoostOnly] = useState(false);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiCallResult | null>(null);

  const buildEndpoint = (): string => {
    const cleanId = idInput.trim() || '1';
    switch (action) {
      case 'categories':
        return '/api/dropbazar/categories';
      case 'categoryProducts': {
        const qs = new URLSearchParams();
        if (page.trim()) qs.set('page', page.trim());
        if (perPage.trim()) qs.set('per_page', perPage.trim());
        return `/api/dropbazar/categories/${encodeURIComponent(cleanId)}/products${qs.toString() ? `?${qs}` : ''}`;
      }
      case 'products': {
        const qs = new URLSearchParams();
        if (categoryId.trim()) qs.set('category_id', categoryId.trim());
        if (search.trim()) qs.set('search', search.trim());
        if (updatedSince.trim()) qs.set('updated_since', updatedSince.trim());
        if (page.trim()) qs.set('page', page.trim());
        if (perPage.trim()) qs.set('per_page', perPage.trim());
        return `/api/dropbazar/products${qs.toString() ? `?${qs}` : ''}`;
      }
      case 'productDetail':
        return `/api/dropbazar/products/${encodeURIComponent(cleanId)}`;
      case 'posts': {
        const qs = new URLSearchParams();
        if (categoryId.trim()) qs.set('category_id', categoryId.trim());
        if (search.trim()) qs.set('search', search.trim());
        if (boostOnly) qs.set('boost', '1');
        if (updatedSince.trim()) qs.set('updated_since', updatedSince.trim());
        if (page.trim()) qs.set('page', page.trim());
        if (perPage.trim()) qs.set('per_page', String(Math.min(Number(perPage) || 20, 50)));
        return `/api/dropbazar/posts${qs.toString() ? `?${qs}` : ''}`;
      }
      case 'postDetail':
        return `/api/dropbazar/posts/${encodeURIComponent(cleanId)}`;
      case 'districts':
        return '/api/dropbazar/districts';
      case 'thanas':
        return `/api/dropbazar/districts/${encodeURIComponent(cleanId)}/thanas`;
    }
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    const endpoint = buildEndpoint();
    setLoading(true);
    const start = performance.now();
    try {
      const response = await fetch(endpoint);
      const data = await response.json();
      setResult({
        endpoint,
        method: 'GET',
        status: response.status,
        durationMs: Math.round(performance.now() - start),
        ok: response.ok,
        data,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      setResult({
        endpoint,
        method: 'GET',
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

  const needsId = ['categoryProducts', 'productDetail', 'postDetail', 'thanas'].includes(action);
  const needsFilters = ['products', 'posts'].includes(action);
  const needsPagination = ['categoryProducts', 'products', 'posts'].includes(action);
  const idLabel =
    action === 'categoryProducts'
      ? 'Category ID'
      : action === 'postDetail'
      ? 'Group ID'
      : action === 'thanas'
      ? 'District ID'
      : 'Product ID';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">ক্যাটালগ ও লোকেশন টেস্টার</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          সার্ভারের প্রক্সি এন্ডপয়েন্ট দিয়ে সরাসরি ক্যাটেগরি, প্রোডাক্ট, পোস্ট, জেলা ও থানার ডেটা কল করুন (অনুমতি: <code>catalog:read</code>)।
        </p>
      </div>

      {/* Segmented Endpoint Selector */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg w-fit max-w-full">
        {ACTION_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setAction(opt.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              action === opt.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Request Form */}
      <form onSubmit={handleRun} className="border border-slate-200 rounded-lg bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="font-mono text-xs text-slate-800 break-all">
            <span className="font-semibold text-teal-700 mr-2">GET</span>
            {buildEndpoint()}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {loading ? 'রিকোয়েস্ট পাঠানো হচ্ছে…' : 'রিকোয়েস্ট পাঠান'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {needsId && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">{idLabel}</span>
              <input
                type="number"
                min={1}
                value={idInput}
                onChange={(e) => setIdInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
            </label>
          )}

          {needsFilters && (
            <>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">search</span>
                <input
                  type="text"
                  placeholder="যেমন: blouse"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">category_id</span>
                <input
                  type="number"
                  min={1}
                  placeholder="ঐচ্ছিক"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">updated_since</span>
                <input
                  type="text"
                  placeholder="2026-10-01"
                  value={updatedSince}
                  onChange={(e) => setUpdatedSince(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </label>
            </>
          )}

          {needsPagination && (
            <>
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

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">
                  per_page (সর্বোচ্চ {action === 'posts' ? '50' : '100'})
                </span>
                <input
                  type="number"
                  min={1}
                  max={action === 'posts' ? 50 : 100}
                  value={perPage}
                  onChange={(e) => setPerPage(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
                />
              </label>
            </>
          )}

          {action === 'posts' && (
            <label className="flex items-center gap-2 pt-6 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={boostOnly}
                onChange={(e) => setBoostOnly(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>boost=1 (বুস্টেড পোস্ট)</span>
            </label>
          )}
        </div>
      </form>

      <ResponseViewer
        result={result}
        loading={loading}
        emptyMessage="উপর থেকে একটি এন্ডপয়েন্ট নির্বাচন করে 'রিকোয়েস্ট পাঠান' বাটনে ক্লিক করুন।"
      />
    </div>
  );
}
