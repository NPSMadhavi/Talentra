import { useEffect, useState } from "react";
import { APP_ORIGIN } from "@/config/apiConfig";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Check, Copy, Globe, Lock, Plus, Shield, Sparkle, Trash } from "@/components/ui/icons";

interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  allowedOrigins: string[];
  isActive: boolean;
  lastUsedAt?: string | null;
  createdAt: string;
  revokedAt?: string | null;
}

export function CareerApiIntegrationPanel({ tenant }: { tenant: { slug: string; name: string } }) {
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [newKeyName, setNewKeyName] = useState("Company Career Website");
  const [originsText, setOriginsText] = useState("");
  const [rawKeyOnce, setRawKeyOnce] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testKeyInput, setTestKeyInput] = useState("");

  const origin = APP_ORIGIN || "https://talentra.sg";

  const loadKeys = async () => {
    try {
      const res = await fetch(`/api/t/${tenant.slug}/api-keys`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setKeys(Array.isArray(data.keys) ? data.keys : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadKeys();
  }, [tenant.slug]);

  const handleCreateKey = async () => {
    setCreating(true);
    try {
      const allowedOrigins = originsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/t/${tenant.slug}/api-keys`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        credentials: "include",
        body: JSON.stringify({ name: newKeyName || "Career Site Integration", allowedOrigins }),
      });
      if (res.ok) {
        const data = await res.json();
        setRawKeyOnce(data.apiKey || null);
        setTestKeyInput(data.apiKey || "");
        setOriginsText("");
        void loadKeys();
      }
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    const res = await fetch(`/api/t/${tenant.slug}/api-keys/${id}/revoke`, {
      method: "DELETE",
      headers: { "x-verity-csrf": "1" },
      credentials: "include",
    });
    if (res.ok) {
      void loadKeys();
    }
  };

  const handleUpdateOrigins = async (key: ApiKeyRecord) => {
    const next = window.prompt(
      "Enter comma-separated allowed origins (leave empty to allow all origins):",
      (key.allowedOrigins || []).join(", "),
    );
    if (next === null) return;
    const allowedOrigins = next
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch(`/api/t/${tenant.slug}/api-keys/${key.id}/origins`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
      credentials: "include",
      body: JSON.stringify({ allowedOrigins }),
    });
    if (res.ok) void loadKeys();
  };

  const handleTestConnection = async () => {
    const keyToUse = testKeyInput.trim() || rawKeyOnce || "";
    if (!keyToUse) {
      setTestResult({ ok: false, message: "Paste your raw API key above (or generate a new one) to test." });
      return;
    }
    try {
      const res = await fetch(`${origin}/api/public/v1/careers/jobs`, {
        headers: { "X-API-Key": keyToUse },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTestResult({ ok: true, message: `Connected! ${data.count} published job(s) returned for ${tenant.name}.` });
      } else {
        setTestResult({ ok: false, message: data.message || `HTTP ${res.status}` });
      }
    } catch (err: any) {
      setTestResult({ ok: false, message: err?.message || "Connection test failed" });
    }
  };

  const copyText = (id: string, value: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const sampleKey = rawKeyOnce || keys.find((k) => k.isActive)?.keyPrefix + "..." || "bh_live_your_api_key_here";
  const embedSnippet = `<div id="brutallyhired-jobs"></div>\n<script src="${origin}/embed/careers.js" data-api-key="${sampleKey}" data-api-origin="${origin}" async></script>`;
  const curlSnippet = `curl -X GET "${origin}/api/public/v1/careers/jobs" \\\n  -H "X-API-Key: ${sampleKey}"`;
  const fetchSnippet = `const res = await fetch("${origin}/api/public/v1/careers/jobs", {\n  headers: { "X-API-Key": "${sampleKey}" }\n});\nconst { jobs } = await res.json();`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">API & Career Integration</h1>
          <p className="text-sm text-ink-muted">
            Generate scoped API keys, configure CORS origin allowlists, and embed live published jobs directly on your company website.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F7FC] border border-[#00A8CE]/40 px-3 py-1 text-xs font-bold text-[#0B4F6C]">
          <Globe size={13} />
          Public Career API v1 Active
        </span>
      </div>

      {/* One-Time Key Reveal */}
      {rawKeyOnce && (
        <Card className="p-5 border-2 border-[#00A8CE] bg-[#E6F7FC]/70 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F4D]">
              Copy Your New API Key Now (Shown Once Only)
            </span>
            <button
              type="button"
              onClick={() => setRawKeyOnce(null)}
              className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 rounded-xl border border-[#00A8CE]/40 bg-white px-3.5 py-2.5 text-xs font-mono font-bold text-[#0B1F4D] break-all">
              {rawKeyOnce}
            </code>
            <Button
              size="sm"
              icon={copiedId === "raw" ? <Check size={14} /> : <Copy size={14} />}
              onClick={() => copyText("raw", rawKeyOnce)}
              className="bg-[#0B1F4D] hover:bg-[#163475] text-white"
            >
              {copiedId === "raw" ? "Copied" : "Copy Key"}
            </Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Generate & Manage Keys */}
        <Card className="lg:col-span-6 space-y-5">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div>
              <h2 className="text-base font-bold text-ink">1. Generate Scoped API Key</h2>
              <p className="text-xs text-ink-muted">Only SHA-256 hashes are stored in PostgreSQL.</p>
            </div>
            <Lock size={18} className="text-brand" />
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold text-ink-muted uppercase block mb-1">Key Label</label>
              <input
                type="text"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="e.g. Production Careers Page"
                className="w-full rounded-xl border border-line px-3 py-2 text-xs focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-ink-muted uppercase block mb-1">
                Allowed Origins (CORS Allowlist, comma-separated)
              </label>
              <input
                type="text"
                value={originsText}
                onChange={(e) => setOriginsText(e.target.value)}
                placeholder="https://careers.yourcompany.com, https://yourcompany.com (optional)"
                className="w-full rounded-xl border border-line px-3 py-2 text-xs focus:border-brand focus:outline-none"
              />
            </div>
            <Button block icon={<Plus size={15} />} loading={creating} onClick={() => void handleCreateKey()}>
              Generate API Key
            </Button>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-line">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted block">Issued Keys</span>
            {loading ? (
              <p className="text-xs text-ink-muted">Loading keys...</p>
            ) : keys.length === 0 ? (
              <p className="text-xs text-ink-muted">No API keys generated yet.</p>
            ) : (
              keys.map((k) => (
                <div key={k.id} className="rounded-xl border border-line bg-canvas/50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-ink">{k.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          k.isActive ? "bg-[#E6F7FC] text-[#0B4F6C]" : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {k.isActive ? "Active" : "Revoked"}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-ink-muted">
                      {k.keyPrefix}•••••••• • Scopes: {k.scopes.join(", ")}
                    </div>
                    <div className="text-[10px] text-ink-muted">
                      CORS: {k.allowedOrigins.length ? k.allowedOrigins.join(", ") : "Any origin (*)"}
                      {k.lastUsedAt ? ` • Last used: ${new Date(k.lastUsedAt).toLocaleString()}` : ""}
                    </div>
                  </div>
                  {k.isActive && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleUpdateOrigins(k)}
                        className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-2 hover:border-brand cursor-pointer"
                      >
                        Origins
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRevoke(k.id)}
                        className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Revoke key"
                      >
                        <Trash size={13} />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Right: Embed Script, REST Docs & Live Tester */}
        <Card className="lg:col-span-6 space-y-5">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div>
              <h2 className="text-base font-bold text-ink">2. Drop-In Career Widget & REST API</h2>
              <p className="text-xs text-ink-muted">Paste on any HTML, React, Next.js, or WordPress page.</p>
            </div>
            <Sparkle size={18} className="text-brand" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-ink">Drop-in HTML Embed (Zero-Code)</span>
              <button
                type="button"
                onClick={() => copyText("embed", embedSnippet)}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer"
              >
                {copiedId === "embed" ? "Copied ✓" : "Copy Snippet"}
              </button>
            </div>
            <pre className="rounded-xl border border-line bg-[#0B1F4D] text-cyan-100 p-3 text-[11px] font-mono overflow-x-auto">
              {embedSnippet}
            </pre>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-ink">REST API (cURL & fetch)</span>
              <button
                type="button"
                onClick={() => copyText("fetch", `${curlSnippet}\n\n${fetchSnippet}`)}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer"
              >
                {copiedId === "fetch" ? "Copied ✓" : "Copy API Docs"}
              </button>
            </div>
            <pre className="rounded-xl border border-line bg-canvas p-3 text-[11px] font-mono text-ink overflow-x-auto">
              {`${curlSnippet}\n\n${fetchSnippet}`}
            </pre>
            <div className="text-[11px] text-ink-muted space-y-0.5">
              <div>• <code>GET {origin}/api/public/v1/careers/jobs</code> (supports <code>?department=&amp;location=&amp;search=</code>)</div>
              <div>• <code>GET {origin}/api/public/v1/careers/jobs/:jobId</code></div>
              <div>• <code>POST {origin}/api/public/v1/careers/jobs/:jobId/apply</code></div>
            </div>
          </div>

          {/* Live Connection Tester */}
          <div className="rounded-xl border border-line bg-canvas/60 p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
              <Shield size={14} className="text-brand" />
              Test Live Career API Connection
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={testKeyInput}
                onChange={(e) => setTestKeyInput(e.target.value)}
                placeholder="Paste bh_live_... key to test"
                className="flex-1 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-mono"
              />
              <Button size="sm" onClick={() => void handleTestConnection()}>
                Test API
              </Button>
            </div>
            {testResult && (
              <div
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  testResult.ok ? "bg-[#E6F7FC] text-[#0B4F6C]" : "bg-rose-50 text-rose-700"
                }`}
              >
                {testResult.message}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
