import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { useMe, useOverview, useProfile, useWithdraw } from "@/api/hooks";
import { Updates } from "@/components/journey/Updates";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { ErrorState, InlineError, PageLoader } from "@/components/ui/feedback";
import { Arrow, Check, Clock, File, Pin } from "@/components/ui/icons";
import { useFormat } from "@/lib/format";

const STAGE_STEPS = [
  { key: "applied", label: "Applied", sub: "Submitted" },
  { key: "review", label: "In review", sub: "Screening" },
  { key: "assessment", label: "Assessment", sub: "Round 1 MCQ" },
  { key: "livetask", label: "Live task", sub: "Round 2 Code" },
  { key: "interview", label: "Interview", sub: "Final Round" },
  { key: "offer", label: "Offer", sub: "Review & sign" },
  { key: "onboarding", label: "Onboarding", sub: "Documents" },
  { key: "firstday", label: "First day", sub: "Joining" },
] as const;

export function OverviewPage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const f = useFormat();
  const { appId = "" } = useParams();
  const me = useMe();
  const profile = useProfile(tenant.slug);
  const q = useOverview(tenant.slug, appId);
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
    return 0;
  })();
  const progressPct = Math.round(((currentIdx + 1) / STAGE_STEPS.length) * 100);

  let pillLabel = "Active";
  let pillTone: "primary" | "wait" | "ok" = "primary";
  let nextTitle = "The hiring team is reviewing your application";
  let nextSub = "We'll notify you as soon as the next stage opens.";
  let nextHref: string | null = null;
  let nextCta = "";
  let keyDateLabel = "Application Reference";
  let keyDateValue = o.reference;

  if (o.closed || action.type === "CLOSED") {
    pillLabel = action.type === "CLOSED" && action.reason === "WITHDRAWN" ? "Withdrawn" : "Closed";
    pillTone = "wait";
    nextTitle = action.type === "CLOSED" && action.reason === "WITHDRAWN" ? "Application withdrawn" : "Application closed";
    nextSub =
      action.type === "CLOSED" && action.reason === "WITHDRAWN"
        ? "You withdrew this application."
        : "This application is closed. Thank you for your interest.";
  } else if (action.type === "TAKE_ASSESSMENT") {
    pillLabel = "Action required";
    nextTitle = action.title || "Complete Round 1 Assessment";
    nextSub = `Complete your proctored MCQ assessment before ${f.dateTime(action.dueAt)}.`;
    nextHref = `${base}/assessments/${action.inviteId}`;
    nextCta = "Start assessment →";
    keyDateLabel = "Assessment Due";
    keyDateValue = f.dateTime(action.dueAt);
  } else if (currentIdx === 3) {
    pillLabel = "Round 2 Ready";
    nextTitle = "Complete Round 2 Live Coding Task";
    nextSub = "Open the multi-language code editor, run sample test cases, and submit your solution.";
    nextHref = `${base}/assessments/round-2?round=2`;
    nextCta = "Open Live Task →";
  } else if (o.stage === "ASSESSMENT") {
    pillLabel = "Ready";
    nextTitle = "Complete Round 1 Assessment";
    nextSub = "Your Round 1 proctored assessment is ready to start immediately.";
    nextHref = `${base}/assessments/invite-${o.id}`;
    nextCta = "Start assessment →";
  } else if (o.stage === "IN_REVIEW" || o.stage === "SHORTLISTED") {
    pillLabel = "Next step";
    nextTitle = "Complete your Screening Test";
    nextSub = "Answer the screening questions to qualify for Round 1 Assessment.";
    nextHref = `${base}/screening`;
    nextCta = "Start screening test →";
  } else if (action.type === "BOOK_INTERVIEW" || action.type === "ATTEND_INTERVIEW") {
    pillLabel = action.type === "ATTEND_INTERVIEW" ? "Scheduled" : "Book slot";
    nextTitle = action.type === "BOOK_INTERVIEW" ? "Book your Final Interview slot" : "Join your scheduled Final Interview";
    nextSub =
      action.type === "ATTEND_INTERVIEW"
        ? `Your interview is scheduled for ${f.dateTime(action.startsAt)}.`
        : "Choose an available time slot with the hiring team.";
    nextHref = `${base}/interviews`;
    nextCta = action.type === "BOOK_INTERVIEW" ? "Book Interview →" : "Open Interview →";
    if (action.type === "ATTEND_INTERVIEW") {
      keyDateLabel = "Interview Time";
      keyDateValue = f.dateTime(action.startsAt);
    }
  } else if (action.type === "RESPOND_TO_OFFER") {
    pillLabel = "Offer ready";
    pillTone = "ok";
    nextTitle = "Review & sign your formal job offer";
    nextSub = `Please review your compensation breakup and respond by ${f.date(action.respondBy)}.`;
    nextHref = `${base}/offer`;
    nextCta = "Review Offer Letter →";
    keyDateLabel = "Respond By";
    keyDateValue = f.date(action.respondBy);
  } else if (action.type === "COMPLETE_ONBOARDING" || action.type === "READY_TO_START") {
    pillLabel = action.type === "READY_TO_START" ? "Onboarded" : "Documents pending";
    pillTone = action.type === "READY_TO_START" ? "ok" : "primary";
    nextTitle = action.type === "READY_TO_START" ? "All set for your first day" : "Complete your onboarding checklist";
    nextSub =
      action.type === "COMPLETE_ONBOARDING"
        ? `${action.pending} onboarding document${action.pending === 1 ? "" : "s"} need your upload.`
        : "Your onboarding documents and joining date are confirmed.";
    nextHref = `${base}/onboarding`;
    nextCta = "Open Onboarding →";
  } else if (action.type === "AWAIT_ASSESSMENT_REVIEW") {
    pillLabel = "Under review";
    pillTone = "wait";
    nextTitle = "Assessment submitted";
    nextSub = "Your answers and integrity summary are with the hiring team.";
  }

  const advancedStages = ["OFFER", "SELECTED", "ONBOARDING", "HIRED"];
  const r1Done = currentIdx >= 3 || advancedStages.includes(st);
  const r2Done = currentIdx >= 4 || advancedStages.includes(st);
  const r3Done = currentIdx >= 5 || advancedStages.includes(st);

  const roundCards = [
    {
      num: "Round 1",
      title: "Proctored Assessment",
      status: r1Done ? "Completed" : currentIdx === 2 ? "Ready" : "Pending",
      done: r1Done,
      to: `${base}/assessments`,
    },
    {
      num: "Round 2",
      title: "Live Coding Task",
      status: r2Done ? "Completed" : currentIdx === 3 ? "Ready" : "Upcoming",
      done: r2Done,
      to: `${base}/assessments/round-2?round=2`,
    },
    {
      num: "Round 3",
      title: "Final Interview",
      status: r3Done ? "Completed" : currentIdx === 4 ? "Scheduled" : "Upcoming",
      done: r3Done,
      to: `${base}/interviews`,
    },
  ];

  const tipsForStage =
    currentIdx <= 2
      ? [
          "Ensure your webcam, microphone, and screen sharing permissions are ready.",
          "Sit in a well-lit, quiet space with your face centered in the frame.",
          "Review all answers on the final summary screen before submitting.",
        ]
      : currentIdx === 3
        ? [
            "You can switch between Python, JavaScript, TypeScript, Java, C++, and React.",
            "Run sample test cases anytime to inspect stdout and pass/fail checks.",
            "Submit your solution before the timer ends to advance to Final Interview.",
          ]
        : currentIdx === 4
          ? [
              "Book a time slot that fits your schedule and join 5 minutes early.",
              "Check your camera and audio setup prior to joining the video room.",
              "Keep your project walkthrough and architecture decisions handy.",
            ]
          : [
              "Review your compensation breakup carefully before signing your offer.",
              "Upload clear PDF/JPG/PNG copies of your verification documents.",
              "Confirm or request your preferred joining date directly in Onboarding.",
            ];

  return (
    <div className="space-y-5">
      {/* Role Header Card with Circular Progress Ring */}
      <section
        className="relative flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-[28px] border border-white px-7 py-6 shadow-[0_20px_50px_rgba(26,119,167,0.12)] sm:px-9"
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
          <div className="mt-2 flex flex-wrap items-center gap-3 text-[13.5px] text-[#5d6985]">
            <span className="font-semibold text-[#1d2a4a]">{tenant.name || "Talentra AI"}</span>
            {o.job.location && (
              <span className="inline-flex items-center gap-1">
                <Pin size={13} /> {o.job.location}
              </span>
            )}
            <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[12px] font-semibold text-[#146592] border border-[#d3e8f2]">
              Ref: {o.reference}
            </span>
          </div>
        </div>

        {/* Circular Progress Ring */}
        <div
          className="relative z-10 hidden h-[92px] w-[92px] shrink-0 place-items-center rounded-full sm:grid"
          style={{
            background: `conic-gradient(#1b9ab8 ${progressPct}%, #e3e8ef 0)`,
          }}
          aria-label={`Step ${currentIdx + 1} of ${STAGE_STEPS.length}`}
        >
          <div className="grid h-[74px] w-[74px] place-content-center rounded-full bg-white text-center">
            <b className="font-display text-[20px] font-extrabold leading-none text-[#0f1b3d]">
              {currentIdx + 1}/{STAGE_STEPS.length}
            </b>
            <small className="mt-0.5 text-[10.5px] font-medium text-[#5d6985]">Steps</small>
          </div>
        </div>
      </section>

      {/* Mobile Step Toggle + 8-Step Application Rail */}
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
                        {isDone ? "Done" : isHere ? "Current" : step.sub}
                      </small>
                    </div>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
      )}

      {/* Main 2-Column Workspace + Sidebar */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          {/* Primary Workspace Card */}
          <section className="overflow-hidden rounded-[26px] border border-[#e3e8ef] bg-white shadow-[0_24px_60px_rgba(15,27,61,0.08)]">
            <div
              className="relative border-b border-[#e3e8ef] px-6 pb-6 pt-7 sm:px-8"
              style={{ background: "linear-gradient(120deg, #eaf4f9, #fff)" }}
            >
              <div className="hidden sm:grid absolute right-7 top-7 h-14 w-14 place-items-center rounded-[18px] bg-gradient-to-br from-[#1a77a7] to-[#1b9ab8] text-white shadow-[0_12px_26px_rgba(26,119,167,0.28)]">
                <Clock size={26} />
              </div>
              <span
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[12.5px] font-semibold ${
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
              <h2 className="mt-3.5 max-w-[26ch] font-display text-[24px] font-extrabold leading-tight text-[#0f1b3d] sm:text-[27px]">
                {nextTitle}
              </h2>
              <p className="mt-1.5 max-w-[60ch] text-[14.5px] text-[#5d6985]">{nextSub}</p>
            </div>

            {/* Round Summary Grid inside Workspace Card */}
            {!o.closed && (
              <div className="px-6 py-6 sm:px-8">
                <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-[#5d6985]">
                  Hiring Rounds
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {roundCards.map((rc) => (
                    <Link
                      key={rc.num}
                      to={rc.to}
                      className="flex items-center justify-between gap-2 rounded-[16px] border border-[#e3e8ef] bg-[#f5f7f9] p-3.5 no-underline transition hover:border-[#1a77a7] hover:bg-white"
                    >
                      <div className="min-w-0">
                        <span className="block text-[11px] font-semibold text-[#5d6985]">{rc.num}</span>
                        <strong className="block truncate text-[13.5px] font-bold text-[#0f1b3d]">{rc.title}</strong>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          rc.done
                            ? "bg-[#e6f7f1] text-[#0f7a55]"
                            : rc.status === "Ready" || rc.status === "Scheduled"
                              ? "bg-[#eaf4f9] text-[#146592]"
                              : "bg-white text-[#5d6985] border border-[#e3e8ef]"
                        }`}
                      >
                        {rc.status}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Bottom Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#e3e8ef] bg-[#fbfcfd] px-6 py-4 sm:px-8">
              <div className="text-[13.5px] text-[#5d6985]">
                Stage: <b className="text-[#0f1b3d]">{STAGE_STEPS[currentIdx]?.label}</b>
              </div>
              {nextHref && (
                <Link
                  to={nextHref}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-gradient-to-r from-[#1a77a7] to-[#146592] px-6 py-2.5 text-[14px] font-semibold text-white no-underline shadow-[0_6px_16px_rgba(26,119,167,0.28)] transition hover:-translate-y-0.5"
                >
                  {nextCta}
                </Link>
              )}
            </div>
          </section>

          {/* Updates Timeline Card */}
          <section className="rounded-[22px] border border-[#e3e8ef] bg-white p-6 shadow-xs" aria-labelledby="up-h">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="up-h" className="font-display text-[17px] font-bold text-[#0f1b3d]">
                {t("overview.updates")}
              </h2>
              <span className="text-xs text-[#5d6985]">{t("overview.newestFirst")}</span>
            </div>
            <Updates events={o.events || []} />
          </section>
        </div>

        {/* Right Sidebar (320px) */}
        <aside className="space-y-4">
          {/* Tips & Key Date Box */}
          <div className="rounded-[22px] border border-[#e3e8ef] bg-white p-5">
            <h3 className="font-display text-[16px] font-bold text-[#0f1b3d] mb-2.5">What helps right now</h3>
            <ul className="space-y-2 text-[13.5px] text-[#5d6985]">
              {tipsForStage.map((tip) => (
                <li key={tip} className="flex items-start gap-2.5">
                  <span className="font-extrabold text-[#1b9ab8]">✓</span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
            <div
              className="mt-4 rounded-[16px] px-4 py-3.5"
              style={{ background: "linear-gradient(120deg, #eaf4f9, #e3f4f5)" }}
            >
              <small className="block text-[11.5px] font-bold text-[#146592]">{keyDateLabel}</small>
              <b className="text-[15px] font-bold text-[#0f1b3d]">{keyDateValue}</b>
            </div>
          </div>

          {/* Quick Sections */}
          <section className="rounded-[22px] border border-[#e3e8ef] bg-white p-5" aria-labelledby="sec-h">
            <h2 id="sec-h" className="font-display text-[16px] font-bold text-[#0f1b3d] mb-2">
              Your sections
            </h2>
            {[
              { label: "Screening questions", to: `${base}/screening` },
              { label: "Round 1 Assessment", to: `${base}/assessments` },
              { label: "Round 2 Live Coding", to: `${base}/assessments/round-2?round=2` },
              { label: "Final Interviews", to: `${base}/interviews` },
              { label: "Offer letter", to: `${base}/offer` },
              { label: "Onboarding", to: `${base}/onboarding` },
            ].map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-semibold text-[#0f1b3d] no-underline transition-colors hover:bg-[#f5f7f9]"
              >
                <span>{item.label}</span>
                <Arrow size={14} className="text-[#5d6985]" />
              </Link>
            ))}
          </section>

          {canWithdraw && (
            <section className="px-1">
              {!confirming ? (
                <Button variant="danger" onClick={() => setConfirming(true)}>
                  {t("overview.withdraw")}
                </Button>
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
        </aside>
      </div>
    </div>
  );
}
