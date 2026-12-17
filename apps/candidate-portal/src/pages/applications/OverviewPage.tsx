import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { useMe, useOnboarding, useOverview, useProfile, useWithdraw } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { ErrorState, InlineError, PageLoader } from "@/components/ui/feedback";
import { Calendar, Check, Clock, File, Pin, Shield, User } from "@/components/ui/icons";
import { useFormat } from "@/lib/format";

const STAGE_STEPS = [
  { key: "applied", label: "Applied", sub: "Submitted" },
  { key: "review", label: "In review", sub: "Recruiter" },
  { key: "assessment", label: "Assessment", sub: "Round 1" },
  { key: "livetask", label: "Live task", sub: "Round 2" },
  { key: "interview", label: "Interview", sub: "Round 3" },
  { key: "offer", label: "Offer", sub: "Letter" },
  { key: "onboarding", label: "Onboarding", sub: "Documents" },
  { key: "firstday", label: "First day", sub: "Joining" },
] as const;

const V19_DEFAULT_DOCS = [
  { key: "GOVT_ID", title: "Government photo ID", desc: "Passport or driver's licence", optional: false },
  { key: "SIGNED_NDA", title: "Signed NDA", desc: "Confidentiality agreement", optional: false },
  { key: "BANK_DETAILS", title: "Bank details form", desc: "For payroll setup", optional: false },
  { key: "EDUCATION", title: "Education certificates", desc: "Degree or diploma", optional: true },
] as const;

export function OverviewPage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const f = useFormat();
  const { appId = "" } = useParams();
  const me = useMe("candidate");
  const profile = useProfile(tenant.slug);
  const q = useOverview(tenant.slug, appId);
  const onboarding = useOnboarding(tenant.slug, appId);
  const withdraw = useWithdraw(tenant.slug, appId);
  const [confirming, setConfirming] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const o = q.data;

  if (q.isPending && !o) return <PageLoader />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!o) {
    return (
      <div className="space-y-6 py-10">
        <div className="mx-auto flex max-w-lg flex-col items-center justify-center rounded-[22px] border border-[#e3e8ef] bg-white p-8 text-center shadow-sm">
          <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#f5f7f9] text-[#5d6985]">
            <File size={24} />
          </div>
          <h2 className="font-display text-xl font-bold text-[#0f1b3d]">Application Not Found</h2>
          <p className="mt-1 text-sm leading-relaxed text-[#5d6985]">
            This application record does not exist or has been removed. Open the application using the link provided for the specific job.
          </p>
        </div>
      </div>
    );
  }

  const base = `/${tenant.slug}/applications/${o.id}`;
  const firstName =
    me.data?.displayName?.trim()?.split(/\s+/)[0] ||
    profile.data?.profile?.firstName ||
    profile.data?.displayName?.trim()?.split(/\s+/)[0] ||
    "";
  const canWithdraw = !o.closed && !["DRAFT", "HIRED"].includes(o.stage);

  const st = o.stage.toUpperCase().replace(/[\s-]+/g, "_");
  const action = o.nextAction;
  const currentIdx = (() => {
    if (st === "HIRED") return 7;
    if (st === "ONBOARDING") return 6;
    if (st === "OFFER" || st === "SELECTED") return 5;
    if (st.includes("FINAL") || st.includes("ROUND_3") || st === "INTERVIEW") return 4;
    if (st.includes("ROUND_2") || st.includes("LIVE_TASK") || st === "ROUND_1_PASSED") return 3;
    if (st === "ASSESSMENT" || st === "SCREENING_TEST" || st === "SHORTLISTED" || st === "TEST_SUBMITTED" || st === "ASSESSMENT_SUBMITTED") return 2;
    if (st === "IN_REVIEW" || st === "UNDER_REVIEW" || st === "ON_HOLD" || st === "REJECTED") return 1;
    return 1;
  })();

  const now = new Date();
  const todayWeekday = now.toLocaleDateString("en-GB", { weekday: "long" });
  const todayDate = now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  let pillLabel = "Waiting on Talentra";
  let pillTone: "primary" | "wait" | "ok" = "wait";
  let nextTitle = "A recruiter is reviewing your application";
  let nextSub = "We'll email you and update this page as soon as there's news. Nothing is rejected automatically.";
  let chips: string[] = [];
  let bottomLeft = "Nothing to do right now. You can close this page.";
  let nextHref: string | null = null;
  let nextCta = "";
  let afterText = "";

  if (o.closed || action.type === "CLOSED") {
    pillLabel = action.type === "CLOSED" && action.reason === "WITHDRAWN" ? "Withdrawn" : "Closed";
    pillTone = "wait";
    nextTitle = action.type === "CLOSED" && action.reason === "WITHDRAWN" ? "Application withdrawn" : "Application closed";
    nextSub =
      action.type === "CLOSED" && action.reason === "WITHDRAWN"
        ? "You withdrew this application."
        : "This application is closed. Thank you for your interest.";
    bottomLeft = "";
  } else if (action.type === "TAKE_ASSESSMENT") {
    pillLabel = `Your turn · Closes ${f.dateTime(action.dueAt)}`;
    pillTone = "primary";
    nextTitle = action.title || "Complete Round 1 Assessment";
    nextSub = "Round 1 is an online assessment. Start when you have an uninterrupted block of time.";
    chips = ["45 min once you start", "Online", `Closes ${f.dateTime(action.dueAt)}`];
    nextHref = `${base}/assessments/${action.inviteId}`;
    nextCta = "Start assessment";
    bottomLeft = "";
  } else if (currentIdx === 3) {
    pillLabel = "Your turn";
    pillTone = "primary";
    nextTitle = "Complete Round 2 Live Task";
    nextSub = "Round 2. Solve a real problem in the proctored coding workspace.";
    chips = ["60 min", "Proctored", "Live coding"];
    nextHref = `${base}/assessments/round-2?round=2`;
    nextCta = "Open live task";
    bottomLeft = "";
    afterText = "Next, we'll invite you to a final conversation with the hiring team.";
  } else if (o.stage === "ASSESSMENT" || action.type === "AWAIT_ASSESSMENT_REVIEW") {
    if (action.type === "AWAIT_ASSESSMENT_REVIEW") {
      pillLabel = "Under review";
      pillTone = "wait";
      nextTitle = "Assessment submitted";
      nextSub = "Your answers and integrity summary are with the hiring team.";
      bottomLeft = "Nothing else to do here.";
    } else {
      pillLabel = "Your turn";
      pillTone = "primary";
      nextTitle = "Complete Round 1 Assessment";
      nextSub = "Round 1 is an online assessment. Start when you have an uninterrupted block of time.";
      chips = ["Online", "Proctored"];
      nextHref = `${base}/assessments/invite-${o.id}`;
      nextCta = "Start assessment";
      bottomLeft = "";
    }
  } else if (action.type === "BOOK_INTERVIEW" || action.type === "ATTEND_INTERVIEW" || currentIdx === 4) {
    pillLabel = action.type === "ATTEND_INTERVIEW" ? "Booked" : "Your turn";
    pillTone = action.type === "ATTEND_INTERVIEW" ? "ok" : "primary";
    nextTitle = action.type === "ATTEND_INTERVIEW" ? "Your interview is booked" : "Choose a time for your interview";
    nextSub =
      action.type === "ATTEND_INTERVIEW"
        ? `Scheduled for ${f.dateTime(action.startsAt)}. Join 5 minutes early and check your camera and mic.`
        : "Round 3. A conversation with the hiring team about your experience, the role and your questions.";
    chips = ["60 min", "Video call"];
    nextHref = `${base}/interviews`;
    nextCta = action.type === "ATTEND_INTERVIEW" ? "Join interview" : "Book interview slot";
    bottomLeft = "";
    afterText = "If you pass, we'll send your formal offer letter.";
  } else if (action.type === "RESPOND_TO_OFFER" || currentIdx === 5) {
    const isAccepted = st === "SELECTED";
    if (isAccepted) {
      pillLabel = "Accepted";
      pillTone = "ok";
      nextTitle = "Welcome aboard";
      nextSub = "Next, upload a few documents so everything is ready for your first day.";
      bottomLeft = "Offer accepted";
      nextHref = `${base}/onboarding`;
      nextCta = "Go to onboarding";
    } else {
      pillLabel = "Your turn";
      pillTone = "primary";
      nextTitle = "Your offer letter has been sent to your email";
      nextSub = "Open the email or review your offer here. Once you accept, you'll move on to onboarding.";
      nextHref = `${base}/offer`;
      nextCta = "Review offer letter";
      bottomLeft = "";
      afterText = "Once you accept, you'll upload a few documents for onboarding.";
    }
  } else if (action.type === "COMPLETE_ONBOARDING" || currentIdx === 6) {
    const pendingCount = action.type === "COMPLETE_ONBOARDING" ? action.pending : 0;
    pillLabel = pendingCount === 0 ? "All required documents verified" : "Your turn · Upload what's missing";
    pillTone = pendingCount === 0 ? "ok" : "primary";
    nextTitle = "Upload your documents";
    nextSub = "We check each one and show the result here. Education certificates are optional.";
    nextHref = `${base}/onboarding`;
    nextCta = pendingCount === 0 ? "See first-day details" : "Open onboarding";
    bottomLeft = "";
  } else if (action.type === "READY_TO_START" || currentIdx === 7) {
    pillLabel = "You're all set";
    pillTone = "ok";
    nextTitle = "Everything is ready for your first day";
    nextSub = "Your onboarding documents and joining details are confirmed.";
    nextHref = `${base}/onboarding`;
    nextCta = "View onboarding details";
    bottomLeft = "";
  } else {
    afterText = "If your profile matches what we're looking for, you'll be invited to the Round 1 online assessment.";
  }

  const onboardingDocs = onboarding.data?.tasks || [];
  const docRows =
    onboardingDocs.length > 0
      ? onboardingDocs.map((d) => ({
          id: d.id,
          title: d.title,
          desc: d.description || "Required verification document",
          optional: !d.required,
          status: String(d.status),
        }))
      : V19_DEFAULT_DOCS.map((d) => ({
          id: d.key,
          title: d.title,
          desc: d.desc,
          optional: d.optional,
          status: "PENDING",
        }));
  const reqDocs = docRows.filter((d) => !d.optional);
  const verifiedDocsCount = reqDocs.filter((d) => d.status === "VERIFIED" || d.status === "APPROVED").length;

  return (
    <div className="space-y-5">
      {/* Role Hero Card with Today Date Card (v19) */}
      <section
        className="relative flex flex-wrap items-center justify-between gap-5 overflow-hidden rounded-[28px] border border-white px-7 py-5 shadow-[0_20px_50px_rgba(26,119,167,0.12)] sm:px-9"
        style={{ background: "linear-gradient(115deg, #fff, #eaf4f9 60%, #dcf1f2)" }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute right-[120px] top-[-90px] h-[260px] w-[260px] rounded-full border-[36px] border-[#1b9ab8]/10"
        />
        <div className="relative z-10 min-w-0">
          <p className="mb-1 text-[13.5px] font-bold text-[#146592]">
            {firstName ? `Hi ${firstName}, here's where your application stands` : "Application Progress"}
          </p>
          <h1 className="font-display text-[24px] font-extrabold leading-tight tracking-tight text-[#0f1b3d] sm:text-[28px]">
            {o.job.title}
          </h1>
          <p className="mt-1 text-[14px] text-[#5d6985]">
            {tenant.name || "Talentra AI"}
            {o.job.location ? ` · ${o.job.location}` : ""}
          </p>
        </div>

        {/* Today Date Block (v19) */}
        <div className="relative z-10 ml-auto hidden shrink-0 text-right sm:block">
          <small className="block text-[13px] font-semibold text-[#5d6985]">{todayWeekday}</small>
          <strong className="block whitespace-nowrap font-display text-[22px] font-extrabold leading-tight text-[#0f1b3d]">
            {todayDate}
          </strong>
          <span className="mt-1 inline-block rounded-full border border-[#e3e8ef] bg-white px-3 py-0.5 text-[12px] font-bold text-[#146592]">
            ● Today
          </span>
        </div>
      </section>

      {/* Mobile Step Toggle + Full-Width 8-Step Application Rail */}
      {!o.closed && (
        <div>
          <button
            type="button"
            onClick={() => setRailOpen((v) => !v)}
            className="flex w-full items-center justify-between rounded-[14px] border border-[#e3e8ef] bg-white px-4 py-3 text-[14px] font-semibold text-[#0f1b3d] md:hidden"
          >
            <span>
              Step {currentIdx + 1} of {STAGE_STEPS.length}:{" "}
              <span className="font-normal text-[#5d6985]">{STAGE_STEPS[currentIdx]?.label}</span>
            </span>
            <span className="text-xs text-[#1a77a7]">{railOpen ? "Hide" : "Show"}</span>
          </button>

          <nav
            aria-label="Application progress"
            className={`rounded-[24px] border border-[#e3e8ef] bg-white px-4 py-5 shadow-xs ${railOpen ? "mt-2 block" : "hidden md:block"}`}
          >
            <ol className="grid grid-cols-1 gap-3 md:grid-cols-8 md:gap-0">
              {STAGE_STEPS.map((step, idx) => {
                const isDone = idx < currentIdx;
                const isHere = idx === currentIdx;
                return (
                  <li key={step.key} className="relative flex items-center gap-3 md:block md:px-1 md:text-center">
                    {idx < STAGE_STEPS.length - 1 && (
                      <span
                        aria-hidden
                        className={`hidden md:block absolute left-1/2 top-[19px] h-[3px] w-full ${
                          isDone ? "bg-[#bfe8d8]" : "bg-[#e3e8ef]"
                        }`}
                      />
                    )}
                    <span
                      className={`relative z-10 grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border-2 text-[12px] font-bold md:mx-auto md:mb-2 ${
                        isDone
                          ? "border-[#bfe8d8] bg-[#e6f7f1] text-[#0f7a55]"
                          : isHere
                            ? "border-[#1a77a7] bg-[#1a77a7] text-white shadow-[0_0_0_4px_#d3e8f2]"
                            : "border-[#d3dae5] bg-white text-[#8b95ad]"
                      }`}
                    >
                      {isDone ? <Check size={15} /> : idx + 1}
                    </span>
                    <div className="min-w-0">
                      <b className={`block text-[13px] leading-tight ${isDone || isHere ? "text-[#0f1b3d]" : "text-[#5d6985]"}`}>
                        {step.label}
                      </b>
                      <small
                        className={`block text-[11.5px] ${
                          isDone ? "text-[#0f7a55]" : isHere ? "font-semibold text-[#146592]" : "text-[#8b95ad]"
                        }`}
                      >
                        {isDone ? "Done" : isHere ? "You are here" : step.sub}
                      </small>
                    </div>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
      )}

      {/* Single Full-Width Workspace Card (v19) */}
      <section className="overflow-hidden rounded-[26px] border border-[#e3e8ef] bg-white shadow-[0_24px_60px_rgba(15,27,61,0.08)]">
        <div
          className="relative border-b border-[#e3e8ef] px-6 pb-6 pt-7 sm:px-8"
          style={{ background: "linear-gradient(120deg, #eaf4f9, #fff)" }}
        >
          <div className="hidden sm:grid absolute right-7 top-7 h-16 w-16 place-items-center rounded-[20px] bg-gradient-to-br from-[#1a77a7] to-[#1b9ab8] text-white shadow-[0_12px_26px_rgba(26,119,167,0.28)]">
            <Clock size={28} />
          </div>
          {pillLabel && (
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-semibold ${
                pillTone === "ok"
                  ? "bg-[#e6f7f1] text-[#0f7a55]"
                  : pillTone === "wait"
                    ? "bg-[#f1f4f8] text-[#5d6985]"
                    : "bg-[#eaf4f9] text-[#146592]"
              }`}
            >
              <i className="h-2 w-2 rounded-full bg-current" />
              {pillLabel}
            </span>
          )}
          <h2 className="mt-3.5 max-w-[24ch] font-display text-[24px] font-extrabold leading-tight text-[#0f1b3d] sm:text-[28px]">
            {nextTitle}
          </h2>
          <p className="mt-1.5 max-w-[60ch] text-[15px] text-[#5d6985]">{nextSub}</p>
          {chips.length > 0 && (
            <div className="mt-3.5 flex flex-wrap gap-2">
              {chips.map((c) => (
                <span
                  key={c}
                  className="rounded-full border border-[#e3e8ef] bg-white px-3 py-1 text-[13.5px] font-medium text-[#1d2a4a]"
                >
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Stage-specific Body */}
        <div className="px-6 py-6 sm:px-8">
          {currentIdx === 1 && !o.closed && (
            <div className="grid grid-cols-1 overflow-hidden rounded-[20px] border border-[#e3e8ef] bg-gradient-to-r from-white to-[#eaf4f9] sm:grid-cols-2">
              <div className="flex items-center gap-3.5 px-5 py-5">
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-[#eaf4f9] text-[#1a77a7]">
                  <Calendar size={20} />
                </span>
                <div>
                  <span className="block text-[13px] text-[#5d6985]">Submitted</span>
                  <b className="block font-semibold text-[#0f1b3d]">
                    {o.submittedAt ? f.date(o.submittedAt) : todayDate}
                  </b>
                </div>
              </div>
              <div className="flex items-center gap-3.5 border-t border-[#e3e8ef] px-5 py-5 sm:border-l sm:border-t-0">
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-[#eaf4f9] text-[#1a77a7]">
                  <Check size={20} />
                </span>
                <div>
                  <span className="block text-[13px] text-[#5d6985]">What you need to do</span>
                  <b className="block font-semibold text-[#0f1b3d]">Nothing for now</b>
                </div>
              </div>
            </div>
          )}

          {currentIdx === 2 && action.type !== "AWAIT_ASSESSMENT_REVIEW" && !o.closed && (
            <div>
              <h3 className="font-display text-[15px] font-bold text-[#0f1b3d]">Before you start</h3>
              <p className="mt-1.5 text-[14px] text-[#5d6985]">
                Use a laptop with a steady connection. The assessment timer starts when you press Start and cannot be paused.
              </p>
            </div>
          )}

          {currentIdx === 6 && !o.closed && (
            <div>
              <div className="mb-3.5 h-1.5 overflow-hidden rounded-full bg-[#e3e8ef]">
                <div
                  className="h-full bg-gradient-to-r from-[#1a77a7] to-[#1b9ab8] transition-all duration-300"
                  style={{ width: `${reqDocs.length > 0 ? Math.round((verifiedDocsCount / reqDocs.length) * 100) : 0}%` }}
                />
              </div>
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {docRows.map((d) => {
                  const isOk = d.status === "VERIFIED" || d.status === "APPROVED";
                  const isChecking = d.status === "SUBMITTED" || d.status === "UPLOADED";
                  return (
                    <li
                      key={d.id}
                      className="flex items-center justify-between gap-3 rounded-[16px] border border-[#e3e8ef] p-4"
                    >
                      <div className="min-w-0">
                        <b className="block text-[14.5px] font-semibold text-[#0f1b3d]">
                          {d.title}
                          {d.optional && <span className="ml-1 font-normal text-[13px] text-[#5d6985]">· optional</span>}
                        </b>
                        <span className="block text-[13.5px] text-[#5d6985]">{d.desc}</span>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[12.5px] font-semibold ${
                          isOk
                            ? "bg-[#e6f7f1] text-[#0f7a55]"
                            : isChecking
                              ? "bg-[#eaf4f9] text-[#146592]"
                              : "bg-[#f1f4f8] text-[#5d6985]"
                        }`}
                      >
                        {isOk ? "Verified" : isChecking ? "Checking" : "Pending"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {currentIdx === 7 && !o.closed && (
            <div className="grid grid-cols-1 overflow-hidden rounded-[20px] border border-[#e3e8ef] bg-gradient-to-r from-white to-[#eaf4f9] md:grid-cols-4">
              <div className="flex items-center gap-3 px-4 py-5">
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-[#eaf4f9] text-[#1a77a7]">
                  <Calendar size={19} />
                </span>
                <div>
                  <span className="block text-[13px] text-[#5d6985]">Start</span>
                  <b className="block text-[14px] font-semibold text-[#0f1b3d]">Confirmed</b>
                </div>
              </div>
              <div className="flex items-center gap-3 border-t border-[#e3e8ef] px-4 py-5 md:border-l md:border-t-0">
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-[#eaf4f9] text-[#1a77a7]">
                  <Pin size={19} />
                </span>
                <div>
                  <span className="block text-[13px] text-[#5d6985]">Where</span>
                  <b className="block text-[14px] font-semibold text-[#0f1b3d]">
                    {o.job.location || tenant.name || "Office"}
                  </b>
                </div>
              </div>
              <div className="flex items-center gap-3 border-t border-[#e3e8ef] px-4 py-5 md:border-l md:border-t-0">
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-[#eaf4f9] text-[#1a77a7]">
                  <User size={19} />
                </span>
                <div>
                  <span className="block text-[13px] text-[#5d6985]">Ask for</span>
                  <b className="block text-[14px] font-semibold text-[#0f1b3d]">Reception &amp; HR Team</b>
                </div>
              </div>
              <div className="flex items-center gap-3 border-t border-[#e3e8ef] px-4 py-5 md:border-l md:border-t-0">
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-[#eaf4f9] text-[#1a77a7]">
                  <Shield size={19} />
                </span>
                <div>
                  <span className="block text-[13px] text-[#5d6985]">Bring</span>
                  <b className="block text-[14px] font-semibold text-[#0f1b3d]">Government photo ID</b>
                </div>
              </div>
            </div>
          )}

          {afterText && (
            <p className="mt-5 border-t border-[#e3e8ef] pt-4 text-[14px] text-[#5d6985]">
              <b className="text-[#0f1b3d]">After this:</b> {afterText}
            </p>
          )}
        </div>

        {/* Bottom Action Bar */}
        {(bottomLeft || nextHref) && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#e3e8ef] bg-[#fbfcfd] px-6 py-4 sm:px-8">
            <div className="text-[14.5px] text-[#5d6985]">{bottomLeft}</div>
            <div className="ml-auto flex items-center gap-2.5">
              {nextHref && (
                <Link
                  to={nextHref}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-gradient-to-r from-[#1a77a7] to-[#146592] px-6 py-2.5 text-[14.5px] font-semibold text-white no-underline shadow-[0_6px_16px_rgba(26,119,167,0.28)] transition hover:-translate-y-0.5"
                >
                  {nextCta}
                </Link>
              )}
            </div>
          </div>
        )}
      </section>

      {canWithdraw && (
        <section className="px-1">
          {!confirming ? (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="text-[13.5px] font-medium text-[#5d6985] underline underline-offset-4 hover:text-[#c2362f] cursor-pointer"
            >
              {t("overview.withdraw")}
            </button>
          ) : (
            <div className="flex flex-col gap-3 rounded-2xl border border-danger-line bg-danger-soft p-4">
              <p className="text-sm text-danger">{t("overview.withdrawConfirm")}</p>
              <div className="flex flex-wrap gap-2">
                <Button className="bg-danger text-white hover:brightness-95" loading={withdraw.isPending} onClick={() => withdraw.mutate()}>
                  {t("overview.withdrawYes")}
                </Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  {t("common.cancel")}
                </Button>
              </div>
              <InlineError error={withdraw.error} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
