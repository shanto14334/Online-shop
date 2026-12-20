import { Check, Copy, RefreshCw, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ServerStatus, StoredWebhookEvent } from '../types';

interface WebhooksTabProps {
  status: ServerStatus | null;
  onEventsChanged: () => void;
}

const VERIFY_SNIPPET = `import crypto from 'node:crypto';
import express from 'express';

const app = express();

app.post(
  '/api/webhooks/dropbazar',
  express.raw({ type: 'application/json' }),
  (req, res) => {
    const header = req.header('X-Webhook-Signature') || '';
    const webhookId = req.header('X-Webhook-Id') || '';
    const parts = Object.fromEntries(
      header.split(',').map((item) => item.trim().split('='))
    );

    const expected = crypto
      .createHmac('sha256', process.env.DROPBAZAR_WEBHOOK_SECRET)
      .update(\`\${parts.t}.\`)
      .update(req.body)
      .digest('hex');

    const ok =
      parts.v1?.length === expected.length &&
      crypto.timingSafeEqual(
        Buffer.from(expected, 'hex'),
        Buffer.from(parts.v1, 'hex')
      );

    if (!ok) return res.status(401).json({ error: 'Invalid signature' });

    const payload = JSON.parse(req.body.toString('utf8'));
    // Process payload & deduplicate by webhookId within 10s
    return res.status(200).json({ received: true, webhookId, event: payload.event });
  }
);`;

export function WebhooksTab({ status, onEventsChanged }: WebhooksTabProps) {
  const [events, setEvents] = useState<StoredWebhookEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [dispatching, setDispatching] = useState(false);
  const [selectedEventType, setSelectedEventType] = useState('order.status_changed');
  const [lastTestInfo, setLastTestInfo] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/webhooks/events');
      const json = await response.json();
      if (json.success && Array.isArray(json.data)) {
        setEvents(json.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const handleTestDispatch = async () => {
    setDispatching(true);
    setLastTestInfo(null);
    try {
      const response = await fetch('/api/webhooks/test-dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: selectedEventType }),
      });
      const json = await response.json();
      if (json.success && json.data) {
        const modeText = json.data.usedConfiguredSecret
          ? 'কনফিগার করা DROPBAZAR_WEBHOOK_SECRET দিয়ে'
          : 'অস্থায়ী সাইন কী দিয়ে (সার্ভারে এখনো secret সেট করা হয়নি)';
        setLastTestInfo(
          `HMAC-SHA256 সিগনেচার যাচাই সফল (${modeText}) · ${json.data.signaturePreview}`
        );
        await loadEvents();
        onEventsChanged();
      }
    } finally {
      setDispatching(false);
    }
  };

  const handleClear = async () => {
    await fetch('/api/webhooks/events/clear', { method: 'POST' });
    setEvents([]);
    setLastTestInfo(null);
    onEventsChanged();
  };

  const copyText = async (value: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(value);
      setter(true);
      setTimeout(() => setter(false), 1800);
    } catch {
      setter(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Webhook রিসিভার ও ভেরিফিকেশন</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            প্রতিটি অর্ডার পরিবর্তনে DropbazarBD আপনার সার্ভারে signed POST পাঠাবে। <code>X-Webhook-Signature</code> যাচাই করে ১০ সেকেন্ডের মধ্যে <code>2xx</code> রেসপন্স পাঠাতে হবে।
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadEvents()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          রিফ্রেশ
        </button>
      </div>

      {/* Endpoint & Test Dispatch */}
      <div className="border border-slate-200 rounded-lg bg-white p-5 space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">আপনার লাইভ Webhook URL (POST)</span>
            <button
              type="button"
              onClick={() => void copyText(status?.webhookUrl || '', setCopiedUrl)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:text-teal-900 cursor-pointer"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUrl ? 'কপি হয়েছে' : 'URL কপি'}
            </button>
          </div>
          <div className="font-mono text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-md px-3 py-2.5 break-all">
            {status?.webhookUrl || '/api/webhooks/dropbazar'}
          </div>
          <p className="text-xs text-slate-500">
            সমর্থিত ইভেন্ট: <code>order.placed</code> · <code>order.status_changed</code> · <code>order.payment_status_changed</code> · ডুপ্লিকেট রোধ: <code>X-Webhook-Id</code>
          </p>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <select
            value={selectedEventType}
            onChange={(e) => setSelectedEventType(e.target.value)}
            aria-label="Webhook event type"
            className="px-3 py-2 text-sm font-mono border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
          >
            <option value="order.placed">order.placed</option>
            <option value="order.status_changed">order.status_changed</option>
            <option value="order.payment_status_changed">order.payment_status_changed</option>
          </select>

          <button
            type="button"
            onClick={() => void handleTestDispatch()}
            disabled={dispatching}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {dispatching ? 'যাচাই চলছে…' : 'টেস্ট Signed Webhook পাঠান'}
          </button>

          {events.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClear()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              লগ ক্লিয়ার করুন
            </button>
          )}
        </div>

        {lastTestInfo && (
          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
            {lastTestInfo}
          </p>
        )}
      </div>

      {/* Received Events Table */}
      <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">প্রাপ্ত Webhook লগ</h2>
          <span className="text-xs text-slate-500 tabular-nums">{events.length} টি ইভেন্ট</span>
        </div>

        {events.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            এখনো কোনো Webhook ইভেন্ট আসেনি। উপরের বাটন থেকে একটি টেস্ট ইভেন্ট পাঠিয়ে সিগনেচার ভেরিফিকেশন পরীক্ষা করুন।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">ইভেন্ট</th>
                  <th className="py-2.5 px-4 font-medium">Webhook ID</th>
                  <th className="py-2.5 px-4 font-medium">অর্ডার</th>
                  <th className="py-2.5 px-4 font-medium">স্ট্যাটাস</th>
                  <th className="py-2.5 px-4 font-medium text-right">COD (৳)</th>
                  <th className="py-2.5 px-4 font-medium">যাচাই</th>
                  <th className="py-2.5 px-4 font-medium">সময়</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((ev, idx) => (
                  <tr key={`${ev.webhookId}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {ev.event}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {ev.webhookId}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {ev.summary.orderNumber || ev.summary.externalOrderId || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {ev.summary.status || '—'}
                      {ev.summary.orderProcess ? ` / ${ev.summary.orderProcess}` : ''}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-900 text-right tabular-nums whitespace-nowrap">
                      {ev.summary.codAmount !== null ? ev.summary.codAmount.toLocaleString('en-US') : '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={ev.verified ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                        {ev.verified ? 'Verified' : 'Invalid'}
                      </span>
                      <span className="text-slate-400 mx-1">·</span>
                      <span className="text-slate-500">{ev.source}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(ev.receivedAt).toLocaleTimeString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Node.js Verification Snippet */}
      <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-xs font-semibold text-slate-900">Express Raw Body HMAC-SHA256 ভেরিফিকেশন উদাহরণ</h2>
          <button
            type="button"
            onClick={() => void copyText(VERIFY_SNIPPET, setCopiedCode)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode ? 'কপি হয়েছে' : 'কোড কপি'}
          </button>
        </div>
        <pre className="p-4 text-xs leading-relaxed text-slate-800 overflow-x-auto">
          <code>{VERIFY_SNIPPET}</code>
        </pre>
      </div>
    </div>
  );
}
