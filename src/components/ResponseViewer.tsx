import { Check, Copy, AlertCircle } from 'lucide-react';
import { useState } from 'react';
import type { ApiCallResult } from '../types';

interface ResponseViewerProps {
  result: ApiCallResult | null;
  loading: boolean;
  emptyMessage: string;
}

export function ResponseViewer({ result, loading, emptyMessage }: ResponseViewerProps) {
  const [copied, setCopied] = useState(false);

  const formattedJson = result ? JSON.stringify(result.data, null, 2) : '';

  const handleCopy = async () => {
    if (!formattedJson) return;
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <div className="border border-slate-200 rounded-lg bg-white p-6">
        <div className="space-y-3 animate-pulse">
          <div className="h-4 bg-slate-200 rounded w-1/3" />
          <div className="h-3 bg-slate-100 rounded w-full" />
          <div className="h-3 bg-slate-100 rounded w-5/6" />
          <div className="h-3 bg-slate-100 rounded w-4/6" />
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="border border-slate-200 rounded-lg bg-white px-6 py-10 text-center text-sm text-slate-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
          <span className={`font-mono font-semibold ${result.ok ? 'text-emerald-700' : 'text-red-700'}`}>
            {result.ok ? 'HTTP ' : 'Error HTTP '}
            {result.status}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono font-medium text-slate-900">{result.method}</span>
          <span className="font-mono text-slate-700 break-all">{result.endpoint}</span>
          <span aria-hidden="true">·</span>
          <span>{result.durationMs} ms</span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'কপি হয়েছে' : 'JSON কপি'}
        </button>
      </div>

      {!result.ok && (
        <div className="flex items-start gap-2.5 px-4 py-3 bg-red-50 border-b border-red-100 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>
            সার্ভার থেকে এরর এসেছে। <code>DROPBAZAR_API_TOKEN</code> কনফিগার করা না থাকলে এনভায়রনমেন্ট ভেরিয়েবলে টোকেন যুক্ত করুন।
          </span>
        </div>
      )}

      <pre className="p-4 text-xs leading-relaxed text-slate-800 bg-slate-50/40 overflow-x-auto max-h-[420px] tabular-nums">
        <code>{formattedJson}</code>
      </pre>
    </div>
  );
}
