import { useEffect, useState } from "react";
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
