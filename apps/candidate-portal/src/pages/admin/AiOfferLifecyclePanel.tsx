import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Check, Eye, File, Mail, Sparkle, Upload } from "@/components/ui/icons";

interface OfferTemplateDto {
  id: string;
  name: string;
  fileName: string;
  isActive: boolean;
  createdAt: string;
  parsedStructure?: {
    placeholders?: string[];
    sections?: string[];
    layoutSummary?: string;
  };
}

interface CtcBreakdownDto {
  annualCtc: number;
  grossAnnual: number;
  grossMonthly: number;
  basicAnnual: number;
  hraAnnual: number;
  specialAllowanceAnnual: number;
  employerPfAnnual: number;
  employeePfAnnual: number;
  professionalTaxAnnual: number;
  estimatedTaxAnnual: number;
  totalDeductionsAnnual: number;
  netAnnual: number;
  netMonthly: number;
}

interface OfferDto {
  id: string;
  applicationId: string;
  status: string;
  approvalStatus: string;
  annualCtc?: number | null;
  ctcBreakdown?: CtcBreakdownDto | null;
  generatedText?: string | null;
  sentAt?: string | null;
  application: {
    id: string;
    reference: string;
    stage: string;
    user: { email: string; displayName?: string | null };
    job: { title: string; department?: string | null; location: string };
  };
}

interface LifecycleAppDto {
  id: string;
  reference: string;
  stage: string;
  user: { email: string; displayName?: string | null };
  job: { title: string; department?: string | null; location: string };
  offer?: { id: string; status: string; approvalStatus?: string } | null;
}

export function AiOfferLifecyclePanel({
  tenant,
  onNavigateToDocuments,
}: {
  tenant: { slug: string; name: string };
  onNavigateToDocuments?: () => void;
}) {
  const [templates, setTemplates] = useState<OfferTemplateDto[]>([]);
  const [offers, setOffers] = useState<OfferDto[]>([]);
  const [apps, setApps] = useState<LifecycleAppDto[]>([]);
  const [selectedAppId, setSelectedAppId] = useState("");
  const [annualCtc, setAnnualCtc] = useState("1500000");
  const [joiningDate, setJoiningDate] = useState(() => {
    const d = new Date(Date.now() + 21 * 86400_000);
    return d.toISOString().slice(0, 10);
  });
  const [uploadingTpl, setUploadingTpl] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [previewOffer, setPreviewOffer] = useState<OfferDto | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadState = async () => {
    try {
      const res = await fetch(`/api/t/${tenant.slug}/lifecycle/state`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setTemplates(Array.isArray(data.offerTemplates) ? data.offerTemplates : []);
        setOffers(Array.isArray(data.offers) ? data.offers : []);
        const eligibleApps: LifecycleAppDto[] = Array.isArray(data.applications) ? data.applications : [];
        setApps(eligibleApps);
        if (!selectedAppId && eligibleApps.length > 0) {
          const preferred =
            eligibleApps.find((a) => ["INTERVIEW", "OFFER", "SHORTLISTED"].includes(a.stage)) || eligibleApps[0];
          if (preferred) setSelectedAppId(preferred.id);
        }
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    void loadState();
  }, [tenant.slug]);

  const handleUploadTemplate = async (file: File) => {
    setUploadingTpl(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("name", file.name.replace(/\.[^.]+$/, ""));
      const res = await fetch(`/api/t/${tenant.slug}/lifecycle/offer-template`, {
        method: "POST",
        headers: { "x-verity-csrf": "1" },
        credentials: "include",
        body: form,
      });
      if (res.ok) {
        setNotice(`AI parsed "${file.name}" and saved it as the active Master Offer Letter Template.`);
        window.setTimeout(() => setNotice(null), 4000);
        void loadState();
      }
    } finally {
      setUploadingTpl(false);
    }
  };

  const handleGenerateOffer = async () => {
    if (!selectedAppId || !annualCtc) return;
    setGenerating(true);
    try {
      const res = await fetch(`/api/t/${tenant.slug}/lifecycle/offers/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        credentials: "include",
        body: JSON.stringify({
          applicationId: selectedAppId,
          annualCtc: Number(annualCtc),
          joiningDate,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setNotice("AI calculated CTC breakdown and generated Offer Letter (Pending HR Approval).");
        window.setTimeout(() => setNotice(null), 4000);
        await loadState();
        if (data.offer) {
          const matchedApp = apps.find((a) => a.id === selectedAppId);
          if (matchedApp) {
            setPreviewOffer({ ...data.offer, application: matchedApp });
          }
        }
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleApproveSend = async (offerId: string) => {
    setApprovingId(offerId);
    try {
      const res = await fetch(`/api/t/${tenant.slug}/lifecycle/offers/${offerId}/approve-send`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        credentials: "include",
      });
      if (res.ok) {
        setNotice("Offer Letter approved and emailed to candidate with secure portal link!");
        window.setTimeout(() => setNotice(null), 4000);
        setPreviewOffer(null);
        void loadState();
      }
    } finally {
      setApprovingId(null);
    }
  };

  const activeTemplate = templates.find((t) => t.isActive) || templates[0];

  return (
    <Card className="p-5 space-y-5 border-[#00A8CE]/30 bg-gradient-to-br from-[#F4F8FC] via-white to-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1F4D] text-white">
            <Sparkle size={18} />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">AI Offer Letter Engine & Approval Gate</h2>
            <p className="text-xs text-ink-muted">
              Upload master template (.pdf / .docx / .txt) → AI parses placeholders → Enter CTC → AI generates offer → Approve & Email.
            </p>
          </div>
        </div>
        {onNavigateToDocuments && (
          <Button variant="ghost" size="sm" onClick={onNavigateToDocuments}>
            Document Checklist →
          </Button>
        )}
      </div>

      {notice && (
        <div className="rounded-xl border border-[#00A8CE]/40 bg-[#E6F7FC] px-4 py-2.5 text-xs font-semibold text-[#0B4F6C]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Step 1: Master Offer Template Upload & AI Parser */}
        <div className="lg:col-span-5 rounded-xl border border-line bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">1. Master Offer Template (AI Parsed)</span>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.doc,.docx,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadTemplate(f);
                e.target.value = "";
              }}
            />
            <Button size="sm" variant="ghost" icon={<Upload size={13} />} loading={uploadingTpl} onClick={() => fileRef.current?.click()}>
              Upload Template
            </Button>
          </div>

          {activeTemplate ? (
            <div className="rounded-lg border border-[#00A8CE]/30 bg-[#E6F7FC]/50 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#0B1F4D] flex items-center gap-1.5">
                  <File size={13} />
                  {activeTemplate.fileName}
                </span>
                <span className="rounded-full bg-[#0B1F4D] text-white px-2 py-0.5 text-[10px] font-bold">Active</span>
              </div>
              <p className="text-[11px] text-[#0B4F6C]">
                {activeTemplate.parsedStructure?.layoutSummary || "AI-parsed offer letter template ready."}
              </p>
              <div className="flex flex-wrap gap-1">
                {(activeTemplate.parsedStructure?.placeholders || []).slice(0, 8).map((ph) => (
                  <span key={ph} className="rounded bg-white border border-line px-1.5 py-0.5 text-[10px] font-mono text-ink-2">
                    {ph}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-line-2 p-3 text-xs text-ink-muted">
              No custom template uploaded yet. AI will use the built-in Talentra AI Master Offer Template until you upload a `.pdf` or `.docx`.
            </div>
          )}
        </div>

        {/* Step 2: Selected Candidate + CTC Input -> AI Generation */}
        <div className="lg:col-span-7 rounded-xl border border-line bg-white p-4 space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted block">
            2. Select Candidate & Enter CTC (AI Auto-Calculates Gross, Net & Generates Offer)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-ink-muted block mb-1">Selected Candidate</label>
              <select
                value={selectedAppId}
                onChange={(e) => setSelectedAppId(e.target.value)}
                className="w-full rounded-lg border border-line bg-white px-2.5 py-2 text-xs font-medium text-ink"
              >
                {apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.user.displayName || a.user.email} — {a.job.title} ({a.stage})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-ink-muted block mb-1">Annual CTC</label>
              <input
                type="number"
                min={1000}
                value={annualCtc}
                onChange={(e) => setAnnualCtc(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-xs font-bold text-[#0B1F4D]"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-ink-muted block mb-1">Target Joining Date</label>
              <input
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button size="sm" icon={<Sparkle size={14} />} loading={generating} onClick={() => void handleGenerateOffer()}>
              Generate AI Offer & CTC Breakdown
            </Button>
          </div>
        </div>
      </div>

      {/* Step 3: Pending Approval & Sent Offers Queue */}
      {offers.length > 0 && (
        <div className="space-y-2.5">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted block">
            3. Offer Approval Gate & Dispatch Queue
          </span>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {offers.map((offer) => {
              const isPendingApproval = offer.approvalStatus === "PENDING_APPROVAL" || offer.status === "DRAFT";
              return (
                <div key={offer.id} className="rounded-xl border border-line bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-bold text-xs text-ink truncate">
                      {offer.application.user.displayName || offer.application.user.email}
                    </div>
                    <div className="text-[11px] text-ink-muted truncate">
                      {offer.application.job.title} • CTC: {(offer.annualCtc || 0).toLocaleString("en-US")}
                      {offer.ctcBreakdown ? ` • Net: ${offer.ctcBreakdown.netMonthly.toLocaleString("en-US")}/mo` : ""}
                    </div>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        offer.status === "ACCEPTED"
                          ? "bg-[#E6F7FC] text-[#0B4F6C]"
                          : isPendingApproval
                          ? "bg-amber-100 text-amber-900"
                          : "bg-blue-50 text-blue-700"
                      }`}
                    >
                      {isPendingApproval ? "Offer Pending Approval" : offer.status === "SENT" ? "Offer Sent" : offer.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="ghost" icon={<Eye size={13} />} onClick={() => setPreviewOffer(offer)}>
                      Preview
                    </Button>
                    {isPendingApproval && (
                      <Button
                        size="sm"
                        icon={<Mail size={13} />}
                        loading={approvingId === offer.id}
                        onClick={() => void handleApproveSend(offer.id)}
                        className="bg-[#0B1F4D] hover:bg-[#163475] text-white"
                      >
                        Approve & Send
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Preview & Approval Modal */}
      {previewOffer && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h3 className="text-lg font-bold text-ink">
                  AI-Generated Offer Letter Preview — {previewOffer.application.user.displayName || previewOffer.application.user.email}
                </h3>
                <p className="text-xs text-ink-muted">{previewOffer.application.job.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOffer(null)}
                className="rounded-lg border border-line px-3 py-1 text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
              >
                Close
              </button>
            </div>

            {previewOffer.ctcBreakdown && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-lg bg-canvas p-2.5 border border-line">
                  <span className="text-[10px] text-ink-muted uppercase block">Annual CTC</span>
                  <strong className="text-ink">{previewOffer.ctcBreakdown.annualCtc.toLocaleString("en-US")}</strong>
                </div>
                <div className="rounded-lg bg-canvas p-2.5 border border-line">
                  <span className="text-[10px] text-ink-muted uppercase block">Gross Annual</span>
                  <strong className="text-ink">{previewOffer.ctcBreakdown.grossAnnual.toLocaleString("en-US")}</strong>
                </div>
                <div className="rounded-lg bg-canvas p-2.5 border border-line">
                  <span className="text-[10px] text-ink-muted uppercase block">PF + Tax Deductions</span>
                  <strong className="text-rose-700">-{previewOffer.ctcBreakdown.totalDeductionsAnnual.toLocaleString("en-US")}</strong>
                </div>
                <div className="rounded-lg bg-[#E6F7FC] p-2.5 border border-[#00A8CE]/40">
                  <span className="text-[10px] text-[#0B4F6C] uppercase block">Net Take-Home / Mo</span>
                  <strong className="text-[#0B1F4D]">{previewOffer.ctcBreakdown.netMonthly.toLocaleString("en-US")}/mo</strong>
                </div>
              </div>
            )}

            <pre className="whitespace-pre-wrap rounded-xl border border-line bg-canvas/50 p-4 text-xs font-mono text-ink leading-relaxed max-h-80 overflow-y-auto">
              {previewOffer.generatedText || "No generated offer text."}
            </pre>

            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <Button variant="ghost" onClick={() => setPreviewOffer(null)}>
                Close
              </Button>
              {(previewOffer.approvalStatus === "PENDING_APPROVAL" || previewOffer.status === "DRAFT") && (
                <Button
                  icon={<Check size={14} />}
                  loading={approvingId === previewOffer.id}
                  onClick={() => void handleApproveSend(previewOffer.id)}
                  className="bg-[#0B1F4D] hover:bg-[#163475] text-white"
                >
                  Approve & Send Offer Letter
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
