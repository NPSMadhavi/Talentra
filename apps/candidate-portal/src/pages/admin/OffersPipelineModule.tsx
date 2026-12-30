import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Pill, type Tone } from "@/components/ui/Card";
import { API_BASE_URL } from "@/config/apiConfig";
import { api, ApiError, fileUrl, tp } from "@/lib/api";
import { humanizeEnum } from "@/lib/format";
import { Eye } from "@/components/ui/icons";
import { OfferSignatureModal, type EmployerSignatureDto } from "./OfferSignatureModal";
import { DocumentViewerModal, type ViewableDocument } from "./DocumentViewerModal";

/** Repair UTF-8 filenames previously stored as Latin-1 mojibake (e.g., "â" → "–"). */
function fixDisplayText(text: string): string {
  if (!text || !/[\u00C0-\u00FF]/.test(text)) return text;
  try {
    const bytes = Uint8Array.from([...text].map((ch) => ch.charCodeAt(0) & 0xff));
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return decoded;
  } catch {
    return text.replace(/â/g, "–").replace(/â/g, "—").replace(/â¦/g, "…").replace(/â/g, "’").replace(/â/g, "‘").replace(/â/g, "“").replace(/â/g, "”");
  }
}

type Phase =
  | "AWAITING_BOOKING"
  | "INTERVIEW_SCHEDULED"
  | "AWAITING_DECISION"
  | "NOT_SELECTED"
  | "NEEDS_OFFER"
  | "OFFER_DRAFT"
  | "OFFER_SENT"
  | "OFFER_DECLINED"
  | "OFFER_EXPIRED"
  | "ONBOARDING"
  | "EMPLOYEE";

type DocStatus = "PENDING" | "SUBMITTED" | "VERIFIED" | "REJECTED";
type JoinStatus = "PROPOSED" | "HR_COUNTERED" | "CANDIDATE_REQUESTED" | "CONFIRMED" | "ONBOARDED";

interface PipelineItem {
  id: string;
  reference: string;
  stage: string;
  phase: Phase;
  candidate: { name: string; email: string; phone: string | null; city: string | null };
  job: { id: string; title: string; department: string | null; location: string; employmentType: string };
  finalRound: {
    id: string;
    title: string;
    status: string;
    roomName: string;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    held: boolean;
    attendedAt: string | null;
    decision: string | null;
    score: number | null;
    feedback: string | null;
    decidedBy: string | null;
    decidedAt: string | null;
  };
  offer: null | {
    id: string;
    status: "DRAFT" | "SENT" | "ACCEPTED" | "DECLINED" | "WITHDRAWN" | "EXPIRED";
    annualCtc: number | null;
    joiningDate: string | null;
    location: string | null;
    department: string | null;
    templateName: string | null;
    generatedText: string | null;
    terms: { label: string; value: string }[];
    approvedBy: string | null;
    sentAt: string | null;
    respondBy: string;
    respondedAt: string | null;
    signatureName: string | null;
    declineReason: string | null;
  };
  documents: {
    id: string;
    title: string;
    description: string | null;
    required: boolean;
    status: DocStatus;
    fileId: string | null;
    fileName: string | null;
    submittedAt: string | null;
    reviewerNote: string | null;
    aiStatus: string | null;
    aiSummary: string | null;
  }[];
  joining: null | {
    status: JoinStatus;
    proposedDate: string | null;
    candidateRequestedDate: string | null;
    candidateReason: string | null;
    confirmedDate: string | null;
    location: string;
    arrivalTime: string | null;
    notes: string | null;
    onboardedAt: string | null;
  };
  negotiations: { id: string; actor: string; action: string; date: string; reason: string | null; at: string }[];
  employee: { id: string; employeeId: string; status: string; joiningDate: string } | null;
  requiredDocumentsPending: string[];
  canAcceptAsEmployee: boolean;
}

interface PipelineResponse {
  today: string;
  template: { id: string; name: string; fileName: string; createdAt: string } | null;
  employerSignature?: EmployerSignatureDto | null;
  documentConfigs: { id: string; title: string; required: boolean }[];
  items: PipelineItem[];
}

const PHASE: Record<Phase, { label: string; tone: Tone }> = {
  AWAITING_BOOKING: { label: "Booking final round", tone: "gray" },
  INTERVIEW_SCHEDULED: { label: "Interview scheduled", tone: "blue" },
  AWAITING_DECISION: { label: "Decision needed", tone: "amber" },
  NOT_SELECTED: { label: "Not selected", tone: "red" },
  NEEDS_OFFER: { label: "Set CTC", tone: "amber" },
  OFFER_DRAFT: { label: "Approve offer", tone: "amber" },
  OFFER_SENT: { label: "Offer with candidate", tone: "blue" },
  OFFER_DECLINED: { label: "Offer declined", tone: "red" },
  OFFER_EXPIRED: { label: "Offer expired", tone: "gray" },
  ONBOARDING: { label: "Onboarding", tone: "teal" },
  EMPLOYEE: { label: "Employee", tone: "teal" },
};

const GROUPS: { id: string; label: string; phases: Phase[] }[] = [
  { id: "final", label: "Final round", phases: ["AWAITING_BOOKING", "INTERVIEW_SCHEDULED", "AWAITING_DECISION"] },
  { id: "offers", label: "Offers", phases: ["NEEDS_OFFER", "OFFER_DRAFT", "OFFER_SENT", "OFFER_DECLINED", "OFFER_EXPIRED"] },
  { id: "onboarding", label: "Onboarding", phases: ["ONBOARDING"] },
  { id: "employees", label: "Employees", phases: ["EMPLOYEE"] },
  { id: "closed", label: "Not selected", phases: ["NOT_SELECTED"] },
];

const DOC_TONE: Record<DocStatus, Tone> = { PENDING: "gray", SUBMITTED: "blue", VERIFIED: "teal", REJECTED: "red" };
const JOIN_LABEL: Record<JoinStatus, string> = {
  PROPOSED: "Proposed — waiting for candidate",
  HR_COUNTERED: "New date proposed — waiting for candidate",
  CANDIDATE_REQUESTED: "Candidate asked for another date",
  CONFIRMED: "Confirmed",
  ONBOARDED: "Joined",
};

const ymdLabel = (ymd: string | null | undefined) =>
  ymd ? new Date(`${ymd}T12:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "—";
const dateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";
const money = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("en-IN"));
const errText = (e: unknown) =>
  e instanceof ApiError ? e.serverMessage || e.code.replace(/_/g, " ") : e instanceof Error ? e.message : "Something went wrong";

const inputCls = "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm";

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-semibold">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

function OfferTermsForm({
  item,
  submitLabel,
  busy,
  onSubmit,
}: {
  item: PipelineItem;
  submitLabel: string;
  busy: boolean;
  onSubmit: (v: { annualCtc: string; location: string; department: string }) => void;
}) {
  const [annualCtc, setCtc] = useState(item.offer?.annualCtc ? String(item.offer.annualCtc) : "");
  const [location, setLoc] = useState(item.offer?.location ?? item.job.location);
  const [department, setDept] = useState(item.offer?.department ?? item.job.department ?? "");
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
        Annual CTC *
        <input className={inputCls} inputMode="numeric" value={annualCtc} onChange={(e) => setCtc(e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 1200000" />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
        Work location
        <input className={inputCls} value={location} onChange={(e) => setLoc(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
        Department
        <input className={inputCls} value={department} onChange={(e) => setDept(e.target.value)} />
      </label>
      <div className="sm:col-span-2">
        <Button loading={busy} disabled={!annualCtc} onClick={() => onSubmit({ annualCtc, location, department })}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

export function OffersPipelineModule({
  tenant,
}: {
  tenant: { slug: string; name: string };
  onNavigateToDocuments?: () => void;
}) {
  const [data, setData] = useState<PipelineResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [group, setGroup] = useState("final");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [sigModalOpen, setSigModalOpen] = useState(false);
  const templateInput = useRef<HTMLInputElement>(null);

  const saveSignature = async (payload: { name: string; title: string; imageDataUrl: string | null }) => {
    setBusy("signature");
    setNotice(null);
    try {
      await api(tp(tenant.slug, "/lifecycle/offer-signature"), {
        method: "PUT",
        json: payload,
        portal: "admin",
      });
      setSigModalOpen(false);
      setNotice({ tone: "ok", text: "E-signature saved. It will appear on offer letters sent to candidates." });
      await load();
    } catch (e) {
      setNotice({ tone: "err", text: errText(e) });
    } finally {
      setBusy(null);
    }
  };

  const load = useCallback(async () => {
    try {
      const res = await api<PipelineResponse>(tp(tenant.slug, "/lifecycle/pipeline"), { portal: "admin" });
      setData(res);
      setLoadError(null);
    } catch (e) {
      setLoadError(errText(e));
    }
  }, [tenant.slug]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const run = async (key: string, fn: () => Promise<unknown>, success: string) => {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
      setNotice({ tone: "ok", text: success });
      await load();
    } catch (e) {
      setNotice({ tone: "err", text: errText(e) });
    } finally {
      setBusy(null);
    }
  };
  const post = (path: string, json: unknown) => api(tp(tenant.slug, path), { json, portal: "admin" });
  const [dummyOfferGenerated, setDummyOfferGenerated] = useState(false);
  const [dummyEditOpen, setDummyEditOpen] = useState(false);
  const [dummyLetterText, setDummyLetterText] = useState(
    `PRIVATE & CONFIDENTIAL\n\nDate: 29 December 2026\n\nTo\n\n[Candidate Name]\n\nSubject: Formal Offer of Employment – Full Stack Developer\n\nDear Pavan Kumar,\n\nThis Offer Letter and Agreement (this “Agreement”) is made as of the date stated above (the “Effective Date”) by and between Netopsys AI Pvt Ltd, a company incorporated in India under the Companies Act, 2013 and registered with the Ministry of Corporate Affairs, Government of India (Corporate Identification Number (CIN): U62013TS2025PTC201706), having offices at 14-31/42, Bhavani Colony Gandamguda, Rajendranagar (K.V.Rangareddy), Rajendranagar, Hyderabad-500030, Telangana & PVR Residency, D. No: 39-6-36, Madhavadhara, Visakhapatnam – 530007 (the “Company,” “Employer,” “we,” “us,” or “our”), and you, Mr. Pavan Kumar ...`,
  );
  const [dummyEditDraft, setDummyEditDraft] = useState(dummyLetterText);
  const [dummyCtcOpen, setDummyCtcOpen] = useState(false);
  const [dummyCtc, setDummyCtc] = useState("12,44,444");
  const [dummyJoiningDate, setDummyJoiningDate] = useState("");
  const [dummyCtcDraft, setDummyCtcDraft] = useState("12,44,444");
  const [dummyJoiningDateDraft, setDummyJoiningDateDraft] = useState("");

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const g of GROUPS) c[g.id] = data?.items.filter((i) => g.phases.includes(i.phase)).length ?? 0;
    return c;
  }, [data]);
  const groupItems = data?.items.filter((i) => GROUPS.find((g) => g.id === group)!.phases.includes(i.phase)) ?? [];
  const selected = data?.items.find((i) => i.id === selectedId) ?? groupItems[0] ?? null;

  const uploadTemplate = (file: File) =>
    run(
      "template",
      () => {
        const form = new FormData();
        form.set("file", file);
        form.set("name", file.name.replace(/\.[^.]+$/, ""));
        form.set("fileName", file.name);
        return api(tp(tenant.slug, "/lifecycle/offer-template"), { form, portal: "admin" });
      },
      `Offer template “${file.name}” uploaded. New offers will be generated from it.`,
    );

  const openRoom = (item: PipelineItem) => {
    const params = new URLSearchParams({
      tenant: tenant.slug,
      interviewId: item.finalRound.id,
      roomName: item.finalRound.roomName,
      candidateId: item.id,
      candidateName: item.candidate.name,
      candidateEmail: item.candidate.email,
      jobTitle: item.job.title,
      roundName: item.finalRound.title,
      scheduledTimeLabel: dateTime(item.finalRound.scheduledStart),
    });
    window.open(`/admin/interview-room?${params.toString()}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div>
            <h2 className="text-[26px] font-bold tracking-tight text-ink md:text-[28px]">Offers</h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Review, approve and track candidate offer letters.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl border border-line bg-white px-3 py-2 text-xs">
            <span className="font-semibold text-ink-muted">Offer template: </span>
            {data?.template ? (
              <span className="font-semibold">{data.template.fileName}</span>
            ) : (
              <span className="font-semibold text-danger">not uploaded</span>
            )}
          </div>
          <input
            ref={templateInput}
            type="file"
            className="hidden"
            accept=".docx,.pdf,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadTemplate(f);
              e.target.value = "";
            }}
          />
          <Button variant="ghost" size="sm" loading={busy === "template"} onClick={() => templateInput.current?.click()}>
            {data?.template ? "Replace template" : "Upload offer template"}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSigModalOpen(true)}>
            {data?.employerSignature ? `E-signature: ${data.employerSignature.name}` : "Add e-signature"}
          </Button>
        </div>
      </div>

      <OfferSignatureModal
        open={sigModalOpen}
        initial={data?.employerSignature ?? null}
        saving={busy === "signature"}
        onClose={() => setSigModalOpen(false)}
        onSave={(payload) => void saveSignature(payload)}
      />

      {notice && (
        <p
          role="status"
          className={`rounded-xl px-4 py-3 text-sm font-semibold ${notice.tone === "ok" ? "bg-ok-soft text-ok-ink" : "bg-danger-soft text-danger"}`}
        >
          {notice.text}
        </p>
      )}
      {loadError && <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">Could not load the pipeline: {loadError}</p>}

      {data && groupItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-ink-muted">
          No candidates in this stage yet.
        </div>
      ) : (
      <div className="flex flex-wrap items-start gap-5">
        <ul className="flex min-w-[260px] flex-[1_1_300px] flex-col gap-2">
          {!data && !loadError && <li className="text-sm text-ink-muted">Loading…</li>}
          {groupItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`flex w-full flex-col gap-1 rounded-2xl border px-4 py-3 text-left ${selected?.id === item.id ? "border-brand bg-brand/[0.05]" : "border-line bg-white"}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">{item.candidate.name}</span>
                  <Pill tone={PHASE[item.phase].tone}>{PHASE[item.phase].label}</Pill>
                </span>
                <span className="truncate text-[13px] text-ink-muted">
                  {item.job.title} · {item.reference}
                </span>
              </button>
            </li>
          ))}
        </ul>

        {selected && (
          <div key={selected.id} className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink px-5 py-4 text-white">
              <div>
                <p className="text-lg font-semibold">{selected.candidate.name}</p>
                <p className="text-[13px] text-[#C9D3E0]">
                  {selected.candidate.email} · {selected.job.title} · {selected.reference}
                </p>
              </div>
              <Pill tone={PHASE[selected.phase].tone}>{PHASE[selected.phase].label}</Pill>
            </div>

            <FinalRoundSection item={selected} busy={busy} run={run} post={post} openRoom={openRoom} hasTemplate={Boolean(data?.template)} />

            {selected.finalRound.decision === "HIRED" && (
              <OfferSection
                item={selected}
                busy={busy}
                run={run}
                post={post}
                tenantSlug={tenant.slug}
                hasTemplate={Boolean(data?.template)}
                employerSignature={data?.employerSignature ?? null}
              />
            )}

            {selected.offer && selected.offer.status !== "DRAFT" && selected.documents.length > 0 && (
              <DocumentsSection item={selected} busy={busy} run={run} post={post} />
            )}

          </div>
        )}
      </div>
      )}
    </div>
  );
}

type Runner = (key: string, fn: () => Promise<unknown>, success: string) => Promise<void>;
type Poster = (path: string, json: unknown) => Promise<unknown>;

function FinalRoundSection({
  item,
  busy,
  run,
  post,
  openRoom,
  hasTemplate,
}: {
  item: PipelineItem;
  busy: string | null;
  run: Runner;
  post: Poster;
  openRoom: (i: PipelineItem) => void;
  hasTemplate: boolean;
}) {
  const r = item.finalRound;
  const score = r.score !== null ? String(r.score) : "";
  const [feedback, setFeedback] = useState(r.feedback ?? "");
  const [decision, setDecision] = useState<"SELECTED" | "REJECTED">("SELECTED");
  const [ctc, setCtc] = useState("");
  const decided = r.decision === "HIRED" || r.decision === "REJECTED";

  return (
    <Section
      title={r.title}
      right={
        r.status === "SCHEDULED" && !decided ? (
          <Button size="sm" variant="ghost" onClick={() => openRoom(item)}>
            Join interview room
          </Button>
        ) : null
      }
    >
      <div className="grid gap-2 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-ink-muted">Scheduled</p>
          <p className="font-semibold">{r.scheduledStart ? dateTime(r.scheduledStart) : "Not booked yet"}</p>
        </div>
        <div>
          <p className="text-xs text-ink-muted">Candidate joined</p>
          <p className="font-semibold">{r.attendedAt ? dateTime(r.attendedAt) : "—"}</p>
        </div>
        <div>
          <p className="text-xs text-ink-muted">Hiring decision</p>
          <p className="font-semibold">
            {r.decision === "HIRED" ? "Selected" : r.decision === "REJECTED" ? "Not selected" : "Pending"}
            {r.decidedBy ? ` · ${r.decidedBy}` : ""}
          </p>
        </div>
        <div><p className="text-xs text-ink-muted">Interview status</p><p className="font-semibold capitalize">{r.status ? r.status.replace(/_/g, " ").toLowerCase() : "Not available"}</p></div>
      </div>
      {decided && r.feedback && <p className="whitespace-pre-line rounded-xl bg-[#F7F9FC] p-3 text-sm">{r.feedback}</p>}

      {!decided && !r.held && (
        <p className="rounded-xl bg-[#F7F9FC] p-3 text-sm text-ink-muted">
          {r.scheduledStart
            ? "You can record the outcome once the interview has started."
            : "The candidate has been emailed to book a final round slot."}
        </p>
      )}

      {!decided && r.held && (
        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <div className="grid gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
              Interview feedback
              <textarea className={inputCls} rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["SELECTED", "REJECTED"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDecision(d)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${decision === d ? (d === "SELECTED" ? "bg-ok text-white" : "bg-danger text-white") : "border border-line bg-white"}`}
              >
                {d === "SELECTED" ? "Select for offer" : "Not selected"}
              </button>
            ))}
          </div>
          {decision === "SELECTED" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
                Annual CTC (offer is generated when set)
                <input className={inputCls} inputMode="numeric" value={ctc} onChange={(e) => setCtc(e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 1200000" />
              </label>
              {!hasTemplate && ctc && <p className="text-xs text-danger sm:col-span-2">Upload your offer template first, or the offer cannot be generated.</p>}
            </div>
          )}
          <div>
            <Button
              loading={busy === "decision"}
              className={decision === "REJECTED" ? "bg-danger text-white" : undefined}
              onClick={() =>
                void run(
                  "decision",
                  async () => {
                    const res = (await post(`/workflow/applications/${item.id}/round3/decision`, {
                      decision,
                      score: score === "" ? undefined : Number(score),
                      feedback,
                      ...(decision === "SELECTED" && ctc ? { annualCtc: Number(ctc) } : {}),
                    })) as { offerError?: string | null };
                    if (res.offerError) throw new Error(`Candidate selected and emailed, but the offer was not generated: ${res.offerError}`);
                  },
                  decision === "SELECTED"
                    ? ctc
                      ? "Candidate selected and emailed. Offer letter generated — review and approve it below."
                      : "Candidate selected and emailed. Set the CTC below to generate the offer."
                    : "Outcome recorded and the candidate was emailed.",
                )
              }
            >
              {decision === "SELECTED" ? "Confirm selection" : "Confirm not selected"}
            </Button>
          </div>
        </div>
      )}
    </Section>
  );
}

function OfferSection({
  item,
  busy,
  run,
  post,
  tenantSlug,
  hasTemplate,
  employerSignature,
}: {
  item: PipelineItem;
  busy: string | null;
  run: Runner;
  post: Poster;
  tenantSlug: string;
  hasTemplate: boolean;
  employerSignature: EmployerSignatureDto | null;
}) {
  const o = item.offer;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(o?.generatedText ?? "");
  const [regenerate, setRegenerate] = useState(false);
  useEffect(() => {
    setText(o?.generatedText ?? "");
  }, [o?.id, o?.generatedText]);
  const pdf = o ? `${API_BASE_URL}${tp(tenantSlug, `/lifecycle/offers/${o.id}/pdf`)}` : "";

  const generate = (v: { annualCtc: string; location: string; department: string }) =>
    run(
      "generate",
      () =>
        post("/lifecycle/offers/generate", {
          applicationId: item.id,
          annualCtc: Number(v.annualCtc),
          location: v.location || undefined,
          department: v.department || undefined,
        }),
      "Offer letter generated from your template. Review it, then approve and send.",
    ).then(() => setRegenerate(false));

  if (!o || (o.status === "DRAFT" && regenerate)) {
    return (
      <Section title="Offer letter">
        {!hasTemplate && <p className="text-sm text-danger">Upload your offer letter template (top right) before generating offers.</p>}
        <OfferTermsForm item={item} submitLabel={o ? "Regenerate offer" : "Generate offer letter"} busy={busy === "generate"} onSubmit={(v) => void generate(v)} />
        {o && (
          <div>
            <Button variant="text" size="sm" onClick={() => setRegenerate(false)}>
              Cancel
            </Button>
          </div>
        )}
      </Section>
    );
  }

  return (
    <Section
      title="Offer letter"
      right={
        <div className="flex flex-wrap gap-2">
          <a className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold" href={`${pdf}?inline=1`} target="_blank" rel="noopener noreferrer">
            View PDF
          </a>
          {o.status === "DRAFT" && (
            <Button size="sm" variant="ghost" onClick={() => setRegenerate(true)}>
              Change CTC / date
            </Button>
          )}
        </div>
      }
    >
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {o.terms.map((t) => (
          <div key={t.label} className="rounded-xl border border-line px-3 py-2">
            <p className="text-[11px] uppercase tracking-wide text-ink-muted">{t.label}</p>
            <p className="text-sm font-semibold">{/^[A-Z0-9_]+$/.test(t.value) && t.value.includes("_") ? humanizeEnum(t.value) : t.value}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink-muted">Generated from template: {o.templateName ?? "—"}</p>

      {o.status === "DRAFT" && (
        <>
          {editing ? (
            <div className="flex flex-col gap-2">
              <textarea className={`${inputCls} font-mono text-xs`} rows={16} value={text} onChange={(e) => setText(e.target.value)} />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  loading={busy === "letter"}
                  onClick={() =>
                    void run("letter", () => api(tp(tenantSlug, `/lifecycle/offers/${o.id}/letter`), { method: "PUT", json: { generatedText: text }, portal: "admin" }), "Letter text saved.").then(() =>
                      setEditing(false),
                    )
                  }
                >
                  Save text
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <details className="rounded-xl bg-[#F7F9FC] p-3">
              <summary className="cursor-pointer text-sm font-semibold">Preview letter text</summary>
              <p className="mt-2 max-h-80 overflow-y-auto whitespace-pre-line text-xs leading-relaxed">{o.generatedText}</p>
              {employerSignature && (
                <div className="mt-4 inline-flex min-w-[200px] flex-col gap-1 border-t border-line pt-3">
                  {employerSignature.imageDataUrl ? (
                    <img
                      src={employerSignature.imageDataUrl}
                      alt={`${employerSignature.name} signature`}
                      className="h-12 w-auto max-w-[220px] object-contain object-left"
                    />
                  ) : (
                    <p className="font-serif text-xl italic text-ink">{employerSignature.name}</p>
                  )}
                  <p className="text-xs font-semibold text-ink">{employerSignature.name}</p>
                  {employerSignature.title && <p className="text-[11px] text-ink-muted">{employerSignature.title}</p>}
                  <p className="text-[10px] uppercase tracking-wide text-ink-muted">Authorized Signatory</p>
                </div>
              )}
              <div className="mt-2">
                <Button size="sm" variant="text" onClick={() => { setText(o.generatedText ?? ""); setEditing(true); }}>
                  Edit text
                </Button>
              </div>
            </details>
          )}
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
            <Button
              loading={busy === "send"}
              onClick={() =>
                void run(
                  "send",
                  () => post(`/lifecycle/offers/${o.id}/approve-send`, {}),
                  "Offer approved and sent. The candidate got it by email (PDF attached) and in their portal.",
                )
              }
            >
              Approve &amp; send to candidate
            </Button>
          </div>
        </>
      )}

      {o.status !== "DRAFT" && (
        <div className="grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-ink-muted">Sent</p>
            <p className="font-semibold">{dateTime(o.sentAt)}{o.approvedBy ? ` · ${o.approvedBy}` : ""}</p>
          </div>
          <div>
            <p className="text-xs text-ink-muted">{o.status === "SENT" ? "Respond by" : "Responded"}</p>
            <p className="font-semibold">{o.status === "SENT" ? dateTime(o.respondBy) : dateTime(o.respondedAt)}</p>
          </div>
          <div>
            <p className="text-xs text-ink-muted">Status</p>
            <p className="font-semibold">
              {o.status === "ACCEPTED" ? `Signed by ${o.signatureName}` : o.status === "DECLINED" ? `Declined${o.declineReason ? ` — ${o.declineReason}` : ""}` : o.status === "EXPIRED" ? "Expired" : "Waiting for the candidate"}
            </p>
          </div>
        </div>
      )}
      <p className="text-xs text-ink-muted">Annual CTC: {money(o.annualCtc)}</p>
    </Section>
  );
}

function DocumentsSection({ item, busy, run, post }: { item: PipelineItem; busy: string | null; run: Runner; post: Poster }) {
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerDocId, setViewerDocId] = useState<string | null>(null);
  const verified = item.documents.filter((d) => d.status === "VERIFIED").length;
  const viewableDocs: ViewableDocument[] = item.documents
    .filter((d): d is typeof d & { fileId: string } => Boolean(d.fileId))
    .map((d) => ({
      id: d.id,
      title: d.title,
      fileId: d.fileId,
      fileName: fixDisplayText(d.fileName ?? d.title),
      required: d.required,
      status: d.status,
      reviewerNote: d.reviewerNote,
    }));
  const orderedViewerDocs = viewerDocId
    ? [...viewableDocs.filter((d) => d.id === viewerDocId), ...viewableDocs.filter((d) => d.id !== viewerDocId)]
    : viewableDocs;

  return (
    <Section title="Candidate documents" right={<span className="text-xs text-ink-muted">{verified}/{item.documents.length} verified</span>}>
      <ul className="flex flex-col gap-2">
        {item.documents.map((d) => (
          <li key={d.id} className="flex flex-col gap-2 rounded-xl border border-line px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1 basis-56">
                <p className="text-sm font-semibold">
                  {d.title} {!d.required && <span className="text-xs font-normal text-ink-muted">(optional)</span>}
                </p>
                {d.fileId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setViewerDocId(d.id);
                      setViewerOpen(true);
                    }}
                    className="text-left text-xs font-semibold text-brand hover:underline cursor-pointer"
                  >
                    {fixDisplayText(d.fileName ?? "View document")}
                  </button>
                ) : (
                  <p className="text-xs text-ink-muted">Not uploaded yet</p>
                )}
                {d.aiSummary && <p className="text-[11px] text-ink-muted">AI check: {fixDisplayText(d.aiSummary)}</p>}
                {d.status === "REJECTED" && d.reviewerNote && <p className="text-[11px] text-danger">Your note: {fixDisplayText(d.reviewerNote)}</p>}
              </div>
              <Pill tone={DOC_TONE[d.status]}>{d.status === "SUBMITTED" ? "To review" : d.status.toLowerCase()}</Pill>
              {d.fileId && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Eye size={14} />}
                  onClick={() => {
                    setViewerDocId(d.id);
                    setViewerOpen(true);
                  }}
                >
                  View
                </Button>
              )}
              {d.fileId && d.status !== "VERIFIED" && (
                <Button size="sm" loading={busy === `verify-${d.id}`} onClick={() => void run(`verify-${d.id}`, () => post(`/lifecycle/documents/${d.id}/verify`, { verified: true }), `“${d.title}” verified.`)}>
                  Verify
                </Button>
              )}
              {d.fileId && d.status !== "REJECTED" && (
                <Button size="sm" variant="danger" onClick={() => setRejecting(rejecting === d.id ? null : d.id)}>
                  Reject
                </Button>
              )}
            </div>
            {rejecting === d.id && (
              <div className="flex flex-wrap gap-2">
                <input className={`${inputCls} flex-1`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should the candidate fix?" />
                <Button
                  size="sm"
                  loading={busy === `reject-${d.id}`}
                  onClick={() =>
                    void run(`reject-${d.id}`, () => post(`/lifecycle/documents/${d.id}/verify`, { verified: false, reviewerNote: note }), `“${d.title}” sent back to the candidate.`).then(() => {
                      setRejecting(null);
                      setNote("");
                    })
                  }
                >
                  Send back
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <DocumentViewerModal
        open={viewerOpen}
        candidateName={item.candidate.name}
        documents={orderedViewerDocs}
        busyTaskId={busy?.startsWith("verify-") ? busy.slice(7) : null}
        onClose={() => setViewerOpen(false)}
        onApprove={(taskId) => {
          const doc = item.documents.find((x) => x.id === taskId);
          void run(`verify-${taskId}`, () => post(`/lifecycle/documents/${taskId}/verify`, { verified: true }), `“${doc?.title ?? "Document"}” verified.`);
        }}
        onReject={(taskId) => {
          setViewerOpen(false);
          setRejecting(taskId);
        }}
      />
    </Section>
  );
}

function JoiningSection({ item, busy, run, post, today }: { item: PipelineItem; busy: string | null; run: Runner; post: Poster; today: string }) {
  const j = item.joining;
  const [date, setDate] = useState(item.offer?.joiningDate && item.offer.joiningDate >= today ? item.offer.joiningDate : "");
  const [arrival, setArrival] = useState(j?.arrivalTime ?? "09:30");
  const [location, setLocation] = useState(j?.location ?? item.offer?.location ?? item.job.location);
  const [notes, setNotes] = useState(j?.notes ?? "");
  const [counter, setCounter] = useState("");
  const [counterReason, setCounterReason] = useState("");
  const joined = item.phase === "EMPLOYEE";
  const canPropose = !joined;

  return (
    <Section title="Joining date" right={j ? <Pill tone={j.status === "CONFIRMED" || j.status === "ONBOARDED" ? "teal" : "amber"}>{JOIN_LABEL[j.status]}</Pill> : null}>
      {j && (
        <div className="grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-ink-muted">HR proposed</p>
            <p className="font-semibold">{ymdLabel(j.proposedDate)}</p>
          </div>
          <div>
            <p className="text-xs text-ink-muted">Candidate asked for</p>
            <p className="font-semibold">{ymdLabel(j.candidateRequestedDate)}</p>
            {j.candidateReason && j.status === "CANDIDATE_REQUESTED" && <p className="text-xs text-ink-muted">“{j.candidateReason}”</p>}
          </div>
          <div>
            <p className="text-xs text-ink-muted">Confirmed</p>
            <p className="font-semibold">{ymdLabel(j.confirmedDate)}</p>
          </div>
        </div>
      )}

      {j?.status === "CANDIDATE_REQUESTED" && (
        <div className="flex flex-col gap-2 rounded-xl bg-[#FFF7E6] p-3">
          <p className="text-sm font-semibold">The candidate asked to join on {ymdLabel(j.candidateRequestedDate)}.</p>
          <div className="flex flex-wrap items-end gap-2">
            <Button size="sm" loading={busy === "hr-accept"} onClick={() => void run("hr-accept", () => post(`/lifecycle/onboarding/${item.id}/hr-date-decision`, { action: "ACCEPT" }), "Requested date approved and confirmed. The candidate was emailed.")}>
              Approve this date
            </Button>
            <span className="text-xs text-ink-muted">or propose another:</span>
            <input className={`${inputCls} w-auto`} type="date" min={today} value={counter} onChange={(e) => setCounter(e.target.value)} />
            <input className={`${inputCls} w-56`} placeholder="Reason (optional)" value={counterReason} onChange={(e) => setCounterReason(e.target.value)} />
            <Button
              size="sm"
              variant="ghost"
              disabled={!counter}
              loading={busy === "hr-counter"}
              onClick={() => void run("hr-counter", () => post(`/lifecycle/onboarding/${item.id}/hr-date-decision`, { action: "COUNTER", counterDate: counter, reason: counterReason || undefined }), "New date proposed. The candidate was emailed.")}
            >
              Propose instead
            </Button>
          </div>
        </div>
      )}

      {canPropose && j?.status !== "CANDIDATE_REQUESTED" && (
        <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
            Joining date *
            <input className={inputCls} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
            Arrival time
            <input className={inputCls} value={arrival} onChange={(e) => setArrival(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
            Location
            <input className={inputCls} value={location} onChange={(e) => setLocation(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
            Note for the candidate
            <input className={inputCls} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div className="sm:col-span-2">
            <Button
              disabled={!date}
              loading={busy === "propose"}
              onClick={() =>
                void run("propose", () => post(`/lifecycle/onboarding/${item.id}/propose-date`, { joiningDate: date, arrivalTime: arrival, location, notes: notes || undefined }), "Joining date proposed. The candidate was emailed to accept it or ask for another date.")
              }
            >
              {j ? "Propose a new date" : "Propose joining date"}
            </Button>
          </div>
        </div>
      )}

      {j?.status === "CONFIRMED" && (
        <div className="flex flex-col gap-2 rounded-xl border border-ok/30 bg-ok-soft p-4">
          <p className="text-sm font-semibold">
            Joining on {ymdLabel(j.confirmedDate)}. On that day, accept {item.candidate.name} as an employee.
          </p>
          {item.requiredDocumentsPending.length > 0 && <p className="text-xs text-danger">Verify first: {item.requiredDocumentsPending.join(", ")}</p>}
          {j.confirmedDate && today < j.confirmedDate && <p className="text-xs text-ink-muted">Available from {ymdLabel(j.confirmedDate)}.</p>}
          <div>
            <Button
              disabled={!item.canAcceptAsEmployee}
              loading={busy === "joined"}
              onClick={() => void run("joined", () => post(`/lifecycle/onboarding/${item.id}/confirm-joined`, {}), `${item.candidate.name} is now an employee. A welcome email was sent.`)}
            >
              Accept as employee
            </Button>
          </div>
        </div>
      )}

      {joined && (
        <p className="rounded-xl bg-ok-soft p-3 text-sm font-semibold text-ok-ink">
          Employee {item.employee?.employeeId ?? ""} · joined {ymdLabel(j?.confirmedDate ?? null)}
        </p>
      )}

      {item.negotiations.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer font-semibold text-ink-muted">History ({item.negotiations.length})</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {item.negotiations.map((n) => (
              <li key={n.id}>
                {dateTime(n.at)} — <strong>{n.actor === "HR" ? "HR" : "Candidate"}</strong> {n.action.toLowerCase()} {ymdLabel(n.date)}
                {n.reason ? ` — ${n.reason}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Section>
  );
}
