import crypto from "node:crypto";
import { prisma } from "@verity/db";
import type { Round2LiveQuestion } from "./round2Ai.service.js";
import { ensureDiagram } from "./liveTaskDiagram.service.js";

export interface LiveTaskQuestionBank {
  jobId: string;
  questions: Round2LiveQuestion[];
  selectedIds: string[];
  updatedAt: string | null;
}

const ensured = new Set<string>();

async function ensureBankTable() {
  const key = process.env.DATABASE_URL || "default";
  if (ensured.has(key)) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS live_task_question_bank (
      job_id TEXT PRIMARY KEY,
      questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      selected_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  ensured.add(key);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export async function getLiveTaskQuestionBank(jobId: string): Promise<LiveTaskQuestionBank> {
  await ensureBankTable();
  const rows = await prisma.$queryRawUnsafe<
    Array<{ job_id: string; questions_json: unknown; selected_ids_json: unknown; updated_at: Date | string }>
  >(
    `SELECT job_id, questions_json, selected_ids_json, updated_at FROM live_task_question_bank WHERE job_id = $1 LIMIT 1`,
    jobId,
  );
  const row = rows[0];
  if (!row) {
    return { jobId, questions: [], selectedIds: [], updatedAt: null };
  }
  const questions = (Array.isArray(row.questions_json) ? (row.questions_json as Round2LiveQuestion[]) : []).map((q) => ({
    ...q,
    diagram: ensureDiagram(q),
  }));
  const selectedIds = Array.isArray(row.selected_ids_json)
    ? row.selected_ids_json.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    : [];
  const validIds = selectedIds.filter((id) => questions.some((q) => q.id === id));
  return {
    jobId,
    questions,
    selectedIds: validIds,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}

export async function saveLiveTaskQuestionBank(
  jobId: string,
  questions: Round2LiveQuestion[],
  selectedIds: string[] = [],
): Promise<LiveTaskQuestionBank> {
  await ensureBankTable();
  const validIds = Array.from(
    new Set(selectedIds.filter((id) => typeof id === "string" && questions.some((q) => q.id === id))),
  );
  await prisma.$executeRawUnsafe(
    `
      INSERT INTO live_task_question_bank (job_id, questions_json, selected_ids_json, updated_at)
      VALUES ($1, $2::jsonb, $3::jsonb, NOW())
      ON CONFLICT (job_id) DO UPDATE SET
        questions_json = EXCLUDED.questions_json,
        selected_ids_json = EXCLUDED.selected_ids_json,
        updated_at = NOW()
    `,
    jobId,
    JSON.stringify(questions),
    JSON.stringify(validIds),
  );
  return {
    jobId,
    questions,
    selectedIds: validIds,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Returns ONE tailored Round 2 live-task question for a candidate:
 * - If admin selected specific question(s), picks 1 from that selected subset.
 * - Else if a saved bank exists, picks 1 from the saved bank (usually 10 questions).
 * - Else generates the 10-question bank, saves it to DB so admin & candidate match, and picks 1.
 * Balances across applicants for the same job (least-used first, random tie-break) so candidates
 * don't all get the first question by default.
 */
async function chooseLeastUsedQuestion(jobId: string, pool: Round2LiveQuestion[]): Promise<Round2LiveQuestion> {
  if (pool.length <= 1) return pool[0]!;
  const counts = new Map<string, number>();
  for (const q of pool) counts.set(q.id, 0);
  try {
    const recent = await prisma.technicalProjectAssessment.findMany({
      where: { jobId },
      select: { taskSpec: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    for (const row of recent) {
      const spec = row.taskSpec as Record<string, unknown> | null;
      const assigned = spec?.assignedLiveQuestion as Record<string, unknown> | undefined;
      const assignedId = typeof assigned?.id === "string" ? assigned.id : null;
      if (assignedId && counts.has(assignedId)) {
        counts.set(assignedId, (counts.get(assignedId) ?? 0) + 1);
      } else if (Array.isArray(spec?.liveQuestions) && spec.liveQuestions.length === 1) {
        const onlyId = (spec.liveQuestions[0] as Record<string, unknown> | undefined)?.id;
        if (typeof onlyId === "string" && counts.has(onlyId)) {
          counts.set(onlyId, (counts.get(onlyId) ?? 0) + 1);
        }
      }
    }
  } catch {
    // Ignore count errors and fall back to uniform random choice
  }
  let minCount = Infinity;
  for (const c of counts.values()) if (c < minCount) minCount = c;
  const candidates = pool.filter((q) => (counts.get(q.id) ?? 0) === minCount);
  const picked = candidates[crypto.randomInt(0, candidates.length)] ?? pool[crypto.randomInt(0, pool.length)]!;
  return { ...picked, diagram: ensureDiagram(picked) };
}

export async function pickLiveTaskQuestionsForCandidate(
  jobId: string,
  fallbackGenerator: () => Promise<Round2LiveQuestion[]>,
): Promise<Round2LiveQuestion[]> {
  try {
    const bank = await getLiveTaskQuestionBank(jobId);
    if (bank.questions.length > 0) {
      const pool =
        bank.selectedIds.length > 0
          ? bank.questions.filter((q) => bank.selectedIds.includes(q.id))
          : bank.questions;
      const activePool = pool.length > 0 ? pool : bank.questions;
      return [await chooseLeastUsedQuestion(jobId, activePool)];
    }
  } catch {
    // Fall through to generator if DB table unavailable
  }

  const generated = await fallbackGenerator();
  if (generated.length > 0) {
    const withDiagrams = generated.map((q) => ({ ...q, diagram: ensureDiagram(q) }));
    await saveLiveTaskQuestionBank(jobId, withDiagrams, []).catch(() => undefined);
    return [await chooseLeastUsedQuestion(jobId, withDiagrams)];
  }
  return [];
}
