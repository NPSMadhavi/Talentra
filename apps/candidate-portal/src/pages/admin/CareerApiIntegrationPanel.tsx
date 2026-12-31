import { useEffect, useMemo, useState } from "react";
import { APP_ORIGIN } from "@/config/apiConfig";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  Alert,
  Briefcase,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Globe,
  Lock,
  Plus,
  Settings,
  Shield,
  Trash,
  X,
} from "@/components/ui/icons";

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

export interface CareerIntegrationJob {
  id: string;
  title: string;
  department: string;
  location: string;
  status: "OPEN" | "DRAFT" | "CLOSED";
  isExternallyPublished?: boolean;
}

interface CareerApiIntegrationPanelProps {
  tenant: { slug: string; name: string };
  jobs?: CareerIntegrationJob[];
  onOpenJobs?: () => void;
}

function isLocalOrigin(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host.endsWith(".local");
  } catch {
    return false;
  }
}

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return "Not used yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not used yet";
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function formatDomainList(origins: string[]): string {
  if (!origins || origins.length === 0) return "Any website";
  return origins
    .map((o) => {
      try {
        return new URL(o).host;
      } catch {
        return o.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
      }
    })
    .join(", ");
}

export function CareerApiIntegrationPanel({
  tenant,
  jobs = [],
}: CareerApiIntegrationPanelProps) {
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newKeyName, setNewKeyName] = useState("Company Website");
  const [originsText, setOriginsText] = useState("");
  const [rawKeyOnce, setRawKeyOnce] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testKeyInput, setTestKeyInput] = useState("");
  const [testing, setTesting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [docTab, setDocTab] = useState<"curl" | "fetch" | "endpoints">("curl");

  const apiOrigin = useMemo(() => {
    const raw = (APP_ORIGIN || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/+$/, "");
    return raw || "https://talentra.sg";
  }, []);
  const runningLocally = useMemo(() => isLocalOrigin(apiOrigin), [apiOrigin]);
  // Never output localhost URLs in copyable website snippets or developer docs.
  const publicOrigin = runningLocally ? "https://talentra.sg" : apiOrigin;

  const adminHeaders = { "x-talentra-portal": "admin" };
  const adminJsonHeaders = {
    "Content-Type": "application/json",
    "x-verity-csrf": "1",
    "x-talentra-portal": "admin",
  };

  const showNotice = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice((cur) => (cur === text ? null : cur)), 3500);
  };

  const loadKeys = async () => {
    try {
      const res = await fetch(`/api/t/${tenant.slug}/api-keys`, {
        credentials: "include",
        headers: adminHeaders,
      });
      if (res.ok) {
        const data = await res.json();
        setKeys(Array.isArray(data.keys) ? data.keys : []);
        setActionError(null);
      } else {
        setActionError(`We couldn't load your website connections right now (HTTP ${res.status}).`);
      }
    } catch {
      setActionError("We couldn't load your website connections. Please check your internet connection.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadKeys();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant.slug]);

  const activeKeys = useMemo(() => keys.filter((k) => k.isActive), [keys]);
  const primaryKey = activeKeys[0] ?? null;
  const openJobs = useMemo(() => jobs.filter((j) => String(j.status).toUpperCase() === "OPEN"), [jobs]);
  const liveJobsCount = openJobs.length;

  const lastActivityIso = useMemo(() => {
    const timestamps = activeKeys.map((k) => k.lastUsedAt).filter((v): v is string => Boolean(v));
    if (timestamps.length === 0) return null;
    return timestamps.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] ?? null;
  }, [activeKeys]);

  const handleCreateKey = async () => {
    setCreating(true);
    setActionError(null);
    try {
      const allowedOrigins = originsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/t/${tenant.slug}/api-keys`, {
        method: "POST",
        headers: adminJsonHeaders,
        credentials: "include",
        body: JSON.stringify({
          name: newKeyName.trim() || "Company Website",
          allowedOrigins,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const issued = typeof data.apiKey === "string" ? data.apiKey : null;
        setRawKeyOnce(issued);
        if (issued) setTestKeyInput(issued);
        setOriginsText("");
        setNewKeyName("Company Website");
        setShowAddForm(false);
        showNotice("Website connection created! Copy your connection key below.");
        await loadKeys();
      } else {
        const err = await res.json().catch(() => null);
        setActionError(err?.error?.message || err?.message || `Could not create website connection (HTTP ${res.status}).`);
      }
    } catch {
      setActionError("Could not create website connection. Please check your connection.");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (key: ApiKeyRecord) => {
    const confirmed = window.confirm(
      `Disconnect "${key.name}"? Your website will stop showing live jobs using this connection immediately.`,
    );
    if (!confirmed) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/t/${tenant.slug}/api-keys/${key.id}/revoke`, {
        method: "DELETE",
        headers: { "x-verity-csrf": "1", "x-talentra-portal": "admin" },
        credentials: "include",
      });
      if (res.ok) {
        showNotice(`"${key.name}" has been disconnected.`);
        await loadKeys();
      } else {
        setActionError(`Could not disconnect "${key.name}" (HTTP ${res.status}).`);
      }
    } catch {
      setActionError("Could not disconnect right now. Please try again.");
    }
  };

  const handleUpdateOrigins = async (key: ApiKeyRecord) => {
    const next = window.prompt(
      "Enter allowed website addresses separated by commas (leave blank to allow any website):",
      (key.allowedOrigins || []).join(", "),
    );
    if (next === null) return;
    const allowedOrigins = next
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    setActionError(null);
    try {
      const res = await fetch(`/api/t/${tenant.slug}/api-keys/${key.id}/origins`, {
        method: "PATCH",
        headers: adminJsonHeaders,
        credentials: "include",
        body: JSON.stringify({ allowedOrigins }),
      });
      if (res.ok) {
        showNotice(`Updated allowed websites for "${key.name}".`);
        await loadKeys();
      } else {
        setActionError(`Could not update allowed websites (HTTP ${res.status}).`);
      }
    } catch {
      setActionError("Could not update allowed websites. Please try again.");
    }
  };

  const handleTestConnection = async () => {
    const keyToUse = testKeyInput.trim() || rawKeyOnce || "";
    if (!keyToUse) {
      setTestResult({
        ok: false,
        message: "Paste your full connection key (starting with bh_live_) or create a new connection first.",
      });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch(`${apiOrigin}/api/public/v1/careers/jobs`, {
        headers: { "X-API-Key": keyToUse },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const count = Number(data.count ?? 0);
        setTestResult({
          ok: true,
          message:
            count === 0
              ? `Connection verified! Publish a job in the Jobs tab to show it on your website.`
              : `Connection verified! ${count} published job${count === 1 ? "" : "s"} ready for your website.`,
        });
      } else {
        setTestResult({ ok: false, message: data.message || `Connection failed (HTTP ${res.status}).` });
      }
    } catch {
      setTestResult({ ok: false, message: "We couldn't reach the careers endpoint. Please try again." });
    } finally {
      setTesting(false);
    }
  };

  const copyText = (id: string, value: string, label = "Copied") => {
    void navigator.clipboard.writeText(value);
    setCopiedId(id);
    showNotice(`${label} copied to clipboard.`);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
  };

  // Safe display key: never concatenate undefined + "..."
  const maskedPrefix = primaryKey?.keyPrefix ? `${primaryKey.keyPrefix}...` : null;
  const snippetKey = rawKeyOnce || maskedPrefix || "YOUR_CONNECTION_KEY";
  const hasUnrevealedKey = !rawKeyOnce && Boolean(maskedPrefix);

  const embedSnippet = `<div id="talentra-jobs"></div>\n<script src="${publicOrigin}/embed/careers.js" data-api-key="${snippetKey}" data-target="talentra-jobs" data-api-origin="${publicOrigin}" async></script>`;
  const curlSnippet = `curl -X GET "${publicOrigin}/api/public/v1/careers/jobs" \\\n  -H "X-API-Key: ${snippetKey}"`;
  const fetchSnippet = `const response = await fetch("${publicOrigin}/api/public/v1/careers/jobs", {\n  headers: { "X-API-Key": "${snippetKey}" }\n});\nconst { jobs } = await response.json();`;

  const isConnected = activeKeys.length > 0;
  const showSetupForm = !loading && (!isConnected || showAddForm);

  return (
    <div className="w-full space-y-5 px-2 sm:px-4 pb-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[26px] font-bold tracking-tight text-[#0B1F4D]">Website Careers Integration</h1>
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              isConnected
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${isConnected ? "bg-emerald-500" : "bg-slate-400"}`} />
            {loading ? "Checking status..." : isConnected ? "Connected" : "Not connected yet"}
          </span>
        </div>
      </div>

      {/* Feedback Banners */}
      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#00A8CE]/40 bg-[#E6F7FC] px-4 py-3 text-xs font-semibold text-[#0B4F6C]">
          <span className="inline-flex items-center gap-2">
            <Check size={14} />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="text-[#0B4F6C]/70 hover:text-[#0B4F6C] cursor-pointer" aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      {actionError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          <span className="inline-flex items-center gap-2">
            <Alert size={14} />
            {actionError}
          </span>
          <button type="button" onClick={() => setActionError(null)} className="text-rose-500 hover:text-rose-700 cursor-pointer" aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      {/* One-Time Key Reveal Banner */}
      {rawKeyOnce && (
        <Card className="p-5 border-2 border-[#00A8CE] bg-[#E6F7FC]/75 space-y-3 rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0B1F4D] text-white">
                <Lock size={14} />
              </span>
              <div>
                <p className="text-sm font-bold text-[#0B1F4D]">Save your connection key</p>
                <p className="text-xs text-[#0B4F6C]">
                  For security, this full key is shown once. Copy it now and paste it into the website code below.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRawKeyOnce(null)}
              className="text-xs font-semibold text-[#0B4F6C] hover:text-[#0B1F4D] cursor-pointer"
            >
              I&apos;ve saved it
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 min-w-[240px] rounded-xl border border-[#00A8CE]/40 bg-white px-4 py-2.5 text-xs font-mono font-bold text-[#0B1F4D] break-all">
              {rawKeyOnce}
            </code>
            <Button
              size="sm"
              icon={copiedId === "raw" ? <Check size={14} /> : <Copy size={14} />}
              onClick={() => copyText("raw", rawKeyOnce, "Connection key")}
              className="bg-[#0B1F4D] hover:bg-[#163475] text-white"
            >
              {copiedId === "raw" ? "Copied" : "Copy Key"}
            </Button>
          </div>
        </Card>
      )}

      {/* Status Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 rounded-2xl border-slate-200/90 bg-white flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-ink-muted">Published jobs synced</p>
            <p className="text-2xl font-bold text-[#0B1F4D] tabular-nums">{liveJobsCount}</p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#E6F7FC] text-[#007EA7] flex items-center justify-center shrink-0">
            <Briefcase size={20} />
          </div>
        </Card>

        <Card className="p-5 rounded-2xl border-slate-200/90 bg-white flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-ink-muted">Connected websites</p>
            <p className="text-2xl font-bold text-[#0B1F4D] tabular-nums">{activeKeys.length}</p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#E6F7FC] text-[#007EA7] flex items-center justify-center shrink-0">
            <Globe size={20} />
          </div>
        </Card>

        <Card className="p-5 rounded-2xl border-slate-200/90 bg-white flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-ink-muted">Last website activity</p>
            <p className="text-lg font-bold text-[#0B1F4D] leading-8">{formatRelativeTime(lastActivityIso)}</p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#E6F7FC] text-[#007EA7] flex items-center justify-center shrink-0">
            <Clock size={20} />
          </div>
        </Card>
      </div>

      {/* Main 2-Step Setup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Step 1: Connect Your Website */}
        <Card className="p-5 rounded-2xl border-slate-200/90 bg-white space-y-4 flex flex-col">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B1F4D] text-xs font-bold text-white">
                {isConnected ? <Check size={14} /> : "1"}
              </span>
              <h2 className="text-base font-bold text-[#0B1F4D]">Connect your company website</h2>
            </div>
            {isConnected && !showAddForm && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Plus size={14} />}
                onClick={() => setShowAddForm(true)}
                className="shrink-0"
              >
                Add website
              </Button>
            )}
          </div>

          {isConnected && primaryKey && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                  <Globe size={18} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#0B1F4D] truncate">{primaryKey.name}</span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      Active
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 truncate">
                    {formatDomainList(primaryKey.allowedOrigins)}
                    {activeKeys.length > 1 ? ` · +${activeKeys.length - 1} more` : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAdvancedOpen(true)}
                className="text-xs font-semibold text-[#007EA7] hover:text-[#0B4F6C] hover:underline cursor-pointer shrink-0"
              >
                Manage
              </button>
            </div>
          )}

          {showSetupForm && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#0B1F4D] block mb-1.5">Connection name</label>
                  <input
                    type="text"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="e.g. Company Website"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink focus:border-[#007EA7] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#0B1F4D] block mb-1.5">
                    Website address <span className="font-normal text-ink-muted">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={originsText}
                    onChange={(e) => setOriginsText(e.target.value)}
                    placeholder="https://yourcompany.com"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink focus:border-[#007EA7] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  icon={<Plus size={15} />}
                  loading={creating}
                  onClick={() => void handleCreateKey()}
                >
                  Connect Website
                </Button>
                {isConnected && (
                  <Button variant="ghost" onClick={() => setShowAddForm(false)}>
                    Cancel
                  </Button>
                )}
              </div>
            </div>
          )}
        </Card>

        {/* Step 2: Add Jobs to Your Website */}
        <Card className="p-5 rounded-2xl border-slate-200/90 bg-white space-y-4 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B1F4D] text-xs font-bold text-white">
                2
              </span>
              <h2 className="text-base font-bold text-[#0B1F4D]">Add the jobs section to your website</h2>
            </div>
            <Button
              size="sm"
              variant="ghost"
              icon={copiedId === "embed" ? <Check size={14} /> : <Copy size={14} />}
              onClick={() => copyText("embed", embedSnippet, "Website code")}
              className="shrink-0"
            >
              {copiedId === "embed" ? "Copied" : "Copy Website Code"}
            </Button>
          </div>

          {hasUnrevealedKey && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              Replace <code className="font-mono font-semibold">{maskedPrefix}</code> with your full saved key.
            </div>
          )}

          <pre className="flex-1 rounded-xl bg-[#0B1F4D] text-cyan-100 p-4 text-[12px] leading-relaxed font-mono whitespace-pre-wrap break-all">
            {embedSnippet}
          </pre>
        </Card>
      </div>

      {/* Collapsible Advanced Settings (For Developers) */}
      <Card className="rounded-2xl border-slate-200/90 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition cursor-pointer"
          aria-expanded={advancedOpen}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-9 w-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Settings size={17} />
            </span>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-sm font-bold text-[#0B1F4D]">Advanced Settings</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                For developers
              </span>
            </div>
          </div>
          <span
            className={`text-slate-400 transition-transform duration-200 shrink-0 ${advancedOpen ? "rotate-90" : ""}`}
          >
            <ChevronRight size={18} />
          </span>
        </button>

        {advancedOpen && (
          <div className="border-t border-slate-200 p-6 space-y-6 bg-slate-50/40">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* API Keys & Origin Security */}
              <div className="lg:col-span-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0B1F4D]">API Keys</h3>
                    <p className="text-xs text-ink-muted">Only SHA-256 hashes are stored in PostgreSQL.</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Plus size={13} />}
                    onClick={() => {
                      setShowAddForm(true);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    New Key
                  </Button>
                </div>

                {loading ? (
                  <p className="text-xs text-ink-muted">Loading API keys...</p>
                ) : keys.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-white p-5 text-center text-xs text-ink-muted">
                    No API keys generated yet. Click <strong>New Key</strong> or use Step 1 above.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {keys.map((k) => (
                      <div
                        key={k.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#0B1F4D]">{k.name}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                k.isActive ? "bg-[#E6F7FC] text-[#0B4F6C]" : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {k.isActive ? "Active" : "Revoked"}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-ink-muted">
                            {k.keyPrefix}•••••••• · Scopes: {k.scopes.join(", ")}
                          </div>
                          <div className="text-[11px] text-ink-muted">
                            CORS: {k.allowedOrigins.length ? k.allowedOrigins.join(", ") : "Any origin (*)"} ·{" "}
                            {k.lastUsedAt ? `Last used ${formatRelativeTime(k.lastUsedAt)}` : "Never used"}
                          </div>
                        </div>
                        {k.isActive && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleUpdateOrigins(k)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F4D] hover:border-[#007EA7] hover:text-[#007EA7] cursor-pointer"
                            >
                              Origins
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRevoke(k)}
                              className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Revoke key"
                              aria-label={`Revoke ${k.name}`}
                            >
                              <Trash size={13} />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Developer Connection Tester */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F4D]">
                    <Shield size={14} className="text-[#007EA7]" />
                    Test API Connection
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={testKeyInput}
                      onChange={(e) => setTestKeyInput(e.target.value)}
                      placeholder="Paste full key (bh_live_...)"
                      className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono focus:border-[#007EA7] focus:bg-white focus:outline-none"
                    />
                    <Button size="sm" loading={testing} onClick={() => void handleTestConnection()}>
                      Test API
                    </Button>
                  </div>
                  {testResult && (
                    <div
                      className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                        testResult.ok ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"
                      }`}
                    >
                      {testResult.message}
                    </div>
                  )}
                </div>
              </div>

              {/* REST API Documentation */}
              <div className="lg:col-span-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0B1F4D]">REST API Documentation</h3>
                    <p className="text-xs text-ink-muted">Rate limit: 120 requests/min · Header: <code className="font-mono">X-API-Key</code></p>
                  </div>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
                    {(["curl", "fetch", "endpoints"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setDocTab(t)}
                        className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                          docTab === t ? "bg-[#0B1F4D] text-white" : "text-slate-600 hover:text-[#0B1F4D]"
                        }`}
                      >
                        {t === "curl" ? "cURL" : t === "fetch" ? "JavaScript" : "Endpoints"}
                      </button>
                    ))}
                  </div>
                </div>

                {docTab === "curl" && (
                  <div className="space-y-2">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => copyText("curl", curlSnippet, "cURL example")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#007EA7] hover:underline cursor-pointer"
                      >
                        {copiedId === "curl" ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === "curl" ? "Copied" : "Copy cURL"}
                      </button>
                    </div>
                    <pre className="rounded-xl bg-[#0B1F4D] text-cyan-100 p-4 text-[11.5px] font-mono overflow-x-auto leading-relaxed">
                      {curlSnippet}
                    </pre>
                  </div>
                )}

                {docTab === "fetch" && (
                  <div className="space-y-2">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => copyText("fetch", fetchSnippet, "JavaScript example")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#007EA7] hover:underline cursor-pointer"
                      >
                        {copiedId === "fetch" ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === "fetch" ? "Copied" : "Copy JS"}
                      </button>
                    </div>
                    <pre className="rounded-xl bg-[#0B1F4D] text-cyan-100 p-4 text-[11.5px] font-mono overflow-x-auto leading-relaxed">
                      {fetchSnippet}
                    </pre>
                  </div>
                )}

                {docTab === "endpoints" && (
                  <div className="space-y-2.5">
                    {[
                      {
                        method: "GET",
                        path: "/api/public/v1/careers/jobs",
                        note: "List externally published open jobs. Supports ?department=, ?location=, ?search=.",
                        scope: "careers:read",
                      },
                      {
                        method: "GET",
                        path: "/api/public/v1/careers/jobs/:jobId",
                        note: "Get full details and screening questions for a single job.",
                        scope: "careers:read",
                      },
                      {
                        method: "POST",
                        path: "/api/public/v1/careers/jobs/:jobId/apply",
                        note: "Submit a candidate application (JSON or multipart with resume file).",
                        scope: "careers:apply",
                      },
                    ].map((ep) => (
                      <div key={ep.path} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              ep.method === "GET" ? "bg-[#E6F7FC] text-[#0B4F6C]" : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {ep.method}
                          </span>
                          <code className="text-[11.5px] font-mono font-semibold text-[#0B1F4D] break-all">
                            {publicOrigin}
                            {ep.path}
                          </code>
                        </div>
                        <p className="text-xs text-ink-muted">
                          {ep.note} <span className="font-mono text-[10px] text-slate-500">({ep.scope})</span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-[11px] text-ink-muted">
                  Tip: Call the REST API from your server backend so your API key stays private, or restrict allowed origins when using the browser embed snippet.
                </p>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
