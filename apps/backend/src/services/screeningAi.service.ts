import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma, type Job, type JobQuestion, type Prisma, type QuestionType } from "@verity/db";
import { aiEnabled, env } from "../config/env.js";
import { callAiJson } from "./ai.service.js";
import { logger } from "../utils/logger.js";

export type UiQuestionType = "NUMBER" | "MCQ" | "SHORT_ANSWER" | "YES_NO";

export interface GeneratedScreeningQuestion {
  prompt: string;
  type: UiQuestionType;
  category: string;
  points: number;
  required: boolean;
  options: string[];
  correctOptionIndex?: number | null;
  expectedAnswer: string;
  placeholder?: string | null;
  maxExpectedValue?: number | null;
  rubric?: Record<string, unknown> | null;
}

export interface PerQuestionEvaluation {
  questionId: string;
  prompt: string;
  category?: string;
  type: string;
  answer: string;
  awardedPoints: number;
  maxPoints: number;
  rationale: string;
  confidence: number;
  status: "PASS" | "PARTIAL" | "FLAG";
}

export interface ScreeningPolicyConfig {
  jobId: string;
  jobTitle?: string;
  resumeScoreThreshold: number;
  screeningScoreThreshold: number;
  screeningDeadlineDays: number;
  autoShortlistOnPass: boolean;
  strictProctoring: boolean;
  lastUpdated?: string;
}

function getPolicyFilePath(tenantSlug: string): string {
  const safe = tenantSlug.replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(env.STORAGE_DIR || "./storage", `screening_policies_${safe}.json`);
}

export async function readJobScreeningPolicy(
  tenantSlug: string,
  jobId: string,
  jobTitle?: string,
): Promise<ScreeningPolicyConfig> {
  const defaults: ScreeningPolicyConfig = {
    jobId,
    jobTitle,
    resumeScoreThreshold: 75,
    screeningScoreThreshold: 70,
    screeningDeadlineDays: 3,
    autoShortlistOnPass: true,
    strictProctoring: true,
  };
  try {
    const raw = await fs.readFile(getPolicyFilePath(tenantSlug), "utf-8");
    const parsed = JSON.parse(raw) as Record<string, ScreeningPolicyConfig>;
    return parsed?.[jobId] ? { ...defaults, ...parsed[jobId] } : defaults;
  } catch {
    return defaults;
  }
}

export async function writeJobScreeningPolicy(
  tenantSlug: string,
  jobId: string,
  policy: Partial<ScreeningPolicyConfig>,
): Promise<ScreeningPolicyConfig> {
  const filePath = getPolicyFilePath(tenantSlug);
  let all: Record<string, ScreeningPolicyConfig> = {};
  try {
    all = JSON.parse(await fs.readFile(filePath, "utf-8")) as Record<string, ScreeningPolicyConfig>;
  } catch {
    all = {};
  }
  const current = await readJobScreeningPolicy(tenantSlug, jobId, policy.jobTitle);
  const next: ScreeningPolicyConfig = {
    ...current,
    ...policy,
    jobId,
    lastUpdated: new Date().toISOString(),
  };
  all[jobId] = next;
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(all, null, 2), "utf-8");
  return next;
}

export function toPrismaQuestionType(uiType: string): QuestionType {
  const upper = String(uiType || "").toUpperCase();
  if (upper === "MCQ" || upper === "SELECT" || upper === "MULTI_SELECT" || upper === "SINGLE_CHOICE" || upper === "YES_NO") {
    return "SINGLE_CHOICE";
  }
  if (upper === "NUMBER") return "NUMBER";
  return "TEXT";
}

export function toUiQuestionType(prismaType: QuestionType | string, options: string[] = []): UiQuestionType {
  const upper = String(prismaType || "").toUpperCase();
  if (upper === "SINGLE_CHOICE" || upper === "SELECT" || upper === "MULTI_SELECT" || upper === "MCQ") {
    if (options.length === 2 && options[0]?.toLowerCase() === "yes" && options[1]?.toLowerCase() === "no") {
      return "YES_NO";
    }
    return "MCQ";
  }
  if (upper === "NUMBER") return "NUMBER";
  if (upper === "YES_NO") return "YES_NO";
  return "SHORT_ANSWER";
}

export function computeJdHash(job: Pick<Job, "title" | "department" | "location" | "experienceText" | "workplaceType" | "summary">): string {
  const payload = JSON.stringify({
    title: job.title || "",
    department: job.department || "",
    location: job.location || "",
    experienceText: job.experienceText || "",
    workplaceType: job.workplaceType || "",
    summary: job.summary || "",
  });
  return crypto.createHash("sha256").update(payload).digest("hex").slice(0, 16);
}

export function normalizeQuestionPoints<T extends { points: number }>(items: T[]): T[] {
  if (items.length === 0) return items;
  const rawSum = items.reduce((acc, q) => acc + (Number(q.points) > 0 ? Number(q.points) : 20), 0);
  if (rawSum === 100) return items.map((q) => ({ ...q, points: Number(q.points) > 0 ? Number(q.points) : 20 }));

  const scaled = items.map((q) => {
    const base = Number(q.points) > 0 ? Number(q.points) : 20;
    return { ...q, points: Math.max(5, Math.round((base / rawSum) * 100)) };
  });
  const diff = 100 - scaled.reduce((acc, q) => acc + q.points, 0);
  if (diff !== 0 && scaled[0]) {
    scaled[0].points = Math.max(5, scaled[0].points + diff);
  }
  return scaled;
}

function buildFallbackJdQuestions(job: Pick<Job, "title" | "department" | "location" | "experienceText" | "workplaceType" | "summary">): GeneratedScreeningQuestion[] {
  const title = job.title || "this role";
  const dept = job.department || "Engineering";
  const exp = job.experienceText || "relevant industry experience";
  const workplace = job.workplaceType || "HYBRID";
  const location = job.location || "specified location";
  const summarySnippet = (job.summary || "").replace(/\s+/g, " ").trim().slice(0, 220);

  return [
    {
      prompt: `Which architectural approach best reflects your hands-on experience building scalable systems for ${title}?`,
      type: "MCQ",
      category: "Architecture & Ownership",
      points: 25,
      required: true,
      options: [
        `Designed and owned end-to-end production architecture in ${dept} with measurable latency/throughput gains`,
        "Contributed to existing system modules and followed established architecture patterns",
        "Built small prototypes or internal tools without production scale requirements",
        "No prior hands-on system architecture experience",
      ],
      correctOptionIndex: 0,
      expectedAnswer: `Designed and owned end-to-end production architecture in ${dept} with measurable latency/throughput gains`,
    },
    {
      prompt: `Which statement best reflects your hands-on depth with the core stack and responsibilities required for ${title}?`,
      type: "MCQ",
      category: "Core Stack",
      points: 25,
      required: true,
      options: [
        `Production-grade hands-on mastery (${exp}) with full delivery ownership`,
        "Solid working knowledge in production projects with occasional guidance",
        "Academic or personal project exposure only",
        "No prior hands-on experience with this stack",
      ],
      correctOptionIndex: 0,
      expectedAnswer: `Production-grade hands-on mastery (${exp}) with full delivery ownership`,
    },
    {
      prompt: `When handling a high-priority production incident in ${dept}, what is your primary triage approach?`,
      type: "MCQ",
      category: "Scenario & Execution",
      points: 20,
      required: true,
      options: [
        "Telemetry/log-driven root cause analysis, immediate mitigation/rollback, stakeholder updates, and postmortem safeguards",
        "Restart services first and investigate logs later if the issue repeats",
        "Escalate immediately to another team before checking metrics or logs",
        "Wait for additional user reports to confirm the pattern",
      ],
      correctOptionIndex: 0,
      expectedAnswer: "Telemetry/log-driven root cause analysis, immediate mitigation/rollback, stakeholder updates, and postmortem safeguards",
    },
    {
      prompt: `How many years of directly relevant ${dept} / ${title} experience do you bring?`,
      type: "NUMBER",
      category: "Experience Alignment",
      points: 15,
      required: true,
      options: [],
      expectedAnswer: `Aligned with role target (${exp}).`,
      placeholder: "Enter years (e.g., 5)",
    },
    {
      prompt: `Are you available to work in a ${workplace} setup based in ${location} and join within the role's timeline?`,
      type: "YES_NO",
      category: "Availability & Work Mode",
      points: 15,
      required: true,
      options: ["Yes", "No"],
      correctOptionIndex: 0,
      expectedAnswer: "Yes",
    },
  ];
}

export async function generateJdScreeningQuestions(
  job: Pick<Job, "title" | "department" | "location" | "experienceText" | "workplaceType" | "summary">,
): Promise<GeneratedScreeningQuestion[]> {
  if (aiEnabled && env.AI_BASE_URL) {
    const prompt = `Generate exactly 5 high-signal, role-specific candidate screening questions tailored strictly to this Job Description.
Do NOT include generic Current/Expected CTC or compensation questions unless the JD explicitly asks for commercial/budget quota ownership.

Job Title: ${job.title}
Department: ${job.department || "General"}
Location: ${job.location || "Remote / Flexible"}
Work Mode: ${job.workplaceType || "HYBRID"}
Experience Target: ${job.experienceText || "Not specified"}
Job Description:
${(job.summary || "").slice(0, 3500)}

Requirements:
- Return exactly 5 objective questions.
- NEVER generate "SHORT_ANSWER" or open-ended free-text questions.
- Only use "MCQ", "YES_NO", and "NUMBER" formats (for example: 3 "MCQ" technical/scenario questions, 1 "NUMBER" experience question, and 1 "YES_NO" availability/work-mode question).
- Each question must have:
  - "prompt": clear, specific question referencing the role's actual domain/stack/responsibilities
  - "type": one of "MCQ", "YES_NO", "NUMBER"
  - "category": concise JD-derived tag (e.g., "System Design", "Core Stack", "Domain Execution", "Troubleshooting", "Availability")
  - "points": positive integer (all 5 points MUST sum to 100)
  - "required": true
  - "options": array of 4 clear, distinct options for "MCQ", ["Yes", "No"] for "YES_NO", or [] for "NUMBER"
  - "correctOptionIndex": 0-based integer for "MCQ" or "YES_NO", null for "NUMBER"
  - "expectedAnswer": exact expected option text for "MCQ"/"YES_NO" or numeric target for "NUMBER"
  - "placeholder": helpful input hint for "NUMBER" questions (or null)

Respond ONLY with valid JSON matching:
{
  "questions": [
    {
      "prompt": "...",
      "type": "MCQ",
      "category": "...",
      "points": 25,
      "required": true,
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctOptionIndex": 0,
      "expectedAnswer": "Option A",
      "placeholder": null
    }
  ]
}`;

    try {
      const parsed = await callAiJson<{ questions?: unknown[] }>({
        message: prompt,
        systemPrompt: "You are an expert Technical & Domain Recruiter. Output ONLY valid JSON.",
        temperature: 0.2,
        timeoutMs: 18_000,
      });

      if (parsed && Array.isArray(parsed.questions) && parsed.questions.length >= 3) {
        const cleaned: GeneratedScreeningQuestion[] = parsed.questions.slice(0, 5).map((raw: any, idx: number) => {
          const rawType = String(raw?.type || "MCQ").toUpperCase();
          const type: UiQuestionType =
            rawType === "NUMBER"
              ? "NUMBER"
              : rawType === "YES_NO"
                ? "YES_NO"
                : "MCQ";

          let options: string[] = Array.isArray(raw?.options) ? raw.options.map(String).filter(Boolean) : [];
          if (type === "YES_NO") options = ["Yes", "No"];
          if (type === "MCQ" && options.length < 2) {
            options = [
              "Strong production ownership",
              "Working experience with guidance",
              "Basic familiarity only",
              "No prior experience",
            ];
          }
          if (type === "NUMBER") options = [];

          const correctOptionIndex =
            type === "MCQ" || type === "YES_NO"
              ? typeof raw?.correctOptionIndex === "number" &&
                raw.correctOptionIndex >= 0 &&
                raw.correctOptionIndex < options.length
                ? raw.correctOptionIndex
                : 0
              : null;

          return {
            prompt: String(raw?.prompt || `Role-specific question ${idx + 1} for ${job.title}`).trim(),
            type,
            category: String(raw?.category || "Role Fit").trim(),
            points: typeof raw?.points === "number" && raw.points > 0 ? Math.round(raw.points) : 20,
            required: raw?.required !== false,
            options,
            correctOptionIndex,
            expectedAnswer: String(raw?.expectedAnswer || "Clear, accurate, role-relevant response backed by experience.").trim(),
            placeholder: raw?.placeholder ? String(raw.placeholder) : null,
            rubric: { source: "ai_jd_generator", model: env.AI_MODEL || "gateway" },
          };
        });

        while (cleaned.length < 5) {
          const fb = buildFallbackJdQuestions(job)[cleaned.length];
          if (fb) cleaned.push(fb);
          else break;
        }
        return normalizeQuestionPoints(cleaned);
      }
    } catch (err) {
      logger.warn({ err, title: job.title }, "AI screening question generation fell back to JD-aware template");
    }
  }

  return normalizeQuestionPoints(buildFallbackJdQuestions(job));
}

export function serializeJobQuestionForUi(q: JobQuestion) {
  return {
    id: q.id,
    jobId: q.jobId,
    prompt: q.prompt,
    type: toUiQuestionType(q.type, q.options || []),
    options: q.options || [],
    correctOptionIndex: q.correctOptionIndex ?? undefined,
    placeholder: q.placeholder ?? q.helpText ?? undefined,
    maxExpectedValue: q.maxExpectedValue ?? undefined,
    expectedAnswer: q.expectedAnswer ?? undefined,
    points: q.points ?? 20,
    category: q.category ?? "General",
    required: q.required,
    order: q.order,
    isAiGenerated: q.isAiGenerated,
    isManuallyEdited: q.isManuallyEdited,
    jdSnapshotHash: q.jdSnapshotHash ?? undefined,
  };
}

/**
 * Ensures a job has 5 JD-driven screening questions in PostgreSQL.
 * - If none exist yet, generates 5 AI questions.
 * - If forceAll is true, replaces all questions with 5 fresh AI questions.
 * - If JD hash changed, refreshes only questions where isManuallyEdited === false,
 *   preserving human-edited questions.
 */
export async function ensureJobScreeningQuestions(
  jobId: string,
  opts: { forceAll?: boolean; preserveManual?: boolean } = {},
): Promise<JobQuestion[]> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { questions: { orderBy: { order: "asc" } } },
  });
  if (!job) return [];

  const currentHash = computeJdHash(job);
  const existing = job.questions;

  const needsInitial = existing.length === 0;
  const hasStaleAiQuestions =
    !needsInitial &&
    existing.some((q) => !q.isManuallyEdited && q.jdSnapshotHash !== currentHash);

  if (!needsInitial && !opts.forceAll && !hasStaleAiQuestions) {
    return existing;
  }

  const generated = await generateJdScreeningQuestions(job);

  // Check if any candidate already submitted answers; if so, update in-place where possible or keep existing IDs
  const answerCount = await prisma.applicationAnswer.count({
    where: { question: { jobId } },
  });

  if (opts.forceAll && !opts.preserveManual && answerCount === 0) {
    return prisma.$transaction(async (tx) => {
      await tx.jobQuestion.deleteMany({ where: { jobId } });
      await tx.jobQuestion.createMany({
        data: generated.map((g, idx) => ({
          jobId,
          prompt: g.prompt,
          helpText: g.placeholder ?? null,
          type: toPrismaQuestionType(g.type),
          options: g.options,
          required: g.required,
          order: idx,
          category: g.category,
          points: g.points,
          expectedAnswer: g.expectedAnswer,
          correctOptionIndex: g.correctOptionIndex ?? null,
          placeholder: g.placeholder ?? null,
          maxExpectedValue: g.maxExpectedValue ?? null,
          isAiGenerated: true,
          isManuallyEdited: false,
          jdSnapshotHash: currentHash,
          rubric: (g.rubric ?? { source: "ai_jd_generator" }) as Prisma.InputJsonValue,
        })),
      });
      return tx.jobQuestion.findMany({ where: { jobId }, orderBy: { order: "asc" } });
    });
  }

  if (needsInitial) {
    return prisma.$transaction(async (tx) => {
      await tx.jobQuestion.createMany({
        data: generated.map((g, idx) => ({
          jobId,
          prompt: g.prompt,
          helpText: g.placeholder ?? null,
          type: toPrismaQuestionType(g.type),
          options: g.options,
          required: g.required,
          order: idx,
          category: g.category,
          points: g.points,
          expectedAnswer: g.expectedAnswer,
          correctOptionIndex: g.correctOptionIndex ?? null,
          placeholder: g.placeholder ?? null,
          maxExpectedValue: g.maxExpectedValue ?? null,
          isAiGenerated: true,
          isManuallyEdited: false,
          jdSnapshotHash: currentHash,
          rubric: (g.rubric ?? { source: "ai_jd_generator" }) as Prisma.InputJsonValue,
        })),
      });
      return tx.jobQuestion.findMany({ where: { jobId }, orderBy: { order: "asc" } });
    });
  }

  // Selective refresh: update only non-manually-edited questions in-place (preserving IDs & manual overrides)
  const manualOnes = existing.filter((q) => q.isManuallyEdited);
  const autoOnes = existing.filter((q) => !q.isManuallyEdited);

  await prisma.$transaction(async (tx) => {
    let genIdx = 0;
    for (const q of autoOnes) {
      const replacement = generated[genIdx % generated.length];
      genIdx += 1;
      if (!replacement) continue;
      await tx.jobQuestion.update({
        where: { id: q.id },
        data: {
          prompt: replacement.prompt,
          helpText: replacement.placeholder ?? null,
          type: toPrismaQuestionType(replacement.type),
          options: replacement.options,
          required: replacement.required,
          category: replacement.category,
          points: replacement.points,
          expectedAnswer: replacement.expectedAnswer,
          correctOptionIndex: replacement.correctOptionIndex ?? null,
          placeholder: replacement.placeholder ?? null,
          isAiGenerated: true,
          isManuallyEdited: false,
          jdSnapshotHash: currentHash,
        },
      });
    }

    // If there were fewer than 5 total questions and no manual freeze, top up to 5
    const totalNow = manualOnes.length + autoOnes.length;
    if (totalNow < 5 && answerCount === 0) {
      for (let i = totalNow; i < 5; i++) {
        const g = generated[i];
        if (!g) break;
        await tx.jobQuestion.create({
          data: {
            jobId,
            prompt: g.prompt,
            helpText: g.placeholder ?? null,
            type: toPrismaQuestionType(g.type),
            options: g.options,
            required: g.required,
            order: i,
            category: g.category,
            points: g.points,
            expectedAnswer: g.expectedAnswer,
            correctOptionIndex: g.correctOptionIndex ?? null,
            placeholder: g.placeholder ?? null,
            isAiGenerated: true,
            isManuallyEdited: false,
            jdSnapshotHash: currentHash,
          },
        });
      }
    }
  });

  return prisma.jobQuestion.findMany({ where: { jobId }, orderBy: { order: "asc" } });
}

export async function revertQuestionToAi(jobId: string, questionId: string): Promise<JobQuestion[]> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { questions: { orderBy: { order: "asc" } } },
  });
  if (!job) return [];

  const target = job.questions.find((q) => q.id === questionId);
  if (!target) return job.questions;

  const generated = await generateJdScreeningQuestions(job);
  const otherPrompts = new Set(job.questions.filter((q) => q.id !== questionId).map((q) => q.prompt.toLowerCase()));
  const replacement =
    generated.find((g) => !otherPrompts.has(g.prompt.toLowerCase())) ||
    generated[target.order % generated.length] ||
    generated[0];

  if (replacement) {
    const currentHash = computeJdHash(job);
    await prisma.jobQuestion.update({
      where: { id: target.id },
      data: {
        prompt: replacement.prompt,
        helpText: replacement.placeholder ?? null,
        type: toPrismaQuestionType(replacement.type),
        options: replacement.options,
        required: replacement.required,
        category: replacement.category,
        points: replacement.points,
        expectedAnswer: replacement.expectedAnswer,
        correctOptionIndex: replacement.correctOptionIndex ?? null,
        placeholder: replacement.placeholder ?? null,
        isAiGenerated: true,
        isManuallyEdited: false,
        jdSnapshotHash: currentHash,
      },
    });
  }

  return prisma.jobQuestion.findMany({ where: { jobId }, orderBy: { order: "asc" } });
}

export async function evaluateScreeningAnswersWithAi(params: {
  job: Pick<Job, "title" | "department" | "summary" | "experienceText" | "location" | "workplaceType">;
  questions: JobQuestion[];
  answers: Array<{
    questionId?: string;
    prompt: string;
    type?: string;
    category?: string;
    points?: number;
    options?: string[];
    correctOptionIndex?: number;
    expectedAnswer?: string;
    maxExpectedValue?: number;
    answer: string | number | boolean;
  }>;
  resumeSkills?: string[];
  resumeExperience?: string | null;
  screeningThreshold: number;
}): Promise<{
  decision: "SHORTLISTED" | "ON_HOLD";
  score: number;
  reason: string;
  flaggedItems: string[];
  evaluatedModel: string;
  perQuestionEvaluations: PerQuestionEvaluation[];
}> {
  const { job, questions, answers, resumeSkills = [], resumeExperience, screeningThreshold } = params;
  const questionById = new Map(questions.map((q) => [q.id, q]));

  const perQuestion: PerQuestionEvaluation[] = [];
  const hardFlags: string[] = [];
  const openEndedForAi: Array<{
    idx: number;
    questionId: string;
    prompt: string;
    category: string;
    maxPoints: number;
    expectedAnswer: string;
    answer: string;
  }> = [];

  for (let i = 0; i < answers.length; i++) {
    const a = answers[i];
    if (!a) continue;
    const dbQ = a.questionId ? questionById.get(a.questionId) : undefined;
    const prompt = a.prompt || dbQ?.prompt || `Question ${i + 1}`;
    const category = a.category || dbQ?.category || "General";
    const maxPoints = Number(a.points ?? dbQ?.points) > 0 ? Number(a.points ?? dbQ?.points) : 20;
    const type = String(a.type || (dbQ ? toUiQuestionType(dbQ.type, dbQ.options || []) : "SHORT_ANSWER")).toUpperCase();
    const expectedAnswer = a.expectedAnswer || dbQ?.expectedAnswer || "Relevant, accurate, role-aligned response.";
    const options = a.options && a.options.length > 0 ? a.options : dbQ?.options || [];
    const correctIdx = typeof a.correctOptionIndex === "number" ? a.correctOptionIndex : dbQ?.correctOptionIndex ?? undefined;
    const maxExpectedValue = typeof a.maxExpectedValue === "number" ? a.maxExpectedValue : dbQ?.maxExpectedValue ?? undefined;
    const ansStr = String(a.answer ?? "").trim();
    const qId = a.questionId || dbQ?.id || `q-${i + 1}`;

    if (!ansStr || ansStr === "—") {
      hardFlags.push(`Missing answer for "${prompt}"`);
      perQuestion.push({
        questionId: qId,
        prompt,
        category,
        type,
        answer: ansStr,
        awardedPoints: 0,
        maxPoints,
        rationale: "No answer provided.",
        confidence: 1,
        status: "FLAG",
      });
      continue;
    }

    if (type === "MCQ" || type === "SELECT" || type === "YES_NO") {
      const effectiveOpts = type === "YES_NO" && options.length === 0 ? ["Yes", "No"] : options;
      const idx = effectiveOpts.findIndex((o) => o.toLowerCase() === ansStr.toLowerCase());
      const matched = typeof correctIdx === "number" ? idx === correctIdx : idx === 0;
      const isNegativeLocation = prompt.toLowerCase().includes("comfortable") && ansStr.toLowerCase().startsWith("no");
      if (isNegativeLocation) {
        hardFlags.push("Candidate is not comfortable with job location/schedule requirements.");
      }
      perQuestion.push({
        questionId: qId,
        prompt,
        category,
        type,
        answer: ansStr,
        awardedPoints: matched ? maxPoints : isNegativeLocation ? 0 : Math.round(maxPoints * 0.35),
        maxPoints,
        rationale: matched
          ? "Selected optimal role-aligned response."
          : isNegativeLocation
            ? "Location/work-mode requirement not met."
            : "Selected non-optimal option against role preference.",
        confidence: 0.98,
        status: matched ? "PASS" : isNegativeLocation ? "FLAG" : "PARTIAL",
      });
      continue;
    }

    if (type === "NUMBER") {
      const numMatch = ansStr.match(/-?\d+(?:\.\d+)?/);
      if (!numMatch) {
        hardFlags.push(`Invalid numeric format for "${prompt}": "${ansStr}"`);
        perQuestion.push({
          questionId: qId,
          prompt,
          category,
          type,
          answer: ansStr,
          awardedPoints: 0,
          maxPoints,
          rationale: "Invalid numeric input.",
          confidence: 1,
          status: "FLAG",
        });
        continue;
      }
      const val = parseFloat(numMatch[0]);
      if (val < 0) {
        hardFlags.push(`Invalid negative value (${val}) entered for "${prompt}".`);
        perQuestion.push({
          questionId: qId,
          prompt,
          category,
          type,
          answer: ansStr,
          awardedPoints: 0,
          maxPoints,
          rationale: "Negative numeric value is invalid.",
          confidence: 1,
          status: "FLAG",
        });
        continue;
      }
      if (typeof maxExpectedValue === "number" && maxExpectedValue > 0 && val > maxExpectedValue) {
        hardFlags.push(`Value (${val}) exceeds maximum allowed (${maxExpectedValue}) for "${prompt}".`);
        perQuestion.push({
          questionId: qId,
          prompt,
          category,
          type,
          answer: ansStr,
          awardedPoints: 0,
          maxPoints,
          rationale: `Exceeds configured maximum (${maxExpectedValue}).`,
          confidence: 0.95,
          status: "FLAG",
        });
        continue;
      }
      perQuestion.push({
        questionId: qId,
        prompt,
        category,
        type,
        answer: ansStr,
        awardedPoints: maxPoints,
        maxPoints,
        rationale: "Numeric response within valid criteria.",
        confidence: 0.92,
        status: "PASS",
      });
      continue;
    }

    // Open-ended / Scenario answer -> queue for semantic AI rubric evaluation
    const placeholderIdx = perQuestion.length;
    perQuestion.push({
      questionId: qId,
      prompt,
      category,
      type,
      answer: ansStr,
      awardedPoints: ansStr.length >= 25 ? Math.round(maxPoints * 0.75) : Math.round(maxPoints * 0.3),
      maxPoints,
      rationale: ansStr.length >= 25 ? "Substantive written response provided." : "Very brief response; pending deeper rubric check.",
      confidence: 0.65,
      status: ansStr.length >= 25 ? "PASS" : "PARTIAL",
    });
    openEndedForAi.push({
      idx: placeholderIdx,
      questionId: qId,
      prompt,
      category,
      maxPoints,
      expectedAnswer,
      answer: ansStr,
    });
  }

  let evaluatedModel = "deterministic-rubric-validator";

  if (aiEnabled && env.AI_BASE_URL && openEndedForAi.length > 0) {
    try {
      const qaBlock = openEndedForAi
        .map(
          (item, n) =>
            `[${n + 1}] questionId: "${item.questionId}" | category: "${item.category}" | maxPoints: ${item.maxPoints}\nQuestion: ${item.prompt}\nExpected Rubric: ${item.expectedAnswer}\nCandidate Answer: ${item.answer}`,
        )
        .join("\n\n");

      const aiPrompt = `You are an autonomous HR & Technical Screening Evaluator.
Score each open-ended candidate answer strictly against the Job Description and the Question Rubric.

Job Title: ${job.title}
Department: ${job.department || "General"}
Job Description: ${(job.summary || "").slice(0, 1500)}
Candidate Resume Skills: ${resumeSkills.length > 0 ? resumeSkills.join(", ") : "N/A"}
Candidate Experience: ${resumeExperience || "N/A"}

Open-Ended Questions to Evaluate:
${qaBlock}

Return ONLY valid JSON:
{
  "evaluations": [
    {
      "questionId": "...",
      "awardedPoints": 0,
      "rationale": "1 sentence explaining accuracy, depth, and rubric match",
      "confidence": 0.9,
      "status": "PASS" | "PARTIAL" | "FLAG"
    }
  ],
  "overallSummary": "1-2 sentence summary of candidate screening fit"
}`;

      const parsed = await callAiJson<{
        evaluations?: Array<{
          questionId?: string;
          awardedPoints?: number;
          rationale?: string;
          confidence?: number;
          status?: "PASS" | "PARTIAL" | "FLAG";
        }>;
        overallSummary?: string;
      }>({
        message: aiPrompt,
        systemPrompt: "You are a strict AI Screening Evaluator. Output ONLY valid JSON.",
        temperature: 0,
        timeoutMs: 12_000,
      });

      if (parsed && Array.isArray(parsed.evaluations)) {
        evaluatedModel = env.AI_MODEL || "gateway-ai";
        for (const item of openEndedForAi) {
          const match = parsed.evaluations.find((e) => e.questionId === item.questionId);
          const currentEval = perQuestion[item.idx];
          if (!match || !currentEval) continue;
          const awarded =
            typeof match.awardedPoints === "number"
              ? Math.max(0, Math.min(item.maxPoints, Math.round(match.awardedPoints)))
              : currentEval.awardedPoints;
          const status: "PASS" | "PARTIAL" | "FLAG" =
            match.status === "PASS" || match.status === "PARTIAL" || match.status === "FLAG"
              ? match.status
              : awarded >= item.maxPoints * 0.7
                ? "PASS"
                : awarded >= item.maxPoints * 0.4
                  ? "PARTIAL"
                  : "FLAG";
          const nextEval: PerQuestionEvaluation = {
            ...currentEval,
            awardedPoints: awarded,
            rationale: String(match.rationale || currentEval.rationale).trim(),
            confidence: typeof match.confidence === "number" ? Math.max(0, Math.min(1, match.confidence)) : 0.85,
            status,
          };
          perQuestion[item.idx] = nextEval;
          if (status === "FLAG") {
            hardFlags.push(`${item.category}: ${nextEval.rationale}`);
          }
        }
      }
    } catch (err) {
      logger.warn({ err, jobTitle: job.title }, "AI open-ended screening evaluation fell back to rubric heuristics");
    }
  }

  const totalMax = perQuestion.reduce((s, q) => s + q.maxPoints, 0);
  const totalEarned = perQuestion.reduce((s, q) => s + q.awardedPoints, 0);
  const score = totalMax > 0 ? Math.round((totalEarned / totalMax) * 100) : 100;
  const belowThreshold = score < screeningThreshold;

  const flaggedItems = Array.from(
    new Set([
      ...hardFlags,
      ...(belowThreshold ? [`Screening score (${score}/100) did not meet the required threshold (${screeningThreshold}/100).`] : []),
    ]),
  );

  const decision: "SHORTLISTED" | "ON_HOLD" = hardFlags.length > 0 || belowThreshold ? "ON_HOLD" : "SHORTLISTED";
  const reason =
    decision === "SHORTLISTED"
      ? `Candidate passed automated AI screening (${score}/100 vs ${screeningThreshold}/100 cutoff) for ${job.title}.`
      : `Placed on hold automatically (${score}/100): ${flaggedItems.join(" ")}`;

  return {
    decision,
    score,
    reason,
    flaggedItems,
    evaluatedModel,
    perQuestionEvaluations: perQuestion,
  };
}
