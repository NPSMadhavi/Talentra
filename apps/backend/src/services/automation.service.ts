import { prisma, type Prisma } from "@verity/db";
import { resumeSummarySchema } from "@verity/shared";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { aiEnabled, env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { callAiJson, generateCandidateAssessmentQuestions } from "./ai.service.js";
import { sendTrackedTemplate } from "./email.service.js";
import { internalEvent, publishMilestone } from "./notification.service.js";
import { evaluateScreeningAnswersWithAi, readJobScreeningPolicy, toUiQuestionType, type PerQuestionEvaluation } from "./screeningAi.service.js";
import { scoreApplication } from "./scoring.service.js";
import { curateJobMcqBank, drawRandomizedCandidateMcqs, generateMcqBank100, getJobMcqBank } from "./mcqBank.service.js";

function getTenantSlotsFilePath(tenantSlug: string) {
  const safe = tenantSlug.replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(env.STORAGE_DIR || "./storage", `interview_slots_${safe}.json`);
}

async function readTenantSlots(tenantSlug: string): Promise<any[]> {
  try {
    const raw = await fs.readFile(getTenantSlotsFilePath(tenantSlug), "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeTenantSlots(tenantSlug: string, slots: any[]) {
  const filePath = getTenantSlotsFilePath(tenantSlug);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(slots, null, 2), "utf-8");
}

/**
 * Step 1: Strictly automated pipeline on Application Submit.
 * Runs AI resume + JD scoring AND AI screening-question evaluation together,
 * then automatically starts Round 1 Assessment (or places ON_HOLD) without admin consent.
 */
export async function onApplicationSubmittedAuto(applicationId: string) {
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      user: true,
      job: { include: { questions: { orderBy: { order: "asc" } } } },
      answers: true,
      tenant: true,
    },
  });
  if (!app) return;

  // 1. Score resume against JD first
  await scoreApplication(app.id).catch((err) => logger.warn({ err, applicationId: app.id }, "Resume scoring failed"));

  // 2. Map candidate's submitted screening answers from the Apply flow
  const answerByQId = new Map(app.answers.map((a) => [a.questionId, a.value]));
  const mappedAnswers: ScreeningAnswerInput[] = app.job.questions.map((q) => {
    const raw = answerByQId.get(q.id);
    const ansStr = raw === null || raw === undefined ? "" : String(raw);
    return {
      questionId: q.id,
      prompt: q.prompt,
      type: toUiQuestionType(q.type, q.options || []),
      category: q.category || "General",
      points: q.points || 20,
      answer: ansStr,
      correctOptionIndex: q.correctOptionIndex ?? undefined,
      options: q.options || [],
    };
  });

  // 3. Evaluate screening + resume fit and automatically start Round 1 Assessment
  await evaluateScreeningAndAutomate(app.id, mappedAnswers);
}

export interface ScreeningAnswerInput {
  questionId: string;
  prompt: string;
  type: string;
  category?: string;
  points?: number;
  answer: string;
  correctOptionIndex?: number;
  options?: string[];
}

export interface ScreeningEvaluationResult {
  decision: "SHORTLISTED" | "ON_HOLD";
  score: number;
  reason: string;
  flaggedItems: string[];
  evaluatedModel: string;
}

/**
 * Step 2: Evaluates Screening Test answers using deterministic validation + Ubuntu Ollama LLM (qwen3.5:9b).
 * Auto-shortlists suitable candidates and sends slot booking link;
 * otherwise sets stage to ON_HOLD with an automatically written reason.
 */
export async function evaluateScreeningAndAutomate(
  applicationId: string,
  answers: ScreeningAnswerInput[],
  screeningThreshold?: number,
): Promise<{
  evaluation: ScreeningEvaluationResult & { perQuestionEvaluations?: PerQuestionEvaluation[] };
  assessmentUrl?: string;
}> {
  const app = await prisma.application.findUniqueOrThrow({
    where: { id: applicationId },
    include: {
      user: true,
      job: { include: { questions: { orderBy: { order: "asc" } } } },
      tenant: true,
    },
  });

  const jobPolicy = await readJobScreeningPolicy(app.tenant.slug, app.jobId, app.job.title);
  const effectiveThreshold =
    typeof screeningThreshold === "number" && screeningThreshold > 0
      ? screeningThreshold
      : jobPolicy.screeningScoreThreshold || 70;

  const summaryParsed = resumeSummarySchema.safeParse(app.resumeSummary ?? {});
  const aiEval = await evaluateScreeningAnswersWithAi({
    job: app.job,
    questions: app.job.questions,
    answers,
    resumeSkills: summaryParsed.success ? summaryParsed.data.skills : [],
    resumeExperience: summaryParsed.success ? summaryParsed.data.totalExperience : null,
    screeningThreshold: effectiveThreshold,
  });

  const aiDecision = aiEval.decision;
  const aiScore = aiEval.score;
  const aiReason = aiEval.reason;
  const flaggedItems = aiEval.flaggedItems;
  const belowThreshold = aiScore < effectiveThreshold;

  const evaluation = {
    decision: aiDecision,
    score: aiScore,
    reason: aiReason,
    flaggedItems,
    evaluatedModel: aiEval.evaluatedModel,
    perQuestionEvaluations: aiEval.perQuestionEvaluations,
  };

  const ctcCapExceeded = answers.some((a: any) => {
    if (typeof a.maxExpectedValue !== "number" || a.maxExpectedValue <= 0) return false;
    const m = String(a.answer || "").match(/-?\d+(?:\.\d+)?/);
    return m ? parseFloat(m[0]) > a.maxExpectedValue : false;
  });

  // 3. Persist result & trigger automated next action (ON_HOLD + official email on threshold/criteria failure)
  if (aiDecision === "ON_HOLD" || ctcCapExceeded || belowThreshold) {
    const holdReasonText = aiReason;
    await prisma.application.update({
      where: { id: app.id },
      data: {
        stage: "ON_HOLD",
        holdReason: holdReasonText,
        screeningResult: { ...evaluation, decision: "ON_HOLD", answers, evaluatedAt: new Date().toISOString() } as unknown as Prisma.InputJsonValue,
      },
    });

    await internalEvent(app.id, "on_hold", { reason: holdReasonText, score: aiScore, flaggedItems }, app.userId);

    void sendTrackedTemplate({
      tenantId: app.tenantId,
      applicationId: app.id,
      to: app.user.email,
      template: "screening_on_hold",
      tenant: app.tenant,
      vars: { jobTitle: app.job.title, reason: holdReasonText },
      path: `/${app.tenant.slug}/applications/${app.id}`,
      dedupKey: `screening-hold-${app.id}-${aiScore}`,
    }).catch((err) => logger.warn({ err, applicationId: app.id }, "Background hold email failed"));

    return { evaluation: { ...evaluation, decision: "ON_HOLD" } };
  }

  // SHORTLISTED -> Automatically advance to ASSESSMENT, create Round 1 AssessmentInvite (3-day expiry) & generate 30 AI questions (no HR involvement)
  await prisma.application.update({
    where: { id: app.id },
    data: {
      stage: "ASSESSMENT",
      holdReason: null,
      screeningResult: { ...evaluation, answers, evaluatedAt: new Date().toISOString() } as unknown as Prisma.InputJsonValue,
    },
  });

  await internalEvent(app.id, "shortlisted", { score: aiScore, reason: aiReason }, app.userId);

  const result = await ensureRound1InviteAndSendForApplication(app.id);
  return {
    evaluation,
    assessmentUrl: result.assessmentUrl,
  };
}

export async function ensureRound1InviteAndSendForApplication(applicationId: string): Promise<{
  inviteId: string;
  assessmentUrl: string;
}> {
  const app = await prisma.application.findUniqueOrThrow({
    where: { id: applicationId },
    include: {
      tenant: true,
      job: true,
      user: { select: { id: true, email: true } },
    },
  });

  let invite = await prisma.assessmentInvite.findFirst({
    where: { applicationId: app.id, roundNumber: 1 },
    orderBy: { createdAt: "desc" },
  });
  if (!invite) {
    const placeholderTemplate = await prisma.assessmentTemplate.create({
      data: {
        tenantId: app.tenantId,
        title: `Round 1: ${app.job.title} Technical Assessment`,
        description: "AI-generated 30-question technical assessment tailored to candidate skills, experience, and job description.",
        durationMinutes: 45,
        proctored: true,
        topics: [app.job.title],
      },
    });
    invite = await prisma.assessmentInvite.create({
      data: {
        applicationId: app.id,
        templateId: placeholderTemplate.id,
        roundNumber: 1,
        dueAt: new Date(Date.now() + 72 * 3600 * 1000),
        status: "INVITED",
      },
    });
  } else if (invite.hrReviewStatus === "ON_HOLD") {
    invite = await prisma.assessmentInvite.update({
      where: { id: invite.id },
      data: { hrReviewStatus: "PENDING" },
    });
  }

  await ensureRound1QuestionsGenerated(invite.id, 30).catch((err) =>
    logger.warn({ err, inviteId: invite.id }, "Round 1 30-question generation failed"),
  );

  const assessmentPath = `/applications/${app.id}/assessments/${invite.id}`;
  void sendTrackedTemplate({
    tenantId: app.tenantId,
    applicationId: app.id,
    to: app.user.email,
    template: "shortlisted",
    tenant: app.tenant,
    vars: { jobTitle: app.job.title },
    path: assessmentPath,
    dedupKey: `r1-shortlist-invite-${app.id}`,
  }).catch((err) => logger.warn({ err, applicationId: app.id }, "Background shortlist email failed"));

  return {
    inviteId: invite.id,
    assessmentUrl: `${env.WEB_ORIGIN}${assessmentPath}`,
  };
}

/**
 * Ensures available Round 1 slots exist in the tenant's Interview Slots store for the next 3 days.
 */
export async function ensureDefaultRound1Slots(tenantSlug: string, jobId: string, jobTitle: string) {
  const slots = await readTenantSlots(tenantSlug);
  const pad = (n: number) => String(n).padStart(2, "0");
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  // Purge expired AVAILABLE slots
  const validExistingSlots = slots.filter((s) => {
    if (s.status !== "AVAILABLE") return true;
    if (!s.date || !s.startTime) return false;
    if (s.date < todayStr) return false;
    const slotDt = new Date(`${s.date}T${s.startTime}:00`);
    return slotDt.getTime() > now.getTime() - 10 * 60_000;
  });

  const availableFutureCount = validExistingSlots.filter(
    (s) => s.roundNumber === 1 && s.status === "AVAILABLE" && (s.jobId === jobId || s.jobTitle === jobTitle),
  ).length;

  const newSlots: any[] = [];
  if (availableFutureCount < 5) {
    const times = [
      { start: "10:00", end: "11:00" },
      { start: "11:30", end: "12:30" },
      { start: "14:00", end: "15:00" },
      { start: "15:30", end: "16:30" },
      { start: "17:00", end: "18:00" },
    ];

    for (let dOffset = 0; dOffset < 4; dOffset++) {
      const d = new Date(now);
      d.setDate(now.getDate() + dOffset);
      const dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      for (const t of times) {
        const [hh, mm] = t.start.split(":").map(Number);
        const slotDt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm, 0, 0);
        if (slotDt.getTime() <= now.getTime() + 15 * 60_000) continue; // skip past slots today
        const slotId = `slot-r1-${jobId.slice(-6)}-${dateStr}-${t.start.replace(":", "")}`;
        if (!validExistingSlots.some((s) => s.id === slotId || (s.date === dateStr && s.startTime === t.start && s.roundNumber === 1))) {
          newSlots.push({
            id: slotId,
            jobId,
            jobTitle,
            roundNumber: 1,
            roundName: "Round 1 (Proctored Technical Assessment)",
            date: dateStr,
            startTime: t.start,
            endTime: t.end,
            durationMinutes: 60,
            interviewerName: "Tanuja HR (Talent Acquisition Lead)",
            interviewerEmail: "hr@brutallyhired.com",
            mode: "PROCTORED_ASSESSMENT",
            status: "AVAILABLE",
            createdAt: now.toISOString(),
          });
        }
      }
    }
  }

  const combined = [...validExistingSlots, ...newSlots];
  // Sort chronologically ascending
  combined.sort((a, b) => {
    const aIso = `${a.date || "1970-01-01"}T${a.startTime || "00:00"}:00`;
    const bIso = `${b.date || "1970-01-01"}T${b.startTime || "00:00"}:00`;
    return aIso.localeCompare(bIso);
  });

  await writeTenantSlots(tenantSlug, combined);
}

/**
 * Step 3: Candidate books a Round 1 slot -> fills in Interview Slots (DB + JSON) and schedules 1-hour pre-slot dispatch.
 */
export async function bookRound1SlotAndSchedule(
  applicationId: string,
  slotInput: {
    slotId?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
    startsAtIso?: string;
    isoStart?: string;
    endsAtIso?: string;
  },
) {
  const app = await prisma.application.findUniqueOrThrow({
    where: { id: applicationId },
    include: { user: true, job: true, tenant: true },
  });

  const rawStartIso = slotInput.startsAtIso || slotInput.isoStart;
  const startsAt = rawStartIso
    ? new Date(rawStartIso)
    : new Date(`${slotInput.date}T${slotInput.startTime || "10:00"}:00`);
  const endsAt = slotInput.endsAtIso
    ? new Date(slotInput.endsAtIso)
    : slotInput.date && slotInput.endTime
      ? new Date(`${slotInput.date}T${slotInput.endTime}:00`)
      : new Date(startsAt.getTime() + 60 * 60_000);

  // 1. Update InterviewRound (sequence 1) + InterviewSlot in PostgreSQL
  let round = await prisma.interviewRound.findFirst({
    where: { applicationId: app.id, sequence: 1 },
  });
  if (!round) {
    round = await prisma.interviewRound.create({
      data: {
        applicationId: app.id,
        sequence: 1,
        title: "Round 1: Proctored Technical Assessment",
        durationMinutes: 60,
        status: "SCHEDULED",
        scheduledStart: startsAt,
        scheduledEnd: endsAt,
        roomName: `bh-r1-${app.id.slice(-8)}-${crypto.randomBytes(3).toString("hex")}`,
        panelists: { create: [{ name: "Tanuja HR", title: "Talent Acquisition Lead" }] },
      },
    });
  } else {
    round = await prisma.interviewRound.update({
      where: { id: round.id },
      data: {
        status: "SCHEDULED",
        scheduledStart: startsAt,
        scheduledEnd: endsAt,
      },
    });
  }

  await prisma.interviewSlot.upsert({
    where: { roundId_startsAt: { roundId: round.id, startsAt } },
    update: { bookedAt: new Date(), endsAt },
    create: { roundId: round.id, startsAt, endsAt, bookedAt: new Date() },
  });

  // 2. Fill slot in Interview Slots JSON store so Admin InterviewSlotsModule shows BOOKED immediately
  const slots = await readTenantSlots(app.tenant.slug);
  const pad = (n: number) => String(n).padStart(2, "0");
  const dateStr = slotInput.date || `${startsAt.getFullYear()}-${pad(startsAt.getMonth() + 1)}-${pad(startsAt.getDate())}`;
  const startTimeStr = slotInput.startTime || `${pad(startsAt.getHours())}:${pad(startsAt.getMinutes())}`;
  const endTimeStr = slotInput.endTime || `${pad(endsAt.getHours())}:${pad(endsAt.getMinutes())}`;

  let matched = false;
  const updatedSlots = slots.map((s) => {
    const isTarget =
      (slotInput.slotId && s.id === slotInput.slotId) ||
      (s.roundNumber === 1 &&
        s.date === dateStr &&
        s.startTime === startTimeStr &&
        (s.jobId === app.jobId || s.jobTitle === app.job.title) &&
        s.status === "AVAILABLE");
    if (isTarget && !matched) {
      matched = true;
      return {
        ...s,
        status: "BOOKED",
        bookedCandidateId: app.id,
        bookedCandidateName: app.user.displayName || app.user.email,
        bookedCandidateEmail: app.user.email,
      };
    }
    return s;
  });

  if (!matched) {
    updatedSlots.push({
      id: slotInput.slotId || `slot-r1-${app.id.slice(-6)}-${Date.now()}`,
      jobId: app.jobId,
      jobTitle: app.job.title,
      roundNumber: 1,
      roundName: "Round 1 (Proctored Technical Assessment)",
      date: dateStr,
      startTime: startTimeStr,
      endTime: endTimeStr,
      durationMinutes: 60,
      interviewerName: "Tanuja HR (Talent Acquisition Lead)",
      interviewerEmail: "hr@brutallyhired.com",
      mode: "PROCTORED_ASSESSMENT",
      status: "BOOKED",
      bookedCandidateId: app.id,
      bookedCandidateName: app.user.displayName || app.user.email,
      bookedCandidateEmail: app.user.email,
      createdAt: new Date().toISOString(),
    });
  }
  await writeTenantSlots(app.tenant.slug, updatedSlots);

  // 3. Create/update AssessmentInvite (roundNumber 1) awaiting 1-hour pre-slot dispatch
  let invite = await prisma.assessmentInvite.findFirst({
    where: { applicationId: app.id, roundNumber: 1 },
    orderBy: { createdAt: "desc" },
  });

  const dueAt = new Date(endsAt.getTime() + 2 * 3600 * 1000);
  if (!invite) {
    const placeholderTemplate = await prisma.assessmentTemplate.create({
      data: {
        tenantId: app.tenantId,
        title: `Round 1: ${app.job.title} Technical Assessment`,
        description: "AI-generated technical assessment (prepared 1 hour prior to scheduled slot).",
        durationMinutes: 45,
        proctored: true,
        topics: [app.job.title],
      },
    });
    invite = await prisma.assessmentInvite.create({
      data: {
        applicationId: app.id,
        templateId: placeholderTemplate.id,
        roundNumber: 1,
        scheduledSlotStart: startsAt,
        scheduledSlotEnd: endsAt,
        dueAt,
        status: "INVITED",
        emailSentAt: null,
      },
    });
  } else {
    invite = await prisma.assessmentInvite.update({
      where: { id: invite.id },
      data: {
        scheduledSlotStart: startsAt,
        scheduledSlotEnd: endsAt,
        dueAt,
        emailSentAt: null,
      },
    });
  }

  await publishMilestone({
    applicationId: app.id,
    type: "interview_booked",
    data: {
      roundId: round.id,
      roundTitle: round.title,
      startsAt: startsAt.toISOString(),
    },
  });

  // 4. Immediately pre-generate Round 1 questions before the exam starts, and dispatch email if within 1 hour
  void ensureRound1QuestionsGenerated(invite.id, 30).catch((err) =>
    logger.warn({ err, inviteId: invite.id }, "Background Round 1 question pre-generation failed"),
  );
  const dispatchedNow = await dispatchRound1IfWithinWindow(invite.id);

  return {
    round,
    inviteId: invite.id,
    scheduledStart: startsAt.toISOString(),
    scheduledEnd: endsAt.toISOString(),
    dispatchedNow,
  };
}

/**
 * Ensures 20 Round 1 questions are generated and persisted on the AssessmentTemplate BEFORE the exam starts.
 */
export async function ensureRound1QuestionsGenerated(inviteId: string, count = 30): Promise<void> {
  const invite = await prisma.assessmentInvite.findUnique({
    where: { id: inviteId },
    include: {
      template: { include: { questions: true } },
      application: { include: { user: true, job: true, tenant: true } },
    },
  });
  if (!invite || invite.template.questions.length > 0) return;

  const app = invite.application;

  // Prefer randomized draw (N) from the job's curated MCQ bank + configured duration
  let bankConfig = await getJobMcqBank(app.tenant.slug, app.jobId).catch(() => null);
  let bankDraw = await drawRandomizedCandidateMcqs(app.tenant.slug, app.jobId).catch(() => null);

  // If the job does not have an MCQ bank yet (e.g. background generation still running or not started),
  // generate and persist the job's MCQ bank first so Admin & Candidate share the exact same question pool.
  if (!bankDraw || bankDraw.length === 0) {
    await generateMcqBank100(app.tenant.slug, app.jobId, 70, count).catch(() => null);
    bankConfig = await getJobMcqBank(app.tenant.slug, app.jobId).catch(() => null);
    bankDraw = await drawRandomizedCandidateMcqs(app.tenant.slug, app.jobId).catch(() => null);
  }

  if (bankDraw && bankDraw.length > 0) {
    await prisma.assessmentTemplate.update({
      where: { id: invite.templateId },
      data: {
        title: `Round 1: ${app.job.title} Technical Assessment`,
        durationMinutes: bankConfig?.durationMinutes || invite.template.durationMinutes || 60,
        topics: Array.from(new Set(bankDraw.map((q) => q.category))).slice(0, 8),
        questions: {
          create: bankDraw.map((q, idx) => ({
            order: idx + 1,
            type: "SINGLE_CHOICE",
            prompt: q.prompt,
            options: q.options,
            correct: [q.correctOptionIndex],
            points: q.points || 10,
          })),
        },
      },
    });
    return;
  }
  const summaryParsed = resumeSummarySchema.safeParse(app.resumeSummary ?? {});
  const generated = await generateCandidateAssessmentQuestions({
    jobTitle: app.job.title,
    jobDescription: app.job.summary,
    candidateName: app.user.displayName || app.user.email,
    candidateSkills: summaryParsed.success ? summaryParsed.data.skills : [],
    candidateExperience: summaryParsed.success ? summaryParsed.data.totalExperience : undefined,
    candidateRole: summaryParsed.success ? summaryParsed.data.currentRole : undefined,
    count,
  });

  if (generated && generated.questions.length > 0) {
    // Also persist fallback-generated questions into the job's MCQ bank so Admin Assessments & Candidate stay in sync
    if (!bankConfig || bankConfig.questions.length === 0) {
      const bankItems = generated.questions.map((q, idx) => ({
        id: `mcq-auto-${app.jobId.slice(-5)}-${idx}-${Date.now()}`,
        prompt: q.prompt,
        options: q.options,
        correctOptionIndex: q.correctOptionIndex,
        category: generated.topics[0] || "Technical",
        points: q.points || 10,
        selected: true,
      }));
      await curateJobMcqBank(app.tenant.slug, app.jobId, {
        selectedIds: bankItems.map((q) => q.id),
        curatedTargetCount: bankItems.length,
        candidateDrawCount: bankItems.length,
        durationMinutes: generated.durationMinutes || 60,
        confirmed: true,
        questions: bankItems,
      }).catch(() => undefined);
    }

    await prisma.assessmentTemplate.update({
      where: { id: invite.templateId },
      data: {
        title: generated.title,
        topics: generated.topics,
        durationMinutes: generated.durationMinutes,
        questions: {
          create: generated.questions.map((q, idx) => ({
            order: idx + 1,
            type: "SINGLE_CHOICE",
            prompt: q.prompt,
            options: q.options,
            correct: [q.correctOptionIndex],
            points: q.points || 20,
          })),
        },
      },
    });
  }
}

/**
 * Generates Round 1/2 questions using AI and dispatches the assessment link email
 * if the scheduled slot is within 24 hours from now. Link expires in 3 days.
 */
export async function dispatchRound1IfWithinWindow(inviteId: string): Promise<boolean> {
  const invite = await prisma.assessmentInvite.findUnique({
    where: { id: inviteId },
    include: {
      template: { include: { questions: true } },
      application: {
        include: { user: true, job: true, tenant: true },
      },
    },
  });

  if (!invite || invite.emailSentAt || !invite.scheduledSlotStart || invite.status !== "INVITED") {
    return false;
  }

  const msUntilSlot = invite.scheduledSlotStart.getTime() - Date.now();
  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
  if (msUntilSlot > TWENTY_FOUR_HOURS_MS) {
    return false; // Not within 24-hour window yet
  }

  const app = invite.application;

  // Ensure questions are generated before sending/starting exam
  await ensureRound1QuestionsGenerated(invite.id, 30);

  await prisma.application.update({
    where: { id: app.id },
    data: { stage: "ASSESSMENT" },
  });

  const assessPath = `/applications/${app.id}/assessments/${invite.id}`;
  await sendTrackedTemplate({
    tenantId: app.tenantId,
    applicationId: app.id,
    to: app.user.email,
    template: "assessment_invited",
    tenant: app.tenant,
    vars: {
      jobTitle: app.job.title,
      assessmentTitle: invite.template.title,
      dueAt: invite.dueAt.toLocaleString(),
      durationMinutes: invite.template.durationMinutes,
    },
    path: assessPath,
    dedupKey: `r${invite.roundNumber}-24hr-dispatch-${invite.id}`,
  });

  await internalEvent(
    app.id,
    "assessment_invited",
    {
      inviteId: invite.id,
      title: invite.template.title,
      dueAt: invite.dueAt.toISOString(),
    },
    app.userId,
  );

  logger.info({ applicationId: app.id, inviteId: invite.id, round: invite.roundNumber }, "Auto-dispatched 24-hour pre-slot assessment link");
  return true;
}

/**
 * Automatically evaluates Round 1 submission by AI score; if passed, sets up Round 2 AI task + 3-day slot booking email.
 */
export async function onRound1SubmittedAuto(attemptId: string) {
  const attempt = await prisma.assessmentAttempt.findUnique({
    where: { id: attemptId },
    include: {
      invite: {
        include: {
          application: { include: { user: true, job: true, tenant: true } },
        },
      },
    },
  });
  if (!attempt || attempt.invite.roundNumber !== 1) return;

  const app = attempt.invite.application;
  const threshold = app.tenant.eligibilityThreshold ?? 60;
  const passed = attempt.autoScore === null || attempt.autoScore >= threshold;

  if (!passed) {
    const holdReason = `Round 1 technical assessment score (${attempt.autoScore}%) was below the ${threshold}% threshold.`;
    await prisma.application.update({
      where: { id: app.id },
      data: { stage: "IN_REVIEW", holdReason },
    });
    await internalEvent(app.id, "on_hold", { reason: holdReason, score: attempt.autoScore }, app.userId);
    void sendTrackedTemplate({
      tenantId: app.tenantId,
      applicationId: app.id,
      to: app.user.email,
      template: "screening_on_hold",
      tenant: app.tenant,
      vars: { jobTitle: app.job.title, reason: holdReason },
      path: `/applications/${app.id}`,
      dedupKey: `r1-hold-${app.id}-${attempt.id}`,
    }).catch((err) => logger.warn({ err, applicationId: app.id }, "Round 1 hold email failed"));
    return;
  }

  // Passed Round 1 -> Advance to Round 2 slot booking (3-day expiry) + AI task
  const threeDaysFromNow = new Date(Date.now() + 72 * 3600 * 1000);
  await prisma.application.update({
    where: { id: app.id },
    data: { stage: "INTERVIEW", holdReason: null },
  });

  let round2 = await prisma.interviewRound.findFirst({
    where: { applicationId: app.id, sequence: 2 },
  });
  if (!round2) {
    round2 = await prisma.interviewRound.create({
      data: {
        applicationId: app.id,
        sequence: 2,
        title: "Round 2: Live Task & Technical Assessment",
        description: "Select a time slot within 3 days. Your assessment link will be sent 24 hours before your booked slot and opens at the slot start time.",
        durationMinutes: 60,
        status: "AWAITING_BOOKING",
        bookByAt: threeDaysFromNow,
        roomName: `bh-r2-${app.id.slice(-8)}-${crypto.randomBytes(3).toString("hex")}`,
      },
    });
  }

  // Create default bookable slots for the next 3 days on Round 2 if no future unbooked slots exist
  const futureSlotsCount = await prisma.interviewSlot.count({
    where: { roundId: round2.id, bookedAt: null, startsAt: { gt: new Date(Date.now() + 60 * 60_000) } },
  });
  if (futureSlotsCount === 0) {
    const now = new Date();
    const slotHours = [10, 12, 15, 17];
    const slotRows: Array<{ roundId: string; startsAt: Date; endsAt: Date }> = [];
    for (let dayOffset = 1; dayOffset <= 3; dayOffset++) {
      for (const hour of slotHours) {
        const startsAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour, 0, 0, 0);
        const endsAt = new Date(startsAt.getTime() + 60 * 60_000);
        slotRows.push({ roundId: round2.id, startsAt, endsAt });
      }
    }
    await prisma.interviewSlot.createMany({ data: slotRows, skipDuplicates: true });
  }

  // Ensure Round 2 TechnicalProjectAssessment (AI task) exists
  const existingTask = await prisma.technicalProjectAssessment.findUnique({
    where: { applicationId: app.id },
  });
  if (!existingTask) {
    await prisma.technicalProjectAssessment.create({
      data: {
        applicationId: app.id,
        tenantId: app.tenantId,
        jobId: app.jobId,
        status: "GENERATED",
        taskSpec: {
          title: `Round 2 Task: ${app.job.title}`,
          problemStatement: `Complete the AI-evaluated practical engineering task for ${app.job.title}. Your workspace opens at your booked slot start time.`,
          requirements: ["Clean architecture", "Edge-case handling", "Clear documentation"],
        },
        durationMinutes: 60,
        dueAt: threeDaysFromNow,
      },
    });
  }

  await internalEvent(app.id, "round1_passed", { score: attempt.autoScore }, app.userId);

  const slotBookingPath = `/applications/${app.id}`;
  await sendTrackedTemplate({
    tenantId: app.tenantId,
    applicationId: app.id,
    to: app.user.email,
    template: "interview_invited",
    tenant: app.tenant,
    vars: {
      jobTitle: app.job.title,
      roundTitle: round2.title,
      bookByAt: threeDaysFromNow.toLocaleString(),
    },
    path: slotBookingPath,
    dedupKey: `r1-passed-book-r2-${app.id}`,
  });
}

/**
 * Background scheduler sweep: finds all booked Round 1/2 invites within 24 hours of start and auto-dispatches them.
 */
export async function processScheduledRound1Assessments() {
  const cutoff = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const dueInvites = await prisma.assessmentInvite.findMany({
    where: {
      roundNumber: { in: [1, 2] },
      status: "INVITED",
      emailSentAt: null,
      scheduledSlotStart: { lte: cutoff },
    },
    select: { id: true },
  });

  for (const inv of dueInvites) {
    try {
      await dispatchRound1IfWithinWindow(inv.id);
    } catch (err) {
      logger.error({ err, inviteId: inv.id }, "Failed auto-dispatching 24-hour pre-slot assessment");
    }
  }
}
