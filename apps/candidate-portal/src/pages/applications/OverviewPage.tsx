import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  useBookSlot,
  useInterview,
  useMe,
  useOffer,
  useOnboarding,
  useOverview,
  useProfile,
  useUpdateTimezone,
  useUploadOnboardingFile,
  useWithdraw,
} from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { ErrorState, InlineError, PageLoader } from "@/components/ui/feedback";
import { Calendar, Check, Clock, File, Pin, Shield, User, Video } from "@/components/ui/icons";
import { useFormat } from "@/lib/format";
import {
  browserTimeZone,
  getStoredTimeZone,
  resolveTimeZone,
  setStoredTimeZone,
  timezoneOptions,
  tzShortName,
} from "@/lib/timezones";
import { v19AnimateContainer } from "@/lib/v19Motion";
import { ApiError } from "@/lib/api";

const STAGE_STEPS = [
  { key: "applied", label: "Applied", sub: "" },
  { key: "review", label: "In review", sub: "" },
  { key: "assessment", label: "Assessment", sub: "Round 1" },
  { key: "livetask", label: "Live task", sub: "Round 2" },
  { key: "interview", label: "Interview", sub: "Round 3" },
  { key: "offer", label: "Offer", sub: "" },
  { key: "onboarding", label: "Onboarding", sub: "" },
  { key: "firstday", label: "First day", sub: "" },
] as const;

const V19_STAGE_ICON_PATHS: Record<number, string> = {
  1: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16 16l4 4",
  2: "M5 3h14v18H5zM8 9l2 2 5-5M8 16h8",
  3: "M8 8l-4 4 4 4M16 8l4 4-4 4",
  4: "M4 5h16v11H9l-5 4z",
  5: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C8 1 3 6 12 7c9-1 4-6 0 0",
  6: "M12 16V4M7 9l5-5 5 5M5 20h14",
  7: "M5 21V4h13l-3 4 3 4H5",
};

const V19_DEFAULT_DOCS = [
  { key: "GOVT_ID", title: "Government photo ID", desc: "Passport, Aadhaar or driving licence (front and back).", optional: false },
  { key: "SIGNED_NDA", title: "Signed NDA", desc: "Download, sign and upload the NDA from your offer email.", optional: false },
  { key: "BANK_DETAILS", title: "Bank details form", desc: "For payroll. Upload the completed form as PDF.", optional: false },
  { key: "EDUCATION", title: "Education certificates", desc: "Highest degree certificate.", optional: true },
] as const;

function WordText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\s+)/).map((part, idx) =>
        part.trim() ? (
          <span key={idx} className="wd">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

function downloadIcs(title: string, startsAtIso?: string, endsAtIso?: string, location?: string) {
  const start = startsAtIso ? new Date(startsAtIso) : new Date(Date.now() + 2 * 86400000);
  const end = endsAtIso ? new Date(endsAtIso) : new Date(start.getTime() + 60 * 60000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Talentra AI//Candidate Portal//EN",
    "BEGIN:VEVENT",
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${title}`,
    location ? `LOCATION:${location}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

export function OverviewPage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const f = useFormat();
  const navigate = useNavigate();
  const { appId = "" } = useParams();
  const me = useMe("candidate");
  const profile = useProfile(tenant.slug);
  const q = useOverview(tenant.slug, appId);
  const offer = useOffer(tenant.slug, appId);
  const onboarding = useOnboarding(tenant.slug, appId);
  const withdraw = useWithdraw(tenant.slug, appId);
  const uploadDoc = useUploadOnboardingFile(tenant.slug, appId);
  const updateTimezone = useUpdateTimezone("candidate");
  const [slotTimeZone, setSlotTimeZone] = useState<string>(() =>
    resolveTimeZone(me.data?.timezone, getStoredTimeZone(), browserTimeZone(), tenant.timezone),
  );
  const userPickedTzRef = useRef(false);

  useEffect(() => {
    if (!userPickedTzRef.current && me.data?.timezone) {
      setSlotTimeZone(resolveTimeZone(me.data.timezone, tenant.timezone));
    }
  }, [me.data?.timezone, tenant.timezone]);

  const tzList = useMemo(
    () => timezoneOptions([slotTimeZone, me.data?.timezone, tenant.timezone]),
    [slotTimeZone, me.data?.timezone, tenant.timezone],
  );

  const handleChangeTimeZone = (nextTz: string) => {
    userPickedTzRef.current = true;
    setSlotTimeZone(nextTz);
    setStoredTimeZone(nextTz);
    setSelectedSlotId(null);
    if (me.data) updateTimezone.mutate(nextTz);
  };

  const [confirming, setConfirming] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localBookedSlot, setLocalBookedSlot] = useState<{
    id: string;
    startsAt: string;
    endsAt: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadTaskIdRef = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const o = q.data;
  const action = o?.nextAction;
  const activeRoundId =
    action?.type === "BOOK_INTERVIEW" || action?.type === "ATTEND_INTERVIEW"
      ? action.roundId
      : "";
  const interviewQuery = useInterview(tenant.slug, activeRoundId);
  const bookSlot = useBookSlot(tenant.slug, activeRoundId, appId);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? "" : cur)), 3500);
  };

  useEffect(() => {
    v19AnimateContainer(rootRef.current);
  }, [o?.id, o?.stage]);

  const slotDays = useMemo(() => {
    const rawSlots = interviewQuery.data?.slots || [];
    const byDay = new Map<
      string,
      {
        dayName: string;
        dayNum: string;
        monthName: string;
        slots: Array<{
          id: string;
          startsAt: string;
          endsAt: string;
          startLabel: string;
          endLabel: string;
          available: boolean;
          reason: "FULL" | "CLASH" | null;
          seatsLeft: number | null;
        }>;
      }
    >();
    for (const sl of rawSlots) {
      const d = new Date(sl.startsAt);
      const key = d.toLocaleDateString("en-CA", { timeZone: slotTimeZone });
      if (!byDay.has(key)) {
        byDay.set(key, {
          dayName: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: slotTimeZone }),
          dayNum: d.toLocaleDateString("en-GB", { day: "2-digit", timeZone: slotTimeZone }),
          monthName: d.toLocaleDateString("en-GB", { month: "short", timeZone: slotTimeZone }),
          slots: [],
        });
      }
      const end = new Date(sl.endsAt);
      byDay.get(key)!.slots.push({
        id: sl.id,
        startsAt: sl.startsAt,
        endsAt: sl.endsAt,
        startLabel: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: slotTimeZone }).toLowerCase(),
        endLabel: end.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: slotTimeZone }).toLowerCase(),
        available: sl.available !== false,
        reason: sl.unavailableReason ?? null,
        seatsLeft: typeof sl.seatsLeft === "number" ? sl.seatsLeft : null,
      });
    }
    return Array.from(byDay.values()).slice(0, 10);
  }, [interviewQuery.data?.slots, slotTimeZone]);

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
  const actionIsRound2 =
    (action?.type === "BOOK_INTERVIEW" || action?.type === "ATTEND_INTERVIEW") &&
    /round\s*2|live\s*task/i.test(action.title || "");
  const queryIsRound2 =
    interviewQuery.data?.sequence === 2 ||
    /round\s*2|live\s*task/i.test(interviewQuery.data?.title || "");
  const heldRound = o.rounds?.rounds?.find((r) => r.status === "ON_HOLD") ?? null;
  const currentRoundFromServer =
    o.rounds?.rounds?.some((r) => r.started) && o.rounds.currentRound >= 1
      ? Math.min(4, 1 + o.rounds.currentRound)
      : null;

  const currentIdx = (() => {
    if (st === "HIRED") return 7;
    if (st === "ONBOARDING") return 6;
    if (st === "OFFER" || st === "SELECTED") return 5;
    if (st === "ON_HOLD") {
      if (heldRound) return Math.min(4, 1 + heldRound.round);
      if (currentRoundFromServer !== null) return currentRoundFromServer;
      return 1;
    }
    if (st === "DRAFT" || st === "SUBMITTED" || st === "IN_REVIEW" || st === "UNDER_REVIEW" || st === "REJECTED") return 1;
    if (o.rounds?.completed) return 5;
    if (currentRoundFromServer !== null) return currentRoundFromServer;
    if (st === "ROUND3_PENDING_FINAL_HR_APPROVAL") return 4;
    if (st === "ROUND2_PENDING_HR_APPROVAL") return 3;
    if (st === "ROUND1_PENDING_HR_APPROVAL") return 2;
    if (actionIsRound2 || action?.type === "TAKE_LIVE_TASK") return 3;
    if (st.includes("ROUND_2") || st.includes("LIVE_TASK") || st === "ROUND_1_PASSED" || (st === "INTERVIEW" && (actionIsRound2 || queryIsRound2))) return 3;
    if (st.includes("FINAL") || st.includes("ROUND_3") || st === "INTERVIEW") return 4;
    if (
      st === "ASSESSMENT" ||
      st === "SCREENING_TEST" ||
      st === "SHORTLISTED" ||
      st === "TEST_SUBMITTED" ||
      st === "ASSESSMENT_SUBMITTED"
    ) {
      return 2;
    }
    if (st === "IN_REVIEW" || st === "UNDER_REVIEW" || st === "REJECTED") return 1;
    return 1;
  })();

  const now = new Date();
  const todayWeekday = now.toLocaleDateString("en-GB", { weekday: "long" });
  const todayDate = now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const appliedDateShort = o.submittedAt
    ? new Date(o.submittedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
    : "";

  const interviewClosedOrDone =
    o.sections?.interviews === "done" ||
    interviewQuery.data?.status === "COMPLETED" ||
    interviewQuery.data?.status === "CANCELLED";
  const bookedStartIso = interviewClosedOrDone
    ? null
    : (action?.type === "ATTEND_INTERVIEW" ? action.startsAt : null) ||
      interviewQuery.data?.scheduledStart ||
      localBookedSlot?.startsAt ||
      null;
  const bookedEndIso = interviewClosedOrDone
    ? null
    : (action?.type === "ATTEND_INTERVIEW" ? action.endsAt : null) ||
      interviewQuery.data?.scheduledEnd ||
      localBookedSlot?.endsAt ||
      null;
  const isSlotBooked = Boolean(bookedStartIso);

  let pillLabel = "Waiting on Talentra";
  let pillTone: "primary" | "wait" | "ok" = "wait";
  let nextTitle = "A recruiter is reviewing your application";
  let nextSub = "We'll email you and update this page as soon as there's news. Nothing is rejected automatically.";
  let chips: string[] = [];
  let bottomLeft: React.ReactNode = "Nothing to do right now. You can close this page.";
  let nextHref: string | null = null;
  let nextCta = "";
  let afterText = "";

  if (o.screening === "CHECKING") {
    pillLabel = "Checking your application";
    pillTone = "wait";
    nextTitle = "We're checking your application";
    nextSub = "This takes about a minute. If you're moved to the next step, your assessment appears right here; there's no need to refresh.";
    bottomLeft = "You can stay on this page or close it; we'll also email you.";
  } else if (o.screening === "REVIEW" && !o.closed && (o.stage === "IN_REVIEW" || o.stage === "SUBMITTED" || o.stage === "ON_HOLD")) {
    pillLabel = "Waiting on Talentra";
    pillTone = "wait";
    nextTitle = "Thank you for applying";
    nextSub = "Our team will review your application and let you know by email.";
    bottomLeft = "Nothing to do right now. You can close this page.";
  } else if (o.closed || action?.type === "CLOSED") {
    pillLabel = action?.type === "CLOSED" && action.reason === "WITHDRAWN" ? "Withdrawn" : "Closed";
    pillTone = "wait";
    nextTitle = action?.type === "CLOSED" && action.reason === "WITHDRAWN" ? "Application withdrawn" : "Application closed";
    nextSub =
      action?.type === "CLOSED" && action.reason === "WITHDRAWN"
        ? "You withdrew this application."
        : "This application is closed. Thank you for your interest.";
    bottomLeft = "";
  } else if (o.stage === "ON_HOLD") {
    const heldLabel =
      currentIdx === 4
        ? "Interview"
        : currentIdx === 3
          ? "Live task"
          : currentIdx === 2
            ? "Assessment"
            : "Application";
    pillLabel = "On hold";
    pillTone = "wait";
    nextTitle = `${heldLabel} placed on hold`;
    nextSub =
      `Your ${heldLabel.toLowerCase()} is currently on hold for hiring team review. You cannot retake it unless HR resumes your session.`;
    bottomLeft = "Nothing to do right now. We will notify you once reviewed.";
    nextHref = null;
    nextCta = "";
  } else if (action?.type === "TAKE_ASSESSMENT") {
    pillLabel = `Your turn · Closes ${f.dateTime(action.dueAt)}`;
    pillTone = "primary";
    nextTitle = action.title ? `Complete “${action.title}”` : "Complete Round 1 Assessment";
    nextSub = "Round 1 is an online assessment. Start when you have an uninterrupted block of time.";
    chips = [`${action.durationMinutes || 45} min once you start`, "Online", `Closes ${f.dateTime(action.dueAt)}`];
    nextHref = `${base}/assessments/${action.inviteId}`;
    nextCta = "Start assessment";
    bottomLeft = "";
  } else if (action?.type === "TAKE_LIVE_TASK") {
    const kind = action.domain === "CHEMICAL" ? "process-control simulation" : "live coding task";
    pillTone = action.ready ? "primary" : "wait";
    const notOpenYet = !action.started && action.opensAt !== null && new Date(action.opensAt) > new Date();
    pillLabel = action.ready
      ? notOpenYet
        ? `Booked · Opens ${f.dateTime(action.opensAt!)}`
        : action.dueAt
          ? `Your turn · Closes ${f.dateTime(action.dueAt)}`
          : "Your turn"
      : "Preparing";
    nextTitle = action.ready
      ? action.started
        ? "Finish your Round 2 live task"
        : `Round 2: ${action.title || "Live task"}`
      : "Preparing your Round 2 live task";
    nextSub = action.ready
      ? `A proctored ${kind}, checked automatically against test cases. Proctoring works like Round 1: camera, microphone, screen sharing and tab switches are monitored.`
      : "You passed Round 1. Your personalised task is being generated and the link will be emailed to you shortly.";
    chips = [`${action.durationMinutes} min once you start`, "Proctored", action.domain === "CHEMICAL" ? "Live simulation" : "Test cases"];
    nextHref = action.ready ? `${base}/assessments/round-2?round=2` : null;
    nextCta = action.ready ? (action.started ? "Resume live task" : "Open live task") : "";
    bottomLeft = action.ready ? "" : "This page updates on its own when the task is ready.";
    afterText = "";
  } else if (currentIdx === 3 && (o.stage === "ROUND2_PENDING_HR_APPROVAL" || action?.type === "AWAIT_DECISION")) {
    const r2Started = Boolean(o.rounds?.rounds?.find((r) => r.round === 2)?.started);
    const r2Submitted = o.stage === "ROUND2_PENDING_HR_APPROVAL" || r2Started;
    pillLabel = r2Submitted ? "Under review" : "Preparing";
    pillTone = "wait";
    nextTitle = r2Submitted ? "Live task submitted" : "Preparing your Round 2 live task";
    nextSub = r2Submitted
      ? "Your live task has been submitted and is with the hiring team for review. We'll notify you once there's an update."
      : "You passed Round 1. Your Round 2 live task is being prepared and will appear here shortly.";
    chips = [];
    nextHref = null;
    nextCta = "";
    bottomLeft = "Nothing to do right now.";
    afterText = "";
  } else if (currentIdx === 3) {
    if (isSlotBooked) {
      pillLabel = "Booked";
      pillTone = "ok";
      nextTitle = "Your live task is booked";
      nextHref = `${base}/assessments/round-2?round=2`;
      nextCta = "Open live task";
    } else if (slotDays.length > 0) {
      pillLabel = "";
      pillTone = "primary";
      nextTitle = "Choose a time for your live task";
      nextHref = null;
      nextCta = "";
    } else {
      pillLabel = "";
      pillTone = "primary";
      nextTitle = "Your live task is ready";
      nextHref = `${base}/assessments/round-2?round=2`;
      nextCta = "Open live task";
    }
    nextSub = "Round 2. Solve a real engineering problem in the proctored coding workspace.";
    chips = ["60 min", "Proctored", "Live coding"];
    bottomLeft = "";
    afterText = "";
  } else if (o.stage === "ASSESSMENT" || action?.type === "AWAIT_ASSESSMENT_REVIEW") {
    if (action?.type === "AWAIT_ASSESSMENT_REVIEW") {
      pillLabel = "Under review";
      pillTone = "wait";
      nextTitle = "Assessment submitted";
      nextSub = "Your answers and integrity summary are with the hiring team.";
      bottomLeft = "Nothing else to do here.";
    } else {
      pillLabel = "Preparing";
      pillTone = "wait";
      nextTitle = "Preparing your Round 1 Assessment";
      nextSub = "AI is finalizing your assessment questions. This usually takes a few seconds.";
      bottomLeft = "Please refresh in a moment if the start button doesn't appear.";
    }
  } else if (action?.type === "AWAIT_OFFER") {
    pillLabel = "Selected";
    pillTone = "ok";
    nextTitle = "Congratulations, you have been selected!";
    nextSub = "You cleared the final round. HR is preparing your offer letter; you will get it by email and here in the portal.";
    nextHref = null;
    nextCta = "";
    bottomLeft = "";
  } else if (action?.type === "RESPOND_TO_JOINING_DATE") {
    pillLabel = "Your turn";
    pillTone = "primary";
    nextTitle = "Confirm your joining date";
    nextSub = `HR proposed ${new Date(action.proposedDate).toLocaleDateString(undefined, { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" })}. Accept it or ask for another date.`;
    nextHref = `${base}/onboarding`;
    nextCta = "Respond to joining date";
    bottomLeft = "";
  } else if (action?.type === "BOOK_INTERVIEW" || action?.type === "ATTEND_INTERVIEW" || currentIdx === 4) {
    const canJoinNow = !interviewClosedOrDone && (isSlotBooked || action?.type === "ATTEND_INTERVIEW");
    const interviewDone = interviewClosedOrDone || (!canJoinNow && o.sections?.interviews === "done");
    if (interviewDone) {
      pillLabel = "Under review";
      pillTone = "wait";
      nextTitle = "Interview completed";
      nextSub = "Your interview has ended and is with the hiring team for final review. We'll notify you once there's an update.";
      chips = [];
      nextHref = null;
      nextCta = "";
      bottomLeft = "Nothing to do right now.";
    } else if (canJoinNow) {
      pillLabel = "Booked";
      pillTone = "ok";
      nextTitle = isSlotBooked ? "Your interview is booked" : "Your interview is ready";
      const rId =
        action?.type === "BOOK_INTERVIEW" || action?.type === "ATTEND_INTERVIEW"
          ? action.roundId
          : interviewQuery.data?.id || "round-3";
      nextHref = `${base}/interviews/${rId}/join`;
      nextCta = "Join interview";
      nextSub = "";
      chips = ["60 min", "Video call", `with ${tenant.name || "Hiring Team"}`];
      bottomLeft = "";
    } else if (slotDays.length > 0) {
      pillLabel = "";
      pillTone = "primary";
      nextTitle = "Choose a time for your interview";
      nextHref = null;
      nextCta = "";
      nextSub = "";
      chips = ["60 min", "Video call", `with ${tenant.name || "Hiring Team"}`];
      bottomLeft = "";
    } else {
      pillLabel = "";
      pillTone = "wait";
      nextTitle = "Interview slots pending";
      nextHref = null;
      nextCta = "";
      nextSub = "";
      chips = ["60 min", "Video call", `with ${tenant.name || "Hiring Team"}`];
      bottomLeft = "";
    }
  } else if (action?.type === "RESPOND_TO_OFFER" || currentIdx === 5) {
    const offerDeclined = offer.data?.status === "DECLINED";
    const offerAccepted = offer.data?.status === "ACCEPTED";
    if (offerDeclined) {
      pillLabel = "Closed";
      pillTone = "wait";
      nextTitle = "You declined the offer";
      nextSub = "Thank you for your time. We've let the hiring team know.";
      bottomLeft = "";
    } else if (offerAccepted) {
      pillLabel = "Accepted";
      pillTone = "ok";
      nextTitle = "Welcome aboard";
      nextSub = "Your signed offer is with HR. Next, HR verifies your documents and proposes your joining date.";
      bottomLeft = "Offer accepted";
      nextHref = `${base}/onboarding`;
      nextCta = "Go to onboarding";
    } else {
      pillLabel = "";
      pillTone = "primary";
      nextTitle = "Your offer letter is ready";
      nextSub = "Review the letter, upload the requested documents, then sign and submit it here in the portal.";
      bottomLeft = "";
      if (action?.type === "RESPOND_TO_OFFER") {
        nextHref = `${base}/offer`;
        nextCta = "Review offer letter";
      }
    }
  } else if (action?.type === "COMPLETE_ONBOARDING" || currentIdx === 6) {
    const pendingCount = action?.type === "COMPLETE_ONBOARDING" ? action.pending : 0;
    pillLabel = pendingCount === 0 ? "All required documents verified" : "Your turn · Upload what's missing";
    pillTone = pendingCount === 0 ? "ok" : "primary";
    nextTitle = "Upload your documents";
    nextSub = "We check each one and show the result here. Education certificates are optional.";
    nextHref = `${base}/onboarding`;
    nextCta = "See first-day details";
    bottomLeft = "";
  } else if (action?.type === "READY_TO_START" || currentIdx === 7) {
    pillLabel = "You're all set";
    pillTone = "ok";
    nextTitle = "Everything is ready for your first day";
    nextSub = "Everything is ready for your first day.";
    nextHref = `${base}/onboarding`;
    nextCta = "";
    bottomLeft = "";
  } else {
    afterText = "";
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
        reviewerNote: (d as { reviewerNote?: string | null }).reviewerNote ?? null,
        canUpload: true,
      }))
      : V19_DEFAULT_DOCS.map((d) => ({
        id: d.key,
        title: d.title,
        desc: d.desc,
        optional: d.optional,
        status: "PENDING",
        reviewerNote: null as string | null,
        canUpload: false,
      }));
  const reqDocs = docRows.filter((d) => !d.optional);
  const verifiedDocsCount = reqDocs.filter((d) => d.status === "VERIFIED" || d.status === "APPROVED").length;

  const selectedDayObj = selectedDayIdx !== null ? slotDays[selectedDayIdx] ?? null : null;
  const selectedSlotObj =
    selectedDayObj && selectedSlotId ? selectedDayObj.slots.find((s) => s.id === selectedSlotId) ?? null : null;

  const handleConfirmSlot = async () => {
    if (!selectedSlotObj) return;
    try {
      await bookSlot.mutateAsync(selectedSlotObj.id);
      setLocalBookedSlot({
        id: selectedSlotObj.id,
        startsAt: selectedSlotObj.startsAt,
        endsAt: selectedSlotObj.endsAt,
      });
      showToast("Slot booked. We've emailed you the details.");
    } catch (err) {
      setSelectedSlotId(null);
      void interviewQuery.refetch();
      showToast(
        err instanceof ApiError && err.serverMessage
          ? err.serverMessage
          : "Could not confirm that time. Please pick another one.",
      );
    }
  };

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const taskId = pendingUploadTaskIdRef.current;
    pendingUploadTaskIdRef.current = null;
    if (!file || !taskId) return;
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) {
      showToast("Choose a PDF, JPG or PNG file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast("That file is over 10 MB. Choose a smaller one.");
      return;
    }
    try {
      await uploadDoc.mutateAsync({ taskId, file });
      showToast(`Uploaded ${file.name}`);
    } catch {
      showToast("Upload failed. Please try again.");
    }
  };

  const bookedStartDate = bookedStartIso ? new Date(bookedStartIso) : null;
  const bookedEndDate = bookedEndIso ? new Date(bookedEndIso) : null;

  return (
    <div ref={rootRef} className="space-y-5 pb-10">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        className="hidden"
        onChange={(e) => void handleFileChosen(e)}
      />

      {toastMsg && (
        <div
          role="status"
          className="fixed left-1/2 top-[84px] z-40 w-max max-w-[92%] -translate-x-1/2 rounded-full bg-[#0f1b3d] px-5 py-3 text-[14px] font-semibold text-white shadow-[0_12px_30px_rgba(15,27,61,0.25)]"
        >
          {toastMsg}
        </div>
      )}

      {/* v19 Role Hero */}
      <section className="v19-role" data-v19-rise="0">
        <div className="min-w-0">
          <p className="hi" data-v19-words>
            <WordText text={firstName ? `Hi ${firstName}, here’s where you stand` : "Here’s where you stand"} />
          </p>
          <h1 data-v19-words>
            <WordText text={o.job.title} />
          </h1>
          <p className="sub">
            {[
              o.job.location || "",
              o.submittedAt ? `Applied ${f.date(o.submittedAt)}` : "",
              o.reference ? `Reference ${o.reference}` : "",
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

      {/* Mobile Step Toggle + Full-Width 8-Step Application Rail */}
      {!o.closed && (
        <div>
          <button
            type="button"
            onClick={() => setRailOpen((v) => !v)}
            data-v19-rise="80"
            className="flex w-full items-center justify-between rounded-[14px] border border-[#e3e8ef] bg-white px-4 py-3.5 text-[14px] font-semibold text-[#0f1b3d] md:hidden"
          >
            <span>
              Step {currentIdx + 1} of {STAGE_STEPS.length}:{" "}
              <span className="font-normal text-[#5d6985]">{STAGE_STEPS[currentIdx]?.label}</span>
            </span>
            <span className="text-xs text-[#1a77a7]">{railOpen ? "Hide" : "Show"}</span>
          </button>

          <nav aria-label="Your steps" className={`v19-rail ${railOpen ? "mt-2 block" : "hidden md:block"}`}>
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
                    <span className="v19-dot" data-v19-step-dot>
                      {isDone ? "✓" : idx + 1}
                    </span>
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
        </div>
      )}

      {/* Single Full-Width Workspace Card (v19) */}
      <section className="v19-card" data-v19-rise="160">
        <div className="v19-hd">
          {pillLabel && (
            <span className={`v19-pill ${pillTone === "ok" ? "ok" : pillTone === "wait" ? "wait" : ""}`}>
              <i />
              {pillLabel}
            </span>
          )}
          <h2>{nextTitle}</h2>
          <p className="v19-lead">{nextSub}</p>
          {chips.length > 0 && (
            <div className="v19-chips">
              {chips.map((c) => (
                <span key={c} className="v19-chip">
                  {c}
                </span>
              ))}
            </div>
          )}
          {V19_STAGE_ICON_PATHS[currentIdx] && (
            <span className="v19-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d={V19_STAGE_ICON_PATHS[currentIdx]} />
              </svg>
            </span>
          )}
        </div>

        {/* Stage-specific Body */}
        <div className="v19-bd">
          {/* Stage 1: In Review */}
          {currentIdx === 1 && !o.closed && o.stage !== "ON_HOLD" && (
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

          {/* Stage 2: Assessment */}
          {currentIdx === 2 && action?.type !== "AWAIT_ASSESSMENT_REVIEW" && !o.closed && o.stage !== "ON_HOLD" && (
            <div>
              <h3 className="font-display text-[15px] font-bold text-[#0f1b3d]">Before you start</h3>
              <p className="mt-1.5 text-[14px] text-[#5d6985]">
                Use a laptop with a steady connection. The timer starts when you press Start and can&apos;t be paused.
              </p>
            </div>
          )}

          {/* Stage 3 & 4: Slot Picker / Booked Summary */}
          {(currentIdx === 3 || currentIdx === 4) && !o.closed && !(currentIdx === 3 && (o.stage === "ROUND2_PENDING_HR_APPROVAL" || action?.type === "AWAIT_DECISION")) && !(currentIdx === 4 && !isSlotBooked && o.sections?.interviews === "done") && (
            <div>
              {isSlotBooked && bookedStartDate ? (
                <div>
                  <div className="v19-big">
                    <div className="dt">
                      <small>{bookedStartDate.toLocaleDateString("en-GB", { weekday: "short", timeZone: slotTimeZone })}</small>
                      <strong>{bookedStartDate.toLocaleDateString("en-GB", { day: "2-digit", timeZone: slotTimeZone })}</strong>
                      <small>{bookedStartDate.toLocaleDateString("en-GB", { month: "short", timeZone: slotTimeZone })}</small>
                    </div>
                    <div>
                      <b>
                        {bookedStartDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: slotTimeZone }).toLowerCase()}
                        {bookedEndDate
                          ? ` to ${bookedEndDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: slotTimeZone }).toLowerCase()}`
                          : ""}{" "}
                        {tzShortName(slotTimeZone, bookedStartDate)}
                      </b>
                      <span>
                        With {tenant.name || "Hiring Team"}, on video
                        {slotTimeZone !== tenant.timezone
                          ? ` · ${bookedStartDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tenant.timezone }).toLowerCase()} ${tzShortName(tenant.timezone, bookedStartDate)}`
                          : ""}
                      </span>
                    </div>
                  </div>
                  <p className="mt-4 text-[14px] text-[#5d6985]">
                    <b className="text-[#0f1b3d]">Join 5 minutes early.</b> Check your camera and mic in the lobby.
                    {currentIdx === 4 ? " Bring questions about the team and the work." : ""}
                  </p>
                </div>
              ) : slotDays.length > 0 ? (
                <div className="space-y-4">
                  <div>
                    <h3 className="mb-2.5 text-[15px] font-bold text-[#0f1b3d]">Pick a day</h3>
                    <div className="v19-days">
                      {slotDays.map((d, idx) => (
                        <button
                          key={`${d.dayName}-${d.dayNum}`}
                          type="button"
                          className="v19-day"
                          aria-pressed={selectedDayIdx === idx}
                          onClick={() => {
                            setSelectedDayIdx(idx);
                            setSelectedSlotId(null);
                          }}
                        >
                          <small>{d.dayName}</small>
                          <strong>{d.dayNum}</strong>
                          <small>{d.monthName}</small>
                          <em>
                            {d.slots.filter((x) => x.available).length > 0
                              ? `${d.slots.filter((x) => x.available).length} open`
                              : "Fully booked"}
                          </em>
                        </button>
                      ))}
                    </div>
                  </div>
                  {selectedDayObj && (
                    <div>
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[15px] font-bold text-[#0f1b3d]">
                          Pick a time{" "}
                          <span className="font-medium text-[#5d6985]">
                            · {tzShortName(slotTimeZone, selectedDayObj.slots[0]?.startsAt)}
                          </span>
                        </h3>
                        <label className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#5d6985]">
                          <span>Timezone</span>
                          <select
                            aria-label="Choose timezone"
                            value={slotTimeZone}
                            onChange={(e) => handleChangeTimeZone(e.target.value)}
                            className="rounded-lg border border-[#dce4ef] bg-white px-2 py-1 text-[12px] font-semibold text-[#0f1b3d] focus:border-[#1a77a7] focus:outline-none"
                          >
                            {tzList.map((tz) => (
                              <option key={tz} value={tz}>
                                {tz} ({tzShortName(tz, selectedDayObj.slots[0]?.startsAt)})
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <div className="v19-times">
                        {selectedDayObj.slots.map((sl) => (
                          <button
                            key={sl.id}
                            type="button"
                            className={`v19-time ${sl.available ? "" : "off"}`}
                            aria-pressed={selectedSlotId === sl.id}
                            disabled={!sl.available}
                            title={
                              sl.reason === "CLASH"
                                ? "Unavailable: you have another round booked at this time"
                                : sl.reason === "FULL"
                                  ? "Unavailable: this time is fully booked"
                                  : undefined
                            }
                            onClick={() => sl.available && setSelectedSlotId(sl.id)}
                          >
                            {sl.startLabel}
                            <small>
                              {sl.available
                                ? sl.seatsLeft !== null && sl.seatsLeft <= 2
                                  ? `to ${sl.endLabel} · ${sl.seatsLeft} left`
                                  : `to ${sl.endLabel}`
                                : sl.reason === "CLASH"
                                  ? "Unavailable · clashes with your other round"
                                  : "Unavailable · fully booked"}
                            </small>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[14px] text-[#5d6985]">
                  {currentIdx === 3
                    ? "Open your Round 2 workspace when you are ready to begin."
                    : "Available interview slots will appear here as soon as the hiring team publishes them."}
                </p>
              )}
            </div>
          )}

          {/* Stage 6: Onboarding Documents */}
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
                  const isRejected = d.status === "REJECTED";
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
                        {isRejected && (
                          <span className="mt-1 block text-[12.5px] font-medium text-rose-700">
                            Rejected{d.reviewerNote ? `: ${d.reviewerNote}` : " — please re-upload a clearer copy."}
                          </span>
                        )}
                      </div>
                      {!isOk && !isChecking && d.canUpload ? (
                        <button
                          type="button"
                          className="v19-btn g s"
                          disabled={uploadDoc.isPending}
                          onClick={() => {
                            pendingUploadTaskIdRef.current = d.id;
                            fileInputRef.current?.click();
                          }}
                        >
                          {isRejected ? "Re-upload" : "Upload"}
                        </button>
                      ) : (
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[12.5px] font-semibold ${isOk
                            ? "bg-[#e6f7f1] text-[#0f7a55]"
                            : isChecking
                              ? "bg-[#eaf4f9] text-[#146592]"
                              : isRejected
                                ? "bg-rose-50 text-rose-700"
                                : "bg-[#f1f4f8] text-[#5d6985]"
                            }`}
                        >
                          {isOk ? "Verified" : isChecking ? "Checking" : isRejected ? "Rejected" : "Pending"}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Stage 7: First Day */}
          {currentIdx === 7 && !o.closed && (
            <div className="grid grid-cols-1 overflow-hidden rounded-[20px] border border-[#e3e8ef] bg-gradient-to-r from-white to-[#eaf4f9] md:grid-cols-4">
              <div className="flex items-center gap-3 px-5 py-5">
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-[#eaf4f9] text-[#1a77a7]">
                  <Calendar size={19} />
                </span>
                <div>
                  <span className="block text-[13px] text-[#5d6985]">Start</span>
                  <b className="block text-[14px] font-semibold text-[#0f1b3d]">
                    {action?.type === "READY_TO_START" && action.startDate ? f.dateTime(action.startDate) : "Confirmed"}
                  </b>
                </div>
              </div>
              <div className="flex items-center gap-3 border-t border-[#e3e8ef] px-5 py-5 md:border-l md:border-t-0">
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
              <div className="flex items-center gap-3 border-t border-[#e3e8ef] px-5 py-5 md:border-l md:border-t-0">
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-[#eaf4f9] text-[#1a77a7]">
                  <User size={19} />
                </span>
                <div>
                  <span className="block text-[13px] text-[#5d6985]">Ask for</span>
                  <b className="block text-[14px] font-semibold text-[#0f1b3d]">Reception &amp; HR Team</b>
                </div>
              </div>
              <div className="flex items-center gap-3 border-t border-[#e3e8ef] px-5 py-5 md:border-l md:border-t-0">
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
        <div className="v19-ab">
          {(currentIdx === 3 || currentIdx === 4) && !(currentIdx === 3 && (o.stage === "ROUND2_PENDING_HR_APPROVAL" || action?.type === "AWAIT_DECISION")) && !isSlotBooked && slotDays.length > 0 ? (
            <>
              <div className="l">
                {selectedDayObj && selectedSlotObj ? (
                  <b>
                    {selectedDayObj.dayName} {selectedDayObj.dayNum} {selectedDayObj.monthName} ·{" "}
                    {selectedSlotObj.startLabel} to {selectedSlotObj.endLabel}
                  </b>
                ) : (
                  ""
                )}
              </div>
              <div className="r">
                <button
                  type="button"
                  className="v19-btn p"
                  disabled={!selectedSlotObj || bookSlot.isPending}
                  onClick={() => void handleConfirmSlot()}
                >
                  {bookSlot.isPending ? "Confirming..." : "Confirm booking"}
                </button>
              </div>
            </>
          ) : (currentIdx === 3 || currentIdx === 4) && !(currentIdx === 3 && (o.stage === "ROUND2_PENDING_HR_APPROVAL" || action?.type === "AWAIT_DECISION")) && isSlotBooked ? (
            <>
              <div className="l" />
              <div className="r">
                {nextHref && (() => {
                  const joinOpensMs = bookedStartDate ? bookedStartDate.getTime() - 5 * 60_000 : null;
                  const canJoinNow = currentIdx !== 4 || joinOpensMs === null || nowMs >= joinOpensMs;
                  const joinOpensLabel = joinOpensMs
                    ? new Date(joinOpensMs).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
                    : "";
                  return (
                    <button
                      type="button"
                      className="v19-btn p"
                      disabled={!canJoinNow}
                      onClick={() => canJoinNow && navigate(nextHref!)}
                      title={canJoinNow ? undefined : `Join opens 5 minutes before the interview`}
                    >
                      <Video size={16} />
                      {canJoinNow ? nextCta : `Join opens at ${joinOpensLabel}`}
                    </button>
                  );
                })()}
              </div>
            </>
          ) : currentIdx === 7 ? (
            <>
              <div className="l" />
              <div className="r">
                <button
                  type="button"
                  className="v19-btn g"
                  onClick={() => {
                    const qLoc = encodeURIComponent(o.job.location || tenant.name || "Office");
                    window.open(`https://maps.google.com/?q=${qLoc}`, "_blank", "noopener");
                  }}
                >
                  Get directions
                </button>
                <button
                  type="button"
                  className="v19-btn p"
                  onClick={() => {
                    downloadIcs(
                      `First Day — ${o.job.title}`,
                      action?.type === "READY_TO_START" && action.startDate ? action.startDate : undefined,
                      undefined,
                      o.job.location || tenant.name || "Office",
                    );
                    showToast("Added to your calendar.");
                  }}
                >
                  Add to calendar
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="l">{bottomLeft}</div>
              <div className="r">
                {currentIdx === 6 && (
                  <div className="text-[14px] text-[#5d6985] mr-2">
                    <b className="text-[#0f1b3d]">
                      {verifiedDocsCount} of {reqDocs.length}
                    </b>{" "}
                    required documents verified
                  </div>
                )}
                {nextHref && (
                  <Link
                    to={nextHref}
                    className={`v19-btn p ${currentIdx === 6 && verifiedDocsCount < reqDocs.length ? "opacity-90" : ""}`}
                  >
                    {nextCta}
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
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
                <Button
                  className="bg-danger text-white hover:brightness-95"
                  loading={withdraw.isPending}
                  onClick={() => withdraw.mutate()}
                >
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
