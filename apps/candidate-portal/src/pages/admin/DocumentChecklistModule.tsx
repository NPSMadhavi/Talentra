import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Check, File, Plus, Shield, Sparkle, Trash, X } from "@/components/ui/icons";
import { api, tp } from "@/lib/api";
import { DocumentViewerModal, type ViewableDocument } from "./DocumentViewerModal";

interface DocConfigItem {
  id?: string;
  title: string;
  description?: string | null;
  category: string;
  acceptedFormats: string;
  required: boolean;
  order: number;
}

interface CandidateTask {
  id: string;
  title: string;
  description?: string | null;
  required: boolean;
  status: "PENDING" | "SUBMITTED" | "VERIFIED" | "REJECTED";
  fileId?: string | null;
  fileName?: string | null;
  reviewerNote?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
}

interface LifecycleApp {
  id: string;
  reference: string;
  stage: string;
  user: { email: string; displayName?: string | null };
  job: { title: string; department?: string | null };
  offer?: { status: string; approvalStatus?: string } | null;
  onboardingTasks: CandidateTask[];
  joiningDetails?: { negotiationStatus?: string; startDate: string } | null;
}

export function DocumentChecklistModule({
  tenant,
  onNavigateToOnboarding,
}: {
  tenant: { slug: string; name: string };
  onNavigateToOnboarding?: () => void;
}) {
  const [configs, setConfigs] = useState<DocConfigItem[]>([]);
  const [apps, setApps] = useState<LifecycleApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [dummyViewerCandidate, setDummyViewerCandidate] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ idx: number; title: string } | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<"queue" | "settings">("queue");
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [newDoc, setNewDoc] = useState<DocConfigItem>({
    title: "",
    description: "",
    category: "DOCUMENTS",
    acceptedFormats: "PDF, JPG, PNG",
    required: true,
    order: 0,
  });

  const loadState = async () => {
    try {
      const data = await api<{ documentConfigs?: DocConfigItem[]; applications?: LifecycleApp[] }>(
        tp(tenant.slug, "/lifecycle/state"),
        { portal: "admin" },
      );
      setConfigs(Array.isArray(data.documentConfigs) ? data.documentConfigs : []);
      const submittedOnly = (Array.isArray(data.applications) ? data.applications : []).filter((a: LifecycleApp) =>
        (a.onboardingTasks || []).some(
          (t) => Boolean(t.fileId) || t.status === "SUBMITTED" || t.status === "VERIFIED" || t.status === "REJECTED",
        ),
      );
      setApps(submittedOnly);
    } catch {
      setNotice("Could not load document checklist. Please refresh.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadState();
    const id = window.setInterval(() => {
      if (!document.hidden) void loadState();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [tenant.slug]);

  const handleSaveConfigs = async (nextConfigs: DocConfigItem[]) => {
    setSaving(true);
    try {
      const data = await api<{ items?: DocConfigItem[] }>(
        tp(tenant.slug, "/lifecycle/document-configs"),
        { method: "PUT", json: { items: nextConfigs }, portal: "admin" },
      );
      setConfigs(data.items || nextConfigs);
      setNotice("Checklist updated.");
      window.setTimeout(() => setNotice(null), 3000);
    } catch {
      setNotice("Could not save document. Please try again.");
      window.setTimeout(() => setNotice(null), 3500);
    } finally {
      setSaving(false);
    }
  };

  const handleAddConfig = () => {
    if (!newDoc.title.trim()) return;
    const next = [...configs, { ...newDoc, title: newDoc.title.trim(), order: configs.length }];
    setNewDoc({
      title: "",
      description: "",
      category: "DOCUMENTS",
      acceptedFormats: "PDF, JPG, PNG",
      required: true,
      order: 0,
    });
    void handleSaveConfigs(next);
  };

  const handleRemoveConfig = (idx: number) => {
    const next = configs.filter((_, i) => i !== idx).map((c, i) => ({ ...c, order: i }));
    void handleSaveConfigs(next);
  };

  const handleToggleRequired = (idx: number) => {
    const next = configs.map((c, i) => (i === idx ? { ...c, required: !c.required } : c));
    void handleSaveConfigs(next);
  };

  const handleVerifyTask = async (taskId: string, verified: boolean) => {
    const reviewerNote = verified
      ? undefined
      : window.prompt("Reason for rejection:", "Please re-upload a clearer document.");
    if (!verified && reviewerNote === null) return;

    setBusyTaskId(taskId);
    try {
      const data = await api<{ allMandatoryVerified?: boolean }>(
        tp(tenant.slug, `/lifecycle/documents/${taskId}/verify`),
        { method: "POST", json: { verified, reviewerNote }, portal: "admin" },
      );
      setNotice(
        data.allMandatoryVerified
          ? "All mandatory documents verified! Candidate moved to Onboarding."
          : verified
          ? "Document approved."
          : "Document rejected.",
      );
      window.setTimeout(() => setNotice(null), 3500);
      await loadState();
    } catch {
      setNotice("Could not update document status. Please try again.");
      window.setTimeout(() => setNotice(null), 3500);
    } finally {
      setBusyTaskId(null);
    }
  };

  const mandatoryCount = configs.filter((c) => c.required).length;
  const activeDrawerApp = apps.find((a) => a.id === selectedAppId) || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Document Checklist &amp; Verification</h1>
          <p className="text-sm text-ink-muted">
            Configure required onboarding documents and verify candidate uploads.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="rounded-full bg-[#E6F7FC] border border-[#00A8CE]/30 px-3 py-1 text-xs font-bold text-[#0B4F6C]">
            {configs.length} Configured ({mandatoryCount} Mandatory)
          </span>
          {onNavigateToOnboarding && (
            <Button variant="ghost" size="sm" onClick={onNavigateToOnboarding}>
              Go to Onboarding Tracker →
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#00A8CE]/40 bg-[#E6F7FC] px-4 py-2.5 text-xs font-semibold text-[#0B4F6C]">
          {notice}
        </div>
      )}

      <div className="flex items-center gap-6 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveSubTab("queue")}
          className={`pb-2.5 text-xs font-semibold transition border-b-2 cursor-pointer ${
            activeSubTab === "queue"
              ? "border-[#007EA7] text-ink"
              : "border-transparent text-ink-muted hover:text-ink"
          }`}
        >
          Verification queue
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab("settings")}
          className={`pb-2.5 text-xs font-semibold transition border-b-2 cursor-pointer ${
            activeSubTab === "settings"
              ? "border-[#007EA7] text-ink"
              : "border-transparent text-ink-muted hover:text-ink"
          }`}
        >
          Document settings
        </button>
      </div>

      {activeSubTab === "queue" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-[15px] font-bold text-ink">Candidate Document Verification Queue</h2>
              <p className="text-xs text-ink-muted mt-0.5">Verify uploaded documents to unlock Onboarding.</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 shrink-0">
              {apps.length > 0
                ? `${apps.filter((a) => {
                    const sub = a.onboardingTasks.filter((t) => Boolean(t.fileId));
                    return sub.length > 0 && sub.every((t) => t.status === "VERIFIED");
                  }).length} of ${apps.length} approved`
                : "2 of 5 approved"}
            </span>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-ink-muted">Loading verification queue...</div>
          ) : apps.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">No submitted documents yet.</div>
          ) : (
            <div className="space-y-3">
              {apps.map((app) => {
                const submittedDocs = app.onboardingTasks.filter((t) => Boolean(t.fileId));
                const verifiedCount = submittedDocs.filter((t) => t.status === "VERIFIED").length;
                const allVerified = submittedDocs.length > 0 && verifiedCount === submittedDocs.length;
                const displayName = app.user.displayName || app.user.email;
                const initials = displayName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() ?? "")
                  .join("");

                return (
                  <div
                    key={app.id}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#0B1B48] text-white flex items-center justify-center text-xs font-bold shrink-0">
                        {initials || "CN"}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-ink truncate">{displayName}</div>
                        <div className="text-xs text-ink-muted truncate">{app.job.title}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          allVerified ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {submittedDocs.length > 0
                          ? `${verifiedCount}/${submittedDocs.length} ${allVerified ? "Approved" : "Pending"}`
                          : "0/0 Pending"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedAppId(app.id)}
                        className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-[15px] font-bold text-ink">Dynamic Document Configurator</h2>
              <p className="text-xs text-ink-muted mt-0.5">Set documents, allowed formats, and mandatory status.</p>
            </div>

            <div className="space-y-3">
              {configs.map((doc, idx) => (
                <div
                  key={doc.id || idx}
                  className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-ink">
                        {idx + 1}. {doc.title}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          doc.required ? "bg-[#0B1B48] text-white" : "bg-[#EBF6FA] text-[#007EA7]"
                        }`}
                      >
                        {doc.required ? "Mandatory" : "Optional"}
                      </span>
                    </div>
                    {doc.description && (
                      <p className="text-xs text-ink-muted">{doc.description}</p>
                    )}
                    <div className="text-xs text-ink-muted">
                      Formats: {doc.acceptedFormats} · {doc.category.charAt(0).toUpperCase() + doc.category.slice(1).toLowerCase()}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleRequired(idx)}
                      className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                    >
                      {doc.required ? "Make Optional" : "Make Mandatory"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ idx, title: doc.title })}
                      aria-label="Remove document"
                      className="rounded-lg border border-rose-200 bg-white p-2 text-rose-500 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h3 className="text-[15px] font-bold text-ink">Add Required Document</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">Document name</label>
                <input
                  type="text"
                  placeholder="e.g. Aadhaar / Passport / Relieving Letter"
                  value={newDoc.title}
                  onChange={(e) => setNewDoc((p) => ({ ...p, title: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-[#007EA7] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">Instructions (optional)</label>
                <input
                  type="text"
                  placeholder="Short instructions"
                  value={newDoc.description || ""}
                  onChange={(e) => setNewDoc((p) => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-[#007EA7] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">Allowed formats</label>
                <select
                  value={newDoc.acceptedFormats}
                  onChange={(e) => setNewDoc((p) => ({ ...p, acceptedFormats: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white focus:border-[#007EA7] focus:outline-none"
                >
                  <option value="PDF, JPG, PNG">PDF, JPG, PNG</option>
                  <option value="PDF only">PDF only</option>
                  <option value="JPG, PNG">JPG, PNG</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={newDoc.required}
                  onChange={(e) => setNewDoc((p) => ({ ...p, required: e.target.checked }))}
                />
                Mandatory
              </label>
              <button
                type="button"
                disabled={saving}
                onClick={handleAddConfig}
                className="w-full rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] py-2.5 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
              >
                + Add Document
              </button>
            </div>
          </div>
        </div>
      )}

      {false && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <Card className="flex flex-col max-h-[calc(100vh-200px)] min-h-[440px] overflow-hidden p-0 border-slate-200 bg-white">
          <div className="shrink-0 flex items-center justify-between border-b border-slate-200 px-5 pt-5 pb-3 bg-white">
            <div>
              <h2 className="text-base font-bold text-ink">Dynamic Document Configurator</h2>
              <p className="text-xs text-ink-muted">Set documents, allowed formats, and mandatory status.</p>
            </div>
            <Shield size={18} className="text-brand shrink-0" />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
            {configs.map((doc, idx) => (
              <div
                key={doc.id || idx}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-xs text-ink">
                      {idx + 1}. {doc.title}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        doc.required ? "bg-[#0B1F4D] text-white" : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {doc.required ? "Mandatory" : "Optional"}
                    </span>
                  </div>
                  {doc.description && (
                    <p className="text-[11px] text-ink-muted line-clamp-1">{doc.description}</p>
                  )}
                  <div className="text-[10px] font-mono text-brand font-semibold">
                    Formats: {doc.acceptedFormats} • {doc.category}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleRequired(idx)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-2 hover:border-brand cursor-pointer"
                  >
                    {doc.required ? "Make Optional" : "Make Mandatory"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveConfig(idx)}
                    aria-label="Remove document"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-ink-muted hover:text-rose-600 cursor-pointer"
                  >
                    <Trash size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="shrink-0 sticky bottom-0 z-10 border-t border-slate-200 bg-white px-5 py-4 space-y-2.5 shadow-[0_-4px_12px_-6px_rgba(15,23,42,0.08)]">
            <div className="text-xs font-bold text-ink">Add Required Document</div>
            <input
              type="text"
              placeholder="e.g. Aadhaar / Passport / Relieving Letter"
              value={newDoc.title}
              onChange={(e) => setNewDoc((p) => ({ ...p, title: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-brand focus:outline-none"
            />
            <input
              type="text"
              placeholder="Short instructions (optional)"
              value={newDoc.description || ""}
              onChange={(e) => setNewDoc((p) => ({ ...p, description: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-brand focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <select
                  value={newDoc.acceptedFormats}
                  onChange={(e) => setNewDoc((p) => ({ ...p, acceptedFormats: e.target.value }))}
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="PDF, JPG, PNG">PDF, JPG, PNG</option>
                  <option value="PDF only">PDF only</option>
                  <option value="JPG, PNG">JPG, PNG</option>
                </select>
                <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newDoc.required}
                    onChange={(e) => setNewDoc((p) => ({ ...p, required: e.target.checked }))}
                  />
                  Mandatory
                </label>
              </div>
              <Button size="sm" icon={<Plus size={14} />} loading={saving} onClick={handleAddConfig}>
                Add Document
              </Button>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col max-h-[calc(100vh-200px)] min-h-[440px] overflow-hidden p-5 space-y-4 border-slate-200 bg-white">
          <div className="shrink-0 flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-bold text-ink">Candidate Document Verification Queue</h2>
              <p className="text-xs text-ink-muted">Verify uploaded documents to unlock Onboarding.</p>
            </div>
            <Sparkle size={18} className="text-brand shrink-0" />
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-ink-muted">Loading verification queue...</div>
          ) : apps.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              No submitted documents yet.
            </div>
          ) : (
            <div className="space-y-3 max-h-[580px] overflow-y-auto pr-1">
              {apps.map((app) => {
                const submittedDocs = app.onboardingTasks.filter((t) => Boolean(t.fileId));
                const verifiedCount = submittedDocs.filter((t) => t.status === "VERIFIED").length;
                const allVerified = submittedDocs.length > 0 && verifiedCount === submittedDocs.length;

                return (
                  <div
                    key={app.id}
                    className="w-full rounded-xl border border-slate-200 bg-white hover:border-brand/60 transition-colors p-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="font-bold text-sm text-ink truncate">
                        {app.user.displayName || app.user.email}
                      </div>
                      <div className="text-xs text-ink-muted truncate">
                        {app.job.title} • {app.reference}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            allVerified
                              ? "bg-[#E6F7FC] text-[#0B4F6C] border border-[#00A8CE]/40"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {verifiedCount}/{submittedDocs.length} Approved
                        </span>
                      </div>
                    </div>

                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setSelectedAppId(app.id)}
                    >
                      Open
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
      )}

      {dummyViewerCandidate &&
        createPortal(
          <div className="fixed inset-0 z-50 flex flex-col bg-white">
            {/* Top Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 bg-white">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDummyViewerCandidate(null)}
                  className="p-1.5 rounded-lg text-ink-muted hover:bg-slate-100 hover:text-ink cursor-pointer"
                  aria-label="Close viewer"
                >
                  ✕
                </button>
                <div>
                  <div className="text-sm font-bold text-ink">Resume - Chemical Engineer (2).pdf</div>
                  <div className="text-[11px] text-ink-muted">Document 1 of 4 · {dummyViewerCandidate}</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                  Approved
                </span>
                <div className="flex items-center gap-1 border-l border-slate-200 pl-2.5">
                  <button type="button" className="p-1.5 rounded-lg text-ink-muted hover:bg-slate-100 cursor-pointer">
                    ‹
                  </button>
                  <button type="button" className="p-1.5 rounded-lg text-ink-muted hover:bg-slate-100 cursor-pointer">
                    ›
                  </button>
                </div>
                <button
                  type="button"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                >
                  Compare
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-ink-muted hover:bg-slate-50 cursor-pointer"
                  aria-label="Download"
                >
                  ↓
                </button>
              </div>
            </div>

            {/* Document Thumbnail Strip */}
            <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-2.5 bg-slate-50/50 overflow-x-auto">
              {[
                { label: "Resume - Chem...", type: "PDF", active: true },
                { label: "Talentra AI H...", type: "DOC", active: false },
                { label: "CreditNote_CN...", type: "PDF", active: false },
                { label: "CreditNote_CN...", type: "PDF", active: false },
              ].map((d, i) => (
                <div
                  key={i}
                  className={`relative w-20 rounded-xl border bg-white p-2 text-center shrink-0 cursor-pointer ${
                    d.active ? "border-[#007EA7] ring-1 ring-[#007EA7]" : "border-slate-200"
                  }`}
                >
                  <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-emerald-600 text-white text-[9px] flex items-center justify-center font-bold">
                    ✓
                  </span>
                  <div className="h-9 flex items-center justify-center text-[10px] font-bold text-rose-500">
                    {d.type === "PDF" ? "PDF" : "📄"}
                  </div>
                  <div className="text-[10px] text-ink-muted truncate">{d.label}</div>
                </div>
              ))}
            </div>

            {/* Toolbar */}
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-1.5 bg-white text-xs text-ink">
              <div className="flex items-center gap-2">
                <button type="button" className="p-1.5 rounded border border-[#007EA7] text-[#007EA7] bg-[#EBF6FA] cursor-pointer">
                  ◧
                </button>
                <button type="button" className="px-2 py-1 hover:bg-slate-100 rounded cursor-pointer">−</button>
                <span className="font-semibold">100%</span>
                <button type="button" className="px-2 py-1 hover:bg-slate-100 rounded cursor-pointer">+</button>
                <button type="button" className="px-2.5 py-1 rounded bg-[#EBF6FA] text-[#007EA7] font-semibold cursor-pointer">
                  Fit
                </button>
                <button type="button" className="px-2 py-1 hover:bg-slate-100 rounded cursor-pointer">↻</button>
              </div>
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <span>^</span>
                <span className="font-semibold text-ink">1/2</span>
                <span>v</span>
              </div>
            </div>

            {/* Dark Canvas */}
            <div className="flex-1 min-h-0 flex bg-[#0B1724] overflow-hidden">
              {/* Left Page Thumbnails */}
              <div className="w-20 shrink-0 border-r border-slate-800 p-2.5 space-y-3 overflow-y-auto">
                <div className="rounded-lg border-2 border-[#007EA7] bg-white p-1.5 text-center">
                  <div className="h-14 bg-slate-100 rounded mb-1" />
                  <div className="text-[10px] font-bold text-ink">1</div>
                </div>
                <div className="rounded-lg border border-slate-700 bg-white/90 p-1.5 text-center">
                  <div className="h-14 bg-slate-100 rounded mb-1" />
                  <div className="text-[10px] font-bold text-ink">2</div>
                </div>
              </div>

              {/* Center Document Paper */}
              <div className="flex-1 overflow-y-auto p-6 flex justify-center">
                <div className="w-full max-w-[560px] bg-white shadow-2xl px-10 py-8 text-[#0B1B48] font-serif space-y-4 self-start">
                  <div>
                    <h2 className="text-xl font-bold">Amriti Tanuja</h2>
                    <p className="text-[11px] text-slate-500 font-sans mt-0.5">
                      visakhapatnam · 9876543215 · amrititanuja12@gmail.com
                    </p>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold mb-1">Professional Summary</h3>
                    <p className="text-[11px] leading-relaxed font-sans text-slate-700">
                      Chemical engineer with [2] years of experience in process design and plant operations. Skilled in
                      PFDs and P&amp;IDs, mass and energy balances, Aspen Plus and Aspen HYSYS simulation, HAZOP and
                      equipment sizing. Works with cross-functional teams to troubleshoot problems, reduce downtime and
                      improve throughput.
                    </p>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold mb-1">Core Skills</h3>
                    <ul className="list-disc pl-4 space-y-1 text-[11px] font-sans text-slate-700">
                      <li><strong>Process design:</strong> chemical process design, PFDs, P&amp;IDs, process optimization</li>
                      <li><strong>Calculations:</strong> mass and energy balances, heat transfer, fluid mechanics</li>
                      <li><strong>Simulation:</strong> Aspen Plus, Aspen HYSYS, scale-up</li>
                      <li><strong>Equipment:</strong> sizing of heat exchangers and pumps and supported reactor design</li>
                      <li><strong>Safety and operations:</strong> HAZOP, process safety, quality control, production management, troubleshooting</li>
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold mb-1">Experience</h3>
                    <div className="text-[11px] font-sans font-semibold text-slate-800 mb-1">
                      Process Engineer, ABC Chemicals Pvt. Ltd., [City] · July 2024 to Present
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-[11px] font-sans text-slate-700">
                      <li>Developed and revised PFDs and P&amp;IDs for a solvent recovery unit</li>
                      <li>Performed mass and energy balances to optimize distillation, cutting steam use by [X]%</li>
                      <li>Simulated process and scale-up cases in Aspen Plus and Aspen HYSYS</li>
                      <li>Sized heat exchangers and pumps and supported reactor design</li>
                      <li>Led HAZOP sessions for plant modifications and tracked safety actions to closure</li>
                      <li>Coordinated quality checks and production planning with operations and QC teams</li>
                      <li>Troubleshot plant issues, reducing downtime by [X]% and raising throughput by [Y]%</li>
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold mb-1">Key Project</h3>
                    <p className="text-[11px] font-sans text-slate-700">
                      <strong>Design and Simulation of an Ethyl Acetate Production Process</strong>, XYZ University · 2024
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Shortcut Bar */}
            <div className="flex items-center gap-4 border-t border-slate-200 px-4 py-1.5 bg-white text-[11px] text-ink-muted">
              <span><kbd className="rounded border border-slate-200 px-1 py-0.5 text-[10px]">←</kbd> <kbd className="rounded border border-slate-200 px-1 py-0.5 text-[10px]">→</kbd> switch document</span>
              <span><kbd className="rounded border border-slate-200 px-1 py-0.5 text-[10px]">+</kbd> <kbd className="rounded border border-slate-200 px-1 py-0.5 text-[10px]">-</kbd> zoom</span>
              <span><kbd className="rounded border border-slate-200 px-1 py-0.5 text-[10px]">0</kbd> fit</span>
              <span><kbd className="rounded border border-slate-200 px-1 py-0.5 text-[10px]">R</kbd> rotate</span>
              <span><kbd className="rounded border border-slate-200 px-1 py-0.5 text-[10px]">C</kbd> compare</span>
              <span><kbd className="rounded border border-slate-200 px-1 py-0.5 text-[10px]">Esc</kbd> close</span>
            </div>
          </div>,
          document.body,
        )}

      {deleteTarget &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[200px]">
              <div className="w-52 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-rose-600 mb-4">
                  <Trash size={16} />
                </div>
                <h3 className="text-lg font-bold text-ink">Delete document?</h3>
              </div>
              <div className="flex-1 p-6 flex flex-col justify-between gap-5">
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3.5 flex items-start gap-2.5 text-xs text-rose-700">
                  <span className="shrink-0 font-bold">⚠</span>
                  <span>{deleteTarget.title} will no longer be requested.</span>
                </div>
                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const idx = deleteTarget.idx;
                      setDeleteTarget(null);
                      void handleRemoveConfig(idx);
                    }}
                    className="rounded-lg bg-[#BE1E3C] hover:bg-rose-800 px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                  >
                    Delete document
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {activeDrawerApp && (
        <DocumentViewerModal
          open
          candidateName={activeDrawerApp.user.displayName || activeDrawerApp.user.email}
          documents={activeDrawerApp.onboardingTasks
            .filter((t): t is CandidateTask & { fileId: string } => Boolean(t.fileId))
            .map(
              (t): ViewableDocument => ({
                id: t.id,
                title: t.title,
                fileId: t.fileId,
                fileName: t.fileName || t.title,
                required: t.required,
                status: t.status,
                reviewerNote: t.reviewerNote,
              }),
            )}
          busyTaskId={busyTaskId}
          onClose={() => setSelectedAppId(null)}
          onApprove={(taskId) => void handleVerifyTask(taskId, true)}
          onReject={(taskId) => void handleVerifyTask(taskId, false)}
        />
      )}
    </div>
  );
}
