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
import { Check, Download, File as FileIcon, Mail } from "@/components/ui/icons";
import { Avatar } from "@/components/ui/misc";
import { API_BASE_URL } from "@/config/apiConfig";
import { fileUrl, tp } from "@/lib/api";
import { useFormat } from "@/lib/format";

const money = (n: number) => n.toLocaleString("en-IN");
const calendarDate = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });

type Doc = OfferDto["documents"][number];

const DOC_STATUS: Record<Doc["status"], { label: string; tone: Tone }> = {
  PENDING: { label: "Not uploaded", tone: "gray" },
  SUBMITTED: { label: "Uploaded · awaiting HR check", tone: "blue" },
  VERIFIED: { label: "Verified", tone: "teal" },
  REJECTED: { label: "Re-upload needed", tone: "red" },
};

function DocumentRow({ doc, canUpload, onUpload, busy }: { doc: Doc; canUpload: boolean; onUpload: (file: File) => void; busy: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const st = DOC_STATUS[doc.status] ?? DOC_STATUS.PENDING;
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl border border-line px-4 py-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#1D4ED8]"><FileIcon size={18} /></span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold">
          {doc.title} {!doc.required && <span className="text-xs font-normal text-ink-muted">(optional)</span>}
        </p>
        {doc.description && <p className="text-[13px] text-ink-muted">{doc.description}</p>}
        {doc.file && (
          <a className="text-[13px] font-semibold text-brand" href={fileUrl(doc.file.id)}>
            {doc.file.name}
          </a>
        )}
        {doc.status === "REJECTED" && doc.reviewerNote && <p className="mt-1 text-[13px] text-danger">HR note: {doc.reviewerNote}</p>}
      </div>
      <Pill tone={st.tone}>{st.label}</Pill>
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
          <Button variant="ghost" loading={busy} onClick={() => input.current?.click()}>
            {doc.file ? "Replace" : "Upload"}
          </Button>
        </>
      )}
    </li>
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
  const [showLetter, setShowLetter] = useState(false);

  const signForm = useForm<AcceptOfferInput>({
    resolver: zodResolver(acceptOfferSchema),
    defaultValues: { signatureName: "", agree: false as unknown as true },
  });
  const declineForm = useForm<DeclineOfferInput>({ resolver: zodResolver(declineOfferSchema), defaultValues: { reason: "" } });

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
  const firstName = me.data?.displayName?.split(" ")[0];
  const daysLeft = f.daysUntil(o.respondBy);
  const pdfHref = `${API_BASE_URL}${tp(tenant.slug, `/lifecycle/offers/${o.id}/pdf`)}`;
  const open = o.status === "SENT";
  const missing = o.missingDocuments;

  const onUpload = async (doc: Doc, file: File) => {
    setUploadingId(doc.id);
    try {
      await upload.mutateAsync({ taskId: doc.id, file });
      await offer.refetch();
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <>
      <section className="flex flex-wrap items-end justify-between gap-6 rounded-3xl bg-ink p-8 md:p-10">
        <div className="flex max-w-[720px] flex-col gap-3">
          <span className="label-caps text-[#7FD1C4]">{t("offer.heroLabel", { job: overview.data?.job.title ?? "" })}</span>
          <h1 className="font-serif text-[34px] leading-tight text-white md:text-[40px]" style={{ fontFamily: '"DM Serif Display", Georgia, serif' }}>
            {firstName ? t("offer.title", { name: firstName }) : t("offer.titleFallback")}
          </h1>
          <p className="text-base leading-relaxed text-[#C9D3E0]">Read your offer letter, upload the documents HR asked for, then sign and submit — all on this page.</p>
        </div>
        {open && (
          <div className="flex flex-col items-end gap-1">
            <span className="text-[13px] text-[#C9D3E0]">{t("offer.replyBy")}</span>
            <span className="font-display text-2xl font-bold text-white">{f.date(o.respondBy)}</span>
            <span className="rounded-full bg-[#7FD1C4]/15 px-2.5 py-1 text-xs font-semibold text-[#7FD1C4]">{t("offer.daysLeft", { count: daysLeft })}</span>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
          {/* 1. Offer letter */}
          <section className="card flex flex-col gap-5 md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[22px]">1 · Your offer letter</h2>
              <div className="flex flex-wrap gap-2">
                <ButtonAnchor href={`${pdfHref}?inline=1`} target="_blank" rel="noopener" variant="ghost" icon={<FileIcon size={16} />}>
                  View PDF
                </ButtonAnchor>
                <ButtonAnchor href={pdfHref} variant="ghost" icon={<Download size={16} />}>
                  {o.status === "ACCEPTED" ? "Download signed copy" : t("common.download")}
                </ButtonAnchor>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {o.terms.map((term) => (
                <div key={term.label} className="flex flex-col gap-1 rounded-2xl border border-line px-4 py-4">
                  <span className="label-caps text-[11px]">{term.label}</span>
                  <strong className="font-display text-lg">{term.value}</strong>
                </div>
              ))}
            </div>
            {o.compensation.length > 0 && (
              <div className="overflow-x-auto rounded-2xl border border-line">
                <table className="w-full text-sm">
                  <thead className="bg-[#F7F9FC] text-left text-[12px] uppercase tracking-wide text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Component</th>
                      <th className="px-4 py-2.5 text-right">Monthly</th>
                      <th className="px-4 py-2.5 text-right">Annual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.compensation.map((row) => (
                      <tr key={row.label} className="border-t border-line">
                        <td className="px-4 py-2.5">{row.label}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{money(row.monthly)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{money(row.annual)}</td>
                      </tr>
                    ))}
                    {o.annualCtc !== null && (
                      <tr className="border-t border-line font-semibold">
                        <td className="px-4 py-2.5">Total annual CTC</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{money(Math.round(o.annualCtc / 12))}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{money(o.annualCtc)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
            {o.letterText && (
              <div className="rounded-2xl bg-[#F7F9FC] p-4">
                <button type="button" className="text-sm font-semibold text-brand" onClick={() => setShowLetter((v) => !v)}>
                  {showLetter ? "Hide full letter text" : "Read the full letter here"}
                </button>
                {showLetter && <p className="mt-3 max-h-[480px] overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-ink-2">{o.letterText.replace("{{COMPENSATION_TABLE}}", "")}</p>}
              </div>
            )}
          </section>

          {/* 2. Documents */}
          <section className="card flex flex-col gap-4 md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[22px]">2 · Documents HR asked for</h2>
              {open && (missing.length ? <Pill tone="amber">{missing.length} required left</Pill> : <Pill tone="teal">All required uploaded</Pill>)}
            </div>
            {o.documents.length === 0 ? (
              <p className="text-sm text-ink-muted">HR did not ask for any documents.</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {o.documents.map((d) => (
                  <DocumentRow
                    key={d.id}
                    doc={d}
                    canUpload={open || o.status === "ACCEPTED"}
                    busy={uploadingId === d.id}
                    onUpload={(file) => void onUpload(d, file)}
                  />
                ))}
              </ul>
            )}
            <p className="text-xs text-ink-muted">PDF, JPG or PNG. HR verifies each document and tells you if anything needs re-uploading.</p>
            <InlineError error={upload.error} />
          </section>

          {/* 3. Sign */}
          <section className="card flex flex-col gap-4 md:p-8">
            {open && mode === "idle" && (
              <form className="flex flex-col gap-4" noValidate onSubmit={signForm.handleSubmit((v) => accept.mutate(v))}>
                <h2 className="text-[22px]">3 · Sign and submit</h2>
                {missing.length > 0 && (
                  <p className="rounded-xl bg-[#FFF7E6] px-4 py-3 text-sm text-[#8A5A00]">Upload these first: {missing.join(", ")}.</p>
                )}
                <Field label={t("offer.signLabel")} htmlFor="sig" error={signForm.formState.errors.signatureName && t("errors.validation_failed")}>
                  <Input id="sig" className="min-h-[60px] font-display text-[22px] font-semibold italic" autoComplete="name" placeholder="Your full name" {...signForm.register("signatureName")} />
                </Field>
                <Checkbox label={t("offer.agree")} {...signForm.register("agree")} error={signForm.formState.errors.agree && t("common.required")} />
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
                  <Button variant="danger" onClick={() => setMode("decline")}>{t("offer.decline")}</Button>
                </div>
              </form>
            )}
            {open && mode === "decline" && (
              <form className="flex flex-col gap-3.5 rounded-2xl border border-danger-line bg-danger-soft p-5" noValidate onSubmit={declineForm.handleSubmit((v) => decline.mutate(v))}>
                <h2 className="text-[17px] text-danger">{t("offer.declineTitle")}</h2>
                <p className="text-sm text-danger">{t("offer.declineBody")}</p>
                <Field label={t("offer.reason")} htmlFor="reason">
                  <Textarea id="reason" rows={3} {...declineForm.register("reason")} />
                </Field>
                <InlineError error={decline.error} />
                <div className="flex flex-wrap gap-2.5">
                  <Button type="submit" size="lg" className="bg-danger text-white" loading={decline.isPending}>{t("offer.declineYes")}</Button>
                  <Button variant="ghost" size="lg" onClick={() => setMode("idle")}>{t("offer.keep")}</Button>
                </div>
              </form>
            )}
            {o.status === "ACCEPTED" && (
              <div className="flex flex-wrap items-center gap-4">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ok-soft text-ok-ink"><Check size={28} /></span>
                <div className="flex min-w-[260px] flex-1 flex-col gap-1">
                  <h2 className="text-[22px]">{t("offer.acceptedTitle")}</h2>
                  <p className="text-[15px] text-ink-muted">{t("offer.acceptedBody", { name: o.signatureName ?? "", date: o.respondedAt ? f.date(o.respondedAt) : "" })}</p>
                  <p className="text-sm text-ink-muted">Next, HR verifies your documents and proposes your joining date{o.joiningDate ? ` (the letter mentions ${calendarDate(o.joiningDate)})` : ""}.</p>
                </div>
                <ButtonLink to={`/${tenant.slug}/applications/${appId}/onboarding`} size="lg">Go to onboarding</ButtonLink>
              </div>
            )}
            {o.status === "DECLINED" && (
              <>
                <h2 className="text-[22px]">{t("offer.declinedTitle")}</h2>
                <p className="text-ink-muted">{t("offer.declinedBody")}</p>
              </>
            )}
            {o.status === "EXPIRED" && (
              <>
                <Pill tone="gray" className="self-start">{t("offer.expiredTitle")}</Pill>
                <p className="text-ink-muted">{t("offer.expiredBody")}</p>
              </>
            )}
          </section>
        </div>

        {o.recruiter && (
          <aside className="card flex min-w-0 flex-[1_1_320px] flex-col gap-4">
            <h2 className="text-[17px]">{t("offer.questions")}</h2>
            <div className="flex items-center gap-3">
              <Avatar name={o.recruiter.name ?? o.recruiter.email} tone="teal" />
              <div className="min-w-0">
                <p className="truncate font-semibold">{o.recruiter.name ?? o.recruiter.email}</p>
                {o.recruiter.title && <p className="text-[13px] text-ink-muted">{o.recruiter.title}</p>}
              </div>
            </div>
            <ButtonAnchor href={`mailto:${o.recruiter.email}`} variant="ghost" icon={<Mail size={16} />}>
              {t("overview.emailRecruiter", { name: o.recruiter.name?.split(" ")[0] ?? o.recruiter.email })}
            </ButtonAnchor>
          </aside>
        )}
      </div>
    </>
  );
}
