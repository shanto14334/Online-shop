import { Check, Copy, ArrowRight, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { NavSection, ServerStatus } from '../types';

interface OverviewTabProps {
  status: ServerStatus | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (section: NavSection) => void;
}

export function OverviewTab({ status, loading, onRefresh, onNavigate }: OverviewTabProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleCopyWebhook = async () => {
    if (!status?.webhookUrl) return;
    try {
      await navigator.clipboard.writeText(status.webhookUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setCopiedUrl(false);
    }
  };

  if (loading && !status) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 bg-white border border-slate-200 rounded-lg" />
        <div className="h-64 bg-white border border-slate-200 rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            DropbazarBD Partner API v1 সার্ভার
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            আপনার নিজের ওয়েবসাইট বা অ্যাপ থেকে নিরাপদে DropbazarBD ক্যাটালগ, লোকেশন, অর্ডার ও ওয়ালেট API ব্যবহার করার জন্য প্রস্তুতকৃত Node.js + Express সার্ভার। API টোকেন ও Webhook সিক্রেট সবসময় সার্ভারেই সুরক্ষিত থাকে।
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          রিফ্রেশ
        </button>
      </div>

      {/* Configuration Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">API টোকেন (Server Env)</p>
          <p className={`mt-1.5 text-sm font-semibold ${status?.apiTokenConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
            {status?.apiTokenConfigured ? 'কনফিগার করা আছে' : 'সেট করা হয়নি'}
          </p>
          <p className="mt-1 text-xs font-mono text-slate-500">DROPBAZAR_API_TOKEN</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Webhook সিক্রেট</p>
          <p className={`mt-1.5 text-sm font-semibold ${status?.webhookSecretConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
            {status?.webhookSecretConfigured ? 'কনফিগার করা আছে' : 'সেট করা হয়নি'}
          </p>
          <p className="mt-1 text-xs font-mono text-slate-500">DROPBAZAR_WEBHOOK_SECRET</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Node.js রানটাইম</p>
          <p className="mt-1.5 text-sm font-semibold font-mono text-slate-900 tabular-nums">
            {status?.nodeVersion ?? '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            টাইমআউট: <span className="tabular-nums">{status ? Math.round(status.timeoutMs / 1000) : 15}s</span>
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">প্রাপ্ত Webhook ইভেন্ট</p>
          <p className="mt-1.5 text-sm font-semibold font-mono text-slate-900 tabular-nums">
            {status?.receivedWebhooksCount ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">বর্তমান সেশনে রেকর্ডকৃত</p>
        </div>
      </div>

      {/* Base URL & Webhook URL */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">আপস্ট্রিম বেস URL</h2>
          <p className="font-mono text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-3 py-2.5 break-all">
            {status?.baseUrl ?? 'https://dropbazarbd.com/api/v1'}
          </p>
          <p className="text-xs text-slate-500">
            সব এমাউন্ট BDT (৳)-তে ইন্টিজার। প্রতিটি রেসপন্স JSON ফরম্যাটে <code>{`{"success": true, "data": ...}`}</code> রিটার্ন করে।
          </p>
        </div>

        <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">আপনার Webhook URL</h2>
            <button
              type="button"
              onClick={handleCopyWebhook}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUrl ? 'কপি হয়েছে' : 'কপি করুন'}
            </button>
          </div>
          <p className="font-mono text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-3 py-2.5 break-all">
            {status?.webhookUrl ?? '/api/webhooks/dropbazar'}
          </p>
          <p className="text-xs text-slate-500">
            DropbazarBD ড্যাশবোর্ড → API ইন্টিগ্রেশন → Webhook-এ এই URL-টি পেস্ট করুন।
          </p>
        </div>
      </div>

      {/* Token Scopes & Rate Limits */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">টোকেনের অনুমতিসমূহ (Scopes)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-5 font-medium">অনুমতি</th>
                  <th className="py-2.5 px-5 font-medium">কাজের বিবরণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(status?.scopes ?? []).map((item) => (
                  <tr key={item.scope} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-mono font-medium text-teal-800 whitespace-nowrap">{item.scope}</td>
                    <td className="py-3 px-5 text-slate-600">{item.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">অফিশিয়াল রেট লিমিট</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-5 font-medium">গ্রুপ</th>
                  <th className="py-2.5 px-5 font-medium text-right">লিমিট</th>
                  <th className="py-2.5 px-5 font-medium">নোট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(status?.rateLimits ?? []).map((item) => (
                  <tr key={item.group} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-mono text-slate-900 whitespace-nowrap">{item.group}</td>
                    <td className="py-3 px-5 font-mono font-semibold text-slate-900 text-right tabular-nums whitespace-nowrap">
                      {item.limit}/min
                    </td>
                    <td className="py-3 px-5 text-slate-600">{item.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Status Mapping Table */}
      <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">অর্ডার স্ট্যাটাস ম্যাপিং</h2>
          <span className="text-xs text-slate-500">
            পাবলিক <code>status</code> ও অভ্যন্তরীণ <code>order_process</code>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 px-5 font-medium w-48">পাবলিক status</th>
                <th className="py-2.5 px-5 font-medium">অভ্যন্তরীণ order_process মানসমূহ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {Object.entries(status?.statusMap ?? {}).map(([publicStatus, internalList]) => (
                <tr key={publicStatus} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-5 font-mono font-semibold text-slate-900">{publicStatus}</td>
                  <td className="py-2.5 px-5 font-mono text-slate-600">{internalList.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => onNavigate('deploy')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          GitHub ডিপ্লয়মেন্ট কোড দেখুন
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('catalog')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          ক্যাটালগ টেস্ট করুন
        </button>
        <button
          type="button"
          onClick={() => onNavigate('webhooks')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Webhook ভেরিফিকেশন টেস্ট করুন
        </button>
      </div>
    </div>
  );
}
