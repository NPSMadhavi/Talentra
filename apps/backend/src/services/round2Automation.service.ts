/**
 * Hands-free hand-offs around the Round 2 live task:
 *   Round 1 passed  → generate the live task, open Round 2 slots and email the
 *                     candidate to book; the task opens during the booked slot.
 *   Round 2 passed  → open the final round with bookable slots and email a
 *                     congratulations message asking the candidate to book.
 *   Round 2 failed  → result email, application closed.
 */
import crypto from "node:crypto";
import { prisma, type Prisma, type Tenant } from "@verity/db";
import { resumeSummarySchema } from "@verity/shared";
import { sendTrackedTemplate } from "./email.service.js";
import { emailRecruiters, internalEvent } from "./notification.service.js";
import { isLegacyLiveTaskBooking, pipelineForApplication, roundAt, snapshotPipeline } from "./pipeline.service.js";
import type { JobRoundDto } from "@verity/shared";
import { detectOrchestratorProfile, generateRound2LiveQuestions, generateRound2TechnicalProject, type Round2AiReport } from "./round2Ai.service.js";
import { pickLiveTaskQuestionsForCandidate } from "./liveTaskBank.service.js";
import { logger } from "../utils/logger.js";
import { formatInTimeZone } from "../utils/time.js";

const FINAL_ROUND_BOOK_WITHIN_DAYS = 5;
const FINAL_ROUND_SLOT_TIMES: Array<[number, number]> = [[10, 0], [11, 30], [14, 0], [16, 0]];
export const FINAL_ROUND_MINUTES = 45;

type TenantLite = Pick<Tenant, "id" | "slug" | "name" | "timezone" | "brandColor" | "logoUrl">;

function tzOffsetMs(at: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  return Date.UTC(+parts.year!, +parts.month! - 1, +parts.day!, +parts.hour!, +parts.minute!, +parts.second!) - at.getTime();
}

/** Wall-clock time in a time zone → UTC instant. */
export function zonedTime(y: number, m: number, d: number, h: number, min: number, timeZone: string): Date {
  const guess = Date.UTC(y, m, d, h, min);
  return new Date(guess - tzOffsetMs(new Date(guess), timeZone));
}

export function safeZone(tz: string | null | undefined): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz || "Asia/Kolkata" });
    return tz || "Asia/Kolkata";
  } catch {
    return "Asia/Kolkata";
  }
}

/** Weekday interview slots over the next few working days, in the tenant's time zone. */
export function finalRoundSlotTimes(now: Date, timeZone: string | null | undefined, days = FINAL_ROUND_BOOK_WITHIN_DAYS): Date[] {
  const tz = safeZone(timeZone);
  const local = new Date(now.getTime() + tzOffsetMs(now, tz));
  const out: Date[] = [];
  for (let offset = 1; out.length < days * FINAL_ROUND_SLOT_TIMES.length && offset <= days + 4; offset++) {
    const day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + offset));
    const dow = day.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    for (const [h, m] of FINAL_ROUND_SLOT_TIMES) {
      const at = zonedTime(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h, m, tz);
      if (at.getTime() > now.getTime() + 12 * 3600_000) out.push(at);
    }
  }
  return out;
}

/**
 * Round 1 passed: create (or refresh) the Round 2 live task and email the link.
 * Safe to call more than once: a task already sent, started or finished is left alone.
 */
export async function inviteRound2LiveTask(applicationId: string): Promise<{ invited: boolean; projectId?: string }> {
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { user: true, tenant: true, job: { include: { requirements: true } }, technicalProject: true },
  });
  if (!app) return { invited: false };
  const pipeline = await snapshotPipeline(app.id);
  const taskRound = pipeline.find((r) => r.kind === "AI_LIVE_TASK");
  const prevRound = taskRound ? roundAt(pipeline, taskRound.position - 1) : null;
  const existing = app.technicalProject;
  if (existing && !["PENDING_GENERATION", "GENERATED", "HR_APPROVED"].includes(existing.status)) {
    return { invited: false, projectId: existing.id };
  }
  if (existing?.status === "PENDING_GENERATION" && Date.now() - existing.updatedAt.getTime() < 5 * 60_000) {
    return { invited: false, projectId: existing.id };
  }

  // Placeholder first so the portal can show "preparing" while the task is generated.
  let placeholder = existing;
  if (!placeholder) {
    try {
      placeholder = await prisma.technicalProjectAssessment.create({
        data: { applicationId: app.id, tenantId: app.tenantId, jobId: app.jobId, status: "PENDING_GENERATION", taskSpec: {}, durationMinutes: 60 },
      });
    } catch (err) {
      if ((err as { code?: string })?.code === "P2002") {
        const raced = await prisma.technicalProjectAssessment.findUnique({ where: { applicationId: app.id }, select: { id: true } });
        return { invited: false, projectId: raced?.id };
      }
      throw err;
    }
  } else {
    placeholder = await prisma.technicalProjectAssessment.update({
      where: { id: placeholder.id },
      data: { status: "PENDING_GENERATION" },
    });
  }
  await prisma.application.update({ where: { id: app.id }, data: { stage: "ASSESSMENT", holdReason: null } });

  let spec: Awaited<ReturnType<typeof generateRound2TechnicalProject>>;
  try {
    const summary = resumeSummarySchema.safeParse(app.resumeSummary ?? {});
    const requiredSkills = app.job.requirements.filter((r) => r.kind === "HARD").flatMap((r) => r.keywords);
    const preferredSkills = app.job.requirements.filter((r) => r.kind === "PREFERRED").flatMap((r) => r.keywords);
    const profile = detectOrchestratorProfile({
      jobTitle: app.job.title,
      jobDescription: app.job.summary,
      requiredSkills,
      preferredSkills,
      responsibilities: app.job.summary,
    });
    const liveQuestionsOverride = await pickLiveTaskQuestionsForCandidate(app.jobId, () =>
      generateRound2LiveQuestions({
        jobTitle: app.job.title,
        jobDescription: app.job.summary,
        requiredSkills,
        preferredSkills,
        resumeText: app.resumeText,
        resumeSummary: summary.success ? summary.data : null,
        domain: profile.domain,
        seniority: profile.seniority,
      }),
    );
    spec = await generateRound2TechnicalProject({
      seed: `${app.id}:${Date.now()}`,
      jobTitle: app.job.title,
      jobDescription: app.job.summary,
      requiredSkills,
      preferredSkills,
      responsibilities: app.job.summary,
      resumeText: app.resumeText,
      resumeSummary: summary.success ? summary.data : null,
      liveQuestionsOverride,
    });
  } catch (err) {
    if (existing) {
      await prisma.technicalProjectAssessment.update({
        where: { id: placeholder.id },
        data: { status: existing.status === "PENDING_GENERATION" ? "GENERATED" : existing.status },
      }).catch(() => undefined);
    } else {
      await prisma.technicalProjectAssessment.delete({ where: { id: placeholder.id } }).catch(() => undefined);
    }
    throw err;
  }

  // Round 2 is run and checked by the AI, so no recruiter slot is needed: the task opens now and
  // the candidate starts it whenever they are ready within the window (the timer starts then).
  const now = new Date();
  const lastSlotEnd = new Date(now.getTime() + ROUND2_START_WITHIN_DAYS * 86_400_000);
  // Rounds opened for booking before this change are no longer needed.
  await prisma.interviewRound.updateMany({
    where: { applicationId: app.id, sequence: 2, status: "AWAITING_BOOKING", roomName: { startsWith: "bh-r2-" } },
    data: { status: "CANCELLED" },
  });
  const project = await prisma.technicalProjectAssessment.update({
    where: { id: placeholder.id },
    data: {
      status: "INVITED",
      taskSpec: spec as unknown as Prisma.InputJsonValue,
      durationMinutes: spec.durationMinutes,
      totalMarks: spec.totalMarks,
      hrTaskApproved: true,
      hrTaskReviewedBy: "automation",
      hrTaskReviewedAt: now,
      // Open from now until the start-by date.
      scheduledSlotStart: now,
      scheduledSlotEnd: lastSlotEnd,
      dueAt: lastSlotEnd,
      candidateOpenedAt: null,
      startedAt: null,
      submittedAt: null,
    },
  });

  const tz = app.tenant.timezone;
  await sendTrackedTemplate({
    tenantId: app.tenantId,
    applicationId: app.id,
    to: app.user.email,
    template: "round2_invited",
    tenant: app.tenant,
    vars: {
      jobTitle: app.job.title,
      roundName: taskRound?.name ?? "Second Round",
      prevRoundName: prevRound?.name ?? "First Round",
      projectTitle: spec.title,
      bookBy: formatInTimeZone(lastSlotEnd, tz),
      durationMinutes: spec.durationMinutes,
      taskKind: spec.domain === "CHEMICAL" ? "process-control simulation" : "live coding task",
    },
    path: `/${app.tenant.slug}/applications/${app.id}/assessments/round-2?round=${taskRound?.position ?? 2}`,
    buttonLabel: "Start your live task",
    dedupKey: `r2-live-invite-${project.id}`,
  }).catch((err) => logger.warn({ err, applicationId: app.id }, "Round 2 invite email failed"));

  await internalEvent(app.id, "round2_invited", { projectId: project.id, title: spec.title, domain: spec.domain }, app.userId);
  return { invited: true, projectId: project.id };
}

/** Days a candidate has to book a recruiter slot for a newly opened round. */
export const BOOKING_WINDOW_DAYS = 7;
/** Days a candidate has to start the Round 2 live task (matches the 3-day link validity). */
export const ROUND2_START_WITHIN_DAYS = 3;

/**
 * Creates (once) a round the candidate books from recruiter-offered slots (see slots.service).
 * When no recruiter has free times for that round, the hiring team is emailed to add some.
 */
export async function openBookableRound(
  applicationId: string,
  tenant: TenantLite,
  opts: { sequence: number; title: string; description: string; minutes: number; roomPrefix: string; panel?: { name: string; title: string }; notifyIfEmpty?: boolean },
) {
  const existingRows = (
    await prisma.interviewRound.findMany({
      where: { applicationId, sequence: opts.sequence },
      include: { slots: true },
      orderBy: { createdAt: "desc" },
    })
  ).filter((r) => !isLegacyLiveTaskBooking(r));
  let round = existingRows.find((r) => r.status !== "CANCELLED") ?? existingRows[0] ?? null;
  const now = new Date();
  const bookByAt = new Date(now.getTime() + BOOKING_WINDOW_DAYS * 86_400_000);
  if (!round) {
    round = await prisma.interviewRound.create({
      data: {
        applicationId,
        sequence: opts.sequence,
        title: opts.title,
        description: opts.description,
        durationMinutes: opts.minutes,
        status: "AWAITING_BOOKING",
        bookByAt,
        hrDecision: "PENDING",
        roomName: `${opts.roomPrefix}-${applicationId.slice(-8)}-${crypto.randomBytes(3).toString("hex")}`,
        panelists: { create: [opts.panel ?? { name: `${tenant.name} hiring team`, title: "Hiring panel" }] },
      },
      include: { slots: true },
    });
  } else if (round.status === "AWAITING_BOOKING" || round.status === "CANCELLED") {
    await prisma.interviewRound.update({
      where: { id: round.id },
      data: {
        status: "AWAITING_BOOKING",
        scheduledStart: null,
        scheduledEnd: null,
        attendanceJoinedAt: null,
        attendanceLeftAt: null,
        emailSentAt: null,
        candidateOpenedAt: null,
        hrDecision: "PENDING",
        hrFeedback: null,
        hrScore: null,
        hrDecidedAt: null,
        hrDecidedBy: null,
        decisionEmailSentAt: null,
        bookByAt,
      },
    });
  }
  if (opts.notifyIfEmpty !== false) {
    const freeTimes = await prisma.recruiterSlot.count({
      where: {
        tenantId: tenant.id,
        sequence: opts.sequence,
        bookedRoundId: null,
        startsAt: { gt: new Date(now.getTime() + 5 * 60_000) },
      },
    });
    if (freeTimes === 0) {
      await emailRecruiters(applicationId, "staff_add_slots", { roundTitle: opts.title }).catch((err) =>
        logger.warn({ err, applicationId }, "Could not ask recruiters to add slots"),
      );
    }
  }
  return prisma.interviewRound.findUniqueOrThrow({ where: { id: round.id }, include: { slots: true, panelists: true } });
}

/** Opens a live-interview round of the pipeline for booking from recruiter slots. */
export async function openInterviewRound(
  applicationId: string,
  tenant: TenantLite,
  round: JobRoundDto,
  panel?: { name: string; title: string; staffUserId?: string | null },
) {
  return openBookableRound(applicationId, tenant, {
    sequence: round.position,
    title: round.name,
    description: round.description || "A live video interview with the hiring team.",
    minutes: round.durationMinutes,
    roomPrefix: `bh-iv${round.position}`,
    panel: panel ? { name: panel.name, title: panel.title } : undefined,
  });
}

/** Opens the last round of the pipeline (the final interview). */
export async function openFinalRound(applicationId: string, tenant: TenantLite, panel?: { name: string; title: string; staffUserId?: string | null }) {
  const pipeline = await snapshotPipeline(applicationId);
  return openInterviewRound(applicationId, tenant, pipeline[pipeline.length - 1]!, panel);
}

/**
 * The candidate cleared the round at `fromPosition`: start the next round of their pipeline.
 *   AI live task   → generate the task and email the link (round2_invited)
 *   live interview → open it for booking and email "you cleared X, book the next round"
 * Returns null when `fromPosition` is the last round (the hire decision is made there instead).
 */
export async function advanceToNextRound(params: {
  applicationId: string;
  tenant: TenantLite;
  fromPosition: number;
  panel?: { name: string; title: string; staffUserId?: string | null };
  /** Override the email sent when the next round is an interview (the live-task result email does this). */
  interviewEmail?: (next: JobRoundDto, bookBy: Date) => Promise<unknown>;
}): Promise<{ next: JobRoundDto; emailed: string | null; interviewRoundId?: string; warning?: string } | null> {
  const { applicationId, tenant, fromPosition } = params;
  const pipeline = await snapshotPipeline(applicationId);
  const from = roundAt(pipeline, fromPosition);
  const next = roundAt(pipeline, fromPosition + 1);
  if (!next) return null;

  if (next.kind === "AI_LIVE_TASK") {
    try {
      const r = await inviteRound2LiveTask(applicationId);
      return { next, emailed: r.invited ? "round2_invited" : null };
    } catch (err) {
      logger.warn({ err, applicationId }, "Live task invite failed");
      return { next, emailed: null, warning: `The ${next.name} task could not be prepared automatically.` };
    }
  }

  const round = await openInterviewRound(applicationId, tenant, next, params.panel);
  const app = await prisma.application.update({
    where: { id: applicationId },
    data: { stage: "INTERVIEW", holdReason: null, closedAt: null },
    include: { user: true, job: true },
  });
  const bookBy = round.bookByAt ?? new Date(Date.now() + BOOKING_WINDOW_DAYS * 86_400_000);
  if (params.interviewEmail) {
    await params.interviewEmail(next, bookBy);
    return { next, emailed: "custom", interviewRoundId: round.id };
  }
  await sendTrackedTemplate({
    tenantId: tenant.id,
    applicationId,
    to: app.user.email,
    template: "round_selected",
    tenant,
    vars: {
      jobTitle: app.job.title,
      roundName: from?.name ?? `Round ${fromPosition}`,
      nextStep: `Next is the ${next.name}: a live video interview with the hiring team. Please book a time in your candidate portal by ${formatInTimeZone(bookBy, tenant.timezone)}.`,
    },
    path: `/${tenant.slug}/applications/${applicationId}`,
    buttonLabel: `Book your ${next.name} slot`,
    roundSequence: next.position,
    dedupKey: `round-advance-${applicationId}-${next.position}-${round.id}`,
  }).catch((err) => logger.warn({ err, applicationId }, "Next round email failed"));
  await internalEvent(applicationId, "round_opened", { position: next.position, name: next.name, roundId: round.id }, null);
  return { next, emailed: "round_selected", interviewRoundId: round.id };
}

/** Minutes reserved for a Round 2 slot: the task itself plus time for the system check. */
export const ROUND2_SETUP_MINUTES = 15;
/** The live task opens this long before the booked slot starts. */
export const ROUND2_EARLY_OPEN_MINUTES = 10;

/** Apply the automatic Round 2 outcome: stage, final round, and the result email. */
export async function applyRound2Outcome(params: {
  applicationId: string;
  tenant: TenantLite;
  report: Round2AiReport;
  disqualified: boolean;
}) {
  const { applicationId, tenant, report, disqualified } = params;
  const app = await prisma.application.findUniqueOrThrow({ where: { id: applicationId }, include: { user: true, job: true } });
  const tests = `${report.testSummary.passed}/${report.testSummary.total} test cases passed`;
  // The booked Round 2 slot is used up once the task is submitted.
  await prisma.interviewRound.updateMany({
    where: { applicationId, sequence: 2, status: { in: ["SCHEDULED", "AWAITING_BOOKING"] }, roomName: { startsWith: "bh-r2-" } },
    data: { status: "COMPLETED" },
  });
  const pipeline = await pipelineForApplication(applicationId);
  const taskRound = pipeline.find((r) => r.kind === "AI_LIVE_TASK") ?? roundAt(pipeline, 2)!;

  if (disqualified) {
    // Proctoring already put the application on hold and emailed the candidate.
    return { outcome: "ON_HOLD" as const, finalRound: null };
  }

  if (report.passed) {
    await prisma.application.update({ where: { id: app.id }, data: { holdReason: null } });
    const advanced = await advanceToNextRound({
      applicationId: app.id,
      tenant,
      fromPosition: taskRound.position,
      interviewEmail: (next, bookBy) =>
        sendTrackedTemplate({
          tenantId: tenant.id,
          applicationId: app.id,
          to: app.user.email,
          template: "round2_passed",
          tenant,
          vars: {
            jobTitle: app.job.title,
            prevRoundName: taskRound.name,
            roundName: next.name,
            score: String(report.overallScore),
            tests,
            bookBy: formatInTimeZone(bookBy, tenant.timezone),
          },
          path: `/${tenant.slug}/applications/${app.id}`,
          buttonLabel: `Book your ${next.name} slot`,
          roundSequence: next.position,
          dedupKey: `r2-pass-${app.id}`,
        }).catch((err) => logger.warn({ err, applicationId: app.id }, "Round 2 pass email failed")),
    });
    const finalRound = advanced?.interviewRoundId
      ? await prisma.interviewRound.findUnique({ where: { id: advanced.interviewRoundId } })
      : null;
    await internalEvent(app.id, "round2_passed", { score: report.overallScore, tests, nextRoundId: finalRound?.id ?? null }, app.userId);
    return { outcome: "PASSED" as const, finalRound };
  }

  await prisma.application.update({
    where: { id: app.id },
    data: {
      stage: "REJECTED",
      closedAt: new Date(),
      holdReason: `${taskRound.name} live task: ${tests} (${report.overallScore}%), below the ${report.passPercentage}% pass mark.`,
    },
  });
  await sendTrackedTemplate({
    tenantId: tenant.id,
    applicationId: app.id,
    to: app.user.email,
    template: "round2_rejected",
    tenant,
    vars: { jobTitle: app.job.title, roundName: taskRound.name, score: String(report.overallScore), tests, passMark: String(report.passPercentage) },
    path: `/${tenant.slug}/applications/${app.id}`,
    dedupKey: `r2-reject-${app.id}`,
  }).catch((err) => logger.warn({ err, applicationId: app.id }, "Round 2 result email failed"));
  await internalEvent(app.id, "application_closed", { round: taskRound.position, score: report.overallScore, tests }, app.userId);
  return { outcome: "REJECTED" as const, finalRound: null };
}
