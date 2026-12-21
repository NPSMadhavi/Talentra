import { prisma, type Prisma, type Tenant } from "@verity/db";
import type { RoundOutcomeKey, RoundsOverviewDto, RoundStatusDto } from "@verity/shared";
import { HttpError } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { formatInTimeZone } from "../utils/time.js";
import { sendTrackedTemplate } from "./email.service.js";
import { internalEvent, publishMilestone } from "./notification.service.js";
import { FINAL_ROUND_SELECTED, finalRoundOf, generateOfferDraft } from "./offerFlow.service.js";
import { inviteRound2LiveTask, openFinalRound } from "./round2Automation.service.js";
import { releaseRoundSlot, ROUND_NAMES } from "./slots.service.js";

/**
 * One source of truth for "where is this candidate, and how did each round go":
 *   Round 1 = AI assessment (AssessmentInvite roundNumber 1)
 *   Round 2 = live task (TechnicalProjectAssessment + its booking round, sequence 2)
 *   Round 3 = final interview (InterviewRound sequence 3)
 * Each round is PENDING, SELECTED, ON_HOLD or REJECTED.
 */

export type RoundNo = 1 | 2 | 3;
const ROUND_KIND: Record<RoundNo, string> = { 1: "AI assessment", 2: "Live task", 3: "Final interview" };
const CLOSED = new Set(["REJECTED", "NOT_SELECTED", "WITHDRAWN"]);
const PAST_FINAL = new Set(["OFFER", "ONBOARDING", "HIRED"]);

export interface RoundFacts {
  stage: string;
  holdReason: string | null;
  r1: { exists: boolean; decision: string | null; decidedAt: Date | null; score: number | null; submittedAt: Date | null } | null;
  r2: {
    exists: boolean;
    projectStatus: string | null;
    decision: string | null;
    decidedAt: Date | null;
    score: number | null;
    scheduledStart: Date | null;
  } | null;
  r3: { exists: boolean; status: string | null; decision: string | null; decidedAt: Date | null; score: number | null; scheduledStart: Date | null } | null;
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
  const r1Started = Boolean(f.r1?.exists);
  const r2Started = Boolean(f.r2?.exists);
  const r3Started = Boolean(f.r3?.exists);

  const s1: RoundOutcomeKey =
    outcomeOf(f.r1?.decision) ??
    (r2Started || r3Started ? "SELECTED" : null) ??
    // Auto-scored below the bar (older data, before the status was stored explicitly).
    (r1Started && /^Round 1/i.test(f.holdReason ?? "") && (f.stage === "IN_REVIEW" || f.stage === "ON_HOLD") ? "ON_HOLD" : null) ??
    "PENDING";
  const s2: RoundOutcomeKey =
    outcomeOf(f.r2?.decision) ?? outcomeOf(f.r2?.projectStatus) ?? (r3Started ? "SELECTED" : null) ?? "PENDING";
  const s3: RoundOutcomeKey = outcomeOf(f.r3?.decision) ?? (PAST_FINAL.has(f.stage) ? "SELECTED" : null) ?? "PENDING";

  const statuses: Record<RoundNo, RoundOutcomeKey> = { 1: s1, 2: s2, 3: s3 };
  const started: Record<RoundNo, boolean> = { 1: r1Started, 2: r2Started, 3: r3Started };
  const current = (([1, 2, 3] as RoundNo[]).find((n) => statuses[n] !== "SELECTED") ?? 3) as RoundNo;

  // An application closed or held at the current round shows that on the round itself.
  if (statuses[current] === "PENDING" && started[current]) {
    if (f.stage === "REJECTED" || f.stage === "NOT_SELECTED") statuses[current] = "REJECTED";
    else if (f.stage === "ON_HOLD") statuses[current] = "ON_HOLD";
  }

  const rounds: RoundStatusDto[] = ([1, 2, 3] as RoundNo[]).map((n) => ({
    round: n,
    name: ROUND_NAMES[n]!,
    kind: ROUND_KIND[n],
    status: statuses[n],
    started: started[n],
    isCurrent: n === current,
    scheduledStart: (n === 2 ? f.r2?.scheduledStart : n === 3 ? f.r3?.scheduledStart : null)?.toISOString() ?? null,
    decidedAt: (n === 1 ? f.r1?.decidedAt : n === 2 ? f.r2?.decidedAt : f.r3?.decidedAt)?.toISOString() ?? null,
    score: (n === 1 ? f.r1?.score : n === 2 ? f.r2?.score : f.r3?.score) ?? null,
  }));

  return {
    currentRound: current,
    currentStatus: statuses[current],
    completed: statuses[3] === "SELECTED",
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
    where: { sequence: { in: [2, 3] } },
    select: { sequence: true, status: true, hrDecision: true, hrDecidedAt: true, hrScore: true, scheduledStart: true },
  },
} satisfies Prisma.ApplicationSelect;

type FactsRow = {
  stage: string;
  holdReason: string | null;
  assessmentInvites: { hrReviewStatus: string; hrReviewedAt: Date | null; attempt: { submittedAt: Date | null; autoScore: number | null } | null }[];
  technicalProject: { status: string; hrDecision: string; hrDecisionAt: Date | null; aiReport: unknown; evaluatedAt: Date | null } | null;
  interviewRounds: { sequence: number; status: string; hrDecision: string | null; hrDecidedAt: Date | null; hrScore: number | null; scheduledStart: Date | null }[];
};

function factsOf(a: FactsRow): RoundFacts {
  const inv = a.assessmentInvites[0];
  const tp = a.technicalProject;
  const r2Round = a.interviewRounds.find((r) => r.sequence === 2 && r.status !== "CANCELLED");
  // A final round rejected before it took place is cancelled but still carries the decision.
  const r3Round =
    a.interviewRounds.find((r) => r.sequence === 3 && r.status !== "CANCELLED") ??
    a.interviewRounds.find((r) => r.sequence === 3 && r.hrDecision === "REJECTED");
  const tpStarted = Boolean(tp && !["PENDING_GENERATION", "GENERATED"].includes(tp.status));
  const tpScore = tp?.aiReport && typeof (tp.aiReport as { overallScore?: unknown }).overallScore === "number"
    ? ((tp.aiReport as { overallScore: number }).overallScore)
    : null;
  return {
    stage: a.stage,
    holdReason: a.holdReason,
    r1: inv
      ? {
          exists: true,
          decision: inv.hrReviewStatus === "PENDING" ? null : inv.hrReviewStatus,
          decidedAt: inv.hrReviewStatus === "PENDING" ? null : inv.hrReviewedAt,
          score: inv.attempt?.autoScore ?? null,
          submittedAt: inv.attempt?.submittedAt ?? null,
        }
      : null,
    r2:
      tpStarted || r2Round
        ? {
            exists: true,
            projectStatus: tp?.status ?? null,
            decision: tp && tp.hrDecision !== "PENDING" ? tp.hrDecision : null,
            decidedAt: tp?.hrDecisionAt ?? tp?.evaluatedAt ?? null,
            score: tpScore,
            scheduledStart: r2Round?.scheduledStart ?? null,
          }
        : null,
    r3: r3Round
      ? {
          exists: true,
          status: r3Round.status,
          decision: r3Round.hrDecision && r3Round.hrDecision !== "PENDING" ? r3Round.hrDecision : null,
          decidedAt: r3Round.hrDecidedAt,
          score: r3Round.hrScore,
          scheduledStart: r3Round.scheduledStart,
        }
      : null,
  };
}

/** Round statuses for many applications in one query (admin lists). */
export async function roundStatusesFor(applicationIds: string[]): Promise<Map<string, RoundsOverviewDto>> {
  if (applicationIds.length === 0) return new Map();
  const apps = await prisma.application.findMany({
    where: { id: { in: applicationIds } },
    select: { id: true, stage: true, holdReason: true, ...appFactsInclude },
  });
  return new Map(apps.map((a) => [a.id, deriveRoundStatuses(factsOf(a as unknown as FactsRow))]));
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
  if (round.hrDecision === FINAL_ROUND_SELECTED || round.hrDecision === "REJECTED") {
    throw new HttpError(
      409,
      "final_round_decided",
      `The final round outcome was already recorded (${round.hrDecision === FINAL_ROUND_SELECTED ? "selected" : "not selected"})`,
    );
  }
  const score = params.score;
  const updatedRound = await prisma.interviewRound.update({
    where: { id: round.id },
    data: {
      status: "COMPLETED",
      hrFeedback: params.feedback ? String(params.feedback).slice(0, 5000) : round.hrFeedback,
      hrScore: Number.isFinite(Number(score)) && score !== "" && score !== null && score !== undefined ? Math.max(0, Math.min(100, Number(score))) : round.hrScore,
      hrRecommendation: params.recommendation ? String(params.recommendation).slice(0, 40) : round.hrRecommendation,
      hrDecision: selected ? FINAL_ROUND_SELECTED : "REJECTED",
      hrDecidedBy: params.actorEmail,
      hrDecidedAt: new Date(),
      decisionEmailSentAt: new Date(),
    },
  });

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
      dedupKey: `r3-selected-${updatedRound.id}`,
    });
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
    vars: { jobTitle: app.job.title, roundName: ROUND_NAMES[3] },
    path: `/${tenant.slug}/applications/${app.id}`,
    dedupKey: `r3-reject-${updatedRound.id}`,
  });
  await publishMilestone({ applicationId: app.id, type: "application_closed", email: false });
  await internalEvent(app.id, "application_closed", { round: 3, by: params.actorEmail }, params.actorUserId);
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

/**
 * HR sets one round's status. Selecting moves the candidate on to the next round (with its email);
 * rejecting closes the application; on hold pauses it. Every change except back-to-pending emails the candidate.
 */
export async function setRoundStatus(params: {
  tenant: Tenant;
  applicationId: string;
  round: RoundNo;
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

  const before = await roundStatusesOf(app.id);
  const current = before.rounds[round - 1]!;
  if (current.status === status) return { changed: false, emailed: null, rounds: before };

  const name = ROUND_NAMES[round]!;
  if (round > 1 && status !== "PENDING" && before.rounds[round - 2]!.status !== "SELECTED") {
    throw new HttpError(409, "previous_round_not_selected", `Select the candidate in the ${ROUND_NAMES[round - 1]} first.`);
  }
  const laterStarted = before.rounds.slice(round).some((r) => r.started);
  if (laterStarted && (status === "PENDING" || status === "ON_HOLD")) {
    throw new HttpError(
      409,
      "later_round_started",
      `The candidate has already moved past the ${name}. Change the status of the later round instead.`,
    );
  }
  if (!current.started && status !== "PENDING") {
    throw new HttpError(409, "round_not_started", `The ${name} hasn't started for this candidate yet.`);
  }
  if (round === 3 && status === "PENDING" && app.offer && !["DRAFT", "WITHDRAWN"].includes(app.offer.status)) {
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

  if (round === 1) {
    await prisma.assessmentInvite.updateMany({
      where: { applicationId: app.id, roundNumber: 1 },
      data: {
        hrReviewStatus: status === "SELECTED" ? "APPROVED" : status,
        hrReviewedBy: actorEmail,
        hrReviewedAt: now,
        ...(note ? { hrComments: note } : {}),
      },
    });
    if (status === "SELECTED") {
      await prisma.application.update({ where: { id: app.id }, data: { holdReason: null, closedAt: null } });
      // Moves on to Round 2: the live-task invite ("you passed Round 1, book your slot") is the selection email.
      try {
        const r = await inviteRound2LiveTask(app.id);
        emailed = r.invited ? "round2_invited" : null;
      } catch (err) {
        logger.warn({ err, applicationId: app.id }, "Round 2 invite after manual Round 1 selection failed");
        warning = "Round 2 task could not be prepared automatically; the candidate was told details will follow.";
      }
      if (!emailed) {
        emailed = await email("round_selected", { nextStep: "The hiring team will send you the details of the Second Round shortly." });
      }
    }
  } else if (round === 2) {
    if (app.technicalProject) {
      const project = app.technicalProject;
      await prisma.technicalProjectAssessment.update({
        where: { id: project.id },
        data: {
          hrDecision: status === "SELECTED" ? "APPROVED" : status,
          ...(status === "SELECTED"
            ? { status: "PASSED" }
            : status === "REJECTED"
              ? { status: "REJECTED" }
              : status === "PENDING" && ["PASSED", "REJECTED", "REVISION_REQUESTED"].includes(project.status)
                ? { status: project.submittedAt ? "SUBMITTED" : "INVITED" }
                : {}),
          hrDecisionBy: actorEmail,
          hrDecisionAt: now,
          ...(note ? { hrDecisionComments: note } : {}),
        },
      });
    }
    if (status === "SELECTED") {
      await prisma.interviewRound.updateMany({
        where: { applicationId: app.id, sequence: 2, status: { in: ["SCHEDULED", "AWAITING_BOOKING"] } },
        data: { status: "COMPLETED" },
      });
      const finalRound = await openFinalRound(app.id, tenant);
      await prisma.application.update({ where: { id: app.id }, data: { stage: "INTERVIEW", holdReason: null, closedAt: null } });
      emailed = await email(
        "round_selected",
        {
          nextStep: `Next is the Final Round: a live video interview with the hiring team. Please book a time in your candidate portal by ${formatInTimeZone(finalRound.bookByAt ?? now, tenant.timezone)}.`,
        },
        { path: `${path}/interviews`, buttonLabel: "Book your final round slot" },
      );
    }
  } else {
    const finalRound = await finalRoundOf(app.id);
    const notHeldYet =
      !finalRound ||
      finalRound.status === "AWAITING_BOOKING" ||
      !finalRound.scheduledStart ||
      (finalRound.status !== "COMPLETED" && finalRound.scheduledStart > now);
    if (status === "REJECTED" && notHeldYet) {
      // Rejected before the interview took place: record it, free the recruiter's slot, close and email.
      await prisma.interviewRound.updateMany({
        where: { applicationId: app.id, sequence: 3, status: { not: "CANCELLED" } },
        data: { hrDecision: "REJECTED", hrDecidedBy: actorEmail, hrDecidedAt: now, ...(note ? { hrFeedback: note } : {}) },
      });
      await close();
      await cancelUpcomingRounds(app.id, 3);
      emailed = await email("round_rejected");
      await publishMilestone({ applicationId: app.id, type: "application_closed", email: false });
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
    } else {
      await prisma.interviewRound.updateMany({
        where: { applicationId: app.id, sequence: 3, status: { not: "CANCELLED" } },
        data: { hrDecision: status, hrDecidedBy: actorEmail, hrDecidedAt: now, ...(note ? { hrFeedback: note } : {}) },
      });
    }
  }

  // Shared consequences of on hold / rejected / back to pending.
  if (status === "ON_HOLD") {
    await hold(`${name} on hold`);
    emailed = await email("round_on_hold");
  } else if (status === "REJECTED" && !(round === 3)) {
    await close();
    await cancelUpcomingRounds(app.id, round);
    emailed = await email("round_rejected");
    await publishMilestone({ applicationId: app.id, type: "application_closed", email: false });
  } else if (status === "PENDING" && ["ON_HOLD", "REJECTED", "NOT_SELECTED"].includes(app.stage)) {
    const reopen = round === 1 ? "ASSESSMENT" : "INTERVIEW";
    await prisma.application.update({ where: { id: app.id }, data: { stage: reopen, holdReason: null, closedAt: null } });
  }

  await prisma.applicationEvent.create({
    data: {
      applicationId: app.id,
      visibility: "INTERNAL",
      type: "round_status_updated",
      data: { round, status, from: current.status, note, by: actorEmail, emailed },
    },
  });
  logger.info({ applicationId: app.id, round, from: current.status, to: status, emailed }, `${name} set to ${statusLabel[status]}`);
  return { changed: true, emailed, rounds: await roundStatusesOf(app.id), warning, offerError };
}
