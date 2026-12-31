import { candidateProfileData, candidateProfileDto } from "../services/candidateProfile.service.js";
import { roundStatusesFor, roundStatusesOf, setRoundStatus } from "../services/roundStatus.service.js";
import { releaseRoundSlot } from "../services/slots.service.js";
import { masterPrisma, prisma, type Prisma } from "@verity/db";
import {
  APPLICATION_STAGES,
  assessmentInviteSchema,
  assessmentTemplateSchema,
  eligibilityOverrideSchema,
  interviewRoundSchema,
  jobUpsertSchema,
  joiningDetailsSchema,
  offerCreateSchema,
  onboardingReviewSchema,
  onboardingTemplateSchema,
  resumeSummarySchema,
  staffInviteSchema,
  stageChangeSchema,
  profileSchema,
  tenantSettingsSchema,
} from "@verity/shared";
import type { RequestHandler } from "express";
import { type Request } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { generateCandidateAssessmentQuestions } from "../services/ai.service.js";
import { ensureJobScreeningQuestions } from "../services/screeningAi.service.js";
import { generateJobDescription, jobDescriptionInputSchema } from "../services/jobDescription.service.js";
import { ensureRound1InviteAndSendForApplication } from "../services/automation.service.js";
import { ensureOnboardingTasks, FINAL_ROUND_SELECTED, finalRoundOf } from "../services/offerFlow.service.js";
import { isLegacyLiveTaskBooking, jobPipeline, pipelineInputSchema, saveJobPipeline } from "../services/pipeline.service.js";
import { purgeApplication, purgeCandidate } from "../services/candidatePurge.service.js";
import { sendTemplate } from "../services/email.service.js";
import { storeUpload } from "../services/file.service.js";
import { interviewToken } from "../services/livekit.service.js";
import { purgeCandidateFromSharedState } from "./tenant.controller.js";
import { internalEvent, publishMilestone } from "../services/notification.service.js";
import { hashPassword } from "../services/password.service.js";
import { scoreApplication } from "../services/scoring.service.js";
import { reparseApplicationResumeSync } from "../services/resume.service.js";
import { advanceTo, changeStage } from "../services/stage.service.js";
import { invalidateTenant } from "../services/tenant.service.js";
import { resolveCompanyRecord } from "../services/tenantDbManager.service.js";
import { randomToken } from "../utils/crypto.js";
import { logger } from "../utils/logger.js";
import { formatInTimeZone } from "../utils/time.js";
import { ah, conflict, HttpError, notFound, parse } from "../utils/errors.js";
import {
  detectOrchestratorProfile,
  generateRound2LiveQuestions,
  generateSingleLiveTaskQuestion,
  type Round2LiveQuestion,
} from "../services/round2Ai.service.js";
import { ensureDiagram } from "../services/liveTaskDiagram.service.js";
import { getLiveTaskQuestionBank, saveLiveTaskQuestionBank } from "../services/liveTaskBank.service.js";
import { tenantOf, userOf } from "../utils/request.js";
import { addMs, minutes } from "../utils/time.js";

/**
 * Hiring-team API. Exposes internal data (scores, proctoring) — staff only, tenant-scoped.
 */

async function tenantApp(req: Request, id: string) {
  const app = await prisma.application.findFirst({ where: { id, tenantId: tenantOf(req).id }, include: { job: true } });
  if (!app) throw notFound("application");
  return app;
}

// ── Tenant settings & staff ─────────────────────────────

// ── Jobs ─────────────────────────────

async function writeJob(tenantId: string, input: z.output<typeof jobUpsertSchema>, existingId?: string) {
  if (input.assessmentTemplateId) {
    const t = await prisma.assessmentTemplate.findFirst({ where: { id: input.assessmentTemplateId, tenantId } });
    if (!t) throw notFound("assessment_template");
  }
  const { requirements, questions, ...fields } = input;
  const savedJob = await prisma.$transaction(async (tx) => {
    let job;
    if (existingId) {
      const prev = await tx.job.findFirstOrThrow({ where: { id: existingId, tenantId }, include: { requirements: true } });
      const reqChanged =
        JSON.stringify(prev.requirements.map((r) => [r.label, r.kind, r.keywords, r.weight])) !==
        JSON.stringify(requirements.map((r) => [r.label, r.kind, r.keywords, r.weight]));
      const isOpen = fields.status === "OPEN";
      job = await tx.job.update({
        where: { id: existingId },
        data: {
          ...fields,
          isExternallyPublished: isOpen,
          publishedAt: isOpen ? prev.publishedAt ?? new Date() : fields.status === "DRAFT" ? null : prev.publishedAt,
          version: reqChanged ? prev.version + 1 : prev.version,
        },
      });
      await tx.jobRequirement.deleteMany({ where: { jobId: job.id } });
      // Questions are replaced only when explicitly provided and no application has answered them yet.
      if (questions.length > 0) {
        const answered = await tx.applicationAnswer.count({ where: { question: { jobId: job.id } } });
        if (answered === 0) {
          await tx.jobQuestion.deleteMany({ where: { jobId: job.id } });
          await tx.jobQuestion.createMany({
            data: questions.map((q, i) => ({
              ...q,
              jobId: job!.id,
              order: i,
              isAiGenerated: false,
              isManuallyEdited: true,
            })),
          });
        }
      }
    } else {
      const isOpen = fields.status === "OPEN";
      job = await tx.job.create({
        data: {
          ...fields,
          tenantId,
          isExternallyPublished: isOpen,
          publishedAt: isOpen ? new Date() : null,
        },
      });
      if (questions.length > 0) {
        await tx.jobQuestion.createMany({
          data: questions.map((q, i) => ({
            ...q,
            jobId: job!.id,
            order: i,
            isAiGenerated: false,
            isManuallyEdited: true,
          })),
        });
      }
    }
    await tx.jobRequirement.createMany({ data: requirements.map((r, i) => ({ ...r, jobId: job.id, order: i })) });
    return tx.job.findUniqueOrThrow({
      where: { id: job.id },
      include: {
        _count: { select: { applications: true } },
        requirements: { orderBy: { order: "asc" } },
        questions: { orderBy: { order: "asc" } },
      },
    });
  });

  // Automatically generate or refresh non-manually-edited AI screening questions when JD changes
  await ensureJobScreeningQuestions(savedJob.id).catch(() => undefined);
  return prisma.job.findUniqueOrThrow({
    where: { id: savedJob.id },
    include: {
      _count: { select: { applications: true } },
      requirements: { orderBy: { order: "asc" } },
      questions: { orderBy: { order: "asc" } },
    },
  });
}

// ── Applications (internal view) ─────────────────────────────

/** HR override of the eligibility review — always with a documented reason. */

// ── Assessments ─────────────────────────────

// ── Interviews ─────────────────────────────

async function tenantRound(req: Request, id: string) {
  const round = await prisma.interviewRound.findFirst({ where: { id, application: { tenantId: tenantOf(req).id } } });
  if (!round) throw notFound("interview");
  return round;
}

// ── Offer ─────────────────────────────

// ── Onboarding ─────────────────────────────

export const getSettings: RequestHandler = (req, res) => {
  res.json(tenantOf(req));
};

export const updateSettings = ah(async (req, res) => {
  const input = parse(tenantSettingsSchema, req.body);
  const t = await prisma.tenant.update({ where: { id: tenantOf(req).id }, data: input });
  invalidateTenant(t.slug);
  res.json(t);
});

const updateTenantTimezoneSchema = z.object({
  timezone: z.string().trim().min(1).max(64).refine(
    (tz) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    },
    { message: "Pick a valid IANA timezone" },
  ),
});

export const updateTenantTimezone = ah(async (req, res) => {
  const { timezone } = parse(updateTenantTimezoneSchema, req.body);
  const t = await prisma.tenant.update({ where: { id: tenantOf(req).id }, data: { timezone } });
  invalidateTenant(t.slug);
  res.json({ timezone: t.timezone });
});

export const getLiveTaskQuestions = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const jobId = String(req.params.jobId || "");
  const job = await prisma.job.findFirst({ where: { id: jobId, tenantId: tenant.id }, select: { id: true, title: true } });
  if (!job) throw notFound("job");
  const bank = await getLiveTaskQuestionBank(job.id);
  res.json({ ok: true, jobId: job.id, jobTitle: job.title, questions: bank.questions, selectedIds: bank.selectedIds, updatedAt: bank.updatedAt });
});

export const saveLiveTaskQuestions = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const jobId = String(req.params.jobId || "");
  const job = await prisma.job.findFirst({ where: { id: jobId, tenantId: tenant.id }, select: { id: true, title: true } });
  if (!job) throw notFound("job");
  const rawQuestions = Array.isArray(req.body?.questions) ? (req.body.questions as Round2LiveQuestion[]) : null;
  const rawSelectedIds = Array.isArray(req.body?.selectedIds)
    ? req.body.selectedIds.filter((id: unknown): id is string => typeof id === "string")
    : undefined;
  const existing = await getLiveTaskQuestionBank(job.id);
  const nextQuestions = (rawQuestions ?? existing.questions).map((q) => ({ ...q, diagram: ensureDiagram(q) }));
  const nextSelected = rawSelectedIds ?? existing.selectedIds;
  const saved = await saveLiveTaskQuestionBank(job.id, nextQuestions, nextSelected);
  res.json({ ok: true, jobId: job.id, jobTitle: job.title, questions: saved.questions, selectedIds: saved.selectedIds, updatedAt: saved.updatedAt });
});

/**
 * POST /api/t/:tenantSlug/admin/jobs/:jobId/live-task-questions/generate-one
 * Expands a short admin brief into one full live-task question (with rubric & diagram).
 */
export const generateOneLiveTaskQuestion = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const jobId = String(req.params.jobId || "");
  const job = await prisma.job.findFirst({
    where: { id: jobId, tenantId: tenant.id },
    include: { requirements: true },
  });
  if (!job) throw notFound("job");

  const brief = String(req.body?.brief ?? "").trim();
  if (brief.length < 8) {
    throw new HttpError(400, "brief_too_short", "Please explain the question briefly (at least 8 characters).");
  }
  const skillTag = typeof req.body?.skillTag === "string" ? req.body.skillTag.trim() : undefined;
  const diffRaw = String(req.body?.difficulty ?? "MEDIUM").toUpperCase();
  const difficulty: "EASY" | "MEDIUM" | "HARD" =
    diffRaw === "EASY" || diffRaw === "MEDIUM" || diffRaw === "HARD" ? diffRaw : "MEDIUM";

  const requiredSkills = job.requirements.filter((r) => r.kind === "HARD").flatMap((r) => r.keywords);
  const preferredSkills = job.requirements.filter((r) => r.kind === "PREFERRED").flatMap((r) => r.keywords);
  const profile = detectOrchestratorProfile({
    jobTitle: job.title,
    jobDescription: job.summary,
    requiredSkills,
    preferredSkills,
    responsibilities: job.summary,
  });

  const question = await generateSingleLiveTaskQuestion({
    brief,
    jobTitle: job.title,
    jobDescription: job.summary,
    requiredSkills,
    preferredSkills,
    skillTag,
    difficulty,
    domain: profile.domain,
  });

  res.json({ ok: true, question });
});

/**
 * POST /api/t/:tenantSlug/admin/jobs/:jobId/live-task-questions
 * Generates and persists 10 role-tailored Round 2 live-task questions in the DB
 * so the Admin panel and Candidate workspace always stay in sync.
 */
export const previewLiveTaskQuestions = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const jobId = String(req.params.jobId || "");
  const job = await prisma.job.findFirst({
    where: { id: jobId, tenantId: tenant.id },
    include: { requirements: true },
  });
  if (!job) throw notFound("job");

  const forceRegenerate = Boolean(req.body?.forceRegenerate);
  if (!forceRegenerate) {
    const existing = await getLiveTaskQuestionBank(job.id);
    if (existing.questions.length > 0) {
      return res.json({
        ok: true,
        jobId: job.id,
        jobTitle: job.title,
        questions: existing.questions,
        selectedIds: existing.selectedIds,
        updatedAt: existing.updatedAt,
      });
    }
  }

  const requiredSkills = job.requirements.filter((r) => r.kind === "HARD").flatMap((r) => r.keywords);
  const preferredSkills = job.requirements.filter((r) => r.kind === "PREFERRED").flatMap((r) => r.keywords);
  const profile = detectOrchestratorProfile({
    jobTitle: job.title,
    jobDescription: job.summary,
    requiredSkills,
    preferredSkills,
    responsibilities: job.summary,
  });

  const questions = await generateRound2LiveQuestions({
    jobTitle: job.title,
    jobDescription: job.summary,
    requiredSkills,
    preferredSkills,
    domain: profile.domain,
    seniority: profile.seniority,
  });

  const saved = await saveLiveTaskQuestionBank(job.id, questions, []);
  res.json({
    ok: true,
    jobId: job.id,
    jobTitle: job.title,
    domain: profile.domain,
    questions: saved.questions,
    selectedIds: saved.selectedIds,
    updatedAt: saved.updatedAt,
  });
});

export const listStaff = ah(async (req, res) => {
  const admins = await prisma.admin.findMany({
    where: { tenantId: tenantOf(req).id, isActive: true },
    include: { user: { select: { email: true, displayName: true } } },
    orderBy: { createdAt: "asc" },
  });
  res.json({
    items: admins.map((a) => ({
      ...a,
      user: {
        email: a.email || a.user.email,
        displayName: a.displayName ?? a.user.displayName,
      },
    })),
  });
});

export const inviteStaff = ah(async (req, res) => {
  const { email, role, title, displayName, password } = parse(staffInviteSchema, req.body);
  const tenant = tenantOf(req);
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, displayName: displayName || null },
    update: displayName ? { displayName } : {},
  });
  const admin = await prisma.admin.upsert({
    where: { userId_tenantId: { userId: user.id, tenantId: tenant.id } },
    create: {
      userId: user.id,
      tenantId: tenant.id,
      email: user.email,
      displayName: user.displayName,
      role,
      title,
      isActive: true,
    },
    update: {
      email: user.email,
      displayName: user.displayName,
      role,
      title,
      isActive: true,
    },
  });
  const company = await resolveCompanyRecord(tenant.slug);
  if (!company) throw notFound("company");
  await masterPrisma.companyAdminIdentity.createMany({
    data: [...new Set([admin.email, user.email].map((value) => value.trim().toLowerCase()))].map((email) => ({
      companyId: company.id,
      email,
    })),
    skipDuplicates: true,
  });
  if (password) {
    const passwordHash = await hashPassword(password);
    await prisma.passwordCredential.upsert({
      where: { userId: user.id },
      create: { userId: user.id, passwordHash },
      update: { passwordHash },
    });
  }
  // Common admin login URL (no company-specific admin path)
  await sendTemplate({ to: email, template: "staff_invited", tenant, vars: {}, path: `/admin` });
  res.status(201).json(admin);
});

export const updateStaff = ah(async (req, res) => {
  const { role, title, displayName, password } = parse(
    staffInviteSchema.pick({ role: true, title: true, displayName: true, password: true }),
    req.body,
  );
  const tenantId = tenantOf(req).id;
  const admin = await prisma.admin.findFirst({
    where: { id: req.params.id, tenantId },
    include: { user: { select: { email: true, displayName: true } } },
  });
  if (!admin) throw notFound("staff");
  const nextName = displayName !== undefined ? displayName || null : admin.user.displayName;
  const passwordHash = password ? await hashPassword(password) : null;
  const [updated] = await prisma.$transaction([
    prisma.admin.update({
      where: { id: admin.id },
      data: { displayName: nextName, role, title },
    }),
    ...(displayName !== undefined
      ? [prisma.user.update({ where: { id: admin.userId }, data: { displayName: nextName } })]
      : []),
    ...(passwordHash
      ? [
        prisma.passwordCredential.upsert({
          where: { userId: admin.userId },
          create: { userId: admin.userId, passwordHash },
          update: { passwordHash },
        }),
      ]
      : []),
  ]);
  res.json(updated);
});

export const updateMyProfile = ah(async (req, res) => {
  const tenantId = tenantOf(req).id;
  const user = userOf(req);
  const input = parse(
    z.object({
      displayName: z.string().trim().max(120).optional(),
      title: z.string().trim().max(120).optional(),
      password: z.string().min(1).max(128).optional(),
    }),
    req.body,
  );

  const admin = await prisma.admin.findUnique({
    where: { userId_tenantId: { userId: user.id, tenantId } },
  });
  if (!admin) throw notFound("staff");

  const nextName = input.displayName !== undefined ? input.displayName || null : user.displayName;
  const nextTitle = input.title !== undefined ? input.title || null : admin.title;
  const passwordHash = input.password ? await hashPassword(input.password) : null;

  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { displayName: nextName } }),
    prisma.admin.update({
      where: { id: admin.id },
      data: { displayName: nextName, title: nextTitle },
    }),
    ...(passwordHash
      ? [
        prisma.passwordCredential.upsert({
          where: { userId: user.id },
          create: { userId: user.id, passwordHash },
          update: { passwordHash },
        }),
      ]
      : []),
  ]);

  res.json({ ok: true, displayName: nextName, title: nextTitle });
});

export const removeStaff = ah(async (req, res) => {
  const tenantId = tenantOf(req).id;
  const admin = await prisma.admin.findFirst({
    where: { id: req.params.id, tenantId },
    select: { id: true, userId: true, email: true, user: { select: { email: true } } },
  });
  if (!admin) throw notFound("staff");
  if (admin.userId === userOf(req).id) throw conflict("cannot_remove_self");
  const company = await resolveCompanyRecord(tenantOf(req).slug);
  if (!company) throw notFound("company");
  await prisma.$transaction(async (tx) => {
    await tx.admin.delete({ where: { id: admin.id } });
    const [otherAdmins, appCount, candCount] = await Promise.all([
      tx.admin.count({ where: { userId: admin.userId } }),
      tx.application.count({ where: { userId: admin.userId } }),
      tx.candidate.count({ where: { userId: admin.userId } }),
    ]);
    if (otherAdmins === 0 && appCount === 0 && candCount === 0) {
      await tx.user.delete({ where: { id: admin.userId } });
    }
  });
  await masterPrisma.companyAdminIdentity.deleteMany({
    where: {
      companyId: company.id,
      email: { in: [...new Set([admin.email, admin.user.email].map((value) => value.trim().toLowerCase()))] },
    },
  });
  res.status(204).end();
});

export const listJobs = ah(async (req, res) => {
  res.json({
    items: await prisma.job.findMany({
      where: { tenantId: tenantOf(req).id },
      include: {
        _count: { select: { applications: true } },
        requirements: { orderBy: { order: "asc" } },
        questions: { orderBy: { order: "asc" } },
      },
      orderBy: { updatedAt: "desc" },
    }),
  });
});

export const getJob = ah(async (req, res) => {
  const job = await prisma.job.findFirst({
    where: { id: req.params.id, tenantId: tenantOf(req).id },
    include: { requirements: { orderBy: { order: "asc" } }, questions: { orderBy: { order: "asc" } } },
  });
  if (!job) throw notFound("job");
  res.json(job);
});

/** GET /admin/jobs/:id/pipeline — the job's hiring rounds (the default three when none are saved). */
export const getJobPipeline = ah(async (req, res) => {
  const job = await prisma.job.findFirst({ where: { id: req.params.id, tenantId: tenantOf(req).id }, select: { id: true } });
  if (!job) throw notFound("job");
  res.json(await jobPipeline(job.id));
});

/** PUT /admin/jobs/:id/pipeline — replace the job's rounds. Candidates already in the process keep theirs. */
export const updateJobPipeline = ah(async (req, res) => {
  const job = await prisma.job.findFirst({ where: { id: req.params.id, tenantId: tenantOf(req).id }, select: { id: true } });
  if (!job) throw notFound("job");
  const { rounds } = parse(pipelineInputSchema, req.body);
  const saved = await saveJobPipeline(job.id, rounds);
  logger.info({ jobId: job.id, by: userOf(req).email, rounds: saved.rounds.map((r) => `${r.kind}:${r.name}`) }, "Job pipeline updated");
  res.json(saved);
});

/** Drafts a job description for the role being created, written by the AI for that profession. */
export const generateJobDescriptionDraft = ah(async (req, res) => {
  res.json(await generateJobDescription(parse(jobDescriptionInputSchema, req.body)));
});

export const createJob = ah(async (req, res) => {
  res.status(201).json(await writeJob(tenantOf(req).id, parse(jobUpsertSchema, req.body)));
});

export const updateJob = ah(async (req, res) => {
  res.json(await writeJob(tenantOf(req).id, parse(jobUpsertSchema, req.body), req.params.id));
});

export const deleteJob = ah(async (req, res) => {
  const tenantId = tenantOf(req).id;
  const job = await prisma.job.findFirst({ where: { id: req.params.id, tenantId }, select: { id: true } });
  if (!job) throw notFound("job");

  await prisma.$transaction(async (tx) => {
    const apps = await tx.application.findMany({
      where: { jobId: job.id },
      select: { id: true, userId: true },
    });
    if (apps.length > 0) {
      await tx.application.deleteMany({ where: { jobId: job.id } });
    }
    await tx.job.delete({ where: { id: job.id } });
    for (const app of apps) {
      const remainingTenantApps = await tx.application.count({ where: { userId: app.userId, tenantId } });
      if (remainingTenantApps === 0) {
        await tx.candidate.deleteMany({ where: { userId: app.userId, tenantId } });
      }
      const [otherApps, adminCount] = await Promise.all([
        tx.application.count({ where: { userId: app.userId } }),
        tx.admin.count({ where: { userId: app.userId } }),
      ]);
      if (otherApps === 0 && adminCount === 0) {
        await tx.user.deleteMany({ where: { id: app.userId } });
      }
    }
  });
  res.status(204).end();
});

export const listApplications = ah(async (req, res) => {
  const stage = parse(z.enum(APPLICATION_STAGES).optional(), req.query.stage);
  const jobId = parse(z.string().optional(), req.query.jobId);
  const items = await prisma.application.findMany({
    where: { tenantId: tenantOf(req).id, ...(stage ? { stage } : {}), jobId },
    include: {
      job: { select: { id: true, title: true, department: true } },
      answers: {
        include: {
          question: { select: { id: true, prompt: true, type: true, options: true, order: true } },
        },
        orderBy: { question: { order: "asc" } },
      },
      user: {
        select: {
          email: true,
          displayName: true,
          candidates: {
            where: { tenantId: tenantOf(req).id },
            select: { firstName: true, lastName: true, phone: true, city: true, experience: true, resumeFileId: true },
            take: 1,
          },
        },
      },
      scores: { orderBy: { createdAt: "desc" }, take: 1 },
      interviewRounds: {
        orderBy: { sequence: "asc" },
        select: {
          id: true,
          sequence: true,
          title: true,
          status: true,
          scheduledStart: true,
          scheduledEnd: true,
          hrDecision: true,
          hrRecommendation: true,
          hrScore: true,
        },
      },
      technicalProject: {
        select: {
          id: true,
          status: true,
          hrDecision: true,
          taskSpec: true,
          submissionMeta: true,
          aiReport: true,
          submittedAt: true,
          evaluatedAt: true,
          updatedAt: true,
        },
      },
      events: {
        orderBy: { createdAt: "desc" },
        take: 25,
        select: { id: true, type: true, data: true, createdAt: true },
      },
      assessmentInvites: {
        orderBy: { createdAt: "desc" },
        include: {
          template: {
            include: {
              questions: {
                orderBy: { order: "asc" },
                select: { id: true, order: true, type: true, prompt: true, options: true, correct: true, points: true },
              },
            },
          },
          attempt: { select: { id: true, startedAt: true, submittedAt: true, autoScore: true, answers: true, round1Report: true } },
        },
      },
    },
    orderBy: { submittedAt: "desc" },
  });
  // Each application's own resume, else the one on that candidate's profile — only files the
  // candidate owns in this company, so one person's resume can never show on another's application.
  const wantedFile = (a: (typeof items)[number]) => a.resumeFileId ?? a.user.candidates[0]?.resumeFileId ?? null;
  const fileIds = Array.from(new Set(items.map(wantedFile).filter((id): id is string => Boolean(id))));
  const files = fileIds.length > 0
    ? await prisma.fileObject.findMany({
      where: { id: { in: fileIds }, tenantId: tenantOf(req).id },
      select: { id: true, originalName: true, mimeType: true, ownerUserId: true },
    })
    : [];
  const fileMap = new Map(files.map((f) => [f.id, f]));
  const rounds = await roundStatusesFor(items.map((a) => a.id));
  const enriched = items.map((a) => {
    const id = wantedFile(a);
    const f = id ? fileMap.get(id) : undefined;
    const ok = f && f.ownerUserId === a.userId;
    return {
      ...a,
      resumeFileId: ok ? f.id : null,
      resumeFile: ok ? { id: f.id, originalName: f.originalName, mimeType: f.mimeType } : null,
      roundStatuses: rounds.get(a.id) ?? null,
    };
  });
  res.json({ items: enriched });
});

export const createApplication = ah(async (req, res) => {
  const tenantId = tenantOf(req).id;
  const input = parse(z.object({
    name: z.string().trim().min(1).max(160),
    email: z.string().trim().email().transform((s) => s.toLowerCase()),
    phone: z.string().trim().max(40).optional(),
    city: z.string().trim().max(120).optional(),
    jobId: z.string().min(1),
    stage: z.enum(APPLICATION_STAGES).default("SUBMITTED"),
    experience: z.string().trim().max(80).optional(),
    matchScore: z.number().int().min(0).max(100).optional(),
  }), req.body);

  const job = await prisma.job.findFirst({ where: { id: input.jobId, tenantId } });
  if (!job) throw notFound("job");

  const [firstNamePart, ...lastParts] = input.name.split(/\s+/);
  const firstName = firstNamePart || input.name;
  const lastName = lastParts.join(" ") || firstName;

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email: input.email },
      create: { email: input.email, displayName: input.name, emailVerifiedAt: new Date() },
      update: { displayName: input.name },
    });
    const candidate = await tx.candidate.upsert({
      where: { userId_tenantId: { userId: user.id, tenantId } },
      create: {
        userId: user.id,
        tenantId,
        email: user.email,
        firstName,
        lastName,
        displayName: input.name,
        phone: input.phone || null,
        city: input.city || null,
      },
      update: {
        firstName,
        lastName,
        displayName: input.name,
        phone: input.phone || null,
        city: input.city || null,
      },
    });
    const app = await tx.application.upsert({
      where: { jobId_userId: { jobId: job.id, userId: user.id } },
      create: {
        tenantId,
        jobId: job.id,
        userId: user.id,
        candidateId: candidate.id,
        reference: `BH-${randomToken(4).toUpperCase()}`,
        jobVersion: job.version,
        stage: input.stage,
        submittedAt: input.stage === "DRAFT" ? null : new Date(),
      },
      update: {
        candidateId: candidate.id,
        stage: input.stage,
        submittedAt: input.stage === "DRAFT" ? null : new Date(),
      },
    });
    if (typeof input.matchScore === "number") {
      await tx.applicationScore.create({
        data: {
          applicationId: app.id,
          total: input.matchScore,
          breakdown: {},
          confidence: 1,
          missingInformation: [],
          jobVersion: job.version,
          rubricVersion: "admin-manual",
          belowThreshold: input.matchScore < 60,
        },
      });
    }
    return app;
  });

  res.status(201).json(created);
});

export const listCandidates = ah(async (req, res) => {
  const tenantId = tenantOf(req).id;
  const items = await prisma.candidate.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
  });
  res.json({ items });
});

/** DELETE /admin/candidates/:id — hard-deletes the candidate and everything linked to them. */
export const deleteCandidate = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const candidate = await prisma.candidate.findFirst({
    where: { id: req.params.id, tenantId: tenant.id },
    select: { id: true, userId: true, user: { select: { email: true } } },
  });
  if (!candidate) throw notFound("candidate");
  const result = await purgeCandidate({ tenantId: tenant.id, tenantSlug: tenant.slug, userId: candidate.userId });
  await purgeCandidateFromSharedState(tenant.slug, { appIds: [], candidateId: candidate.id, email: candidate.user?.email });
  res.json({ ok: true, ...result });
});

/** DELETE /admin/applications/:id/candidate — hard-deletes the person behind this application (all their data). */
export const deleteCandidateOfApplication = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const app = await tenantApp(req, req.params.id!);
  const email = (await prisma.user.findUnique({ where: { id: app.userId }, select: { email: true } }))?.email ?? null;
  const candidateIds = (await prisma.candidate.findMany({ where: { userId: app.userId, tenantId: tenant.id }, select: { id: true } })).map((c) => c.id);
  const result = await purgeCandidate({ tenantId: tenant.id, tenantSlug: tenant.slug, userId: app.userId });
  await purgeCandidateFromSharedState(tenant.slug, { appIds: [app.id], candidateId: candidateIds[0], email });
  res.json({ ok: true, ...result });
});

export const listInterviews = ah(async (req, res) => {
  const rounds = await prisma.interviewRound.findMany({
    where: {
      application: { tenantId: tenantOf(req).id },
      sequence: { gte: 2 },
    },
    include: {
      application: {
        select: {
          job: { select: { title: true } },
          user: { select: { email: true, displayName: true } },
        },
      },
      panelists: { select: { name: true } },
    },
    orderBy: [{ scheduledStart: "asc" }, { createdAt: "desc" }],
  });
  const faceToFaceRounds = rounds.filter(
    (r) => !isLegacyLiveTaskBooking(r) && !/live\s*task|practical\s*assessment|technical\s*mcq|round\s*1\b/i.test(r.title),
  );
  res.json({
    items: faceToFaceRounds.map((round) => {
      const joinedAt = round.attendanceJoinedAt;
      const leftAt = round.attendanceLeftAt;
      const attended = Boolean(joinedAt);
      let attendedMinutes: number | null = null;
      if (joinedAt) {
        const endMs = leftAt
          ? leftAt.getTime()
          : round.status === "COMPLETED" && round.scheduledEnd
            ? Math.max(joinedAt.getTime(), round.scheduledEnd.getTime())
            : Date.now();
        attendedMinutes = Math.max(1, Math.round((endMs - joinedAt.getTime()) / 60_000));
      }
      return {
        id: round.id,
        roundName: round.title,
        roundNumber: round.sequence,
        candidateName: round.application.user.displayName || round.application.user.email,
        candidateEmail: round.application.user.email,
        jobTitle: round.application.job.title,
        scheduledAt: round.scheduledStart?.toISOString() || "",
        durationMinutes: round.durationMinutes,
        interviewerName: round.panelists.map((panelist) => panelist.name).join(", ") || "Unassigned",
        status: round.status,
        roomName: round.roomName,
        candidateAttended: attended,
        attendanceJoinedAt: joinedAt?.toISOString() || null,
        attendanceLeftAt: leftAt?.toISOString() || null,
        attendedMinutes,
        hrDecision: round.hrDecision || null,
      };
    }),
  });
});

export const deleteApplication = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const application = await tenantApp(req, req.params.id!);
  const email = (await prisma.user.findUnique({ where: { id: application.userId }, select: { email: true } }))?.email ?? null;
  await purgeApplication({ tenantId: tenant.id, applicationId: application.id });
  // The person's last application here: remove the candidate completely (profile, files, account).
  const remaining = await prisma.application.count({ where: { userId: application.userId, tenantId: tenant.id } });
  if (remaining === 0) await purgeCandidate({ tenantId: tenant.id, tenantSlug: tenant.slug, userId: application.userId });
  await purgeCandidateFromSharedState(tenant.slug, {
    appIds: [application.id],
    candidateId: application.candidateId || undefined,
    email: remaining === 0 ? email : null,
  });
  res.status(204).end();
});

/** PUT /admin/applications/:id/candidate — hiring team edits the candidate's profile (same fields the candidate fills in). */
export const updateApplicationCandidate = ah(async (req, res) => {
  const application = await tenantApp(req, req.params.id!);
  const input = parse(profileSchema, req.body);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: application.userId }, select: { email: true } });
  const { data, fullName } = candidateProfileData(input);
  const [, profile] = await prisma.$transaction([
    prisma.user.update({ where: { id: application.userId }, data: { displayName: fullName } }),
    prisma.candidate.upsert({
      where: { userId_tenantId: { userId: application.userId, tenantId: application.tenantId } },
      create: { userId: application.userId, tenantId: application.tenantId, email: user.email, ...data },
      update: data,
    }),
  ]);
  await internalEvent(application.id, "candidate_profile_edited", { by: req.user?.email ?? "HR" }, req.user?.id ?? null);
  res.json({ ok: true, profile: candidateProfileDto(profile) });
});

/** GET /admin/applications/:id/candidate — the candidate's full profile for the edit form. */
export const getApplicationCandidate = ah(async (req, res) => {
  const application = await tenantApp(req, req.params.id!);
  const [profile, user] = await Promise.all([
    prisma.candidate.findUnique({ where: { userId_tenantId: { userId: application.userId, tenantId: application.tenantId } } }),
    prisma.user.findUniqueOrThrow({ where: { id: application.userId }, select: { email: true, username: true, displayName: true } }),
  ]);
  res.json({ profile: candidateProfileDto(profile), email: user.email, username: user.username, displayName: user.displayName });
});

export const getApplication = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const full = await prisma.application.findUniqueOrThrow({
    where: { id: app.id },
    include: {
      job: { include: { requirements: true, questions: true } },
      user: { select: { email: true } },
      answers: true,
      events: { orderBy: { createdAt: "desc" } },
      scores: { orderBy: { createdAt: "desc" } },
      overrides: { orderBy: { createdAt: "desc" } },
      assessmentInvites: {
        orderBy: { createdAt: "desc" },
        include: {
          template: {
            include: {
              questions: {
                orderBy: { order: "asc" },
                select: { id: true, order: true, type: true, prompt: true, options: true, correct: true, points: true },
              },
            },
          },
          attempt: { select: { id: true, startedAt: true, submittedAt: true, autoScore: true, answers: true, round1Report: true } },
        },
      },
      interviewRounds: { include: { panelists: true, rescheduleAsks: true } },
      offer: true,
      onboardingTasks: true,
      joiningDetails: true,
    },
  });
  const profile = await prisma.candidate.findUnique({ where: { userId_tenantId: { userId: app.userId, tenantId: app.tenantId } } });
  res.json({ ...full, profile, roundStatuses: await roundStatusesOf(app.id) });
});

const roundStatusUpdateSchema = z.object({
  round: z.coerce.number().int().min(1).max(8),
  // SHORTLISTED is the old name for SELECTED.
  status: z.enum(["PENDING", "SELECTED", "SHORTLISTED", "ON_HOLD", "REJECTED"]).transform((v) => (v === "SHORTLISTED" ? "SELECTED" : v)),
  note: z.string().trim().max(500).optional(),
});

/**
 * PATCH /admin/applications/:id/round-status — set one round to Pending / Selected / On hold / Rejected.
 * Selecting moves the candidate on to the next round; every change (except back to pending) emails them.
 */
export const updateApplicationRoundStatus = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const { round, status, note } = parse(roundStatusUpdateSchema, req.body);
  const result = await setRoundStatus({
    tenant: tenantOf(req),
    applicationId: app.id,
    round,
    status,
    note,
    actorEmail: req.user?.email ?? "HR",
    actorUserId: req.user?.id ?? null,
  });
  const fresh = await prisma.application.findUnique({ where: { id: app.id }, select: { stage: true, holdReason: true } });
  res.json({ ok: true, round, status, stage: fresh?.stage ?? app.stage, holdReason: fresh?.holdReason ?? null, ...result });
});

export const changeApplicationStage = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const { stage, note } = parse(stageChangeSchema, req.body);
  const nextStage = stage === "SHORTLISTED" ? "ASSESSMENT" : stage;
  let updated = await changeStage(app.id, nextStage, userOf(req).id, note);
  if (nextStage === "NOT_SELECTED" || nextStage === "REJECTED") {
    updated = await prisma.application.update({
      where: { id: app.id },
      data: { holdReason: note ?? null, closedAt: new Date() },
    });
    const upcoming = await prisma.interviewRound.findMany({
      where: { applicationId: app.id, status: { in: ["AWAITING_BOOKING", "SCHEDULED"] } },
      select: { id: true },
    });
    for (const r of upcoming) {
      await prisma.interviewRound.update({ where: { id: r.id }, data: { status: "CANCELLED" } });
      await releaseRoundSlot(r.id);
    }
    await prisma.assessmentInvite.updateMany({
      where: { applicationId: app.id, status: { in: ["INVITED", "IN_PROGRESS"] } },
      data: { status: "EXPIRED" },
    });
    await prisma.offer.updateMany({
      where: { applicationId: app.id, status: "SENT" },
      data: { status: "WITHDRAWN" },
    });
  }
  if (nextStage === "ON_HOLD" || app.stage === "ON_HOLD" || nextStage === "ASSESSMENT") {
    const existingResult =
      app.screeningResult && typeof app.screeningResult === "object" && !Array.isArray(app.screeningResult)
        ? (app.screeningResult as Record<string, unknown>)
        : {};
    updated = await prisma.application.update({
      where: { id: app.id },
      data: {
        holdReason: nextStage === "ON_HOLD" ? note ?? null : null,
        ...(nextStage === "ASSESSMENT" && app.stage === "ON_HOLD"
          ? {
            screeningResult: {
              ...existingResult,
              proctoringReports: [],
            } as Prisma.InputJsonValue,
          }
          : {}),
      },
    });
  }
  // Shortlisting (or resuming before the candidate got past Round 1) sends the Round 1 link; resuming
  // a candidate who is already in a later round must not send it again.
  const pastRound1 =
    nextStage === "ASSESSMENT" &&
    stage !== "SHORTLISTED" &&
    ((await prisma.technicalProjectAssessment.count({ where: { applicationId: app.id } })) > 0 ||
      (await prisma.interviewRound.count({ where: { applicationId: app.id, sequence: { gte: 2 } } })) > 0);
  if (nextStage === "ASSESSMENT" && !pastRound1) {
    await prisma.assessmentInvite.updateMany({
      where: { applicationId: app.id, roundNumber: 1, hrReviewStatus: "ON_HOLD" },
      data: { hrReviewStatus: "PENDING" },
    });
    await ensureRound1InviteAndSendForApplication(app.id);
  }
  res.json(updated);
});

export const assignRecruiter = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const { userId } = parse(z.object({ userId: z.string().min(1) }), req.body);
  const staff = await prisma.admin.findFirst({ where: { userId, tenantId: app.tenantId, isActive: true } });
  if (!staff) throw notFound("staff");
  res.json(await prisma.application.update({ where: { id: app.id }, data: { recruiterUserId: userId } }));
});

export const overrideEligibility = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const { decision, reason } = parse(eligibilityOverrideSchema, req.body);
  const override = await prisma.eligibilityOverride.create({
    data: { applicationId: app.id, staffUserId: userOf(req).id, decision, reason },
  });
  await internalEvent(app.id, "eligibility_override", { decision, overrideId: override.id }, userOf(req).id);
  if (decision === "ADVANCE") {
    await advanceTo(app.id, "ASSESSMENT", userOf(req).id);
    await prisma.application.update({ where: { id: app.id }, data: { holdReason: null } });
    await ensureRound1InviteAndSendForApplication(app.id);
  }
  if (decision === "NOT_SELECTED") await changeStage(app.id, "NOT_SELECTED", userOf(req).id, reason);
  res.status(201).json(override);
});

export const rescoreApplication = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  res.json(await scoreApplication(app.id));
});

export const reparseResume = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const parsed = await reparseApplicationResumeSync(app.id);
  const score = await scoreApplication(app.id);
  res.json({
    ok: true,
    extractionMeta: parsed.extractionMeta,
    structuredResume: parsed.structured,
    score,
    resumeAnalysis: (score.breakdown as any)?.resumeAnalysis ?? null,
  });
});

export const getResumeAnalysis = ah(async (req, res) => {
  const app = await prisma.application.findFirst({
    where: { id: req.params.id!, tenantId: tenantOf(req).id },
    include: {
      candidate: true,
      scores: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!app) throw notFound("application");
  const summaryObj = (app.resumeSummary && typeof app.resumeSummary === "object" ? app.resumeSummary : {}) as Record<string, any>;
  const latestScore = app.scores[0] || null;
  const resumeAnalysis =
    (app.screeningResult as any)?.resumeAnalysis ||
    (latestScore?.breakdown as any)?.resumeAnalysis ||
    null;

  res.json({
    ok: true,
    applicationId: app.id,
    resumeReadStatus: app.resumeReadStatus,
    extractionMeta: summaryObj.extractionMeta || null,
    structuredResume: summaryObj.structuredResume || null,
    resumeSummary: app.resumeSummary || null,
    resumeTextPreview: app.resumeText ? app.resumeText.slice(0, 2000) : null,
    candidate: app.candidate,
    latestScore: latestScore ? { total: latestScore.total, confidence: latestScore.confidence, belowThreshold: latestScore.belowThreshold } : null,
    resumeAnalysis,
  });
});

export const listAssessmentTemplates = ah(async (req, res) => {
  res.json({
    items: await prisma.assessmentTemplate.findMany({
      where: { tenantId: tenantOf(req).id },
      include: { _count: { select: { questions: true } } },
    }),
  });
});

export const createAssessmentTemplate = ah(async (req, res) => {
  const { questions, ...t } = parse(assessmentTemplateSchema, req.body);
  const created = await prisma.assessmentTemplate.create({
    data: { ...t, tenantId: tenantOf(req).id, questions: { create: questions.map((q, i) => ({ ...q, order: i })) } },
  });
  res.status(201).json(created);
});

export const inviteToAssessment = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const { templateId, dueAt } = parse(assessmentInviteSchema, req.body);
  const template = await prisma.assessmentTemplate.findFirst({ where: { id: templateId, tenantId: app.tenantId } });
  if (!template) throw notFound("assessment_template");
  const invite = await prisma.assessmentInvite.create({ data: { applicationId: app.id, templateId, dueAt: new Date(dueAt) } });
  await advanceTo(app.id, "ASSESSMENT", userOf(req).id);
  await publishMilestone({
    applicationId: app.id,
    type: "assessment_invited",
    data: { inviteId: invite.id, title: template.title, dueAt },
    email: { vars: { assessmentTitle: template.title, dueAt: formatInTimeZone(new Date(dueAt), tenantOf(req).timezone), durationMinutes: template.durationMinutes } },
    path: `/${tenantOf(req).slug}/applications/${app.id}/assessments/${invite.id}`,
  });
  res.status(201).json(invite);
});

export const getCandidateAiAssessment = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const fullApp = await prisma.application.findUniqueOrThrow({
    where: { id: app.id },
    include: {
      job: { include: { requirements: true } },
      user: { select: { email: true, displayName: true } },
      assessmentInvites: { include: { template: { include: { questions: true } } }, orderBy: { createdAt: "desc" } },
    },
  });

  const existingInvite = fullApp.assessmentInvites[0];
  if (existingInvite?.template) {
    const examUrl = `${env.WEB_ORIGIN}/${tenantOf(req).slug}/applications/${app.id}/assessments/${existingInvite.id}`;
    return res.json({
      ok: true,
      status: existingInvite.status,
      inviteId: existingInvite.id,
      examUrl,
      dueAt: existingInvite.dueAt,
      template: {
        id: existingInvite.template.id,
        title: existingInvite.template.title,
        durationMinutes: existingInvite.template.durationMinutes,
        topics: existingInvite.template.topics,
        questions: existingInvite.template.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          options: q.options,
          correctOptionIndex: q.correct[0] ?? 0,
          points: q.points,
        })),
      },
    });
  }

  const profile = await prisma.candidate.findUnique({
    where: { userId_tenantId: { userId: fullApp.userId, tenantId: fullApp.tenantId } },
  });
  const summaryParsed = resumeSummarySchema.safeParse(fullApp.resumeSummary ?? {});
  const summary = summaryParsed.success ? summaryParsed.data : null;
  const candidateName = profile ? `${profile.firstName} ${profile.lastName}`.trim() : fullApp.user.displayName || "Candidate";

  const generated = await generateCandidateAssessmentQuestions({
    jobTitle: fullApp.job.title,
    jobDescription: (fullApp.job as any).description || (fullApp.job as any).summary,
    jobRequiredSkills: fullApp.job.requirements.flatMap((r) => r.keywords),
    candidateName,
    candidateSkills: summary?.skills ?? [],
    candidateExperience: summary?.totalExperience || (profile?.experience ? String(profile.experience) : undefined),
    candidateRole: summary?.currentRole,
    count: 5,
  });

  res.json({ ok: true, status: "READY_FOR_APPROVAL", assessment: generated });
});

export const approveAndSendAssessment = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const tenant = tenantOf(req);
  const user = userOf(req);

  const fullApp = await prisma.application.findUniqueOrThrow({
    where: { id: app.id },
    include: {
      job: { include: { requirements: true } },
      user: true,
      assessmentInvites: { include: { template: true }, orderBy: { createdAt: "desc" } },
    },
  });

  const profile = await prisma.candidate.findUnique({
    where: { userId_tenantId: { userId: fullApp.userId, tenantId: fullApp.tenantId } },
  });
  const summaryParsed = resumeSummarySchema.safeParse(fullApp.resumeSummary ?? {});
  const summary = summaryParsed.success ? summaryParsed.data : null;
  const candidateName = profile ? `${profile.firstName} ${profile.lastName}`.trim() : fullApp.user.displayName || "Candidate";

  let templateId: string;
  let templateTitle: string;
  let durationMinutes = 45;

  if (fullApp.assessmentInvites.length > 0 && fullApp.assessmentInvites[0]?.template) {
    const existing = fullApp.assessmentInvites[0]!;
    templateId = existing.template.id;
    templateTitle = existing.template.title;
    durationMinutes = existing.template.durationMinutes;
  } else {
    // Generate tailored assessment MCQs using Qwen
    const generated = await generateCandidateAssessmentQuestions({
      jobTitle: fullApp.job.title,
      jobDescription: (fullApp.job as any).description || (fullApp.job as any).summary,
      jobRequiredSkills: fullApp.job.requirements.flatMap((r) => r.keywords),
      candidateName,
      candidateSkills: summary?.skills ?? [],
      candidateExperience: summary?.totalExperience || (profile?.experience ? String(profile.experience) : undefined),
      candidateRole: summary?.currentRole,
      count: 5,
    });

    const newTemplate = await prisma.assessmentTemplate.create({
      data: {
        tenantId: tenant.id,
        title: generated?.title || `${fullApp.job.title} AI Technical Assessment - ${candidateName}`,
        description: `Customized assessment generated for ${candidateName} for the role of ${fullApp.job.title}.`,
        durationMinutes: generated?.durationMinutes || 45,
        proctored: true,
        topics: generated?.topics || (summary?.skills ?? []).slice(0, 5),
        questions: {
          create: (generated?.questions || []).map((q, i) => ({
            order: i,
            type: "SINGLE_CHOICE",
            prompt: q.prompt,
            options: q.options,
            correct: [q.correctOptionIndex],
            points: q.points,
          })),
        },
      },
    });

    templateId = newTemplate.id;
    templateTitle = newTemplate.title;
    durationMinutes = newTemplate.durationMinutes;
  }

  // Set 72 hours (3 days) deadline
  const dueAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
  const invite = await prisma.assessmentInvite.create({
    data: {
      applicationId: app.id,
      templateId,
      dueAt,
      status: "INVITED",
    },
  });

  // Advance application stage to ASSESSMENT
  await advanceTo(app.id, "ASSESSMENT", user.id);

  const examUrl = `${env.WEB_ORIGIN}/${tenant.slug}/applications/${app.id}/assessments/${invite.id}`;

  // Publish milestone and dispatch email to candidate
  await publishMilestone({
    applicationId: app.id,
    type: "assessment_invited",
    data: { inviteId: invite.id, title: templateTitle, dueAt: dueAt.toISOString(), examUrl },
    email: {
      vars: {
        assessmentTitle: templateTitle,
        dueAt: formatInTimeZone(dueAt, tenant.timezone),
        durationMinutes,
        examUrl,
      },
    },
    path: `/${tenant.slug}/applications/${app.id}/assessments/${invite.id}`,
  });

  res.status(201).json({
    ok: true,
    inviteId: invite.id,
    examUrl,
    dueAt: dueAt.toISOString(),
    candidateEmail: fullApp.user.email,
    candidateName,
    templateTitle,
    durationMinutes,
  });
});

export const getProctoringReview = ah(async (req, res) => {
  const attempt = await prisma.assessmentAttempt.findFirst({
    where: { id: req.params.id, invite: { application: { tenantId: tenantOf(req).id } } },
    include: { events: { orderBy: { at: "asc" } }, chunks: { orderBy: [{ kind: "asc" }, { seq: "asc" }] } },
  });
  if (!attempt) throw notFound("attempt");
  res.json(attempt);
});

export const createInterviewRound = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const input = parse(interviewRoundSchema, req.body);
  const sequence = (await prisma.interviewRound.count({ where: { applicationId: app.id } })) + 1;
  const round = await prisma.interviewRound.create({
    data: {
      applicationId: app.id,
      sequence,
      title: input.title,
      description: input.description,
      preparation: input.preparation,
      durationMinutes: input.durationMinutes,
      bookByAt: input.bookByAt ? new Date(input.bookByAt) : null,
      roomName: `iv_${randomToken(12)}`,
      panelists: { create: input.panelists },
      slots: {
        create: input.slots.map((s) => ({
          startsAt: new Date(s.startsAt),
          endsAt: addMs(new Date(s.startsAt), minutes(input.durationMinutes)),
        })),
      },
    },
  });
  await advanceTo(app.id, "INTERVIEW", userOf(req).id);
  await publishMilestone({
    applicationId: app.id,
    type: "interview_invited",
    data: { roundId: round.id, title: round.title },
    email: { vars: { roundTitle: round.title } },
    path: `/${tenantOf(req).slug}/applications/${app.id}/interviews/${round.id}`,
  });
  res.status(201).json(round);
});

export const completeInterview = ah(async (req, res) => {
  const round = await tenantRound(req, req.params.id!);
  if (round.status === "COMPLETED") { res.json(round); return; }
  if (round.status !== "SCHEDULED") throw conflict("interview_not_scheduled");
  const updated = await prisma.interviewRound.update({ where: { id: round.id }, data: { status: "COMPLETED" } });
  if (req.query.notify !== "false") await publishMilestone({
    applicationId: round.applicationId,
    type: "interview_completed",
    data: { roundId: round.id, title: round.title },
    email: { vars: { roundTitle: round.title } },
  });
  res.json(updated);
});

export const cancelInterview = ah(async (req, res) => {
  const round = await tenantRound(req, req.params.id!);
  const updated = await prisma.interviewRound.update({ where: { id: round.id }, data: { status: "CANCELLED" } });
  await releaseRoundSlot(round.id);
  await internalEvent(round.applicationId, "interview_cancelled", { roundId: round.id }, userOf(req).id);
  res.json(updated);
});

export const createStaffJoinToken = ah(async (req, res) => {
  const round = await tenantRound(req, req.params.id!);
  if (round.status !== "SCHEDULED" || !round.scheduledStart || !round.scheduledEnd) {
    throw conflict("interview_not_scheduled");
  }
  const now = Date.now();
  const opens = round.scheduledStart.getTime() - minutes(env.INTERVIEW_JOIN_EARLY_MINUTES);
  const closes = round.scheduledEnd.getTime() + minutes(env.INTERVIEW_JOIN_LATE_MINUTES);
  if (now < opens) {
    throw new HttpError(425, "join_not_open_yet", `Join opens ${env.INTERVIEW_JOIN_EARLY_MINUTES} minutes before the interview starts.`);
  }
  if (now > closes) throw conflict("join_window_closed");
  const user = userOf(req);
  const tenant = tenantOf(req);
  const staff = await prisma.admin.findUnique({
    where: { userId_tenantId: { userId: user.id, tenantId: tenant.id } },
    select: { displayName: true, title: true, role: true },
  });
  const joinName = staff?.displayName || user.displayName || user.email;
  const alreadyPanelist = await prisma.interviewPanelist.findFirst({
    where: { roundId: round.id, staffUserId: user.id },
    select: { id: true },
  });
  if (!alreadyPanelist) {
    await prisma.interviewPanelist.create({
      data: {
        roundId: round.id,
        name: joinName,
        title: staff?.title || (staff?.role === "INTERVIEWER" ? "Interviewer" : "Recruiter"),
        staffUserId: user.id,
      },
    });
  }
  res.json(
    await interviewToken({
      roomName: round.roomName,
      identity: `staff:${user.id}`,
      name: joinName,
      ttlSeconds: (round.scheduledEnd.getTime() + minutes(env.INTERVIEW_JOIN_LATE_MINUTES) - Date.now()) / 1000,
      canModerate: true,
    }),
  );
});

export const upsertOffer = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const { terms, message, respondBy, send } = parse(offerCreateSchema, req.body);
  const round = await finalRoundOf(app.id);
  if (round?.hrDecision !== FINAL_ROUND_SELECTED) {
    throw conflict("final_round_not_selected");
  }
  const existing = await prisma.offer.findUnique({ where: { applicationId: app.id } });
  if (existing && !["DRAFT", "EXPIRED", "WITHDRAWN"].includes(existing.status)) throw conflict("offer_already_sent");
  const data = { terms: terms as Prisma.InputJsonValue, message, respondBy: new Date(respondBy) };
  let offer = existing
    ? await prisma.offer.update({ where: { id: existing.id }, data })
    : await prisma.offer.create({ data: { ...data, applicationId: app.id } });
  if (send) {
    const now = new Date();
    offer = await prisma.offer.update({
      where: { id: offer.id },
      data: { status: "SENT", approvalStatus: "APPROVED", approvedBy: userOf(req).email, approvedAt: now, sentAt: now },
    });
    await ensureOnboardingTasks(tenantOf(req).id, app.id);
    await advanceTo(app.id, "OFFER", userOf(req).id);
    await publishMilestone({
      applicationId: app.id,
      type: "offer_sent",
      data: { respondBy },
      email: { vars: { respondBy: formatInTimeZone(new Date(respondBy), tenantOf(req).timezone) } },
      path: `/${tenantOf(req).slug}/applications/${app.id}/offer`,
    });
  }
  res.json(offer);
});

export const uploadOfferLetter = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const offer = await prisma.offer.findUnique({ where: { applicationId: app.id } });
  if (!offer) throw notFound("offer");
  if (offer.status !== "DRAFT") throw conflict("offer_already_sent");
  const file = await storeUpload({
    file: req.file,
    tenantId: app.tenantId,
    ownerUserId: userOf(req).id,
    purpose: "OFFER_LETTER",
    accept: ["application/pdf"],
  });
  res.json(await prisma.offer.update({ where: { id: offer.id }, data: { letterFileId: file.id } }));
});

export const withdrawOffer = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const offer = await prisma.offer.findUnique({ where: { applicationId: app.id } });
  if (!offer || offer.status !== "SENT") throw conflict("offer_not_withdrawable");
  await prisma.offer.update({ where: { id: offer.id }, data: { status: "WITHDRAWN" } });
  await internalEvent(app.id, "offer_withdrawn", {}, userOf(req).id);
  res.json({ ok: true });
});

export const saveOnboardingTemplate = ah(async (req, res) => {
  const { items } = parse(onboardingTemplateSchema, req.body);
  const tenantId = tenantOf(req).id;
  await prisma.$transaction([
    prisma.onboardingTemplateItem.deleteMany({ where: { tenantId } }),
    prisma.onboardingTemplateItem.createMany({ data: items.map((it, i) => ({ ...it, tenantId, order: i })) }),
  ]);
  res.json({ items: await prisma.onboardingTemplateItem.findMany({ where: { tenantId }, orderBy: { order: "asc" } }) });
});

export const reviewOnboardingDocument = ah(async (req, res) => {
  const task = await prisma.onboardingTask.findFirst({
    where: { id: req.params.id, application: { tenantId: tenantOf(req).id } },
    include: { application: { select: { stage: true } } },
  });
  if (!task) throw notFound("task");
  if (task.status !== "SUBMITTED") throw conflict("task_not_submitted");
  const { status, note } = parse(onboardingReviewSchema, req.body);
  const updated = await prisma.onboardingTask.update({
    where: { id: task.id },
    data: { status, reviewerNote: note ?? null, reviewedAt: new Date() },
  });
  const docPage = task.application.stage === "OFFER" ? "offer" : "onboarding";
  await publishMilestone({
    applicationId: task.applicationId,
    type: status === "VERIFIED" ? "onboarding_document_verified" : "onboarding_document_rejected",
    data: { taskId: task.id, title: task.title },
    email: { vars: { taskTitle: task.title, note: note ?? "" } },
    path: `/${tenantOf(req).slug}/applications/${task.applicationId}/${docPage}`,
  });
  res.json(updated);
});

export const saveJoiningDetails = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  const input = parse(joiningDetailsSchema, req.body);
  const data = { ...input, startDate: new Date(input.startDate) };
  const details = await prisma.joiningDetails.upsert({
    where: { applicationId: app.id },
    create: { ...data, applicationId: app.id },
    update: data,
  });
  await publishMilestone({
    applicationId: app.id,
    type: "joining_details_shared",
    data: { startDate: input.startDate },
    email: { vars: { startDate: new Date(input.startDate).toDateString(), location: input.location } },
    path: `/${tenantOf(req).slug}/applications/${app.id}/onboarding`,
  });
  res.json(details);
});

export const markHired = ah(async (req, res) => {
  const app = await tenantApp(req, req.params.id!);
  if (app.stage !== "ONBOARDING") throw conflict("not_in_onboarding");
  res.json(await changeStage(app.id, "HIRED", userOf(req).id));
});
