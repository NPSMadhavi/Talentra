import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma, type Job, type JobQuestion, type Prisma, type QuestionType } from "@verity/db";
import { aiEnabled, env } from "../config/env.js";
import { callAiJson } from "./ai.service.js";
import { logger } from "../utils/logger.js";

export type UiQuestionType = "MCQ" | "YES_NO";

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
  return "SINGLE_CHOICE";
}

export function toUiQuestionType(prismaType: QuestionType | string, options: string[] = []): UiQuestionType {
  const upper = String(prismaType || "").toUpperCase();
  if (upper === "YES_NO") return "YES_NO";
  if (
    options.length === 2 &&
    options[0]?.trim().toLowerCase() === "yes" &&
    options[1]?.trim().toLowerCase() === "no"
  ) {
    return "YES_NO";
  }
  return "MCQ";
}

/** Type used when grading an answer: keeps NUMBER and TEXT so they are not graded as multiple choice. */
export function screeningAnswerType(prismaType: QuestionType | string, options: string[] = []): string {
  const upper = String(prismaType || "").toUpperCase();
  if (upper === "NUMBER") return "NUMBER";
  if (upper === "TEXT") return "TEXT";
  return toUiQuestionType(prismaType, options);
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

function buildDefaultMcqOptionsForPrompt(prompt: string, category: string): string[] {
  const text = `${category} ${prompt}`.toLowerCase();
  if (text.includes("year") || text.includes("experience")) {
    return [
      "5+ years of relevant experience",
      "3–5 years of relevant experience",
      "1–3 years of relevant experience",
      "Less than 1 year",
    ];
  }
  if (text.includes("education") || text.includes("degree") || text.includes("qualification")) {
    return [
      "Master's / Postgraduate degree in a relevant field",
      "Bachelor's degree in a relevant field",
      "Diploma / Equivalent technical certification",
      "Other / Self-taught without formal degree",
    ];
  }
  if (text.includes("eligib") || text.includes("location") || text.includes("availab") || text.includes("relocat") || text.includes("notice") || text.includes("work")) {
    return [
      "Available immediately / within 15 days (on-site / hybrid)",
      "Available within 30 days",
      "Available within 60 days",
      "Require remote-only or unable to relocate",
    ];
  }
  if (text.includes("skill") || text.includes("stack") || text.includes("tech") || text.includes("tool")) {
    return [
      "Hands-on professional experience with all the core skills",
      "Strong working knowledge of most of the required skills",
      "Basic familiarity from studies, training or personal projects",
      "No prior hands-on experience with these skills",
    ];
  }
  return [
    "Fully meets and exceeds the requirement",
    "Meets the core requirement with hands-on experience",
    "Partially meets the requirement",
    "Does not meet this requirement",
  ];
}

function roleKeywordsFor(job: { requirements?: { keywords: string[] }[] }): string {
  const k = (job.requirements || []).flatMap((r) => r.keywords).slice(0, 4);
  return k.join(", ");
}

function buildFallbackJdQuestions(
  job: Pick<Job, "title" | "department" | "location" | "experienceText" | "workplaceType" | "summary"> & { requirements?: { keywords: string[] }[] },
): GeneratedScreeningQuestion[] {
  const title = job.title || "this role";
  const dept = job.department || "the relevant domain";
  const exp = job.experienceText || "the required experience level";
  const workplace = job.workplaceType || "HYBRID";
  const location = job.location || "the specified work location";

  const q1Opts = [
    `Meets or exceeds ${exp}`,
    "2–4 years of relevant experience",
    "1–2 years of relevant experience",
    "Less than 1 year",
  ];
  const q2Opts = [
    "Hands-on professional experience with all the key skills and tools listed",
    "Strong working knowledge of most of the required skills",
    "Basic familiarity from studies, training or personal projects",
    "No prior hands-on experience with these skills",
  ];
  const q3Opts = [
    "Master's / Postgraduate degree in a relevant field",
    "Bachelor's degree in a relevant field",
    "Diploma / Equivalent certification",
    "Do not meet the formal qualification requirement",
  ];
  const q4Opts = [
    `Owned multiple end-to-end projects or assignments as a ${title}`,
    "Contributed to projects or assignments as part of a team",
    "Assisted on small tasks under supervision only",
    "No prior role-specific delivery experience",
  ];
  const q5Opts = [
    `Eligible to work in ${location} (${workplace}) and available within 30 days`,
    `Eligible to work in ${location} (${workplace}), 31–60 days notice`,
    "Require visa sponsorship or >60 days notice",
    "Unable to work in this location or work mode",
  ];

  return [
    {
      prompt: `How many years of relevant work experience do you have for ${title}?`,
      type: "MCQ",
      category: "Relevant Work Experience",
      points: 20,
      required: true,
      options: q1Opts,
      correctOptionIndex: 0,
      expectedAnswer: q1Opts[0] ?? "",
      rubric: {
        source: "jd_template",
        mcqOptions: q1Opts,
        mcqExpectedAnswer: q1Opts[0] ?? "",
        yesNoOptions: ["Yes", "No"],
        yesNoExpectedAnswer: "Yes",
      },
    },
    {
      prompt: roleKeywordsFor(job)
        ? `Which statement best describes your experience with ${roleKeywordsFor(job)}?`
        : `Which statement best describes your proficiency with the core skills listed for ${title}?`,
      type: "MCQ",
      category: "Required Skills",
      points: 25,
      required: true,
      options: q2Opts,
      correctOptionIndex: 0,
      expectedAnswer: q2Opts[0] ?? "",
      rubric: {
        source: "jd_template",
        mcqOptions: q2Opts,
        mcqExpectedAnswer: q2Opts[0] ?? "",
        yesNoOptions: ["Yes", "No"],
        yesNoExpectedAnswer: "Yes",
      },
    },
    {
      prompt: `Do you hold the educational qualifications required for ${title}?`,
      type: "YES_NO",
      category: "Educational Qualifications",
      points: 15,
      required: true,
      options: ["Yes", "No"],
      correctOptionIndex: 0,
      expectedAnswer: "Yes",
      rubric: {
        source: "jd_template",
        mcqOptions: q3Opts,
        mcqExpectedAnswer: q3Opts[1],
        yesNoOptions: ["Yes", "No"],
        yesNoExpectedAnswer: "Yes",
      },
    },
    {
      prompt: `What best describes your job-specific project delivery experience in ${dept}?`,
      type: "MCQ",
      category: "Job-Specific Experience",
      points: 25,
      required: true,
      options: q4Opts,
      correctOptionIndex: 0,
      expectedAnswer: q4Opts[0] ?? "",
      rubric: {
        source: "jd_template",
        mcqOptions: q4Opts,
        mcqExpectedAnswer: q4Opts[0] ?? "",
        yesNoOptions: ["Yes", "No"],
        yesNoExpectedAnswer: "Yes",
      },
    },
    {
      prompt: `Are you eligible to work in ${location} (${workplace}) and available to join within the hiring timeline?`,
      type: "YES_NO",
      category: "Eligibility & Availability",
      points: 15,
      required: true,
      options: ["Yes", "No"],
      correctOptionIndex: 0,
      expectedAnswer: "Yes",
      rubric: {
        source: "jd_template",
        mcqOptions: q5Opts,
        mcqExpectedAnswer: q5Opts[0],
        yesNoOptions: ["Yes", "No"],
        yesNoExpectedAnswer: "Yes",
      },
    },
  ];
}

export async function generateJdScreeningQuestions(
  job: Pick<Job, "title" | "department" | "location" | "experienceText" | "workplaceType" | "summary"> & {
    requirements?: { keywords: string[] }[];
  },
): Promise<GeneratedScreeningQuestion[]> {
  const roleKeywords = (job.requirements || []).flatMap((r) => r.keywords).slice(0, 25).join(", ");
  if (aiEnabled && env.AI_BASE_URL) {
    const prompt = `Generate exactly 5 short, clear, role-specific candidate screening questions tailored strictly to this Job Description.

Job Title: ${job.title}
Department: ${job.department || "General"}
Location: ${job.location || "Remote / Flexible"}
Work Mode: ${job.workplaceType || "HYBRID"}
Experience Target: ${job.experienceText || "Not specified"}
Role Keywords: ${roleKeywords || "Not specified"}
Job Description:
${(job.summary || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 3500)}

Strict Rules:
- Return EXACTLY 5 screening questions.
- Support ONLY two question types: "MCQ" (Multiple Choice) and "YES_NO" (Yes/No).
- NEVER generate coding challenges, aptitude questions, technical examination questions, lengthy theoretical questions, NUMBER questions, or SHORT_ANSWER/free-text questions.
- Cover these 5 screening focus areas (1 question per area, no duplicates or irrelevant questions):
  1. Relevant work experience
  2. Required skills and technologies from the JD
  3. Educational qualifications
  4. Job-specific experience
  5. Job eligibility and availability (location / work mode / notice period)
- Keep every question short, clear, and easy to understand.
- Use the language of this profession (its tools, methods, standards and qualifications). Never assume a software/IT role unless the job is one.
- "MCQ" questions MUST have 3 to 5 relevant, distinct answer options.
- "YES_NO" questions MUST have exact options ["Yes", "No"].
- IMPORTANT: For EVERY question (even if "type" is "YES_NO" or "MCQ"), ALWAYS generate BOTH:
  1. "mcqOptions": 4 specific, relevant Multiple Choice options tailored to that exact question, and "mcqExpectedAnswer" matching the preferred MCQ option.
  2. "yesNoOptions": ["Yes", "No"], and "yesNoExpectedAnswer": "Yes" or "No".
  This allows HR to switch any question between Multiple Choice and Yes / No without losing tailored options.
- Every question must have "required": true, a positive integer "points" (all 5 sum to 100), "correctOptionIndex" (0-based integer), and "expectedAnswer" matching the preferred option.

Respond ONLY with valid JSON matching:
{
  "questions": [
    {
      "prompt": "...",
      "type": "MCQ",
      "category": "Relevant Work Experience",
      "points": 20,
      "required": true,
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "mcqOptions": ["Option A", "Option B", "Option C", "Option D"],
      "mcqExpectedAnswer": "Option A",
      "yesNoOptions": ["Yes", "No"],
      "yesNoExpectedAnswer": "Yes",
      "correctOptionIndex": 0,
      "expectedAnswer": "Option A"
    }
  ]
}`;

    try {
      const parsed = await callAiJson<{ questions?: unknown[] }>({
        message: prompt,
        systemPrompt: "You are an expert HR & Talent Screening Specialist. Generate concise eligibility and experience screening questions only. Output ONLY valid JSON.",
        temperature: 0.2,
        timeoutMs: 18_000,
      });

      if (parsed && Array.isArray(parsed.questions) && parsed.questions.length >= 1) {
        const seenPrompts = new Set<string>();
        const cleaned: GeneratedScreeningQuestion[] = [];

        for (let idx = 0; idx < parsed.questions.length && cleaned.length < 5; idx++) {
          const raw: any = parsed.questions[idx];
          const promptText = String(raw?.prompt || "").replace(/\s+/g, " ").trim();
          const normKey = promptText.toLowerCase();
          if (!promptText || seenPrompts.has(normKey)) continue;
          seenPrompts.add(normKey);

          const rawType = String(raw?.type || "MCQ").toUpperCase();
          const type: UiQuestionType = rawType === "YES_NO" ? "YES_NO" : "MCQ";
          const category = String(raw?.category || "Role Fit").trim();

          const rawMcqPool: string[] = Array.isArray(raw?.mcqOptions)
            ? Array.from(new Set(raw.mcqOptions.map((o: unknown) => String(o).trim()).filter(Boolean)))
            : [];
          let rawOptions: string[] = Array.isArray(raw?.options)
            ? Array.from(new Set(raw.options.map((o: unknown) => String(o).trim()).filter(Boolean)))
            : [];

          const isYesNoPair = (arr: string[]) =>
            arr.length === 2 &&
            arr.some((x) => x.toLowerCase() === "yes") &&
            arr.some((x) => x.toLowerCase() === "no");

          let mcqOptions: string[] =
            rawMcqPool.length >= 3 && !isYesNoPair(rawMcqPool)
              ? rawMcqPool.slice(0, 5)
              : rawOptions.length >= 3 && !isYesNoPair(rawOptions)
                ? rawOptions.slice(0, 5)
                : buildDefaultMcqOptionsForPrompt(promptText, category);

          const mcqExpectedAnswer =
            String(raw?.mcqExpectedAnswer || "").trim() && mcqOptions.includes(String(raw?.mcqExpectedAnswer || "").trim())
              ? String(raw.mcqExpectedAnswer).trim()
              : mcqOptions[0];

          const yesNoExpectedAnswer =
            String(raw?.yesNoExpectedAnswer || raw?.expectedAnswer || "Yes").trim().toLowerCase() === "no"
              ? "No"
              : "Yes";

          const options = type === "YES_NO" ? ["Yes", "No"] : mcqOptions;

          const correctOptionIndex =
            typeof raw?.correctOptionIndex === "number" &&
            raw.correctOptionIndex >= 0 &&
            raw.correctOptionIndex < options.length
              ? raw.correctOptionIndex
              : 0;

          cleaned.push({
            prompt: promptText,
            type,
            category,
            points: typeof raw?.points === "number" && raw.points > 0 ? Math.round(raw.points) : 20,
            required: true,
            options,
            correctOptionIndex,
            expectedAnswer:
              type === "YES_NO"
                ? yesNoExpectedAnswer
                : String(options[correctOptionIndex] || raw?.expectedAnswer || mcqExpectedAnswer).trim(),
            placeholder: null,
            rubric: {
              source: "ai_jd_generator",
              model: env.AI_MODEL || "gateway",
              mcqOptions,
              mcqExpectedAnswer,
              yesNoOptions: ["Yes", "No"],
              yesNoExpectedAnswer,
            },
          });
        }

        const fallbacks = buildFallbackJdQuestions(job);
        for (const fb of fallbacks) {
          if (cleaned.length >= 5) break;
          if (!seenPrompts.has(fb.prompt.toLowerCase())) {
            seenPrompts.add(fb.prompt.toLowerCase());
            cleaned.push(fb);
          }
        }
        return normalizeQuestionPoints(cleaned.slice(0, 5));
      }
    } catch (err) {
      logger.warn({ err, title: job.title }, "AI screening question generation fell back to JD-aware template");
    }
  }

  return normalizeQuestionPoints(buildFallbackJdQuestions(job));
}

export function serializeJobQuestionForUi(q: JobQuestion) {
  const uiType = toUiQuestionType(q.type, q.options || []);
  const rubric = (q.rubric && typeof q.rubric === "object" && !Array.isArray(q.rubric)
    ? q.rubric
    : {}) as Record<string, unknown>;
  const rawMcq = Array.isArray(rubric.mcqOptions)
    ? rubric.mcqOptions.map((o) => String(o).trim()).filter(Boolean)
    : [];
  const currentOpts = Array.isArray(q.options) ? q.options : [];
  const mcqOptions =
    rawMcq.length >= 3
      ? rawMcq.slice(0, 5)
      : uiType === "MCQ" && currentOpts.length >= 3
        ? currentOpts.slice(0, 5)
        : buildDefaultMcqOptionsForPrompt(q.prompt, q.category || "");
  const mcqExpectedAnswer =
    typeof rubric.mcqExpectedAnswer === "string" && mcqOptions.includes(rubric.mcqExpectedAnswer)
      ? rubric.mcqExpectedAnswer
      : uiType === "MCQ" && q.expectedAnswer && mcqOptions.includes(q.expectedAnswer)
        ? q.expectedAnswer
        : mcqOptions[0];
  const yesNoExpectedAnswer =
    typeof rubric.yesNoExpectedAnswer === "string" &&
    (rubric.yesNoExpectedAnswer === "Yes" || rubric.yesNoExpectedAnswer === "No")
      ? rubric.yesNoExpectedAnswer
      : uiType === "YES_NO" && (q.expectedAnswer === "Yes" || q.expectedAnswer === "No")
        ? q.expectedAnswer
        : "Yes";

  return {
    id: q.id,
    jobId: q.jobId,
    prompt: q.prompt,
    type: uiType,
    options: currentOpts,
    mcqOptions,
    mcqExpectedAnswer,
    yesNoOptions: ["Yes", "No"],
    yesNoExpectedAnswer,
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
    include: { questions: { orderBy: { order: "asc" } }, requirements: true },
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
    include: { questions: { orderBy: { order: "asc" } }, requirements: true },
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
    const type = String(dbQ ? screeningAnswerType(dbQ.type, dbQ.options || []) : a.type || "MCQ").toUpperCase();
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
