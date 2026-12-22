import { prisma, type Job } from "@verity/db";
import { aiEnabled, env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { callAiJson } from "./ai.service.js";

export interface McqBankItem {
  id: string;
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  category: string;
  points: number;
  selected: boolean;
}

export interface JobMcqBankConfig {
  jobId: string;
  jobTitle: string;
  curatedTargetCount: number;
  candidateDrawCount: number;
  durationMinutes?: number;
  confirmed: boolean;
  generatedAt: string;
  model: string;
  questions: McqBankItem[];
}

const BANK_META_PREFIX = "__mcq_meta__:";

async function persistBankToDb(jobId: string, config: JobMcqBankConfig): Promise<void> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    select: { id: true, tenantId: true, title: true, assessmentTemplateId: true },
  });
  if (!job) return;

  const metaTopic = `${BANK_META_PREFIX}${JSON.stringify({
    curatedTargetCount: config.curatedTargetCount,
    candidateDrawCount: config.candidateDrawCount,
    durationMinutes: config.durationMinutes ?? 60,
    confirmed: config.confirmed,
    generatedAt: config.generatedAt,
    model: config.model,
  })}`;

  const questionRows = config.questions.map((q, idx) => ({
    order: idx + 1,
    type: "SINGLE_CHOICE" as const,
    prompt: q.prompt,
    options: q.options,
    correct: [q.correctOptionIndex >= 0 ? q.correctOptionIndex : 0],
    points: q.selected ? (q.points > 0 ? q.points : 10) : 0,
  }));

  if (job.assessmentTemplateId) {
    await prisma.$transaction([
      prisma.assessmentTemplate.update({
        where: { id: job.assessmentTemplateId },
        data: {
          title: `${job.title} — Round 1 MCQ Bank`,
          durationMinutes: config.durationMinutes ?? 60,
          topics: [job.title, metaTopic],
        },
      }),
      prisma.assessmentQuestion.deleteMany({ where: { templateId: job.assessmentTemplateId } }),
      prisma.assessmentQuestion.createMany({
        data: questionRows.map((row) => ({ ...row, templateId: job.assessmentTemplateId! })),
      }),
    ]);
  } else {
    const created = await prisma.assessmentTemplate.create({
      data: {
        tenantId: job.tenantId,
        title: `${job.title} — Round 1 MCQ Bank`,
        description: `JD-driven 100->70 MCQ bank for ${job.title}`,
        durationMinutes: config.durationMinutes ?? 60,
        proctored: true,
        topics: [job.title, metaTopic],
        questions: { create: questionRows },
      },
    });
    await prisma.job.update({
      where: { id: job.id },
      data: { assessmentTemplateId: created.id },
    });
  }
}

async function loadBankFromDb(jobId: string): Promise<JobMcqBankConfig | null> {
  try {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      select: {
        id: true,
        title: true,
        assessmentTemplate: {
          include: { questions: { orderBy: { order: "asc" } } },
        },
      },
    });
    const tpl = job?.assessmentTemplate;
    if (!job || !tpl || tpl.questions.length === 0) return null;

    let meta: Record<string, any> = {};
    const metaStr = tpl.topics.find((t) => t.startsWith(BANK_META_PREFIX));
    if (metaStr) {
      try {
        meta = JSON.parse(metaStr.slice(BANK_META_PREFIX.length));
      } catch {}
    }

    return {
      jobId: job.id,
      jobTitle: job.title,
      curatedTargetCount: typeof meta.curatedTargetCount === "number" ? meta.curatedTargetCount : 70,
      candidateDrawCount: typeof meta.candidateDrawCount === "number" ? meta.candidateDrawCount : 30,
      durationMinutes: typeof meta.durationMinutes === "number" ? meta.durationMinutes : tpl.durationMinutes || 60,
      confirmed: meta.confirmed !== undefined ? Boolean(meta.confirmed) : true,
      generatedAt: typeof meta.generatedAt === "string" ? meta.generatedAt : tpl.createdAt.toISOString(),
      model: typeof meta.model === "string" ? meta.model : "postgres-bank",
      questions: tpl.questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        correctOptionIndex: q.correct[0] ?? 0,
        category: job.title,
        points: q.points > 0 ? q.points : 10,
        selected: q.points > 0,
      })),
    };
  } catch {
    return null;
  }
}

// Topic areas that apply to any profession; the role, its keywords and its description decide the content.
const BATCH_PILLARS = [
  "Core Concepts & Fundamentals of the Role",
  "Key Skills, Tools & Methods from the Keywords",
  "Problem Solving & Troubleshooting",
  "Safety, Quality, Standards & Compliance",
  "Practical Job Scenarios & Decision Making",
];

type BankJob = Pick<Job, "id" | "title" | "department" | "summary" | "experienceText"> & { keywords?: string[] };

const plainText = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

async function fetchCompactMcqBatch(
  job: BankJob,
  pillar: string,
  count: number,
  batchIndex: number,
  avoidSnippets: string[] = [],
): Promise<McqBankItem[]> {
  if (!aiEnabled || !env.AI_BASE_URL) return [];

  const avoidText = avoidSnippets.length > 0 ? `\nAvoid topics: ${avoidSnippets.slice(0, 10).join("; ")}` : "";
  const keywords = (job.keywords || []).slice(0, 25).join(", ");
  const prompt = `Generate ${count} distinct, practical MCQs for the role "${job.title}"${job.department ? ` (${job.department})` : ""}, focused on: ${pillar}.
Every question must test knowledge a working ${job.title} needs, in that profession's own subject matter.${keywords ? `\nRole keywords (cover these): ${keywords}` : ""}${job.experienceText ? `\nExperience level: ${job.experienceText}` : ""}
JD: ${plainText(job.summary || "").slice(0, 1400)}${avoidText}
Do not ask about software, programming or IT unless the role or keywords are about them.
Output ONLY compact JSON:
{"items":[{"q":"question","o":["A","B","C","D"],"a":0,"c":"${pillar.split(" ")[0]}"}]}`;

  try {
    const res = await callAiJson<{ items?: any[]; questions?: any[] }>({
      message: prompt,
      systemPrompt: "You write accurate assessment questions for the given profession. Output ONLY valid compact JSON with keys items:[{q,o,a,c}]. No markdown.",
      temperature: 0.35,
      timeoutMs: 90_000,
    });
    const list = Array.isArray(res?.items) ? res.items : Array.isArray(res?.questions) ? res.questions : [];
    const out: McqBankItem[] = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const qText = String(r?.q || r?.prompt || "").trim();
      const rawOpts = Array.isArray(r?.o) ? r.o : Array.isArray(r?.options) ? r.options : [];
      const opts = rawOpts.map(String).filter(Boolean).slice(0, 4);
      if (!qText || opts.length < 2) continue;
      while (opts.length < 4) opts.push(`Option ${opts.length + 1}`);
      const ansIdx = typeof r?.a === "number" ? r.a : typeof r?.correctOptionIndex === "number" ? r.correctOptionIndex : 0;
      out.push({
        id: `mcq-${job.id.slice(-5)}-b${batchIndex}-${i}-${Date.now()}`,
        prompt: qText,
        options: opts,
        correctOptionIndex: ansIdx >= 0 && ansIdx < opts.length ? ansIdx : 0,
        category: String(r?.c || r?.category || pillar.split("&")[0] || "Technical").trim(),
        points: 10,
        selected: false,
      });
    }
    return out;
  } catch (err) {
    logger.warn({ err, batchIndex, pillar }, "Parallel MCQ batch failed");
    return [];
  }
}

export async function getJobMcqBank(_tenantSlug: string, jobId: string): Promise<JobMcqBankConfig | null> {
  return loadBankFromDb(jobId);
}

const inFlightBankGeneration = new Map<string, Promise<JobMcqBankConfig>>();

/**
 * Generates 100 role-specific MCQs rapidly via 5 parallel AI batches of 20 questions each,
 * deduplicates, and runs a parallel top-up if any batch came up short.
 * Leaves `confirmed: false` with top 70 pre-checked for the 2-step bottom selection flow.
 */
export async function generateMcqBank100(
  tenantSlug: string,
  jobId: string,
  curatedTargetCount = 70,
  candidateDrawCount = 30,
): Promise<JobMcqBankConfig> {
  const existingPromise = inFlightBankGeneration.get(jobId);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    try {
      return await _generateMcqBank100Internal(tenantSlug, jobId, curatedTargetCount, candidateDrawCount);
    } finally {
      inFlightBankGeneration.delete(jobId);
    }
  })();
  inFlightBankGeneration.set(jobId, task);
  return task;
}

async function _generateMcqBank100Internal(
  _tenantSlug: string,
  jobId: string,
  curatedTargetCount = 70,
  candidateDrawCount = 30,
): Promise<JobMcqBankConfig> {
  const jobRow = await prisma.job.findUniqueOrThrow({ where: { id: jobId }, include: { requirements: true } });
  const job: BankJob = { ...jobRow, keywords: jobRow.requirements.flatMap((r) => r.keywords) };
  const seen = new Set<string>();
  const collected: McqBankItem[] = [];

  const addUnique = (items: McqBankItem[]) => {
    for (const item of items) {
      if (collected.length >= 100) break;
      const norm = item.prompt.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 90);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      collected.push(item);
    }
  };

  // Phase 1: 5 batches of 20 questions with concurrency=2 so single-GPU Ollama never queues past timeout
  for (let i = 0; i < BATCH_PILLARS.length; i += 2) {
    const slice = BATCH_PILLARS.slice(i, i + 2);
    const res = await Promise.all(
      slice.map((pillar, offset) => fetchCompactMcqBatch(job, pillar, 20, i + offset + 1)),
    );
    res.forEach(addUnique);
  }

  // Phase 2: Loop top-up passes until we have a full 100 unique AI-generated questions
  for (let pass = 0; pass < 5 && collected.length < 100 && aiEnabled && env.AI_BASE_URL; pass++) {
    const deficit = 100 - collected.length;
    const topUpBatches = Math.min(3, Math.ceil(deficit / 20));
    const avoid = collected.slice(-15).map((q) => q.prompt.slice(0, 50));
    const phase2 = await Promise.all(
      Array.from({ length: topUpBatches }, (_, i) =>
        fetchCompactMcqBatch(
          job,
          BATCH_PILLARS[(pass + i + 2) % BATCH_PILLARS.length]!,
          Math.min(25, Math.ceil(deficit / topUpBatches) + 6),
          10 + pass * 10 + i,
          avoid,
        ),
      ),
    );
    phase2.forEach(addUnique);
  }

  // Pre-check top `curatedTargetCount` (70) while entering Selection Mode (`confirmed: false`)
  const finalQuestions = collected.slice(0, 100).map((q, idx) => ({
    ...q,
    selected: idx < curatedTargetCount,
  }));

  const config: JobMcqBankConfig = {
    jobId: job.id,
    jobTitle: job.title,
    curatedTargetCount,
    candidateDrawCount,
    confirmed: false,
    generatedAt: new Date().toISOString(),
    model: env.AI_MODEL || "gateway-ai",
    questions: finalQuestions,
  };

  await persistBankToDb(job.id, config);
  return (await loadBankFromDb(job.id)) ?? config;
}

export async function curateJobMcqBank(
  _tenantSlug: string,
  jobId: string,
  input: {
    selectedIds?: string[];
    curatedTargetCount?: number;
    candidateDrawCount?: number;
    durationMinutes?: number;
    confirmed?: boolean;
    questions?: McqBankItem[];
  },
): Promise<JobMcqBankConfig> {
  const existing = await loadBankFromDb(jobId);
  const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });

  const curatedTargetCount =
    typeof input.curatedTargetCount === "number" && input.curatedTargetCount > 0
      ? input.curatedTargetCount
      : existing?.curatedTargetCount || 70;
  const candidateDrawCount =
    typeof input.candidateDrawCount === "number" && input.candidateDrawCount > 0
      ? Math.min(curatedTargetCount, input.candidateDrawCount)
      : existing?.candidateDrawCount || 30;
  const durationMinutes =
    typeof input.durationMinutes === "number" && input.durationMinutes > 0
      ? input.durationMinutes
      : existing?.durationMinutes || 60;

  let baseQuestions: McqBankItem[] = existing?.questions ? [...existing.questions] : [];
  if (Array.isArray(input.questions) && input.questions.length > 0) {
    if (baseQuestions.length === 0 || input.questions.length >= baseQuestions.length) {
      baseQuestions = input.questions;
    } else {
      // Merge edited subset back into the full 100-question bank without dropping unselected questions
      const incomingById = new Map(input.questions.map((q) => [q.id, q]));
      baseQuestions = baseQuestions.map((q) => incomingById.get(q.id) ?? q);
      for (const q of input.questions) {
        if (!baseQuestions.some((b) => b.id === q.id)) {
          baseQuestions.push(q);
        }
      }
    }
  }

  if (Array.isArray(input.selectedIds)) {
    const set = new Set(input.selectedIds);
    baseQuestions = baseQuestions.map((q) => ({ ...q, selected: set.has(q.id) }));
  }

  const updated: JobMcqBankConfig = {
    jobId,
    jobTitle: job.title,
    curatedTargetCount,
    candidateDrawCount,
    durationMinutes,
    confirmed: input.confirmed !== undefined ? input.confirmed : true,
    generatedAt: existing?.generatedAt || new Date().toISOString(),
    model: existing?.model || "curated",
    questions: baseQuestions,
  };
  await persistBankToDb(jobId, updated);

  // Sync any unstarted Round 1 invites for this job so candidates receive the updated curated bank
  const unstartedInvites = await prisma.assessmentInvite.findMany({
    where: {
      roundNumber: 1,
      status: "INVITED",
      attempt: null,
      application: { jobId },
    },
    select: { id: true, templateId: true },
  });
  for (const inv of unstartedInvites) {
    await prisma.assessmentQuestion.deleteMany({ where: { templateId: inv.templateId } }).catch(() => undefined);
  }

  return (await loadBankFromDb(jobId)) ?? updated;
}

/**
 * Draws a randomized subset of N (e.g. 20 or 30) questions from the confirmed 70 selected questions.
 */
export async function drawRandomizedCandidateMcqs(
  tenantSlug: string,
  jobId: string,
  overrideDrawCount?: number,
): Promise<McqBankItem[] | null> {
  const bank = await getJobMcqBank(tenantSlug, jobId);
  if (!bank || bank.questions.length === 0) return null;

  const selected = bank.questions.filter((q) => q.selected);
  const pool = selected.length >= 5 ? [...selected] : [...bank.questions];
  const targetCount = Math.min(
    pool.length,
    overrideDrawCount && overrideDrawCount > 0 ? overrideDrawCount : bank.candidateDrawCount || 30,
  );

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }

  return pool.slice(0, targetCount);
}
