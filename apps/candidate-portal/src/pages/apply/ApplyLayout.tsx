import { profileSchema, type ApplicationDraftDto } from "@verity/shared";
import { clsx } from "clsx";
import { Fragment, useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useOutletContext, useParams } from "react-router-dom";
import { useDraft, useMe } from "@/api/hooks";
import { TalentraLogo } from "@/components/layout/BrandMark";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { Check, X } from "@/components/ui/icons";
import { ApiError } from "@/lib/api";

export type StepKey = "details" | "resume" | "questions" | "review";
export interface ApplyCtx {
  draft: ApplicationDraftDto;
  steps: StepKey[];
  nextPath: (from: StepKey) => string;
  pathFor: (s: StepKey) => string;
  openJobDrawer: () => void;
}
export const useApply = () => useOutletContext<ApplyCtx>();

const STEP_LABELS: Record<StepKey, string> = {
  details: "Your details",
  resume: "Resume",
  questions: "Screening questions",
  review: "Review",
};

export function stepDone(draft: ApplicationDraftDto, s: StepKey) {
  if (s === "details") return profileSchema.safeParse(draft.profile ?? {}).success;
  if (s === "resume") return Boolean(draft.resume);
  if (s === "questions") {
    return (draft.job?.questions ?? [])
      .filter((q) => q.required)
      .every((q) => (draft.answers ?? {})[q.id] !== undefined && (draft.answers ?? {})[q.id] !== "");
  }
  return false;
}

export function ApplyLayout() {
  const tenant = useTenantCtx();
  const me = useMe();
  const { appId = "" } = useParams();
  const { pathname } = useLocation();
  const step = pathname.split("/").filter(Boolean).pop() ?? "details";
  const draft = useDraft(tenant.slug, appId);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  let d: ApplicationDraftDto | undefined = draft.data;
  if (!d) {
    const local = localStorage.getItem(`bh_draft_${appId}`);
    if (local) {
      try {
        d = JSON.parse(local);
      } catch {}
    }
  }

  if (draft.isPending && !d) return <PageLoader />;
  if (draft.isError && !d) {
    if (draft.error instanceof ApiError && draft.error.code === "already_submitted") {
      return <Navigate to={`/${tenant.slug}/applications/${appId}`} replace />;
    }
    return (
      <main className="mx-auto max-w-[880px] px-6 py-16">
        <ErrorState error={draft.error} onRetry={() => void draft.refetch()} />
      </main>
    );
  }
  if (!d) return <PageLoader />;

  const safeJob = d.job ?? {
    id: "",
    ref: "",
    title: "Role",
    department: "",
    location: "",
    employmentType: "Full-time",
    summary: "",
    questions: [],
  };
  d = {
    ...d,
    job: {
      ...safeJob,
      questions: Array.isArray(safeJob.questions) ? safeJob.questions : [],
      summary: safeJob.summary || "",
    },
    answers: d.answers ?? {},
  };

  const basePrefix = pathname.startsWith(`/${tenant.slug}/`) ? `/${tenant.slug}` : "";
  const steps: StepKey[] = ["details", "resume", ...(d.job.questions.length ? (["questions"] as const) : []), "review"];
  const current = steps.indexOf(step as StepKey);
  if (current === -1) return <Navigate to={`${basePrefix}/applications/${appId}/apply/details`} replace />;

  const pathFor = (s: StepKey) => `${basePrefix}/applications/${appId}/apply/${s}`;
  const ctx: ApplyCtx = {
    draft: d,
    steps,
    pathFor,
    nextPath: (from) => pathFor(steps[steps.indexOf(from) + 1] ?? "review"),
    openJobDrawer: () => setDrawerOpen(true),
  };

  const userInitials = (me.data?.displayName || me.data?.email || "C")
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || "")
    .join("");

  return (
    <div className="min-h-screen bg-[#f5f7f9] text-[#1d2a4a] font-sans antialiased">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[#e3e8ef] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between px-6">
          <div className="flex items-center gap-2.5">
            <TalentraLogo height={26} />
          </div>
          <div className="flex items-center gap-4">
            {me.data && (
              <div className="flex items-center gap-2 font-semibold text-[#0f1b3d]">
                <span className="grid h-[30px] w-[30px] place-items-center rounded-full bg-[#d3e8f2] text-[11px] font-bold text-[#146592]">
                  {userInitials}
                </span>
                <span className="max-w-[160px] truncate text-[13px] font-semibold text-[#0f1b3d]">
                  {me.data.displayName || me.data.email}
                </span>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Role Hero Header */}
      <section className="mx-auto max-w-[880px] px-6 pb-6 pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#8b95ad]">
              Applying for{d.job.department ? ` · ${d.job.department}` : ""}
            </p>
            <h1 className="mt-1.5 font-display text-[30px] sm:text-[34px] font-extrabold leading-[1.15] tracking-tight text-[#0f1b3d]">
              {d.job.title}
            </h1>
            <div className="mt-3.5 flex flex-wrap gap-2">
              {d.job.location && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e3e8ef] bg-white px-3 py-1 text-[12.5px] font-medium text-[#1d2a4a]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1a77a7]" />
                  {d.job.location}
                </span>
              )}
              {d.job.employmentType && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e3e8ef] bg-white px-3 py-1 text-[12.5px] font-medium text-[#1d2a4a]">
                  {d.job.employmentType}
                </span>
              )}
              {d.job.department && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e3e8ef] bg-white px-3 py-1 text-[12.5px] font-medium text-[#1d2a4a]">
                  {d.job.department}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e3e8ef] bg-white px-3 py-1 text-[12.5px] font-medium text-[#1d2a4a]">
                {tenant.name || "Talentra AI"}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 rounded-[12px] border border-[#d3dae5] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0f1b3d] shadow-xs transition hover:border-[#1a77a7] hover:text-[#1a77a7]"
          >
            View job description
          </button>
        </div>
      </section>

      {/* Main Single-Column Centered Card */}
      <main className="mx-auto max-w-[880px] px-6 pb-20">
        <div className="overflow-hidden rounded-[16px] border border-[#e3e8ef] bg-white shadow-[0_1px_2px_rgba(15,27,61,0.04),0_8px_28px_rgba(15,27,61,0.06)]">
          {/* Stepper Header */}
          <ol
            className="flex flex-wrap items-center gap-y-3 border-b border-[#e3e8ef] bg-gradient-to-b from-[#fbfdfe] to-white px-5 py-5 sm:px-8"
            aria-label="Application steps"
          >
            {steps.map((s, i) => {
              const isActive = i === current;
              const isDone = i < current || (i !== current && stepDone(d, s));
              return (
                <Fragment key={s}>
                  <li className={clsx("flex items-center gap-2.5 min-w-0", i < steps.length - 1 ? "flex-1" : "flex-none")}>
                    <Link
                      to={pathFor(s)}
                      aria-current={isActive ? "step" : undefined}
                      className="flex items-center gap-2.5 no-underline"
                    >
                      <span
                        className={clsx(
                          "grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full border-[1.5px] text-[13px] font-bold transition",
                          isActive
                            ? "border-[#1a77a7] bg-[#1a77a7] text-white shadow-[0_0_0_4px_#eaf4f9]"
                            : isDone
                              ? "border-[#bfe8d8] bg-[#e6f7f1] text-[#0f7a55]"
                              : "border-[#d3dae5] bg-white text-[#8b95ad]",
                        )}
                      >
                        {isDone && !isActive ? <Check size={14} /> : i + 1}
                      </span>
                      <span
                        className={clsx(
                          "whitespace-nowrap text-[13px] font-semibold",
                          isActive ? "text-[#0f1b3d]" : isDone ? "text-[#0f7a55]" : "text-[#8b95ad]",
                        )}
                      >
                        {STEP_LABELS[s]}
                      </span>
                    </Link>
                    {i < steps.length - 1 && (
                      <span
                        aria-hidden
                        className={clsx("mx-3 hidden h-[2px] flex-1 rounded sm:block", isDone ? "bg-[#bfe8d8]" : "bg-[#e3e8ef]")}
                      />
                    )}
                  </li>
                </Fragment>
              );
            })}
          </ol>

          <Outlet context={ctx} />
        </div>
      </main>

      {/* Slide-Over Job Description Drawer */}
      <div
        className={clsx(
          "fixed inset-0 z-[55] bg-[#0f1b3d]/45 transition-opacity duration-200",
          drawerOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none",
        )}
        onClick={() => setDrawerOpen(false)}
        aria-hidden={!drawerOpen}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Job Description"
        className={clsx(
          "fixed bottom-0 right-0 top-0 z-[60] flex w-full max-w-[560px] flex-col bg-white shadow-[-20px_0_50px_rgba(15,27,61,0.18)] transition-transform duration-300",
          drawerOpen ? "translate-x-0" : "translate-x-full pointer-events-none",
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#e3e8ef] px-7 py-6">
          <div>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#8b95ad]">
              JOB DESCRIPTION
            </p>
            <h2 className="mt-1 font-display text-[22px] font-extrabold text-[#0f1b3d]">{d.job.title}</h2>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {d.job.location && (
                <span className="rounded-full border border-[#e3e8ef] bg-[#fbfcfd] px-2.5 py-0.5 text-[12px] font-medium text-[#1d2a4a]">
                  {d.job.location}
                </span>
              )}
              {d.job.employmentType && (
                <span className="rounded-full border border-[#e3e8ef] bg-[#fbfcfd] px-2.5 py-0.5 text-[12px] font-medium text-[#1d2a4a]">
                  {d.job.employmentType}
                </span>
              )}
              {d.job.department && (
                <span className="rounded-full border border-[#e3e8ef] bg-[#fbfcfd] px-2.5 py-0.5 text-[12px] font-medium text-[#1d2a4a]">
                  {d.job.department}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close job description"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-[#e3e8ef] bg-white text-[#5d6985] transition hover:border-[#1a77a7] hover:text-[#1a77a7]"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-7 py-6 text-[14px] leading-relaxed text-[#1d2a4a]">
          {d.job.summary.includes("<") ? (
            <div
              className="prose prose-sm max-w-none [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-[15px] [&_h2]:font-bold [&_h2]:text-[#0f1b3d] [&_h3]:mt-4 [&_h3]:mb-1.5 [&_h3]:text-[14px] [&_h3]:font-bold [&_h3]:text-[#0f1b3d] [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_p]:mb-3 [&_p]:text-[#5d6985]"
              dangerouslySetInnerHTML={{ __html: d.job.summary }}
            />
          ) : (
            <p className="whitespace-pre-line text-[#5d6985]">{d.job.summary || "Full job description will be shared by the hiring team."}</p>
          )}
        </div>
        <div className="flex justify-end border-t border-[#e3e8ef] bg-[#fbfcfd] px-7 py-4">
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-[12px] bg-[#1a77a7] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_16px_rgba(26,119,167,0.28)] transition hover:bg-[#146592]"
          >
            Back to application
          </button>
        </div>
      </aside>
    </div>
  );
}
