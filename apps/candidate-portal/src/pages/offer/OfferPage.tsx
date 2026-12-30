import { zodResolver } from "@hookform/resolvers/zod";
import { acceptOfferSchema, declineOfferSchema, type AcceptOfferInput, type DeclineOfferInput, type OfferDto } from "@verity/shared";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { useAcceptOffer, useDeclineOffer, useMe, useOffer, useOverview, useUploadOnboardingFile } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button, ButtonAnchor, ButtonLink } from "@/components/ui/Button";
import { Pill, type Tone } from "@/components/ui/Card";
import { InlineError, PageLoader } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { Check, Download, Eye, Upload } from "@/components/ui/icons";
import { API_BASE_URL } from "@/config/apiConfig";
import { fileUrl, tp } from "@/lib/api";
import { useFormat } from "@/lib/format";

const STAGE_STEPS = [
  { key: "applied", label: "Applied", sub: "" },
  { key: "review", label: "In review", sub: "" },
  { key: "assessment", label: "Assessment", sub: "" },
  { key: "livetask", label: "Live task", sub: "" },
  { key: "interview", label: "Interview", sub: "" },
  { key: "offer", label: "Offer", sub: "" },
  { key: "onboarding", label: "Onboarding", sub: "" },
  { key: "firstday", label: "First day", sub: "" },
];

type Doc = OfferDto["documents"][number];

const DOC_STATUS: Record<Doc["status"], { label: string; tone: Tone }> = {
  PENDING: { label: "Not uploaded", tone: "gray" },
  SUBMITTED: { label: "Uploaded", tone: "blue" },
  VERIFIED: { label: "Verified", tone: "teal" },
  REJECTED: { label: "Re-upload needed", tone: "red" },
};

function DocumentCard({
  doc,
  canUpload,
  onUpload,
  busy,
}: {
  doc: Doc;
  canUpload: boolean;
  onUpload: (file: File) => void;
  busy: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const st = DOC_STATUS[doc.status] ?? DOC_STATUS.PENDING;

  return (
    <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#e3e8ef] bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[14.5px] font-semibold text-[#0f1b3d]">
            {doc.title}
            {!doc.required && <span className="ml-1.5 text-xs font-normal text-[#5d6985]">· optional</span>}
          </p>
          {doc.description && <p className="mt-0.5 text-[12.5px] leading-snug text-[#5d6985]">{doc.description}</p>}
          {doc.file && (
            <a
              href={`${fileUrl(doc.file.id)}?inline=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1a77a7] hover:underline"
            >
              {doc.file.name}
            </a>
          )}
          {doc.status === "REJECTED" && doc.reviewerNote && (
            <p className="mt-1 text-[12.5px] text-danger">HR note: {doc.reviewerNote}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {doc.file && (
            <a
              href={`${fileUrl(doc.file.id)}?inline=1`}
              target="_blank"
              rel="noopener noreferrer"
              title="View document"
              aria-label={`View ${doc.title}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#d3dae5] bg-white text-[#0f1b3d] hover:border-[#1a77a7] hover:text-[#1a77a7]"
            >
              <Eye size={15} />
            </a>
          )}
          {doc.status !== "PENDING" && <Pill tone={st.tone}>{st.label}</Pill>}
          {canUpload && doc.status !== "VERIFIED" && (
            <>
              <input
                ref={input}
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUpload(f);
                  e.target.value = "";
                }}
              />
              <Button variant="ghost" size="sm" loading={busy} icon={<Upload size={14} />} onClick={() => input.current?.click()}>
                {doc.file ? "Replace" : "Upload"}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function OfferPage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const f = useFormat();
  const { appId = "" } = useParams();
  const me = useMe();
  const overview = useOverview(tenant.slug, appId);
  const offer = useOffer(tenant.slug, appId);
  const accept = useAcceptOffer(tenant.slug, appId);
  const decline = useDeclineOffer(tenant.slug, appId);
  const upload = useUploadOnboardingFile(tenant.slug, appId);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [mode, setMode] = useState<"idle" | "decline">("idle");
  const [proceeded, setProceeded] = useState(false);

  const signForm = useForm<AcceptOfferInput>({
    resolver: zodResolver(acceptOfferSchema),
    defaultValues: { signatureName: "", agree: false as unknown as true },
  });
  const declineForm = useForm<DeclineOfferInput>({
    resolver: zodResolver(declineOfferSchema),
    defaultValues: { reason: "" },
  });

  if (offer.isPending && !offer.data) return <PageLoader />;
  if (offer.isError) {
    return (
      <div className="card mx-auto max-w-lg space-y-2 p-8 text-center">
        <h2 className="text-xl font-bold text-ink">No offer yet</h2>
        <p className="text-sm text-ink-muted">Your offer letter will appear here once HR approves and sends it. We will also email it to you.</p>
        <Button variant="ghost" onClick={() => void offer.refetch()}>Check again</Button>
      </div>
    );
  }
  if (!offer.data) return <PageLoader />;

  const o = offer.data;
  const ov = overview.data;
  const firstName = me.data?.displayName?.split(" ")[0];
  const pdfHref = `${API_BASE_URL}${tp(tenant.slug, `/lifecycle/offers/${o.id}/pdf`)}`;
  const open = o.status === "SENT";
  const missing = o.missingDocuments;
  const currentIdx = o.status === "ACCEPTED" ? 6 : 5;
  const appliedDateShort = ov?.submittedAt
    ? new Date(ov.submittedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })
    : "";
  const now = new Date();
  const todayWeekday = now.toLocaleDateString(undefined, { weekday: "long" });
  const todayDate = now.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

  const onUpload = async (doc: Doc, file: File) => {
    setUploadingId(doc.id);
    try {
      await upload.mutateAsync({ taskId: doc.id, file });
      await offer.refetch();
    } catch {
      // InlineError renders the upload error; prevent unhandled rejection.
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* v19 Role Hero */}
      <section className="v19-role">
        <div className="min-w-0">
          <p className="hi">{firstName ? `Hi ${firstName}, here’s where you stand` : "Here’s where you stand"}</p>
          <h1>{ov?.job.title || "Offer"}</h1>
          <p className="sub">
            {[
              ov?.job.location || "",
              ov?.submittedAt ? `Applied ${f.date(ov.submittedAt)}` : "",
              ov?.reference ? `Reference ${ov.reference}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="v19-today">
          <small>{todayWeekday}</small>
          <strong>{todayDate}</strong>
          <span>● Today</span>
        </div>
      </section>

      {/* 8-Step Application Rail */}
      <nav aria-label="Your steps" className="v19-rail hidden md:block">
        <ol>
          {STAGE_STEPS.map((step, idx) => {
            const isDone = idx < currentIdx;
            const isHere = idx === currentIdx;
            return (
              <li
                key={step.key}
                className={`v19-stp ${isDone ? "done" : isHere ? "here" : ""}`}
                aria-current={isHere ? "step" : undefined}
              >
                <span className="v19-dot">{isDone ? "✓" : idx + 1}</span>
                <div>
                  <b>{step.label}</b>
                  <small>
                    {isHere
                      ? "You are here"
                      : isDone
                        ? idx === 0 && appliedDateShort
                          ? `Done · ${appliedDateShort}`
                          : "Done"
                        : step.sub}
                  </small>
                </div>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Main Offer Card (v19) */}
      <section className="v19-card">
        <div className="v19-hd">
          {open && (
            <span className="v19-pill">
              <i />
              Reply by {f.date(o.respondBy)}
            </span>
          )}
          <h2>
            {o.status === "ACCEPTED"
              ? "Your offer has been accepted"
              : o.status === "DECLINED"
                ? t("offer.declinedTitle")
                : o.status === "EXPIRED"
                  ? t("offer.expiredTitle")
                  : "Your offer letter is ready"}
          </h2>
          <p className="v19-lead">
            {o.status === "ACCEPTED"
              ? "HR is verifying your documents and will share your joining date shortly."
              : o.status === "DECLINED"
                ? t("offer.declinedBody")
                : o.status === "EXPIRED"
                  ? t("offer.expiredBody")
                  : "Review your offer letter below, then click Proceed to upload your documents and accept."}
          </p>
          <span className="v19-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
            </svg>
          </span>
        </div>

        {/* Offer Letter PDF Preview */}
        <div className="space-y-3 border-t border-[#eef2f6] px-6 py-5 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-[#0f1b3d]">Offer letter (PDF)</span>
            <div className="flex flex-wrap items-center gap-2">
              <ButtonAnchor href={`${pdfHref}?inline=1`} target="_blank" rel="noopener" variant="ghost" size="sm" icon={<Eye size={15} />}>
                View
              </ButtonAnchor>
              <ButtonAnchor href={pdfHref} variant="ghost" size="sm" icon={<Download size={15} />}>
                {o.status === "ACCEPTED" ? "Download signed copy" : t("common.download")}
              </ButtonAnchor>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#e3e8ef] bg-[#1f2937]">
            <iframe
              src={`${pdfHref}?inline=1#toolbar=0&navpanes=0`}
              title="Offer letter PDF"
              className="h-[640px] w-full border-0 bg-white"
            />
          </div>

          {open && !proceeded && (
            <div className="flex justify-end pt-2">
              <Button size="lg" onClick={() => setProceeded(true)}>
                Proceed
              </Button>
            </div>
          )}

          {o.status === "ACCEPTED" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#cfe8dc] bg-[#e8f7ef] px-4 py-3.5">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-[#17794a]">
                <Check size={18} />
                <span>
                  {t("offer.acceptedBody", {
                    name: o.signatureName ?? "",
                    date: o.respondedAt ? f.date(o.respondedAt) : "",
                  })}
                </span>
              </div>
              <ButtonLink to={`/${tenant.slug}/applications/${appId}/onboarding`} size="sm">
                Go to onboarding
              </ButtonLink>
            </div>
          )}
        </div>
      </section>

      {/* Documents Upload + Sign & Submit (revealed after clicking Proceed, or when already accepted) */}
      {(!open || proceeded) && (
        <>
          <section className="v19-card">
            <div className="v19-hd">
              {open && (
                <span className={`v19-pill ${missing.length ? "wait" : "ok"}`}>
                  <i />
                  {missing.length ? `${missing.length} required left` : "All required uploaded"}
                </span>
              )}
              <h2>Upload your documents</h2>
              <p className="v19-lead">PDF, JPG or PNG. We check each document and show the result here.</p>
              <span className="v19-ico" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M12 16V4m0 0L7 9m5-5l5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                </svg>
              </span>
            </div>

            <div className="border-t border-[#eef2f6] px-6 py-5 sm:px-8">
              {o.documents.length === 0 ? (
                <p className="text-sm text-[#5d6985]">HR did not ask for any documents.</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {o.documents.map((d) => (
                    <DocumentCard
                      key={d.id}
                      doc={d}
                      canUpload={open || o.status === "ACCEPTED"}
                      busy={uploadingId === d.id}
                      onUpload={(file) => void onUpload(d, file)}
                    />
                  ))}
                </div>
              )}
              <InlineError error={upload.error} />
            </div>
          </section>

          {open && (
            <section className="v19-card">
              <div className="space-y-4 px-6 py-6 sm:px-8">
                {mode === "idle" ? (
                  <form className="flex flex-col gap-4" noValidate onSubmit={signForm.handleSubmit((v) => accept.mutate(v))}>
                    <h2 className="text-[22px] font-bold text-[#0f1b3d]">Sign and submit offer</h2>
                    {missing.length > 0 && (
                      <p className="rounded-xl bg-[#FFF7E6] px-4 py-3 text-sm text-[#8A5A00]">
                        Upload these first: {missing.join(", ")}.
                      </p>
                    )}
                    <Field
                      label={t("offer.signLabel")}
                      htmlFor="sig"
                      error={signForm.formState.errors.signatureName && t("errors.validation_failed")}
                    >
                      <Input
                        id="sig"
                        className="min-h-[60px] font-display text-[22px] font-semibold italic"
                        autoComplete="name"
                        placeholder="Your full name"
                        {...signForm.register("signatureName")}
                      />
                    </Field>
                    <Checkbox
                      label={t("offer.agree")}
                      {...signForm.register("agree")}
                      error={signForm.formState.errors.agree && t("common.required")}
                    />
                    <InlineError error={accept.error} />
                    <div className="flex flex-wrap gap-2.5">
                      <Button type="submit" size="lg" loading={accept.isPending} disabled={missing.length > 0}>
                        Sign and submit offer
                      </Button>
                      {o.recruiter && (
                        <ButtonAnchor href={`mailto:${o.recruiter.email}`} variant="ghost" size="lg">
                          {t("offer.ask")}
                        </ButtonAnchor>
                      )}
                      <Button variant="danger" onClick={() => setMode("decline")}>
                        {t("offer.decline")}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <form
                    className="flex flex-col gap-3.5 rounded-2xl border border-danger-line bg-danger-soft p-5"
                    noValidate
                    onSubmit={declineForm.handleSubmit((v) => decline.mutate(v))}
                  >
                    <h2 className="text-[17px] text-danger">{t("offer.declineTitle")}</h2>
                    <p className="text-sm text-danger">{t("offer.declineBody")}</p>
                    <Field label={t("offer.reason")} htmlFor="reason">
                      <Textarea id="reason" rows={3} {...declineForm.register("reason")} />
                    </Field>
                    <InlineError error={decline.error} />
                    <div className="flex flex-wrap gap-2.5">
                      <Button type="submit" size="lg" className="bg-danger text-white" loading={decline.isPending}>
                        {t("offer.declineYes")}
                      </Button>
                      <Button variant="ghost" size="lg" onClick={() => setMode("idle")}>
                        {t("offer.keep")}
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
