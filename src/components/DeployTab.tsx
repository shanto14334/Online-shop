import { Check, Copy, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ExportableFile } from '../types';

export function DeployTab() {
  const [files, setFiles] = useState<ExportableFile[]>([]);
  const [activeId, setActiveId] = useState<string>('server.ts');
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const response = await fetch('/api/source-files');
        const json = await response.json();
        if (!cancelled && json.success && Array.isArray(json.data)) {
          setFiles(json.data);
          if (json.data.length > 0) {
            setActiveId(json.data[0].id);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeFile = files.find((f) => f.id === activeId) ?? files[0] ?? null;

  const handleCopy = async (file: ExportableFile) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedId(file.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleDownload = (file: ExportableFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.label.split('/').pop() || file.label;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">GitHub ডিপ্লয়মেন্ট ও সোর্স কোড</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          এই প্রজেক্টটি সরাসরি GitHub-এ পুশ করে Render, Railway, Fly.io, DigitalOcean অথবা আপনার নিজস্ব VPS-এ ডিপ্লয় করার জন্য প্রস্তুত করা আছে। নিচে প্রতিটি সার্ভার ফাইল কপি বা ডাউনলোড করতে পারবেন।
        </p>
      </div>

      {/* Step-by-step Deployment Guide */}
      <div className="border border-slate-200 rounded-lg bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-4">GitHub থেকে ডিপ্লয় করার ধাপসমূহ (Render / Railway)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
          <div className="space-y-1.5">
            <p className="font-semibold text-slate-900">01. GitHub রিপোজিটরিতে পুশ</p>
            <p className="text-slate-600 leading-relaxed">
              উপরের GitHub অপশন ব্যবহার করে অথবা গিট কমান্ড দিয়ে সম্পূর্ণ প্রজেক্টটি আপনার GitHub রিপোতে পাঠান (<code>.env</code> কখনো পুশ করবেন না)।
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-slate-900">02. Web Service যুক্ত করুন</p>
            <p className="text-slate-600 leading-relaxed">
              Render বা Railway-তে লগইন করে New Web Service → Connect GitHub Repo দিন। Build: <code>npm install && npm run build && npm run build:server</code>
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-slate-900">03. Environment Variables</p>
            <p className="text-slate-600 leading-relaxed">
              Start: <code>npm run start:prod</code> দিন এবং <code>DROPBAZAR_API_TOKEN</code>, <code>DROPBAZAR_WEBHOOK_SECRET</code> ও <code>NODE_ENV=production</code> সেট করুন।
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-slate-900">04. Webhook URL সেট করুন</p>
            <p className="text-slate-600 leading-relaxed">
              ডিপ্লয় শেষে DropbazarBD ড্যাশবোর্ড → API ইন্টিগ্রেশন → Webhook-এ গিয়ে <code>https://your-domain/api/webhooks/dropbazar</code> যুক্ত করুন।
            </p>
          </div>
        </div>
      </div>

      {/* Source File Browser */}
      <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] min-h-[520px]">
          <aside className="border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50 p-3 space-y-1">
            <p className="px-2.5 py-1.5 text-xs font-semibold text-slate-500">সার্ভার ফাইলসমূহ</p>
            {loading ? (
              <div className="space-y-2 p-2 animate-pulse">
                <div className="h-7 bg-slate-200 rounded" />
                <div className="h-7 bg-slate-200 rounded" />
                <div className="h-7 bg-slate-200 rounded" />
              </div>
            ) : (
              files.map((file) => {
                const isActive = file.id === activeFile?.id;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setActiveId(file.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-white text-teal-800 font-semibold border border-slate-200'
                        : 'text-slate-700 hover:bg-slate-200/60 border border-transparent'
                    }`}
                  >
                    <span className="block font-mono truncate">{file.label}</span>
                    <span className="block text-[11px] text-slate-500 tabular-nums mt-0.5 font-normal">
                      {(file.bytes / 1024).toFixed(1)} KB
                    </span>
                  </button>
                );
              })
            )}
          </aside>

          <div className="flex flex-col min-w-0">
            {activeFile ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-white">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-slate-900 truncate">
                      {activeFile.label}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{activeFile.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy(activeFile)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedId === activeFile.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === activeFile.id ? 'কপি হয়েছে' : 'কপি'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(activeFile)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      ডাউনলোড
                    </button>
                  </div>
                </div>
                <pre className="p-4 text-xs leading-relaxed text-slate-800 bg-slate-50/40 overflow-auto max-h-[560px] flex-1">
                  <code>{activeFile.content}</code>
                </pre>
              </>
            ) : (
              <div className="p-8 text-sm text-slate-500">কোনো ফাইল পাওয়া যায়নি।</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
