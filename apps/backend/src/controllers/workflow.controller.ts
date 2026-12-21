import { prisma, type Prisma } from "@verity/db";
import { resumeSummarySchema } from "@verity/shared";
import crypto from "node:crypto";
import { env } from "../config/env.js";
import { callAiJson } from "../services/ai.service.js";
import { bookRound1SlotAndSchedule, evaluateScreeningAndAutomate } from "../services/automation.service.js";
import { sendTrackedTemplate } from "../services/email.service.js";
import { internalEvent, publishMilestone } from "../services/notification.service.js";
import { FINAL_ROUND_SELECTED, finalRoundOf, generateOfferDraft } from "../services/offerFlow.service.js";
import { isCodeLanguage, runCodeTests, runOnce } from "../services/codeRunner.service.js";
import {
  aiCodeReview,
  candidateTaskSpec,
  generateRound2TechnicalProject,
  gradeRound2Submission,
  runChemicalChecks,
  type Round2TaskSpec,
} from "../services/round2Ai.service.js";
import { applyRound2Outcome, inviteRound2LiveTask, openFinalRound, ROUND2_EARLY_OPEN_MINUTES } from "../services/round2Automation.service.js";
import { alertsForApplication, listAttemptAlerts, MAX_PROCTORING_ALERTS } from "../services/proctoringAlerts.service.js";
import { ah, HttpError, notFound } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { tenantOf } from "../utils/request.js";
import { formatInTimeZone } from "../utils/time.js";

const LINK_OPEN_TTL_MS = 3 * 24 * 60 * 60 * 1000;

function candidateLinkExpired(sentAt: Date | null, openedAt: Date | null, now = Date.now()) {
  return sentAt !== null && openedAt === null && sentAt.getTime() + LINK_OPEN_TTL_MS <= now;
}

/**
 * GET /api/t/:tenantSlug/workflow/applications
 * Returns complete recruitment pipeline state for all applications in the tenant
 * (Round 1, Round 2, Round 3, scores, proctoring, and email logs).
 */
export const getWorkflowApplications = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { jobId, stage, search } = req.query as Record<string, string | undefined>;

  const where: Prisma.ApplicationWhereInput = {
    tenantId: tenant.id,
    ...(jobId ? { jobId } : {}),
    ...(stage && stage !== "ALL" ? { stage: stage as any } : {}),
  };

  const apps = await prisma.application.findMany({
    where,
    include: {
      user: { select: { id: true, email: true, displayName: true } },
      job: {
        include: {
          requirements: true,
          questions: true,
        },
      },
      scores: { orderBy: { createdAt: "desc" }, take: 1 },
      assessmentInvites: {
        orderBy: { createdAt: "desc" },
        include: {
          template: { include: { questions: { orderBy: { order: "asc" } } } },
          attempt: {
            include: {
              events: { orderBy: { at: "desc" }, take: 50 },
            },
          },
        },
      },
      technicalProject: true,
      interviewRounds: {
        orderBy: { sequence: "asc" },
        include: {
          panelists: true,
          slots: { orderBy: { startsAt: "asc" } },
        },
      },
      events: { orderBy: { createdAt: "desc" }, take: 25 },
    },
    orderBy: { updatedAt: "desc" },
  });

  const filtered = search
    ? apps.filter((a) => {
        const q = search.toLowerCase();
        return (
          a.user.email.toLowerCase().includes(q) ||
          (a.user.displayName || "").toLowerCase().includes(q) ||
          a.job.title.toLowerCase().includes(q) ||
          a.reference.toLowerCase().includes(q)
        );
      })
    : apps;

  const emailLogs = await prisma.emailLog.findMany({
    where: { tenantId: tenant.id },
    orderBy: { sentAt: "desc" },
    take: 100,
  });

  res.json({
    ok: true,
    applications: filtered,
    emailLogs,
  });
});

/**
 * GET /api/t/:tenantSlug/workflow/emails
 */
export const getWorkflowEmailLogs = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const applicationId = req.query.applicationId as string | undefined;
  const logs = await prisma.emailLog.findMany({
    where: {
      tenantId: tenant.id,
      ...(applicationId ? { applicationId } : {}),
    },
    orderBy: { sentAt: "desc" },
    take: 100,
  });
  res.json({ ok: true, logs });
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUND 1: PROCTORED TECHNICAL ASSESSMENT (STABILIZED & DB-BACKED)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round1/configure
 * HR configures Round 1 assessment questions, slot timing, and sends invite email.
 */
export const configureRound1 = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const {
    title = "Round 1: Technical Assessment",
    description = "Timed proctored technical assessment.",
    durationMinutes = 45,
    questions = [],
    scheduledSlotStart,
    scheduledSlotEnd,
    dueAt,
    sendEmail = true,
  } = req.body || {};

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: { user: true, job: true },
  });
  if (!app) throw notFound("application");
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new HttpError(400, "no_questions", "Select at least one assessment question.");
  }
  const activeInvite = await prisma.assessmentInvite.findFirst({
    where: { applicationId: app.id, roundNumber: 1, status: "IN_PROGRESS" },
  });
  if (activeInvite) {
    throw new HttpError(409, "assessment_in_progress", "The current assessment must be reviewed before it can be replaced.");
  }
  const template = await prisma.assessmentTemplate.create({
    data: {
      tenantId: tenant.id,
      title: String(title),
      description: String(description),
      durationMinutes: Number(durationMinutes) || 45,
      proctored: true,
      topics: [app.job.title],
      questions: {
        create: (Array.isArray(questions) ? questions : []).map((q: any, idx: number) => ({
          order: idx + 1,
          type: q.type === "TEXT" ? "TEXT" : q.type === "MULTI_CHOICE" ? "MULTI_CHOICE" : "SINGLE_CHOICE",
          prompt: String(q.prompt || `Question ${idx + 1}`),
          options: Array.isArray(q.options) ? q.options.map(String) : ["Option A", "Option B", "Option C", "Option D"],
          correct: Array.isArray(q.correct)
            ? q.correct.map(Number)
            : [typeof q.correctOptionIndex === "number" ? q.correctOptionIndex : 0],
          points: Number(q.points) || 20,
        })),
      },
    },
    include: { questions: { orderBy: { order: "asc" } } },
  });

  const due = dueAt ? new Date(dueAt) : new Date(Date.now() + 48 * 3600 * 1000);
  const invite = await prisma.assessmentInvite.create({
    data: {
      applicationId: app.id,
      templateId: template.id,
      roundNumber: 1,
      dueAt: due,
      scheduledSlotStart: scheduledSlotStart ? new Date(scheduledSlotStart) : null,
      scheduledSlotEnd: scheduledSlotEnd ? new Date(scheduledSlotEnd) : null,
      status: "INVITED",
      hrReviewStatus: "PENDING",
    },
    include: { template: { include: { questions: true } } },
  });
  await prisma.assessmentInvite.updateMany({
    where: { applicationId: app.id, roundNumber: 1, status: "INVITED", id: { not: invite.id } },
    data: { status: "EXPIRED" },
  });

  await prisma.application.update({
    where: { id: app.id },
    data: { stage: "ASSESSMENT" },
  });

  const assessPath = `/${tenant.slug}/applications/${app.id}/assessments/${invite.id}`;
  let emailResult: any = null;

  if (sendEmail) {
    emailResult = await sendTrackedTemplate({
      tenantId: tenant.id,
      applicationId: app.id,
      to: app.user.email,
      template: "assessment_invited",
      tenant,
      vars: {
        jobTitle: app.job.title,
        assessmentTitle: template.title,
        dueAt: due.toLocaleString(),
        durationMinutes: template.durationMinutes,
      },
      path: assessPath,
      dedupKey: `r1-invite-${invite.id}`,
    });

  }

  await internalEvent(app.id, "assessment_invited", {
    inviteId: invite.id,
    title: template.title,
    dueAt: due.toISOString(),
  }, app.userId);

  res.status(201).json({
    ok: true,
    invite,
    assessUrl: `${env.WEB_ORIGIN}${assessPath}`,
    emailResult,
  });
});

/**
 * GET /api/t/:tenantSlug/workflow/applications/:appId/round1
 */
export const getRound1State = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const isAdminView = req.query.view === "admin" && Boolean(req.staff);

  const invite = await prisma.assessmentInvite.findFirst({
    where: { applicationId: appId, application: { tenantId: tenant.id }, roundNumber: 1 },
    orderBy: { createdAt: "desc" },
    include: {
      template: { include: { questions: { orderBy: { order: "asc" } } } },
      attempt: {
        include: {
          events: { orderBy: { at: "desc" } },
        },
      },
    },
  });

  if (!invite) {
    return res.json({ ok: true, invite: null });
  }

  const sanitizedQuestions = invite.template.questions.map((q) => ({
    id: q.id,
    order: q.order,
    type: q.type,
    prompt: q.prompt,
    options: q.options,
    points: q.points,
    ...(isAdminView ? { correct: q.correct } : {}),
  }));

  res.json({
    ok: true,
    invite: {
      ...invite,
      template: {
        ...invite.template,
        questions: sanitizedQuestions,
      },
    },
  });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round1/submit
 * Grades Round 1 responses accurately against stored correct answers & saves proctoring logs.
 */
export const submitRound1 = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { answers = {}, attemptId: submittedAttemptId } = req.body || {};

  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    throw new HttpError(400, "invalid_answers", "Assessment answers payload must be an object.");
  }
  if (typeof submittedAttemptId !== "string" || !submittedAttemptId) {
    throw new HttpError(400, "invalid_attempt", "Assessment attempt ID is required.");
  }

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: { user: true, job: true },
  });
  if (!app) throw notFound("application");

  const invite = await prisma.assessmentInvite.findFirst({
    where: {
      applicationId: app.id,
      roundNumber: 1,
      attempt: { is: { id: submittedAttemptId } },
    },
    include: { template: { include: { questions: { orderBy: { order: "asc" } } } }, attempt: true },
  });

  if (!invite) throw new HttpError(400, "no_assessment", "No Round 1 assessment was assigned.");
  if (!invite.attempt) throw new HttpError(409, "attempt_not_started", "The assessment attempt was not started.");
  if (invite.attempt.submittedAt) throw new HttpError(409, "attempt_submitted", "This assessment was already submitted.");
  if (app.userId !== req.user?.id) throw new HttpError(403, "forbidden", "Only the candidate can submit their assessment.");
  if (invite.template.questions.length === 0) {
    throw new HttpError(400, "no_questions", "No Round 1 assessment questions were found to grade.");
  }

  // Grade responses accurately & build per-question review breakdown
  const dbQuestions = invite.template.questions;
  let totalPoints = 0;
  let earnedPoints = 0;
  let answeredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;

  const questionReviews = dbQuestions.map((q, idx) => {
    const pts = q.points || 1;
    totalPoints += pts;
    const ans = answers[q.id];

    let isAnswered = false;
    let isCorrect = false;
    let qEarned = 0;
    let submittedAnswerText = "Not answered";
    let correctAnswerText = "";
    let explanation = "";

    if (q.type === "TEXT") {
      const str = typeof ans === "string" ? ans.trim() : "";
      isAnswered = str.length > 0;
      submittedAnswerText = isAnswered ? str : "Not answered";
      correctAnswerText = "Substantive written technical response (minimum 20 characters)";
      if (str.length >= 20) {
        isCorrect = true;
        qEarned = pts;
        explanation = "Detailed written response meets length and completeness criteria.";
      } else if (isAnswered) {
        explanation = "Written response was too brief (under 20 characters).";
      } else {
        explanation = "No response was submitted for this question.";
      }
    } else {
      const selectedIndices = Array.isArray(ans) ? ans.map(Number).filter((n) => !Number.isNaN(n)) : [];
      isAnswered = selectedIndices.length > 0;
      submittedAnswerText = isAnswered
        ? selectedIndices.map((i) => q.options[i] ?? `Option ${i + 1}`).join(", ")
        : "Not answered";
      correctAnswerText =
        q.correct.length > 0
          ? q.correct.map((i) => q.options[i] ?? `Option ${i + 1}`).join(", ")
          : "N/A";

      const sortedAns = [...selectedIndices].sort((a, b) => a - b).join(",");
      const sortedCorrect = [...q.correct].map(Number).sort((a, b) => a - b).join(",");
      if (isAnswered && sortedAns === sortedCorrect) {
        isCorrect = true;
        qEarned = pts;
        explanation = "Matched the expected answer.";
      } else if (isAnswered) {
        explanation = `Selected "${submittedAnswerText}", while the expected answer is "${correctAnswerText}".`;
      } else {
        explanation = "No option was selected for this question.";
      }
    }

    if (isAnswered) answeredCount += 1;
    if (isCorrect) correctCount += 1;
    else wrongCount += 1;
    earnedPoints += qEarned;

    return {
      questionId: q.id,
      questionNumber: idx + 1,
      prompt: q.prompt,
      type: q.type,
      answered: isAnswered,
      submittedAnswer: submittedAnswerText,
      correctAnswer: correctAnswerText,
      isCorrect,
      earnedPoints: qEarned,
      maxPoints: pts,
      explanation,
    };
  });

  const totalQuestions = dbQuestions.length;
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);
  const autoScore = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;

  // Proctoring alerts come from what the server recorded during the attempt, not from the client.
  const proctoringAlerts = await listAttemptAlerts(invite.attempt.id);
  const proctoringCount = proctoringAlerts.length;
  const disqualified = proctoringCount >= MAX_PROCTORING_ALERTS;
  let round1Report: any = {
    score: autoScore,
    earnedPoints,
    totalPoints,
    earnedMarks: earnedPoints,
    totalMarks: totalPoints,
    totalQuestions,
    answeredCount,
    unansweredCount,
    correctCount,
    wrongCount,
    questionReviews,
    summary: `Candidate scored ${autoScore}/100 (${earnedPoints}/${totalPoints} pts) on Round 1 Technical Assessment. ${proctoringCount} proctoring event(s) logged for HR review.`,
    strengths: autoScore >= 70 ? ["Demonstrated solid foundational technical knowledge"] : [],
    weaknesses: autoScore < 70 ? ["Missed key technical assessment questions"] : [],
    proctoringEvidenceCount: proctoringCount,
    recommendation: autoScore >= 70 ? "APPROVE_FOR_ROUND2" : "HR_REVIEW_REQUIRED",
    evaluatedAt: new Date().toISOString(),
    evaluatedModel: "auto-grader",
  };

  try {
    const qaLines = dbQuestions.map((q, idx) => {
      const ans = answers[q.id];
      const ansText = Array.isArray(ans) ? ans.map((i: number) => q.options[i] ?? i).join(", ") : String(ans || "No answer");
      return `${idx + 1}. ${q.prompt}\n   Candidate Answer: ${ansText}`;
    }).join("\n");

    const aiR1 = await callAiJson<any>({
      message: `Evaluate this candidate's Round 1 Technical Assessment.\nRole: ${app.job.title}\nScore: ${autoScore}/100\nProctoring Events Logged (reviewable evidence): ${proctoringCount}\n\nQuestions & Answers:\n${qaLines}\n\nReturn JSON: { "summary": "2-3 sentence assessment", "strengths": ["..."], "weaknesses": ["..."], "recommendation": "APPROVE_FOR_ROUND2" | "REJECT" | "HR_REVIEW_REQUIRED" }`,
      systemPrompt: "You are a Technical Hiring Evaluator. Output ONLY valid JSON.",
      temperature: 0.1,
      timeoutMs: 20_000,
    });
    if (aiR1 && aiR1.summary) {
      round1Report = {
        ...round1Report,
        summary: String(aiR1.summary),
        strengths: Array.isArray(aiR1.strengths) ? aiR1.strengths.map(String) : round1Report.strengths,
        weaknesses: Array.isArray(aiR1.weaknesses) ? aiR1.weaknesses.map(String) : round1Report.weaknesses,
        recommendation: String(aiR1.recommendation || round1Report.recommendation),
        evaluatedModel: env.AI_MODEL || "qwen3.5:9b",
      };
    }
  } catch {}

  const now = new Date();
  const attemptId = invite.attempt.id;
  await prisma.assessmentAttempt.update({
    where: { id: attemptId },
    data: {
      answers: answers as Prisma.InputJsonValue,
      autoScore,
      round1Report: round1Report as Prisma.InputJsonValue,
      submittedAt: now,
    },
  });

  const requiredScore = tenant.eligibilityThreshold ?? 70;
  const passedRound1 = !disqualified && autoScore >= requiredScore;
  const nextStage = passedRound1 ? "ASSESSMENT" : "IN_REVIEW";
  const holdReason = passedRound1
    ? null
    : disqualified
      ? "Round 1 proctoring termination — pending HR review."
      : `Round 1 score (${autoScore}%) was below the ${requiredScore}% pass mark — pending HR review.`;

  await prisma.assessmentInvite.update({
    where: { id: invite.id },
    data: {
      status: "SUBMITTED",
      ...(passedRound1 ? { hrReviewStatus: "APPROVED", hrReviewedAt: now } : { hrReviewStatus: "PENDING" }),
    },
  });

  await prisma.application.update({
    where: { id: app.id },
    data: { stage: nextStage, holdReason },
  });

  if (passedRound1) {
    // Hand off to the Round 2 live task in the background: generation can take a while,
    // the candidate gets an email with the link as soon as it is ready.
    void inviteRound2LiveTask(app.id).catch((err) => logger.warn({ err, applicationId: app.id }, "Round 2 live task invite failed"));
  }

  await internalEvent(app.id, "assessment_submitted", {
    inviteId: invite.id,
    attemptId,
    autoScore,
    passedRound1,
    proctoringCount,
    disqualified: Boolean(disqualified),
  }, app.userId);

  res.json({
    ok: true,
    inviteId: invite.id,
    attemptId,
    autoScore,
    earnedPoints,
    totalPoints,
    earnedMarks: earnedPoints,
    totalMarks: totalPoints,
    totalQuestions,
    answeredCount,
    unansweredCount,
    correctCount,
    wrongCount,
    questionReviews,
    passedRound1,
    requiredScore,
    holdReason,
    round1Report,
    stage: nextStage,
  });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round1/review
 * HR approves or rejects Round 1.
 * On APPROVED: Automatically generates personalized Round 2 Technical Project via local LLM!
 */
export const reviewRound1 = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const {
    decision,
    comments = "",
    reviewedBy = "HR Admin",
    difficulty = "MEDIUM",
    durationMinutes = 90,
  } = req.body || {};

  if (decision !== "APPROVED" && decision !== "REJECTED") {
    return res.status(400).json({ error: "decision must be APPROVED or REJECTED" });
  }

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: {
      user: true,
      job: { include: { requirements: true } },
    },
  });
  if (!app) throw notFound("application");

  const invite = await prisma.assessmentInvite.findFirst({
    where: { applicationId: app.id, roundNumber: 1 },
    orderBy: { createdAt: "desc" },
  });

  if (invite) {
    await prisma.assessmentInvite.update({
      where: { id: invite.id },
      data: {
        hrReviewStatus: decision,
        hrComments: String(comments),
        hrReviewedBy: String(reviewedBy),
        hrReviewedAt: new Date(),
      },
    });
  }

  if (decision === "REJECTED") {
    await prisma.application.update({
      where: { id: app.id },
      data: { stage: "REJECTED", closedAt: new Date() },
    });

    await sendTrackedTemplate({
      tenantId: tenant.id,
      applicationId: app.id,
      to: app.user.email,
      template: "application_closed",
      tenant,
      vars: { jobTitle: app.job.title },
      path: `/${tenant.slug}/applications/${app.id}`,
      dedupKey: `r1-reject-${app.id}`,
    });

    await internalEvent(app.id, "application_closed", { round: 1, comments }, app.userId);
    return res.json({ ok: true, decision, round2Project: null });
  }

  // APPROVED -> generate the Round 2 live task and email the candidate.
  const result = await inviteRound2LiveTask(app.id);
  const round2Project = await prisma.technicalProjectAssessment.findUnique({ where: { applicationId: app.id } });
  res.json({ ok: true, decision, round2Project, invited: result.invited });
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUND 2: AI-GENERATED TECHNICAL PROJECT & EVALUATION
// ═══════════════════════════════════════════════════════════════════════════

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round2/generate
 * HR generates or regenerates the AI-personalized Round 2 technical project.
 */
export const generateRound2Project = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { difficulty = "MEDIUM", durationMinutes } = req.body || {};

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: { user: true, job: { include: { requirements: true } } },
  });
  if (!app) throw notFound("application");

  const summaryParsed = resumeSummarySchema.safeParse(app.resumeSummary ?? {});
  const requiredSkills = app.job.requirements.filter((r) => r.kind === "HARD").map((r) => r.label);
  const preferredSkills = app.job.requirements.filter((r) => r.kind === "PREFERRED").map((r) => r.label);

  const taskSpec = await generateRound2TechnicalProject({
    seed: `${app.id}:${Date.now()}`,
    jobTitle: app.job.title,
    jobDescription: app.job.summary,
    requiredSkills,
    preferredSkills,
    responsibilities: app.job.summary,
    resumeText: app.resumeText,
    resumeSummary: summaryParsed.success ? summaryParsed.data : null,
    difficulty,
    durationMinutes: Number(durationMinutes) || undefined,
  });

  const project = await prisma.technicalProjectAssessment.upsert({
    where: { applicationId: app.id },
    update: {
      taskSpec: taskSpec as unknown as Prisma.InputJsonValue,
      durationMinutes: taskSpec.durationMinutes,
      totalMarks: taskSpec.totalMarks,
      status: "GENERATED",
      hrTaskApproved: false,
    },
    create: {
      applicationId: app.id,
      tenantId: tenant.id,
      jobId: app.jobId,
      status: "GENERATED",
      taskSpec: taskSpec as unknown as Prisma.InputJsonValue,
      durationMinutes: taskSpec.durationMinutes,
      totalMarks: taskSpec.totalMarks,
    },
  });

  res.json({ ok: true, project });
});

/**
 * PUT /api/t/:tenantSlug/workflow/applications/:appId/round2/task
 * HR previews, edits, and approves the Round 2 task specification.
 */
export const updateAndApproveRound2Task = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { taskSpec, durationMinutes, dueAt, approveTask = true, reviewedBy = "HR Admin" } = req.body || {};

  const existing = await prisma.technicalProjectAssessment.findFirst({
    where: { applicationId: appId, tenantId: tenant.id },
  });
  if (!existing) throw notFound("round2_project");

  const updated = await prisma.technicalProjectAssessment.update({
    where: { id: existing.id },
    data: {
      ...(taskSpec ? { taskSpec: taskSpec as Prisma.InputJsonValue } : {}),
      ...(durationMinutes ? { durationMinutes: Number(durationMinutes) } : {}),
      ...(dueAt ? { dueAt: new Date(dueAt) } : {}),
      ...(approveTask
        ? {
            hrTaskApproved: true,
            hrTaskReviewedBy: String(reviewedBy),
            hrTaskReviewedAt: new Date(),
            status: existing.status === "GENERATED" ? "HR_APPROVED" : existing.status,
          }
        : {}),
    },
  });

  res.json({ ok: true, project: updated });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round2/schedule
 * HR schedules Round 2 slot & automatically dispatches invitation email.
 */
export const scheduleRound2 = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { scheduledSlotStart, scheduledSlotEnd, dueAt, durationMinutes } = req.body || {};

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: { user: true, job: true, technicalProject: true },
  });
  if (!app || !app.technicalProject) throw notFound("round2_project");

  const start = scheduledSlotStart ? new Date(scheduledSlotStart) : new Date();
  const dur = Number(durationMinutes) || app.technicalProject.durationMinutes || 90;
  const end = scheduledSlotEnd ? new Date(scheduledSlotEnd) : new Date(start.getTime() + dur * 60_000);
  const deadline = dueAt ? new Date(dueAt) : new Date(end.getTime() + 24 * 3600 * 1000);

  const updated = await prisma.technicalProjectAssessment.update({
    where: { id: app.technicalProject.id },
    data: {
      hrTaskApproved: true,
      scheduledSlotStart: start,
      scheduledSlotEnd: end,
      dueAt: deadline,
      durationMinutes: dur,
      status: "INVITED",
    },
  });

  const taskTitle = (updated.taskSpec as any)?.title || `${app.job.title} Technical Project`;
  const round2Path = `/${tenant.slug}/applications/${app.id}/assessments/round-2`;
  const slotWindow = `${start.toLocaleString()} – ${end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

  const emailResult = await sendTrackedTemplate({
    tenantId: tenant.id,
    applicationId: app.id,
    to: app.user.email,
    template: "round2_invited",
    tenant,
    vars: {
      jobTitle: app.job.title,
      projectTitle: taskTitle,
      slotWindow,
      durationMinutes: dur,
    },
    path: round2Path,
    dedupKey: `r2-invite-${updated.id}-${start.toISOString()}`,
  });

  await internalEvent(app.id, "round2_invited", {
    projectId: updated.id,
    title: taskTitle,
    slotWindow,
    dueAt: deadline.toISOString(),
  }, app.userId);

  res.json({ ok: true, project: updated, emailResult, portalUrl: `${env.WEB_ORIGIN}${round2Path}` });
});

/**
 * GET /api/t/:tenantSlug/workflow/applications/:appId/round2
 */
export const getRound2State = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;

  const project = await prisma.technicalProjectAssessment.findFirst({
    where: { applicationId: appId, tenantId: tenant.id },
    include: {
      application: {
        include: {
          user: { select: { id: true, email: true, displayName: true } },
          job: { select: { id: true, title: true, department: true, location: true } },
        },
      },
    },
  });

  if (project?.status === "INVITED" && !project.startedAt && !project.submittedAt) {
    if (candidateLinkExpired(project.inviteSentAt, project.candidateOpenedAt)) {
      throw new HttpError(410, "assessment_link_expired");
    }
    if (project.inviteSentAt && !project.candidateOpenedAt) {
      const openedAt = new Date();
      await prisma.technicalProjectAssessment.updateMany({
        where: { id: project.id, candidateOpenedAt: null },
        data: { candidateOpenedAt: openedAt },
      });
      project.candidateOpenedAt = openedAt;
    }
  }

  // Candidates never receive hidden test data or expected QC decisions.
  const view = project && !req.staff ? { ...project, taskSpec: candidateTaskSpec(project.taskSpec as unknown as Round2TaskSpec) } : project;
  res.json({ ok: true, project: view });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round2/start
 * Candidate starts Round 2 timed technical project.
 */
export const startRound2 = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;

  const project = await prisma.technicalProjectAssessment.findFirst({
    where: { applicationId: appId, tenantId: tenant.id },
  });
  if (!project) throw notFound("round2_project");
  if (candidateLinkExpired(project.inviteSentAt, project.candidateOpenedAt)) {
    throw new HttpError(410, "assessment_link_expired");
  }

  if (project.submittedAt) throw new HttpError(409, "already_submitted");
  if (project.status !== "INVITED" && project.status !== "IN_PROGRESS") throw new HttpError(409, "live_task_not_ready");
  if (!project.startedAt) {
    if (!project.scheduledSlotStart || !project.scheduledSlotEnd) {
      throw new HttpError(409, "live_task_not_booked", "Book a time slot for your Round 2 live task first");
    }
    const opensAt = project.scheduledSlotStart.getTime() - ROUND2_EARLY_OPEN_MINUTES * 60_000;
    if (Date.now() < opensAt) {
      throw new HttpError(425, "live_task_not_open_yet", `Your live task opens at ${formatInTimeZone(new Date(opensAt), tenant.timezone)}`);
    }
    if (Date.now() > project.scheduledSlotEnd.getTime()) throw new HttpError(410, "assessment_link_expired");
  }

  const updated = await prisma.technicalProjectAssessment.update({
    where: { id: project.id },
    data: {
      status: "IN_PROGRESS",
      startedAt: project.startedAt || new Date(),
      ...(project.inviteSentAt && !project.candidateOpenedAt ? { candidateOpenedAt: new Date() } : {}),
    },
  });

  res.json({ ok: true, project: { ...updated, taskSpec: candidateTaskSpec(updated.taskSpec as unknown as Round2TaskSpec) } });
});

const MAX_CODE_CHARS = 128 * 1024;
const lastRunAt = new Map<string, number>();

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round2/run-sandbox
 * IT: runs the candidate's program on the visible sample tests, or once on custom stdin.
 * CHEMICAL: simulates the plant and returns the visible target checks.
 */
export const runRound2Sandbox = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { language, code, customInput, chemicalState } = req.body || {};

  const project = await prisma.technicalProjectAssessment.findFirst({ where: { applicationId: appId, tenantId: tenant.id } });
  if (!project) throw notFound("round2_project");
  if (!req.staff && (project.status !== "IN_PROGRESS" || project.submittedAt)) throw new HttpError(409, "live_task_not_in_progress");
  const now = Date.now();
  if (now - (lastRunAt.get(project.id) ?? 0) < 1000) throw new HttpError(429, "run_too_fast");
  lastRunAt.set(project.id, now);

  const spec = project.taskSpec as unknown as Round2TaskSpec;
  if (spec.domain === "CHEMICAL" && spec.chemicalSandbox) {
    const { publicState, results } = runChemicalChecks(spec, chemicalState, false);
    return res.json({
      ok: true,
      domain: "CHEMICAL",
      state: publicState,
      assertionResults: results.map((r) => ({ id: r.id, title: r.title, passed: r.passed, actual: r.actual, expected: r.expected })),
    });
  }

  const ch = spec.codingChallenge;
  if (!ch) throw new HttpError(409, "live_task_not_ready");
  const lang = isCodeLanguage(language) && ch.languages.includes(language) ? language : ch.defaultLanguage;
  const src = typeof code === "string" ? code : "";
  if (!src.trim()) throw new HttpError(400, "code_required");
  if (src.length > MAX_CODE_CHARS) throw new HttpError(413, "code_too_large");

  if (typeof customInput === "string") {
    const out = await runOnce(lang, src, customInput.slice(0, 100_000));
    return res.json({ ok: true, domain: "IT", mode: "custom", language: lang, ...out });
  }
  const run = await runCodeTests({ language: lang, code: src, tests: ch.tests.filter((t) => !t.hidden) });
  return res.json({ ok: true, domain: "IT", mode: "samples", ...run });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round2/submit
 * Grades the live task on every test case (hidden ones included), decides the
 * outcome automatically and emails the candidate.
 */
export const submitRound2 = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { language, code, submissionFiles, architectureNotes = "", chemicalState = null } = req.body || {};

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: { job: true, technicalProject: true },
  });
  if (!app || !app.technicalProject) throw notFound("round2_project");
  const project = app.technicalProject;
  if (project.submittedAt) throw new HttpError(409, "already_submitted");
  if (project.status !== "IN_PROGRESS") throw new HttpError(409, "live_task_not_in_progress");

  const spec = project.taskSpec as unknown as Round2TaskSpec;
  const files = Array.isArray(submissionFiles) ? submissionFiles : [];
  const src = typeof code === "string" ? code : String(files[0]?.content ?? "");
  if (src.length > MAX_CODE_CHARS) throw new HttpError(413, "code_too_large");

  // Claim the submission atomically so a double click cannot grade twice.
  const now = new Date();
  const claimed = await prisma.technicalProjectAssessment.updateMany({
    where: { id: project.id, submittedAt: null },
    data: { status: "SUBMITTED", submittedAt: now },
  });
  if (claimed.count !== 1) throw new HttpError(409, "already_submitted");

  const fresh = await prisma.technicalProjectAssessment.findUniqueOrThrow({ where: { id: project.id }, select: { submissionMeta: true } });
  const meta = (fresh.submissionMeta ?? {}) as Record<string, unknown>;
  const alerts = Array.isArray(meta.proctoringAlerts) ? meta.proctoringAlerts : [];
  const disqualified = alerts.length >= MAX_PROCTORING_ALERTS;
  const deadline = project.startedAt ? project.startedAt.getTime() + project.durationMinutes * 60_000 : null;
  const lateSeconds = deadline && now.getTime() > deadline ? Math.round((now.getTime() - deadline) / 1000) : 0;

  const report = await gradeRound2Submission({ spec, language, code: src, chemicalState });
  const passed = report.passed && !disqualified;
  const ext = { javascript: "js", typescript: "ts", python: "py", java: "java" } as const;

  await prisma.technicalProjectAssessment.update({
    where: { id: project.id },
    data: {
      status: disqualified ? "AI_EVALUATION_COMPLETED" : passed ? "PASSED" : "REJECTED",
      submissionFiles: (spec.domain === "IT" && report.language
        ? [{ filename: `main.${ext[report.language]}`, language: report.language, content: src }]
        : []) as Prisma.InputJsonValue,
      architectureNotes: String(architectureNotes).slice(0, 5000),
      submissionMeta: {
        ...meta,
        chemicalState,
        language: report.language ?? null,
        disqualified,
        violationCount: alerts.length,
        lateSeconds,
      } as Prisma.InputJsonValue,
      aiReport: { ...report, passed } as unknown as Prisma.InputJsonValue,
      evaluatedAt: new Date(),
      evaluatedModel: report.evaluatedModel,
      hrDecision: disqualified ? "PENDING" : passed ? "APPROVED" : "REJECTED",
      hrDecisionBy: disqualified ? null : "automation",
      hrDecisionAt: disqualified ? null : new Date(),
    },
  });

  const outcome = await applyRound2Outcome({ applicationId: app.id, tenant, report: { ...report, passed }, disqualified });
  if (outcome.outcome !== "ON_HOLD") {
    await prisma.technicalProjectAssessment.update({ where: { id: project.id }, data: { decisionEmailSentAt: new Date() } });
  }

  await internalEvent(app.id, "round2_submitted", {
    projectId: project.id,
    score: report.overallScore,
    tests: `${report.testSummary.passed}/${report.testSummary.total}`,
    outcome: outcome.outcome,
    lateSeconds,
  }, app.userId);

  if (spec.domain === "IT" && src.trim() && report.language) {
    void aiCodeReview({ jobTitle: app.job.title, spec, language: report.language, code: src, report })
      .then(async (review) => {
        if (!review) return;
        const cur = await prisma.technicalProjectAssessment.findUnique({ where: { id: project.id }, select: { aiReport: true } });
        await prisma.technicalProjectAssessment.update({
          where: { id: project.id },
          data: { aiReport: { ...((cur?.aiReport as object) ?? {}), ...review } as Prisma.InputJsonValue },
        });
      })
      .catch((err) => logger.warn({ err, applicationId: app.id }, "Round 2 code review failed"));
  }

  res.json({
    ok: true,
    passedRound2: passed,
    outcome: outcome.outcome,
    stage: outcome.outcome === "PASSED" ? "INTERVIEW" : outcome.outcome === "REJECTED" ? "REJECTED" : "ON_HOLD",
    finalRoundId: outcome.finalRound?.id ?? null,
    aiReport: { ...report, passed },
  });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round2/decision
 * HR makes the final Round 2 decision (APPROVED / REJECTED / FURTHER_REVIEW).
 * Triggers automated email (no duplicates) & unlocks Round 3 on approval.
 */
export const decideRound2 = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { decision, comments = "", decidedBy = "HR Admin" } = req.body || {};

  if (!["APPROVED", "REJECTED", "FURTHER_REVIEW"].includes(decision)) {
    return res.status(400).json({ error: "decision must be APPROVED, REJECTED, or FURTHER_REVIEW" });
  }

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: { user: true, job: true, technicalProject: true },
  });
  if (!app || !app.technicalProject) throw notFound("round2_project");

  const nextStatus =
    decision === "APPROVED"
      ? "PASSED"
      : decision === "REJECTED"
      ? "REJECTED"
      : "REVISION_REQUESTED";

  const updated = await prisma.technicalProjectAssessment.update({
    where: { id: app.technicalProject.id },
    data: {
      status: nextStatus,
      hrDecision: decision,
      hrDecisionComments: String(comments),
      hrDecisionBy: String(decidedBy),
      hrDecisionAt: new Date(),
    },
  });

  let emailResult: any = null;
  let round3Interview: any = null;
  const rep = (app.technicalProject.aiReport ?? {}) as { overallScore?: number; passPercentage?: number; testSummary?: { passed: number; total: number } };
  const resultVars = {
    jobTitle: app.job.title,
    score: String(rep.overallScore ?? "-"),
    tests: rep.testSummary ? `${rep.testSummary.passed}/${rep.testSummary.total} test cases passed` : "reviewed by the hiring team",
    passMark: String(rep.passPercentage ?? 70),
  };

  if (decision === "APPROVED") {
    round3Interview = await openFinalRound(app.id, tenant, {
      name: req.user?.displayName || req.user?.email || "Hiring team",
      title: req.staff?.role ?? "Interviewer",
      staffUserId: req.user?.id ?? null,
    });

    await prisma.application.update({
      where: { id: app.id },
      data: { stage: "INTERVIEW" },
    });

    emailResult = await sendTrackedTemplate({
      tenantId: tenant.id,
      applicationId: app.id,
      to: app.user.email,
      template: "round2_passed",
      tenant,
      vars: { ...resultVars, bookBy: formatInTimeZone(round3Interview.bookByAt ?? new Date(Date.now() + 5 * 86_400_000), tenant.timezone) },
      path: `/${tenant.slug}/applications/${app.id}/interviews`,
      buttonLabel: "Book your final round slot",
      dedupKey: `r2-pass-${app.id}`,
    });

    await prisma.technicalProjectAssessment.update({
      where: { id: updated.id },
      data: { decisionEmailSentAt: new Date() },
    });

    await internalEvent(app.id, "round2_passed", { projectId: updated.id }, app.userId);
  } else if (decision === "REJECTED") {
    await prisma.application.update({
      where: { id: app.id },
      data: { stage: "REJECTED", closedAt: new Date() },
    });

    emailResult = await sendTrackedTemplate({
      tenantId: tenant.id,
      applicationId: app.id,
      to: app.user.email,
      template: "round2_rejected",
      tenant,
      vars: resultVars,
      path: `/${tenant.slug}/applications/${app.id}`,
      dedupKey: `r2-reject-${app.id}`,
    });

    await prisma.technicalProjectAssessment.update({
      where: { id: updated.id },
      data: { decisionEmailSentAt: new Date() },
    });

    await internalEvent(app.id, "application_closed", { round: 2, comments }, app.userId);
  }

  res.json({
    ok: true,
    project: updated,
    round3Interview,
    emailResult,
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUND 3: HR INTERVIEW WITH PROCTORING & FINAL HIRING DECISION
// ═══════════════════════════════════════════════════════════════════════════

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round3/schedule
 * HR schedules Round 3 interview slot(s) and automatically sends invitation email.
 */
export const scheduleRound3 = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const {
    scheduledStart,
    scheduledEnd,
    durationMinutes = 45,
    panelistName = req.user?.displayName || req.user?.email || "Hiring team",
    panelistTitle = req.staff?.role ?? "Interviewer",
  } = req.body || {};

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: { user: true, job: true },
  });
  if (!app) throw notFound("application");

  const start = scheduledStart ? new Date(scheduledStart) : new Date(Date.now() + 24 * 3600 * 1000);
  const dur = Number(durationMinutes) || 45;
  const end = scheduledEnd ? new Date(scheduledEnd) : new Date(start.getTime() + dur * 60_000);

  let round = await prisma.interviewRound.findFirst({
    where: { applicationId: app.id, sequence: 3 },
    include: { panelists: true, slots: true },
  });

  if (round) {
    round = await prisma.interviewRound.update({
      where: { id: round.id },
      data: {
        status: "SCHEDULED",
        scheduledStart: start,
        scheduledEnd: end,
        durationMinutes: dur,
      },
      include: { panelists: true, slots: true },
    });
  } else {
    round = await prisma.interviewRound.create({
      data: {
        applicationId: app.id,
        sequence: 3,
        title: "Round 3: Final HR & Leadership Interview",
        description: "Final proctored HR interview covering leadership, role alignment, and offer readiness.",
        durationMinutes: dur,
        status: "SCHEDULED",
        scheduledStart: start,
        scheduledEnd: end,
        roomName: `bh-r3-${app.id.slice(-8)}-${crypto.randomBytes(3).toString("hex")}`,
        hrDecision: "PENDING",
        panelists: {
          create: [{ name: String(panelistName), title: String(panelistTitle) }],
        },
        slots: {
          create: [{ startsAt: start, endsAt: end, bookedAt: new Date() }],
        },
      },
      include: { panelists: true, slots: true },
    });
  }

  await prisma.application.update({
    where: { id: app.id },
    data: { stage: "INTERVIEW" },
  });

  const round3Path = `/${tenant.slug}/applications/${app.id}/interviews/round-3`;
  const slotWindow = `${start.toLocaleString()} – ${end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

  const emailResult = await sendTrackedTemplate({
    tenantId: tenant.id,
    applicationId: app.id,
    to: app.user.email,
    template: "round3_invited",
    tenant,
    vars: {
      jobTitle: app.job.title,
      slotWindow,
    },
    path: round3Path,
    dedupKey: `r3-invite-${round.id}-${start.toISOString()}`,
  });

  await internalEvent(app.id, "interview_booked", {
    roundId: round.id,
    roundTitle: round.title,
    startsAt: start.toISOString(),
  }, app.userId);

  res.json({ ok: true, round, emailResult, portalUrl: `${env.WEB_ORIGIN}${round3Path}` });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round3/attendance
 * Records candidate attendance timestamps & proctoring monitoring telemetry for Round 3.
 */
export const recordRound3Attendance = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { action = "JOIN", proctoringSummary } = req.body || {};

  const round = await prisma.interviewRound.findFirst({
    where: { applicationId: appId, sequence: 3, application: { tenantId: tenant.id } },
  });
  if (!round) throw notFound("round3_interview");

  const updated = await prisma.interviewRound.update({
    where: { id: round.id },
    data: {
      ...(action === "JOIN" && !round.attendanceJoinedAt ? { attendanceJoinedAt: new Date() } : {}),
      ...(action === "LEAVE" ? { attendanceLeftAt: new Date() } : {}),
      ...(proctoringSummary ? { proctoringSummary: proctoringSummary as Prisma.InputJsonValue } : {}),
    },
  });

  res.json({ ok: true, round: updated });
});

/** The final round for an application, which must have taken place before HR can record an outcome. */
async function heldFinalRound(appId: string, tenantId: string) {
  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId },
    include: { user: true, job: true, candidate: true },
  });
  if (!app) throw notFound("application");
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

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round3/feedback
 * HR records final round interview feedback and score (no decision yet).
 */
export const saveRound3Feedback = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { feedback = "", score, recommendation = "" } = req.body || {};
  const { app, round } = await heldFinalRound(String(req.params.appId), tenant.id);
  if (round.hrDecision === "HIRED" || round.hrDecision === "REJECTED") throw new HttpError(409, "final_round_decided");

  const updatedRound = await prisma.interviewRound.update({
    where: { id: round.id },
    data: {
      status: "COMPLETED",
      hrFeedback: String(feedback).slice(0, 5000),
      hrScore: Number.isFinite(Number(score)) ? Math.max(0, Math.min(100, Number(score))) : null,
      hrRecommendation: String(recommendation).slice(0, 40) || null,
      hrDecision: "PENDING",
    },
  });
  await prisma.application.update({ where: { id: app.id }, data: { stage: "ROUND3_PENDING_FINAL_HR_APPROVAL" } });
  res.json({ ok: true, round: updatedRound, stage: "ROUND3_PENDING_FINAL_HR_APPROVAL" });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round3/decision
 * Final round outcome. SELECTED (alias HIRED) → "you are selected" email; when `annualCtc` is sent
 * the offer letter is generated from the uploaded template straight away (draft for approval).
 * REJECTED → application closed with an email. The candidate becomes an employee only on joining.
 */
export const decideRound3 = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { feedback = "", score, recommendation = "", decision, annualCtc, joiningDate, location, department } = req.body || {};
  const selected = decision === "SELECTED" || decision === "HIRED";
  if (!selected && decision !== "REJECTED") throw new HttpError(400, "bad_request", "decision must be SELECTED or REJECTED");

  const { app, round } = await heldFinalRound(String(req.params.appId), tenant.id);
  if (round.hrDecision === "HIRED" || round.hrDecision === "REJECTED") {
    throw new HttpError(409, "final_round_decided", `The final round outcome was already recorded (${round.hrDecision === "HIRED" ? "selected" : "not selected"})`);
  }
  const staffEmail = req.user?.email ?? "HR";

  const updatedRound = await prisma.interviewRound.update({
    where: { id: round.id },
    data: {
      status: "COMPLETED",
      hrFeedback: feedback ? String(feedback).slice(0, 5000) : round.hrFeedback,
      hrScore: Number.isFinite(Number(score)) && score !== "" && score !== null ? Math.max(0, Math.min(100, Number(score))) : round.hrScore,
      hrRecommendation: recommendation ? String(recommendation).slice(0, 40) : round.hrRecommendation,
      hrDecision: selected ? FINAL_ROUND_SELECTED : "REJECTED",
      hrDecidedBy: staffEmail,
      hrDecidedAt: new Date(),
      decisionEmailSentAt: new Date(),
    },
  });

  if (selected) {
    await prisma.application.update({ where: { id: app.id }, data: { stage: "INTERVIEW" } });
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
    await internalEvent(app.id, "final_round_selected", { roundId: updatedRound.id, by: staffEmail }, req.user?.id ?? null);

    let offer = null;
    let offerError: string | null = null;
    if (annualCtc !== undefined && annualCtc !== null && annualCtc !== "") {
      try {
        offer = await generateOfferDraft({ tenant, applicationId: app.id, annualCtc, joiningDate, location, department });
      } catch (err) {
        offerError = err instanceof Error ? err.message : "Offer generation failed";
      }
    }
    return res.json({ ok: true, round: updatedRound, decision: "SELECTED", emailResult, offer, offerError });
  }

  await prisma.application.update({ where: { id: app.id }, data: { stage: "REJECTED", closedAt: new Date() } });
  const emailResult = await sendTrackedTemplate({
    tenantId: tenant.id,
    applicationId: app.id,
    to: app.user.email,
    template: "application_closed",
    tenant,
    vars: { jobTitle: app.job.title },
    path: `/${tenant.slug}/applications/${app.id}`,
    dedupKey: `r3-reject-${updatedRound.id}`,
  });
  await publishMilestone({ applicationId: app.id, type: "application_closed", email: false });
  await internalEvent(app.id, "application_closed", { round: 3, by: staffEmail }, req.user?.id ?? null);
  return res.json({ ok: true, round: updatedRound, decision, emailResult });
});

// ═══════════════════════════════════════════════════════════════════════════
// AUTOMATED SCREENING EVALUATION & ROUND 1 SLOT BOOKING
// ═══════════════════════════════════════════════════════════════════════════

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/screening/submit
 * AI evaluates screening answers -> SHORTLISTED (+ auto slot booking link) OR ON_HOLD (+ reason).
 */
export const submitScreeningAuto = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { answers = [], screeningThreshold } = req.body || {};

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
  });
  if (!app) throw notFound("application");

  const threshold = typeof screeningThreshold === "number" && screeningThreshold > 0 ? screeningThreshold : 70;
  const result = await evaluateScreeningAndAutomate(app.id, Array.isArray(answers) ? answers : [], threshold);
  res.json({ ok: true, ...result });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round1/book-slot
 * Candidate books Round 1 time slot -> fills in Interview Slots & schedules 1-hour pre-slot Round 1 generation/email.
 */
export const bookRound1Slot = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
  });
  if (!app) throw notFound("application");

  const booking = await bookRound1SlotAndSchedule(app.id, req.body || {});
  res.json({ ok: true, ...booking });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round1/hold
 * Places an assessment ON_HOLD with detailed proctoring/exit audit reasons.
 */
export const holdRound1Assessment = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;

  const app = await prisma.application.findFirst({ where: { id: appId, tenantId: tenant.id } });
  if (!app) throw notFound("application");

  // Candidates cannot put themselves on hold with arbitrary text: the hold is derived from the
  // alerts the server has recorded. Staff may hold with their own reason.
  const isStaff = Boolean(req.staff);
  const { total } = await alertsForApplication(app.id);
  if (!isStaff && total < MAX_PROCTORING_ALERTS) throw new HttpError(409, "hold_not_required");

  const holdReason = isStaff && typeof req.body?.holdReason === "string" && req.body.holdReason.trim()
    ? req.body.holdReason.trim().slice(0, 1000)
    : app.holdReason || `Assessment stopped after ${total} proctoring alerts — pending HR review.`;

  const updated = await prisma.application.update({
    where: { id: app.id },
    data: { stage: "ON_HOLD", holdReason },
  });
  await prisma.assessmentInvite.updateMany({
    where: { applicationId: app.id, roundNumber: 1, status: { in: ["INVITED", "IN_PROGRESS"] } },
    data: { hrReviewStatus: "ON_HOLD" },
  });
  await internalEvent(app.id, "on_hold", { reason: holdReason, proctoringAlerts: total }, app.userId);
  res.json({ ok: true, stage: updated.stage, holdReason });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round1/resume
 * Admin resumes an ON_HOLD assessment so the candidate can re-enter.
 */
export const resumeRound1Assessment = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;

  const app = await prisma.application.findFirst({ where: { id: appId, tenantId: tenant.id } });
  if (!app) throw notFound("application");

  const existingResult =
    app.screeningResult && typeof app.screeningResult === "object" && !Array.isArray(app.screeningResult)
      ? (app.screeningResult as Record<string, unknown>)
      : {};

  const updated = await prisma.application.update({
    where: { id: app.id },
    data: {
      stage: "ASSESSMENT",
      holdReason: null,
      screeningResult: {
        ...existingResult,
        proctoringReports: [],
      } as Prisma.InputJsonValue,
    },
  });

  await prisma.assessmentInvite.updateMany({
    where: { applicationId: app.id, roundNumber: 1, hrReviewStatus: "ON_HOLD" },
    data: { hrReviewStatus: "PENDING" },
  });

  await internalEvent(app.id, "assessment_resumed", { resumedBy: req.user?.email || "Admin" }, app.userId);
  res.json({ ok: true, application: updated });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/round1/terminate
 * Admin permanently terminates an ON_HOLD application.
 */
export const terminateRound1Application = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { reason = "Application terminated by HR following proctoring / assessment hold review." } = req.body || {};

  const app = await prisma.application.findFirst({ where: { id: appId, tenantId: tenant.id } });
  if (!app) throw notFound("application");

  const updated = await prisma.application.update({
    where: { id: app.id },
    data: { stage: "REJECTED", holdReason: String(reason) },
  });

  await internalEvent(app.id, "application_terminated", { reason: String(reason) }, app.userId);
  res.json({ ok: true, application: updated });
});

/**
 * POST /api/t/:tenantSlug/workflow/applications/:appId/screening/override-score
 * Optional human override of AI-computed screening score/decision.
 */
export const overrideScreeningScore = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { score, decision, reason } = req.body || {};

  const app = await prisma.application.findFirst({ where: { id: appId, tenantId: tenant.id } });
  if (!app) throw notFound("application");

  const existing = (app.screeningResult && typeof app.screeningResult === "object" ? app.screeningResult : {}) as Record<string, unknown>;
  const nextScore = typeof score === "number" ? Math.max(0, Math.min(100, Math.round(score))) : Number(existing.score ?? 0);
  const nextDecision = decision === "SHORTLISTED" || decision === "ON_HOLD" ? decision : (existing.decision as string) || "SHORTLISTED";
  const nextStage = nextDecision === "SHORTLISTED" ? "ASSESSMENT" : "ON_HOLD";

  const updated = await prisma.application.update({
    where: { id: app.id },
    data: {
      stage: nextStage,
      holdReason: nextStage === "ON_HOLD" ? String(reason || "Placed on hold by HR override.") : null,
      screeningResult: {
        ...existing,
        score: nextScore,
        decision: nextDecision,
        reason: String(reason || existing.reason || "Score updated by HR override."),
        isManuallyEdited: true,
        overriddenBy: req.user?.email || "Admin",
        overriddenAt: new Date().toISOString(),
      } as Prisma.InputJsonValue,
    },
  });

  await internalEvent(app.id, "screening_score_overridden", { score: nextScore, decision: nextDecision, reason }, req.user?.id);
  res.json({ ok: true, application: updated });
});
