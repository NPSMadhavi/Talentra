import { roundStatusesOf } from "./roundStatus.service.js";
import { isLegacyLiveTaskBooking, pipelineForApplication } from "./pipeline.service.js";
import { openBookableRound, ROUND2_EARLY_OPEN_MINUTES } from "./round2Automation.service.js";
import { prisma, type ApplicationStage } from "@verity/db";
import {
  buildTrack,
  CLOSED_STAGES,
  type ApplicationOverview,
  type MilestoneKey,
  type NextAction,
  type PublicEvent,
  type PublicEventType,
  type SectionAvailability,
} from "@verity/shared";
import { recruiterDto } from "../serializers/candidate.serializer.js";

const MILESTONE_EVENT: Partial<Record<PublicEventType, MilestoneKey>> = {
  application_submitted: "APPLIED",
  review_started: "IN_REVIEW",
  assessment_invited: "ASSESSMENT",
  interview_invited: "INTERVIEWS",
  offer_sent: "OFFER",
  onboarding_started: "ONBOARDING",
  hired: "FIRST_DAY",
};

export async function buildOverview(applicationId: string, now = new Date()): Promise<ApplicationOverview> {
  const app = await prisma.application.findUniqueOrThrow({
    where: { id: applicationId },
    include: {
      tenant: true,
      job: true,
      recruiter: { include: { admins: true } },
      events: { orderBy: { createdAt: "desc" } },
      assessmentInvites: { include: { template: true, attempt: true }, orderBy: { createdAt: "desc" } },
      interviewRounds: { orderBy: { sequence: "asc" } },
      offer: true,
      onboardingTasks: true,
      joiningDetails: true,
      technicalProject: { select: { status: true, hrDecision: true, taskSpec: true, durationMinutes: true, dueAt: true, startedAt: true, submittedAt: true, scheduledSlotStart: true, scheduledSlotEnd: true } },
    },
  });

  // Lazily expire overdue items so the candidate never sees stale actions.
  for (const inv of app.assessmentInvites) {
    if (inv.status === "INVITED" && inv.dueAt < now) {
      await prisma.assessmentInvite.update({ where: { id: inv.id }, data: { status: "EXPIRED" } });
      inv.status = "EXPIRED";
    }
  }
  if (app.offer?.status === "SENT" && app.offer.respondBy < now) {
    await prisma.offer.update({ where: { id: app.offer.id }, data: { status: "EXPIRED" } });
    app.offer.status = "EXPIRED";
  }

  const publicEvents = app.events.filter((e) => e.visibility === "PUBLIC");
  const internalStageChanges = app.events.filter((e) => e.visibility === "INTERNAL" && e.type === "stage_changed");
  const closed = (CLOSED_STAGES as readonly string[]).includes(app.stage) || app.offer?.status === "DECLINED";

  let reachedStage: ApplicationStage = app.stage;
  if ((CLOSED_STAGES as readonly string[]).includes(app.stage)) {
    const last = internalStageChanges.find((e) => (e.data as { to?: string } | null)?.to === app.stage);
    reachedStage = ((last?.data as { from?: ApplicationStage } | null)?.from ?? "SUBMITTED") as ApplicationStage;
  }

  const reachedAt: Partial<Record<MilestoneKey, string>> = {};
  for (const e of [...publicEvents].reverse()) {
    const m = MILESTONE_EVENT[e.type as PublicEventType];
    if (m && !reachedAt[m]) reachedAt[m] = e.createdAt.toISOString();
  }
  const hasAssessment = Boolean(app.job.assessmentTemplateId) || app.assessmentInvites.length > 0;
  const track = buildTrack(reachedStage, hasAssessment, reachedAt, app.stage === "HIRED");

  let rounds = await candidateRounds(app.id);

  // Self-heal: if the candidate has cleared the previous round and is now in a live-interview round
  // whose InterviewRound row was never created or remained CANCELLED, reopen it for booking now.
  const curRoundDef = !closed && !["OFFER", "ONBOARDING", "HIRED", "ON_HOLD"].includes(app.stage) && !rounds.completed
    ? rounds.rounds[rounds.currentRound - 1]
    : undefined;
  const prevRoundDef = rounds.currentRound > 1 ? rounds.rounds[rounds.currentRound - 2] : undefined;
  if (
    curRoundDef?.roundKind === "LIVE_INTERVIEW" &&
    (!prevRoundDef || prevRoundDef.status === "SELECTED") &&
    !app.interviewRounds.some((r) => r.sequence === curRoundDef.round && r.status !== "CANCELLED" && !isLegacyLiveTaskBooking(r))
  ) {
    const pipeline = await pipelineForApplication(app.id);
    const fullDef = pipeline.find((p) => p.position === curRoundDef.round);
    const reopened = await openBookableRound(app.id, app.tenant, {
      sequence: curRoundDef.round,
      title: fullDef?.name ?? curRoundDef.name,
      description: fullDef?.description || "A live video interview with the hiring team.",
      minutes: fullDef?.durationMinutes ?? 45,
      roomPrefix: `bh-iv${curRoundDef.round}`,
      notifyIfEmpty: false,
    });
    const idx = app.interviewRounds.findIndex((r) => r.id === reopened.id);
    if (idx >= 0) app.interviewRounds[idx] = reopened;
    else app.interviewRounds.push(reopened);
    rounds = await candidateRounds(app.id);
  }

  const pendingInvite = app.assessmentInvites.find(
    (i) =>
      (i.status === "INVITED" || i.status === "IN_PROGRESS") &&
      i.hrReviewStatus !== "APPROVED" &&
      i.hrReviewStatus !== "REJECTED" &&
      i.hrReviewStatus !== "ON_HOLD" &&
      i.dueAt > now &&
      (!i.scheduledSlotStart || i.emailSentAt !== null),
  );
  // Only the final round is booked; a Round 2 booking left from before is ignored.
  const toBook = app.interviewRounds.find((r) => r.status === "AWAITING_BOOKING" && !isLegacyLiveTaskBooking(r));
  const liveTask = app.technicalProject;
  const liveTaskPassed =
    liveTask?.status === "PASSED" ||
    liveTask?.hrDecision === "APPROVED" ||
    liveTask?.status === "REJECTED" ||
    liveTask?.hrDecision === "REJECTED";
  // The live task shows once it is being generated, booked (Round 2 slot) or started; never once
  // submitted or decided by HR (e.g. manually marked Selected to advance to the next round).
  const liveTaskWindowEnd = liveTask ? (liveTask.scheduledSlotEnd ?? liveTask.dueAt) : null;
  const liveTaskOpen =
    liveTask &&
    !liveTask.submittedAt &&
    !liveTaskPassed &&
    (liveTask.status === "PENDING_GENERATION" ||
      liveTask.status === "IN_PROGRESS" ||
      (liveTask.status === "INVITED" && (liveTaskWindowEnd ? liveTaskWindowEnd > now : true)));
  const liveSpec = (liveTask?.taskSpec ?? {}) as { title?: string; domain?: "IT" | "CHEMICAL" };
  const upcoming = app.interviewRounds.find(
    (r) => !isLegacyLiveTaskBooking(r) && r.status === "SCHEDULED" && r.scheduledEnd && r.scheduledEnd > now,
  );
  const requiredOpenTasks = app.onboardingTasks.filter((t) => t.required && (t.status === "PENDING" || t.status === "REJECTED"));
  const confirmedStart = app.joiningDetails?.confirmedDate?.toISOString() ?? null;
  // "HIRED" is only ever recorded on the last round of the pipeline (the hire decision).
  const finalSelected = app.interviewRounds.some((r) => r.hrDecision === "HIRED");

  const r1Def = rounds.rounds.find((r) => r.roundKind === "AI_ASSESSMENT");
  const r2Def = rounds.rounds.find((r) => r.roundKind === "AI_LIVE_TASK");
  const pastRound1 =
    !r1Def ||
    r1Def.status === "SELECTED" ||
    rounds.currentRound > r1Def.round ||
    rounds.completed ||
    ["OFFER", "ONBOARDING", "HIRED"].includes(app.stage);
  const pastRound2 =
    !r2Def ||
    r2Def.status === "SELECTED" ||
    rounds.currentRound > r2Def.round ||
    rounds.completed ||
    ["OFFER", "ONBOARDING", "HIRED"].includes(app.stage);

  let nextAction: NextAction;
  if (app.stage === "DRAFT") nextAction = { type: "COMPLETE_APPLICATION" };
  else if (app.stage === "WITHDRAWN") nextAction = { type: "CLOSED", reason: "WITHDRAWN" };
  else if (app.stage === "NOT_SELECTED" || app.stage === "REJECTED") nextAction = { type: "CLOSED", reason: "NOT_SELECTED" };
  else if (app.stage === "ON_HOLD") nextAction = { type: "AWAIT_DECISION" };
  else if (app.offer?.status === "DECLINED") nextAction = { type: "CLOSED", reason: "OFFER_DECLINED" };
  else if (app.stage === "HIRED") nextAction = { type: "READY_TO_START", startDate: confirmedStart };
  else if (app.stage === "ONBOARDING") {
    const j = app.joiningDetails;
    if (j && (j.negotiationStatus === "PROPOSED" || j.negotiationStatus === "HR_COUNTERED"))
      nextAction = { type: "RESPOND_TO_JOINING_DATE", proposedDate: (j.proposedDate ?? j.startDate).toISOString() };
    else if (requiredOpenTasks.length) nextAction = { type: "COMPLETE_ONBOARDING", pending: requiredOpenTasks.length, startDate: confirmedStart };
    else nextAction = { type: "READY_TO_START", startDate: confirmedStart };
  } else if (app.offer?.status === "SENT")
    nextAction = { type: "RESPOND_TO_OFFER", respondBy: app.offer.respondBy.toISOString(), missingDocuments: requiredOpenTasks.length };
  else if ((finalSelected || rounds.completed) && (!app.offer || app.offer.status === "DRAFT")) nextAction = { type: "AWAIT_OFFER" };
  else if (pendingInvite && !pastRound1)
    nextAction = {
      type: "TAKE_ASSESSMENT",
      inviteId: pendingInvite.id,
      dueAt: pendingInvite.dueAt.toISOString(),
      title: pendingInvite.template.title,
      durationMinutes: pendingInvite.template.durationMinutes,
    };
  else if (liveTaskOpen && !pastRound2)
    nextAction = {
      type: "TAKE_LIVE_TASK",
      ready: liveTask.status !== "PENDING_GENERATION",
      started: liveTask.status === "IN_PROGRESS",
      title: liveSpec.title ?? null,
      domain: liveSpec.domain ?? null,
      durationMinutes: liveTask.durationMinutes,
      dueAt: liveTask.dueAt?.toISOString() ?? null,
      opensAt: liveTask.scheduledSlotStart ? new Date(liveTask.scheduledSlotStart.getTime() - ROUND2_EARLY_OPEN_MINUTES * 60_000).toISOString() : null,
    };
  else if (toBook)
    nextAction = {
      type: "BOOK_INTERVIEW",
      roundId: toBook.id,
      title: toBook.title,
      durationMinutes: toBook.durationMinutes,
      bookByAt: toBook.bookByAt?.toISOString() ?? null,
    };
  else if (upcoming)
    nextAction = {
      type: "ATTEND_INTERVIEW",
      roundId: upcoming.id,
      title: upcoming.title,
      startsAt: upcoming.scheduledStart!.toISOString(),
      endsAt: upcoming.scheduledEnd!.toISOString(),
    };
  else if (app.stage === "ASSESSMENT" && app.assessmentInvites.some((i) => i.status === "SUBMITTED"))
    nextAction = { type: "AWAIT_ASSESSMENT_REVIEW" };
  else if (app.stage === "SUBMITTED" || app.stage === "IN_REVIEW") nextAction = { type: "AWAIT_REVIEW" };
  else nextAction = { type: "AWAIT_DECISION" };

  const visibleOffer = app.offer && app.offer.status !== "DRAFT" && app.offer.status !== "WITHDRAWN" ? app.offer : null;
  const assessment: SectionAvailability | "none" = !hasAssessment
    ? "none"
    : app.assessmentInvites.length === 0
      ? "locked"
      : app.assessmentInvites.every((i) => i.status !== "INVITED" && i.status !== "IN_PROGRESS")
        ? "done"
        : "available";
  const activeInterviewRounds = app.interviewRounds.filter((r) => r.status !== "CANCELLED");
  const interviews: SectionAvailability =
    activeInterviewRounds.length === 0
      ? "locked"
      : activeInterviewRounds.every((r) => r.status === "COMPLETED")
        ? "done"
        : "available";
  const offer: SectionAvailability = !visibleOffer ? "locked" : visibleOffer.status === "SENT" ? "available" : "done";
  const onboardingOpen = app.stage === "ONBOARDING" || app.stage === "HIRED";
  const onboarding: SectionAvailability = !onboardingOpen ? "locked" : requiredOpenTasks.length === 0 ? "done" : "available";

  const events: PublicEvent[] = publicEvents.map((e) => ({
    id: e.id,
    type: e.type as PublicEventType,
    data: (e.data as Record<string, unknown>) ?? null,
    createdAt: e.createdAt.toISOString(),
  }));

  return {
    id: app.id,
    reference: app.reference,
    stage: app.stage,
    closed,
    job: {
      id: app.job.id,
      title: app.job.title,
      location: app.job.location,
      employmentType: app.job.employmentType,
      department: app.job.department,
    },
    submittedAt: app.submittedAt?.toISOString() ?? null,
    track,
    nextAction,
    events,
    recruiter: recruiterDto(app.recruiter, app.tenantId),
    sections: { assessment, interviews, offer, onboarding },
    badges: {
      assessment: closed ? 0 : pendingInvite ? 1 : 0,
      interviews: closed ? 0 : app.interviewRounds.filter((r) => r.status === "AWAITING_BOOKING" && !isLegacyLiveTaskBooking(r)).length,
      offer: closed ? 0 : app.offer?.status === "SENT" ? 1 : 0,
      onboarding: closed ? 0 : onboardingOpen ? requiredOpenTasks.length : 0,
    },
    rounds,
    screening: screeningState(app, now),
  };
}

/** Where the automatic post-submit check is: still running, handed to the team, or done. */
function screeningState(
  app: { stage: string; submittedAt: Date | null; screeningResult: unknown; assessmentInvites: unknown[] },
  now: Date,
): ApplicationOverview["screening"] {
  if (!app.submittedAt || app.stage === "DRAFT") return null;
  const result = app.screeningResult as { decision?: string } | null;
  if (app.assessmentInvites.length > 0 || !["SUBMITTED", "IN_REVIEW", "ON_HOLD"].includes(app.stage)) return "DONE";
  // Still running: nothing decided yet, shortly after submitting (the check takes about a minute).
  if (!result?.decision && (app.stage === "SUBMITTED" || app.stage === "IN_REVIEW") && now.getTime() - app.submittedAt.getTime() < 10 * 60_000) {
    return "CHECKING";
  }
  return "REVIEW";
}

/** Round statuses for the candidate: same as staff see, without internal scores. */
async function candidateRounds(applicationId: string) {
  const r = await roundStatusesOf(applicationId);
  return { ...r, rounds: r.rounds.map((x) => ({ ...x, score: null })) };
}
