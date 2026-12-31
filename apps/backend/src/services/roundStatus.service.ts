import { prisma, Prisma, type Tenant } from "@verity/db";
import type { JobRoundDto, RoundOutcomeKey, RoundsOverviewDto, RoundStatusDto } from "@verity/shared";
import { HttpError } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { sendTrackedTemplate } from "./email.service.js";
import { internalEvent, publishMilestone } from "./notification.service.js";
import { FINAL_ROUND_SELECTED, finalRoundOf, generateOfferDraft } from "./offerFlow.service.js";
import { isLegacyLiveTaskBooking, pipelineForApplication, pipelinesFor, ROUND_KIND_LABEL } from "./pipeline.service.js";
import { getLiveTaskQuestionBank } from "./liveTaskBank.service.js";
import { advanceToNextRound } from "./round2Automation.service.js";
import { releaseRoundSlot } from "./slots.service.js";

/**
 * One source of truth for "where is this candidate, and how did each round go", over the rounds of
 * the application's pipeline (see pipeline.service):
 *   AI assessment  = AssessmentInvite roundNumber 1 (always the first round)
 *   AI live task   = TechnicalProjectAssessment (plus a legacy sequence-2 booking round)
 *   live interview = InterviewRound with sequence = the round's position
 * Each round is PENDING, SELECTED, ON_HOLD or REJECTED.
 */

const CLOSED = new Set(["REJECTED", "NOT_SELECTED", "WITHDRAWN"]);
const PAST_FINAL = new Set(["OFFER", "ONBOARDING", "HIRED"]);

export interface RoundFact {
  exists: boolean;
  decision: string | null;
  decidedAt: Date | null;
  score: number | null;
  scheduledStart: Date | null;
  /** Live task only: the task's own status (PASSED / REJECTED / ...). */
  projectStatus?: string | null;
}

export interface RoundFacts {
  stage: string;
  holdReason: string | null;
  pipeline: JobRoundDto[];
  /** One entry per pipeline round, in order; null when the round hasn't started. */
  rounds: (RoundFact | null)[];
}

/** Maps the various stored decision words onto the four statuses. */
export function outcomeOf(raw: string | null | undefined): RoundOutcomeKey | null {
  switch ((raw ?? "").toUpperCase()) {
    case "APPROVED":
    case "SELECTED":
    case "SHORTLISTED":
    case "HIRED":
    case "PASSED":
      return "SELECTED";
    case "REJECTED":
    case "NO_HIRE":
    case "NOT_SELECTED":
    case "FAILED":
      return "REJECTED";
    case "ON_HOLD":
    case "HOLD":
    case "REVISION_REQUESTED":
      return "ON_HOLD";
    default:
      return null;
  }
}

/** Pure: turn stored facts into round statuses + the round the candidate is in now. */
export function deriveRoundStatuses(f: RoundFacts): RoundsOverviewDto {
  const n = f.pipeline.length;
  const started = f.pipeline.map((_, i) => Boolean(f.rounds[i]?.exists));
  const statuses: RoundOutcomeKey[] = f.pipeline.map((r, i) => {
    const fact = f.rounds[i];
    const laterStarted = started.slice(i + 1).some(Boolean);
    return (
      outcomeOf(fact?.decision) ??
      (r.kind === "AI_LIVE_TASK" ? outcomeOf(fact?.projectStatus) : null) ??
      (laterStarted ? "SELECTED" : null) ??
      // Auto-scored below the bar (older data, before the status was stored explicitly).
      (i === 0 && started[0] && /^Round 1/i.test(f.holdReason ?? "") && (f.stage === "IN_REVIEW" || f.stage === "ON_HOLD") ? "ON_HOLD" : null) ??
      (i === n - 1 && PAST_FINAL.has(f.stage) ? "SELECTED" : null) ??
      "PENDING"
    );
  });
  const currentIdx = Math.max(0, statuses.findIndex((s) => s !== "SELECTED") === -1 ? n - 1 : statuses.findIndex((s) => s !== "SELECTED"));

  // An application closed or held at the current round shows that on the round itself.
  if (statuses[currentIdx] === "PENDING" && started[currentIdx]) {
    if (f.stage === "REJECTED" || f.stage === "NOT_SELECTED") statuses[currentIdx] = "REJECTED";
    else if (f.stage === "ON_HOLD") statuses[currentIdx] = "ON_HOLD";
  }

  const rounds: RoundStatusDto[] = f.pipeline.map((r, i) => ({
    round: r.position,
    name: r.name,
    kind: ROUND_KIND_LABEL[r.kind],
    roundKind: r.kind,
    isFinal: i === n - 1,
    status: statuses[i]!,
    started: started[i]!,
    isCurrent: i === currentIdx,
    scheduledStart: f.rounds[i]?.scheduledStart?.toISOString() ?? null,
    decidedAt: f.rounds[i]?.decidedAt?.toISOString() ?? null,
    score: f.rounds[i]?.score ?? null,
  }));

  return {
    currentRound: currentIdx + 1,
    currentStatus: statuses[currentIdx]!,
    completed: statuses[n - 1] === "SELECTED",
    closed: CLOSED.has(f.stage),
    rounds,
  };
}

const appFactsInclude = {
  assessmentInvites: {
    where: { roundNumber: 1 },
    orderBy: { createdAt: "desc" },
    take: 1,
    select: { hrReviewStatus: true, hrReviewedAt: true, attempt: { select: { submittedAt: true, autoScore: true } } },
  },
  technicalProject: { select: { status: true, hrDecision: true, hrDecisionAt: true, aiReport: true, evaluatedAt: true } },
  interviewRounds: {
    where: { sequence: { gte: 2 } },
    orderBy: { createdAt: "desc" },
    select: { sequence: true, roomName: true, status: true, hrDecision: true, hrDecidedAt: true, hrScore: true, scheduledStart: true },
  },
} satisfies Prisma.ApplicationSelect;

type InterviewRow = {
  sequence: number;
  roomName: string;
  status: string;
  hrDecision: string | null;
  hrDecidedAt: Date | null;
  hrScore: number | null;
  scheduledStart: Date | null;
};
type FactsRow = {
  stage: string;
  holdReason: string | null;
  assessmentInvites: { hrReviewStatus: string; hrReviewedAt: Date | null; attempt: { submittedAt: Date | null; autoScore: number | null } | null }[];
  technicalProject: { status: string; hrDecision: string; hrDecisionAt: Date | null; aiReport: unknown; evaluatedAt: Date | null } | null;
  interviewRounds: InterviewRow[];
};

function factsOf(a: FactsRow, pipeline: JobRoundDto[]): RoundFacts {
  const inv = a.assessmentInvites[0];
  const tp = a.technicalProject;
  const tpStarted = Boolean(tp && !["PENDING_GENERATION", "GENERATED"].includes(tp.status));
  const tpScore =
    tp?.aiReport && typeof (tp.aiReport as { overallScore?: unknown }).overallScore === "number"
      ? (tp.aiReport as { overallScore: number }).overallScore
      : null;

  const rounds = pipeline.map((r): RoundFact | null => {
    if (r.kind === "AI_ASSESSMENT") {
      if (!inv) return null;
      const decided = inv.hrReviewStatus !== "PENDING";
      return {
        exists: true,
        decision: decided ? inv.hrReviewStatus : null,
        decidedAt: decided ? inv.hrReviewedAt : null,
        score: inv.attempt?.autoScore ?? null,
        scheduledStart: null,
      };
    }
    if (r.kind === "AI_LIVE_TASK") {
      const booking = a.interviewRounds.find((x) => isLegacyLiveTaskBooking(x) && x.status !== "CANCELLED");
      if (!tpStarted && !booking) return null;
      return {
        exists: true,
        projectStatus: tp?.status ?? null,
        decision: tp && tp.hrDecision !== "PENDING" ? tp.hrDecision : null,
        decidedAt: tp?.hrDecisionAt ?? tp?.evaluatedAt ?? null,
        score: tpScore,
        scheduledStart: booking?.scheduledStart ?? null,
      };
    }
    const own = a.interviewRounds.filter((x) => x.sequence === r.position && !isLegacyLiveTaskBooking(x));
    // A round rejected before it took place is cancelled but still carries the decision.
    const row = own.find((x) => x.status !== "CANCELLED") ?? own.find((x) => x.hrDecision === "REJECTED");
    if (!row) return null;
    return {
      exists: true,
      decision: row.hrDecision && row.hrDecision !== "PENDING" ? row.hrDecision : null,
      decidedAt: row.hrDecidedAt,
      score: row.hrScore,
      scheduledStart: row.scheduledStart,
    };
  });
  return { stage: a.stage, holdReason: a.holdReason, pipeline, rounds };
}

/** Round statuses for many applications in one query (admin lists). */
export async function roundStatusesFor(applicationIds: string[]): Promise<Map<string, RoundsOverviewDto>> {
  if (applicationIds.length === 0) return new Map();
  const apps = await prisma.application.findMany({
    where: { id: { in: applicationIds } },
    select: { id: true, jobId: true, pipeline: true, stage: true, holdReason: true, ...appFactsInclude },
  });
  const pipelines = await pipelinesFor(apps);
  return new Map(apps.map((a) => [a.id, deriveRoundStatuses(factsOf(a as unknown as FactsRow, pipelines.get(a.id)!))]));
}

export async function roundStatusesOf(applicationId: string): Promise<RoundsOverviewDto> {
  const map = await roundStatusesFor([applicationId]);
  const r = map.get(applicationId);
  if (!r) throw new HttpError(404, "not_found", "Application not found");
  return r;
}

// ── Final round decision (shared by the decision dialog and the round-status control) ──

/** The final round, which must have taken place before HR can select or reject. */
export async function heldFinalRound(appId: string, tenantId: string) {
  const app = await prisma.application.findFirst({ where: { id: appId, tenantId }, include: { user: true, job: true, candidate: true } });
  if (!app) throw new HttpError(404, "not_found", "Application not found");
  const round = await finalRoundOf(app.id);
  if (!round) throw new HttpError(409, "final_round_missing", "This candidate has not reached the final round");
  if (round.status === "CANCELLED" || round.status === "AWAITING_BOOKING" || !round.scheduledStart) {
    throw new HttpError(409, "final_round_not_held", "The final round interview has not been booked yet");
  }
  if (round.status !== "COMPLETED" && round.scheduledStart > new Date()) {
    throw new HttpError(409, "final_round_not_held", "You can record the outcome once the final round interview has started");
  }
  return { app, round };
}

export async function decideFinalRound(params: {
  tenant: Tenant;
  applicationId: string;
  selected: boolean;
  actorEmail: string;
  actorUserId: string | null;
  feedback?: string;
  score?: unknown;
  recommendation?: string;
  annualCtc?: unknown;
  joiningDate?: string;
  location?: string;
  department?: string;
}) {
  const { tenant, selected } = params;
  const { app, round } = await heldFinalRound(params.applicationId, tenant.id);
  const decidedAt = new Date();
  const score = params.score;
  const claimed = await prisma.interviewRound.updateMany({
    where: {
      id: round.id,
      OR: [{ hrDecision: null }, { hrDecision: { notIn: [FINAL_ROUND_SELECTED, "REJECTED"] } }],
    },
    data: {
      status: "COMPLETED",
      hrFeedback: params.feedback ? String(params.feedback).slice(0, 5000) : round.hrFeedback,
      hrScore: Number.isFinite(Number(score)) && score !== "" && score !== null && score !== undefined ? Math.max(0, Math.min(100, Number(score))) : round.hrScore,
      hrRecommendation: params.recommendation ? String(params.recommendation).slice(0, 40) : round.hrRecommendation,
      hrDecision: selected ? FINAL_ROUND_SELECTED : "REJECTED",
      hrDecidedBy: params.actorEmail,
      hrDecidedAt: decidedAt,
    },
  });
  if (claimed.count !== 1) {
    throw new HttpError(409, "final_round_decided", "The final round outcome was already recorded.");
  }
  const updatedRound = await prisma.interviewRound.findUniqueOrThrow({ where: { id: round.id } });

  if (selected) {
    await prisma.application.update({ where: { id: app.id }, data: { stage: "INTERVIEW", holdReason: null, closedAt: null } });
    const emailResult = await sendTrackedTemplate({
      tenantId: tenant.id,
      applicationId: app.id,
      to: app.user.email,
      template: "final_round_selected",
      tenant,
      vars: { jobTitle: app.job.title },
      path: `/${tenant.slug}/applications/${app.id}`,
      buttonLabel: "Open candidate portal",
      dedupKey: `r3-selected-${updatedRound.id}-${decidedAt.getTime()}`,
    });
    if (emailResult) {
      await prisma.interviewRound.update({ where: { id: updatedRound.id }, data: { decisionEmailSentAt: new Date() } }).catch(() => undefined);
    }
    await publishMilestone({ applicationId: app.id, type: "final_round_selected", email: false, data: { title: app.job.title } });
    await internalEvent(app.id, "final_round_selected", { roundId: updatedRound.id, by: params.actorEmail }, params.actorUserId);

    let offer = null;
    let offerError: string | null = null;
    const ctc = params.annualCtc;
    if (ctc !== undefined && ctc !== null && ctc !== "") {
      try {
        offer = await generateOfferDraft({
          tenant,
          applicationId: app.id,
          annualCtc: ctc as number,
          joiningDate: params.joiningDate,
          location: params.location,
          department: params.department,
        });
      } catch (err) {
        offerError = err instanceof Error ? err.message : "Offer generation failed";
      }
    }
    return { round: updatedRound, decision: "SELECTED" as const, emailResult, offer, offerError };
  }

  await prisma.application.update({ where: { id: app.id }, data: { stage: "REJECTED", closedAt: new Date() } });
  const emailResult = await sendTrackedTemplate({
    tenantId: tenant.id,
    applicationId: app.id,
    to: app.user.email,
    template: "round_rejected",
    tenant,
    vars: { jobTitle: app.job.title, roundName: updatedRound.title || "Final Round" },
    path: `/${tenant.slug}/applications/${app.id}`,
    dedupKey: `r3-reject-${updatedRound.id}-${decidedAt.getTime()}`,
  });
  if (emailResult) {
    await prisma.interviewRound.update({ where: { id: updatedRound.id }, data: { decisionEmailSentAt: new Date() } }).catch(() => undefined);
  }
  await publishMilestone({ applicationId: app.id, type: "application_closed", email: false });
  await internalEvent(app.id, "application_closed", { round: updatedRound.sequence, by: params.actorEmail }, params.actorUserId);
  return { round: updatedRound, decision: "REJECTED" as const, emailResult, offer: null, offerError: null };
}

// ── Admin: set a round's status ──

const statusLabel: Record<RoundOutcomeKey, string> = { PENDING: "Pending", SELECTED: "Selected", ON_HOLD: "On hold", REJECTED: "Rejected" };

/** Cancels rounds that haven't happened yet (from `fromSequence` on) and frees their recruiter slots. */
async function cancelUpcomingRounds(applicationId: string, fromSequence: number) {
  const upcoming = await prisma.interviewRound.findMany({
    where: { applicationId, sequence: { gte: fromSequence }, status: { in: ["AWAITING_BOOKING", "SCHEDULED"] } },
    select: { id: true },
  });
  for (const r of upcoming) {
    await prisma.interviewRound.update({ where: { id: r.id }, data: { status: "CANCELLED" } });
    await releaseRoundSlot(r.id);
  }
}

/** The interview row of a pipeline position (ignores legacy live-task bookings). */
async function interviewRowAt(applicationId: string, position: number) {
  const rows = await prisma.interviewRound.findMany({ where: { applicationId, sequence: position }, orderBy: { createdAt: "desc" } });
  const own = rows.filter((r) => !isLegacyLiveTaskBooking(r));
  return own.find((r) => r.status !== "CANCELLED") ?? own[0] ?? null;
}

const notHeld = (r: { status: string; scheduledStart: Date | null } | null, now: Date) =>
  !r || r.status === "AWAITING_BOOKING" || !r.scheduledStart || (r.status !== "COMPLETED" && r.scheduledStart > now);

/**
 * HR sets one round's status. Selecting moves the candidate on to the next round of their pipeline
 * (with its email); selecting in the last round is the hire decision. Rejecting closes the application;
 * on hold pauses it. Every change except back-to-pending emails the candidate.
 */
export async function setRoundStatus(params: {
  tenant: Tenant;
  applicationId: string;
  round: number;
  status: RoundOutcomeKey;
  actorEmail: string;
  actorUserId: string | null;
  note?: string | null;
}): Promise<{ changed: boolean; emailed: string | null; rounds: RoundsOverviewDto; warning?: string; offerError?: string | null }> {
  const { tenant, applicationId, round, status, actorEmail, actorUserId } = params;
  const note = params.note?.trim() || null;
  const app = await prisma.application.findFirst({
    where: { id: applicationId, tenantId: tenant.id },
    include: { user: true, job: true, technicalProject: true, offer: true },
  });
  if (!app) throw new HttpError(404, "not_found", "Application not found");
  if (app.stage === "WITHDRAWN") throw new HttpError(409, "application_withdrawn", "The candidate withdrew this application.");

  const pipeline = await pipelineForApplication(app.id);
  const def = pipeline[round - 1];
  if (!def) throw new HttpError(400, "invalid_round", `This candidate's process has ${pipeline.length} rounds.`);
  const isFinal = round === pipeline.length;

  const before = await roundStatusesOf(app.id);
  const current = before.rounds[round - 1]!;
  const hasActiveR1Attempt =
    status === "PENDING" && def.kind === "AI_ASSESSMENT" && current.started && !current.decidedAt && current.score === null
      ? (await prisma.assessmentAttempt.count({ where: { invite: { applicationId: app.id, roundNumber: 1 } } })) > 0
      : false;
  const needsRetryReset =
    status === "PENDING" &&
    current.started &&
    ((def.kind === "AI_ASSESSMENT" && Boolean(current.decidedAt || current.score !== null || hasActiveR1Attempt)) ||
      (def.kind === "AI_LIVE_TASK" &&
        Boolean(
          app.technicalProject &&
            (app.technicalProject.submittedAt ||
              app.technicalProject.status !== "INVITED" ||
              app.technicalProject.aiReport !== null),
        )) ||
      (def.kind === "LIVE_INTERVIEW" && Boolean(current.decidedAt)));
  if (current.status === status && !needsRetryReset) return { changed: false, emailed: null, rounds: before };

  const name = def.name;
  if (round > 1 && status !== "PENDING" && before.rounds[round - 2]!.status !== "SELECTED") {
    throw new HttpError(409, "previous_round_not_selected", `Select the candidate in the ${pipeline[round - 2]!.name} first.`);
  }
  const laterDecided = before.rounds.slice(round).some((r) => r.status === "SELECTED" || r.status === "REJECTED");
  const laterStarted = before.rounds.slice(round).some((r) => r.started);
  if (laterDecided && (status === "PENDING" || status === "ON_HOLD")) {
    throw new HttpError(
      409,
      "later_round_started",
      `The candidate has already been decided in a later round. Change the status of the later round instead.`,
    );
  }
  if (laterStarted && (status === "PENDING" || status === "ON_HOLD")) {
    // Cancel all undecided downstream interviews (including past/completed ones with no decision yet) and free their slots.
    const downstream = await prisma.interviewRound.findMany({
      where: {
        applicationId: app.id,
        sequence: { gte: round + 1 },
        status: { in: ["AWAITING_BOOKING", "SCHEDULED", "COMPLETED"] },
        OR: [{ hrDecision: null }, { hrDecision: "PENDING" }],
      },
      select: { id: true },
    });
    for (const r of downstream) {
      await prisma.interviewRound.update({ where: { id: r.id }, data: { status: "CANCELLED" } });
      await releaseRoundSlot(r.id);
    }
    if (
      pipeline.slice(round).some((p) => p.kind === "AI_LIVE_TASK") &&
      app.technicalProject &&
      !["APPROVED", "REJECTED"].includes(app.technicalProject.hrDecision)
    ) {
      await prisma.technicalProjectAssessment.update({
        where: { id: app.technicalProject.id },
        data: {
          status: "GENERATED",
          hrDecision: "PENDING",
          startedAt: null,
          submittedAt: null,
          submissionFiles: Prisma.DbNull,
          submissionMeta: Prisma.DbNull,
          aiReport: Prisma.DbNull,
          evaluatedAt: null,
          evaluatedModel: null,
        },
      });
    }
  }
  if (!current.started && status !== "PENDING") {
    throw new HttpError(409, "round_not_started", `The ${name} hasn't started for this candidate yet.`);
  }
  if (isFinal && status === "PENDING" && app.offer && !["DRAFT", "WITHDRAWN"].includes(app.offer.status)) {
    throw new HttpError(409, "offer_exists", "An offer has already been sent. Withdraw it before reopening the final round.");
  }

  const now = new Date();
  const path = `/${tenant.slug}/applications/${app.id}`;
  const email = async (template: "round_on_hold" | "round_rejected" | "round_selected", extra: Record<string, unknown> = {}, opts: { path?: string; buttonLabel?: string } = {}) => {
    await sendTrackedTemplate({
      tenantId: tenant.id,
      applicationId: app.id,
      to: app.user.email,
      template,
      tenant,
      vars: { jobTitle: app.job.title, roundName: name, ...extra },
      path: opts.path ?? path,
      buttonLabel: opts.buttonLabel,
      dedupKey: `round-${round}-${status}-${app.id}-${now.getTime()}`,
    }).catch((err) => logger.warn({ err, applicationId: app.id }, "round status email failed"));
    return template;
  };
  const hold = (reason: string) =>
    prisma.application.update({ where: { id: app.id }, data: { stage: "ON_HOLD", holdReason: note ?? reason, closedAt: null } });
  const close = () =>
    prisma.application.update({ where: { id: app.id }, data: { stage: "REJECTED", closedAt: now, holdReason: note ?? `Not selected in the ${name}` } });

  let emailed: string | null = null;
  let warning: string | undefined;
  let offerError: string | null | undefined;
  let finalHandledClose = false;

  /** Selected in a round that isn't the last: start the next round (its invite is the selection email). */
  const moveOn = async () => {
    const nextDef = pipeline[round];
    const nextStage = ["ON_HOLD", "IN_REVIEW", "SUBMITTED", "REJECTED", "NOT_SELECTED"].includes(app.stage)
      ? nextDef?.kind === "LIVE_INTERVIEW"
        ? "INTERVIEW"
        : "ASSESSMENT"
      : undefined;
    await prisma.application.update({
      where: { id: app.id },
      data: { holdReason: null, closedAt: null, ...(nextStage ? { stage: nextStage } : {}) },
    });
    const next = await advanceToNextRound({
      applicationId: app.id,
      tenant,
      fromPosition: round,
      panel: undefined,
    });
    emailed = next?.emailed ?? null;
    warning = next?.warning;
    if (!emailed) {
      const nextName = nextDef?.name ?? "next round";
      emailed = await email("round_selected", { nextStep: `The hiring team will send you the details of the ${nextName} shortly.` });
    }
  };

  if (def.kind === "AI_ASSESSMENT") {
    const retryDueAt = new Date(now.getTime() + 7 * 86_400_000);
    if (status === "PENDING") {
      await prisma.assessmentAttempt.deleteMany({
        where: { invite: { applicationId: app.id, roundNumber: 1 } },
      });
      await prisma.assessmentInvite.updateMany({
        where: { applicationId: app.id, roundNumber: 1 },
        data: {
          status: "INVITED",
          hrReviewStatus: "PENDING",
          hrReviewedBy: actorEmail,
          hrReviewedAt: now,
          dueAt: retryDueAt,
          emailSentAt: null,
          candidateOpenedAt: null,
          ...(note ? { hrComments: note } : {}),
        },
      });
    } else {
      await prisma.assessmentInvite.updateMany({
        where: { applicationId: app.id, roundNumber: 1 },
        data: {
          hrReviewStatus: status === "SELECTED" ? "APPROVED" : status,
          hrReviewedBy: actorEmail,
          hrReviewedAt: now,
          ...(note ? { hrComments: note } : {}),
        },
      });
    }
    if (status === "SELECTED") await moveOn();
  } else if (def.kind === "AI_LIVE_TASK") {
    if (app.technicalProject) {
      const project = app.technicalProject;
      const retryDueAt = new Date(now.getTime() + 7 * 86_400_000);
      const slotExpired = project.scheduledSlotEnd ? project.scheduledSlotEnd <= now : false;
      const dueExpired = project.dueAt ? project.dueAt <= now : true;
      let nextTaskSpec: Prisma.InputJsonValue | undefined;
      if (status === "PENDING") {
        const bank = await getLiveTaskQuestionBank(app.jobId).catch(() => null);
        if (bank && bank.questions.length > 0) {
          const picked =
            bank.selectedIds.length > 0
              ? bank.questions.filter((q) => bank.selectedIds.includes(q.id))
              : bank.questions;
          const pool = picked.length > 0 ? picked : bank.questions;
          const existingSpec =
            project.taskSpec && typeof project.taskSpec === "object" && !Array.isArray(project.taskSpec)
              ? (project.taskSpec as Record<string, unknown>)
              : {};
          nextTaskSpec = { ...existingSpec, liveQuestions: pool.slice(0, 10) } as unknown as Prisma.InputJsonValue;
        }
      }
      await prisma.technicalProjectAssessment.update({
        where: { id: project.id },
        data: {
          hrDecision: status === "SELECTED" ? "APPROVED" : status,
          ...(status === "SELECTED"
            ? { status: "PASSED", submittedAt: project.submittedAt ?? now }
            : status === "REJECTED"
              ? { status: "REJECTED" }
              : status === "PENDING"
                ? {
                    status: "INVITED",
                    startedAt: null,
                    submittedAt: null,
                    inviteSentAt: null,
                    candidateOpenedAt: null,
                    submissionFiles: Prisma.DbNull,
                    submissionMeta: Prisma.DbNull,
                    aiReport: Prisma.DbNull,
                    evaluatedAt: null,
                    evaluatedModel: null,
                    ...(nextTaskSpec ? { taskSpec: nextTaskSpec } : {}),
                    ...(dueExpired ? { dueAt: retryDueAt } : {}),
                    ...(slotExpired ? { scheduledSlotStart: null, scheduledSlotEnd: null } : {}),
                  }
                : {}),
          hrDecisionBy: actorEmail,
          hrDecisionAt: now,
          ...(note ? { hrDecisionComments: note } : {}),
        },
      });
    }
    if (status === "SELECTED") {
      await prisma.interviewRound.updateMany({
        where: { applicationId: app.id, sequence: 2, status: { in: ["SCHEDULED", "AWAITING_BOOKING"] }, roomName: { startsWith: "bh-r2-" } },
        data: { status: "COMPLETED" },
      });
      await moveOn();
    }
  } else if (isFinal) {
    const finalRound = await finalRoundOf(app.id);
    if (status === "REJECTED" && notHeld(finalRound, now)) {
      // Rejected before the interview took place: record it, free the recruiter's slot, close and email.
      if (finalRound) {
        await prisma.interviewRound.update({
          where: { id: finalRound.id },
          data: { hrDecision: "REJECTED", hrDecidedBy: actorEmail, hrDecidedAt: now, ...(note ? { hrFeedback: note } : {}) },
        });
      }
      await close();
      await cancelUpcomingRounds(app.id, round);
      emailed = await email("round_rejected");
      await publishMilestone({ applicationId: app.id, type: "application_closed", email: false });
      finalHandledClose = true;
    } else if (status === "SELECTED" || status === "REJECTED") {
      const result = await decideFinalRound({
        tenant,
        applicationId: app.id,
        selected: status === "SELECTED",
        actorEmail,
        actorUserId,
        feedback: note ?? undefined,
      });
      emailed = result.decision === "SELECTED" ? "final_round_selected" : "round_rejected";
      offerError = result.offerError;
      finalHandledClose = true;
    } else if (finalRound) {
      const reopenForRetry =
        status === "PENDING" &&
        (finalRound.status === "COMPLETED" ||
          finalRound.status === "CANCELLED" ||
          (finalRound.scheduledEnd ? finalRound.scheduledEnd <= now : false));
      if (reopenForRetry) await releaseRoundSlot(finalRound.id);
      await prisma.interviewRound.update({
        where: { id: finalRound.id },
        data: {
          hrDecision: status,
          hrDecidedBy: actorEmail,
          hrDecidedAt: now,
          ...(reopenForRetry
            ? {
                status: "AWAITING_BOOKING",
                scheduledStart: null,
                scheduledEnd: null,
                attendanceJoinedAt: null,
                attendanceLeftAt: null,
                bookByAt: new Date(now.getTime() + 7 * 86_400_000),
              }
            : {}),
          ...(note ? { hrFeedback: note } : {}),
        },
      });
    }
  } else {
    // A live interview before the last round.
    const row = await interviewRowAt(app.id, round);
    if (status === "SELECTED" && notHeld(row, now)) {
      throw new HttpError(409, "round_not_held", `You can select the candidate once the ${name} has taken place.`);
    }
    if (row) {
      const reopenForRetry =
        status === "PENDING" &&
        (row.status === "COMPLETED" ||
          row.status === "CANCELLED" ||
          (row.scheduledEnd ? row.scheduledEnd <= now : false));
      if (reopenForRetry) await releaseRoundSlot(row.id);
      await prisma.interviewRound.update({
        where: { id: row.id },
        data: {
          hrDecision: status === "SELECTED" ? "SELECTED" : status,
          hrDecidedBy: actorEmail,
          hrDecidedAt: now,
          ...(status === "SELECTED" ? { status: "COMPLETED" } : {}),
          ...(reopenForRetry
            ? {
                status: "AWAITING_BOOKING",
                scheduledStart: null,
                scheduledEnd: null,
                attendanceJoinedAt: null,
                attendanceLeftAt: null,
                bookByAt: new Date(now.getTime() + 7 * 86_400_000),
              }
            : {}),
          ...(note ? { hrFeedback: note } : {}),
        },
      });
    }
    if (status === "SELECTED") await moveOn();
  }

  // Shared consequences of on hold / rejected / back to pending.
  if (status === "ON_HOLD") {
    await hold(`${name} on hold`);
    emailed = await email("round_on_hold");
  } else if (status === "REJECTED" && !finalHandledClose) {
    await close();
    await cancelUpcomingRounds(app.id, round);
    emailed = await email("round_rejected");
    await publishMilestone({ applicationId: app.id, type: "application_closed", email: false });
  } else if (status === "PENDING") {
    const targetStage = def.kind === "LIVE_INTERVIEW" ? "INTERVIEW" : "ASSESSMENT";
    const shouldUpdateStage =
      ["ON_HOLD", "REJECTED", "NOT_SELECTED", "ROUND2_PENDING_HR_APPROVAL", "ROUND3_PENDING_FINAL_HR_APPROVAL"].includes(app.stage) ||
      (def.kind !== "LIVE_INTERVIEW" && app.stage === "INTERVIEW");
    if (shouldUpdateStage) {
      await prisma.application.update({
        where: { id: app.id },
        data: { stage: targetStage, holdReason: null, closedAt: null },
      });
    }
  }

  await prisma.applicationEvent.create({
    data: {
      applicationId: app.id,
      visibility: "INTERNAL",
      type: "round_status_updated",
      data: { round, roundName: name, status, from: current.status, note, by: actorEmail, emailed },
    },
  });
  logger.info({ applicationId: app.id, round, from: current.status, to: status, emailed }, `${name} set to ${statusLabel[status]}`);
  return { changed: true, emailed, rounds: await roundStatusesOf(app.id), warning, offerError };
}
