import { zodResolver } from "@hookform/resolvers/zod";
import { submitApplicationSchema, type SubmitApplicationInput } from "@verity/shared";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMe, useSubmitApplication } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { InlineError, Notice } from "@/components/ui/feedback";
import { File as FileIcon, Pencil } from "@/components/ui/icons";
import { ApiError } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useApply } from "./ApplyLayout";

export function ReviewStep() {
  const tenant = useTenantCtx();
  const f = useFormat();
  const me = useMe();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const basePrefix = pathname.startsWith(`/${tenant.slug}/`) ? `/${tenant.slug}` : "";
  const { draft, pathFor, steps } = useApply();
  const submit = useSubmitApplication(tenant.slug, draft.id);

  const form = useForm<SubmitApplicationInput>({
    resolver: zodResolver(submitApplicationSchema),
    mode: "onChange",
    defaultValues: {
      consentAccuracy: false as unknown as true,
      consentPrivacy: false as unknown as true,
      talentPool: false,
    },
  });

  const cAccuracy = form.watch("consentAccuracy");
  const cPrivacy = form.watch("consentPrivacy");
  const canSubmit = Boolean(cAccuracy && cPrivacy) && !submit.isPending;

  const profile = draft.profile;
  const prev = steps[steps.length - 2] ?? "resume";
  const incomplete =
    submit.error instanceof ApiError && submit.error.code === "application_incomplete"
      ? Object.keys(submit.error.fields ?? {}).join(", ")
      : null;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((value) => {
        submit.mutate(value, {
          onSuccess: () => navigate(`${basePrefix}/applications/${draft.id}/submitted`),
        });
      })}
    >
      <div className="p-6 sm:p-8">
        <div className="mb-6">
          <h2 className="font-display text-[22px] font-bold text-[#0f1b3d]">Review &amp; submit</h2>
          <p className="mt-1 text-[14px] text-[#5d6985]">
            Double-check your details before submitting your application for <strong>{draft.job.title}</strong>.
          </p>
        </div>

        {/* Your details */}
        <section className="overflow-hidden rounded-[14px] border border-[#e3e8ef]">
          <div className="flex items-center justify-between border-b border-[#e3e8ef] bg-[#f8fafc] px-4 py-3">
            <h3 className="text-[14px] font-bold text-[#0f1b3d]">Your details</h3>
            <Link
              to={pathFor("details")}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1a77a7] no-underline hover:underline"
            >
              <Pencil size={13} /> Edit
            </Link>
          </div>
          <div className="grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2">
            <div>
              <small className="block text-[12px] text-[#8b95ad]">Full name</small>
              <div className="text-[14px] font-semibold text-[#0f1b3d]">
                {[profile?.firstName, profile?.lastName].filter(Boolean).join(" ") || "—"}
              </div>
            </div>
            <div>
              <small className="block text-[12px] text-[#8b95ad]">Email address</small>
              <div className="text-[14px] font-semibold text-[#0f1b3d]">{me.data?.email || "—"}</div>
            </div>
            <div>
              <small className="block text-[12px] text-[#8b95ad]">Phone</small>
              <div className="text-[14px] font-semibold text-[#0f1b3d]">{profile?.phone || "—"}</div>
            </div>
            <div>
              <small className="block text-[12px] text-[#8b95ad]">Current city</small>
              <div className="text-[14px] font-semibold text-[#0f1b3d]">{profile?.city || "—"}</div>
            </div>
          </div>
        </section>

        {/* Resume */}
        <section className="mt-4 overflow-hidden rounded-[14px] border border-[#e3e8ef]">
          <div className="flex items-center justify-between border-b border-[#e3e8ef] bg-[#f8fafc] px-4 py-3">
            <h3 className="text-[14px] font-bold text-[#0f1b3d]">Resume</h3>
            <Link
              to={pathFor("resume")}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1a77a7] no-underline hover:underline"
            >
              <Pencil size={13} /> Edit
            </Link>
          </div>
          <div className="space-y-3 p-4">
            <div className="flex items-center gap-3 rounded-[12px] border border-[#bfe8d8] bg-[#e6f7f1] px-3.5 py-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-[#bfe8d8] bg-white text-[#0f7a55]">
                <FileIcon size={18} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-[#0f1b3d]">{draft.resume?.name ?? "No resume uploaded"}</p>
                {draft.resume && (
                  <p className="text-[12px] text-[#0f7a55]">{f.fileSize(draft.resume.sizeBytes)}</p>
                )}
              </div>
            </div>
            {(draft.coverLetterFile || draft.coverLetterText) && (
              <div className="rounded-[12px] border border-[#e3e8ef] bg-[#fbfcfd] px-3.5 py-2.5 text-[13px] text-[#5d6985]">
                <strong className="text-[#0f1b3d]">Cover letter:</strong>{" "}
                {draft.coverLetterFile?.name ?? `${draft.coverLetterText!.slice(0, 120)}${draft.coverLetterText!.length > 120 ? "…" : ""}`}
              </div>
            )}
          </div>
        </section>

        {/* Screening answers */}
        {(draft.job?.questions?.length ?? 0) > 0 && (
          <section className="mt-4 overflow-hidden rounded-[14px] border border-[#e3e8ef]">
            <div className="flex items-center justify-between border-b border-[#e3e8ef] bg-[#f8fafc] px-4 py-3">
              <h3 className="text-[14px] font-bold text-[#0f1b3d]">Screening answers</h3>
              <Link
                to={pathFor("questions")}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1a77a7] no-underline hover:underline"
              >
                <Pencil size={13} /> Edit all
              </Link>
            </div>
            <div>
              {draft.job.questions.map((question, qIdx) => (
                <div
                  key={question.id}
                  className="flex items-start justify-between gap-4 border-t border-[#e3e8ef] first:border-t-0 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <small className="block text-[12px] text-[#5d6985]">
                      Q{qIdx + 1}. {question.prompt}
                    </small>
                    <div className="mt-1 whitespace-pre-wrap text-[14px] font-medium text-[#0f1b3d]">
                      {draft.answers[question.id] !== undefined && draft.answers[question.id] !== ""
                        ? String(draft.answers[question.id])
                        : "Not answered"}
                    </div>
                  </div>
                  <Link
                    to={`${pathFor("questions")}?q=${qIdx}`}
                    className="shrink-0 text-[12.5px] font-semibold text-[#1a77a7] no-underline hover:underline"
                  >
                    Edit
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Consent Checkboxes */}
        <div className="mt-5 rounded-[14px] border border-[#e3e8ef] bg-[#f8fafc] px-4 py-1.5">
          <label className="flex cursor-pointer items-start gap-3 py-3">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#1a77a7]"
              {...form.register("consentAccuracy")}
            />
            <span className="text-[13.5px] text-[#1d2a4a]">
              I confirm that the information provided in this application is accurate and complete to the best of my knowledge.
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 border-t border-[#e3e8ef] py-3">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#1a77a7]"
              {...form.register("consentPrivacy")}
            />
            <span className="text-[13.5px] text-[#1d2a4a]">
              I agree to the processing of my personal data for recruitment purposes in accordance with{" "}
              {tenant.privacyNoticeUrl ? (
                <a href={tenant.privacyNoticeUrl} target="_blank" rel="noreferrer" className="text-[#1a77a7] underline">
                  the privacy notice
                </a>
              ) : (
                "the privacy notice"
              )}
              .
            </span>
          </label>
        </div>

        <div className="mt-4">
          {incomplete ? (
            <Notice tone="warn">Please complete these sections before submitting: {incomplete}</Notice>
          ) : (
            <InlineError error={submit.error} />
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e3e8ef] bg-[#fbfcfd] px-6 py-4 sm:px-8">
        <Link
          to={pathFor(prev)}
          className="rounded-[12px] border border-[#d3dae5] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#0f1b3d] no-underline transition hover:border-[#1a77a7] hover:text-[#1a77a7]"
        >
          ← Back
        </Link>
        <button
          type="submit"
          disabled={!canSubmit}
          className="inline-flex min-w-[200px] items-center justify-center gap-2 rounded-[12px] bg-[#1a77a7] px-6 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_16px_rgba(26,119,167,0.28)] transition hover:bg-[#146592] disabled:cursor-not-allowed disabled:bg-[#a9c9da] disabled:shadow-none"
        >
          {submit.isPending ? "Submitting..." : "Submit application"}
        </button>
      </div>
    </form>
  );
}
