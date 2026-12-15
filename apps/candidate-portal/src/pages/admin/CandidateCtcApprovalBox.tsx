import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Check, Eye, Mail, Sparkle } from "@/components/ui/icons";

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

interface GeneratedOfferDto {
  id: string;
  applicationId: string;
  status: string;
  approvalStatus: string;
  annualCtc?: number | null;
  ctcBreakdown?: CtcBreakdownDto | null;
  generatedText?: string | null;
  sentAt?: string | null;
}

export function CandidateCtcApprovalBox({
  tenantSlug,
  applicationId,
  candidateName,
  ctcInput,
  joiningDateInput,
  locationInput,
  onOfferSent,
}: {
  tenantSlug: string;
  applicationId: string;
  candidateName: string;
  ctcInput: string;
  joiningDateInput: string;
  locationInput: string;
  onOfferSent?: () => void;
}) {
  const [offer, setOffer] = useState<GeneratedOfferDto | null>(null);
  const [generating, setGenerating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [showLetter, setShowLetter] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadExistingOffer = async () => {
    try {
      const res = await fetch(`/api/t/${tenantSlug}/lifecycle/state`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        const found = (Array.isArray(data.offers) ? data.offers : []).find(
          (o: GeneratedOfferDto) => o.applicationId === applicationId,
        );
        if (found) setOffer(found);
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    setOffer(null);
    setNotice(null);
    setErrorMsg(null);
    void loadExistingOffer();
  }, [tenantSlug, applicationId]);

  const handleGenerate = async () => {
    const numericCtc = Number(String(ctcInput || "").replace(/[^0-9]/g, ""));
    if (!numericCtc || numericCtc <= 0) {
      setErrorMsg("Please enter a valid numeric Annual CTC above.");
      return;
    }
    setErrorMsg(null);
    setGenerating(true);
    try {
      // Ensure uploaded localStorage template (from OfferModule) is synced to backend if any
      try {
        const savedTpl = localStorage.getItem("bh_offer_letter_template");
        if (savedTpl) {
          const parsedTpl = JSON.parse(savedTpl);
          if (parsedTpl?.content) {
            await fetch(`/api/t/${tenantSlug}/lifecycle/offer-template`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
              credentials: "include",
              body: JSON.stringify({
                name: parsedTpl.name || "Uploaded Offer Template",
                fileName: parsedTpl.name || "offer-template.txt",
                rawText: parsedTpl.content,
              }),
            });
          }
        }
      } catch {}

      const res = await fetch(`/api/t/${tenantSlug}/lifecycle/offers/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        credentials: "include",
        body: JSON.stringify({
          applicationId,
          annualCtc: numericCtc,
          joiningDate: joiningDateInput || undefined,
          location: locationInput || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.offer) {
        setOffer(data.offer);
        setNotice("AI calculated CTC breakdown & generated the Offer Letter. Review below and click Approve & Send.");
      } else {
        setErrorMsg(data.message || "Unable to generate AI offer letter.");
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleApproveAndSend = async () => {
    if (!offer) return;
    setApproving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/t/${tenantSlug}/lifecycle/offers/${offer.id}/approve-send`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.offer) {
        setOffer(data.offer);
        setNotice(`Approved & sent Offer Letter to ${candidateName} via email and Candidate Portal!`);
        onOfferSent?.();
      } else {
        setErrorMsg(data.message || "Unable to approve and send offer letter.");
      }
    } finally {
      setApproving(false);
    }
  };

  const isPendingApproval = offer && (offer.approvalStatus === "PENDING_APPROVAL" || offer.status === "DRAFT");
  const isSentOrAccepted = offer && (offer.status === "SENT" || offer.status === "ACCEPTED");

  return (
    <div className="mt-3 pt-3 border-t border-indigo-200/70 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-[#0B1F4D] flex items-center gap-1.5">
          <Sparkle size={14} className="text-[#008EC4]" />
          <span>AI Offer Letter &amp; HR Approval Gate</span>
        </div>
        <Button size="sm" icon={<Sparkle size={13} />} loading={generating} onClick={() => void handleGenerate()}>
          {offer ? "Recalculate CTC & Regenerate AI Offer" : "Generate AI Offer & CTC Breakdown"}
        </Button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-[#00A8CE]/40 bg-[#E6F7FC] px-3 py-2 text-xs font-semibold text-[#0B4F6C]">
          {notice}
        </div>
      )}

      {offer && (
        <div className="rounded-xl border border-line bg-white p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                offer.status === "ACCEPTED"
                  ? "bg-[#E6F7FC] text-[#0B4F6C]"
                  : isPendingApproval
                  ? "bg-amber-100 text-amber-900"
                  : "bg-blue-50 text-blue-700"
              }`}
            >
              {isPendingApproval
                ? "⏳ Pending HR Approval (Review CTC & Offer Before Sending)"
                : offer.status === "ACCEPTED"
                ? "✓ Offer Accepted by Candidate"
                : "✓ Approved & Sent to Candidate"}
            </span>

            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" icon={<Eye size={13} />} onClick={() => setShowLetter((v) => !v)}>
                {showLetter ? "Hide Offer Letter" : "Preview Offer Letter"}
              </Button>
              {isPendingApproval && (
                <Button
                  size="sm"
                  icon={<Mail size={13} />}
                  loading={approving}
                  onClick={() => void handleApproveAndSend()}
                  className="bg-[#0B1F4D] hover:bg-[#163475] text-white"
                >
                  Approve &amp; Send Offer Letter
                </Button>
              )}
              {isSentOrAccepted && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008EC4]">
                  <Check size={13} />
                  Dispatched
                </span>
              )}
            </div>
          </div>

          {offer.ctcBreakdown && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
              <div className="rounded-lg bg-canvas p-2.5 border border-line">
                <span className="text-[10px] text-ink-muted uppercase block">Annual CTC</span>
                <strong className="text-[#0B1F4D]">{offer.ctcBreakdown.annualCtc.toLocaleString("en-US")}</strong>
              </div>
              <div className="rounded-lg bg-canvas p-2.5 border border-line">
                <span className="text-[10px] text-ink-muted uppercase block">Gross Annual</span>
                <strong className="text-ink">{offer.ctcBreakdown.grossAnnual.toLocaleString("en-US")}</strong>
              </div>
              <div className="rounded-lg bg-canvas p-2.5 border border-line">
                <span className="text-[10px] text-ink-muted uppercase block">Basic + HRA</span>
                <strong className="text-ink">
                  {(offer.ctcBreakdown.basicAnnual + offer.ctcBreakdown.hraAnnual).toLocaleString("en-US")}
                </strong>
              </div>
              <div className="rounded-lg bg-canvas p-2.5 border border-line">
                <span className="text-[10px] text-ink-muted uppercase block">PF + Tax</span>
                <strong className="text-rose-700">
                  -{offer.ctcBreakdown.totalDeductionsAnnual.toLocaleString("en-US")}
                </strong>
              </div>
              <div className="rounded-lg bg-[#E6F7FC] p-2.5 border border-[#00A8CE]/40">
                <span className="text-[10px] text-[#0B4F6C] uppercase block">Net Take-Home / Mo</span>
                <strong className="text-[#0B1F4D]">{offer.ctcBreakdown.netMonthly.toLocaleString("en-US")}/mo</strong>
              </div>
            </div>
          )}

          {showLetter && offer.generatedText && (
            <pre className="whitespace-pre-wrap rounded-xl border border-line bg-canvas/50 p-4 text-xs font-mono text-ink leading-relaxed max-h-72 overflow-y-auto">
              {offer.generatedText}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
