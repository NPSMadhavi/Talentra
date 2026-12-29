import { prisma } from "@verity/db";
import type { Round2LiveQuestion } from "./round2Ai.service.js";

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
  const questions = Array.isArray(row.questions_json) ? (row.questions_json as Round2LiveQuestion[]) : [];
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
 * Returns the exact Round 2 live-task questions to assign to a candidate:
 * - If admin selected specific question(s), sends those exact selected questions.
 * - Else if a saved bank exists, randomly shuffles and sends up to 10 from the saved bank.
 * - Else generates once, saves to the DB bank so admin & candidate match, and returns them.
 */
export async function pickLiveTaskQuestionsForCandidate(
  jobId: string,
  fallbackGenerator: () => Promise<Round2LiveQuestion[]>,
): Promise<Round2LiveQuestion[]> {
  try {
    const bank = await getLiveTaskQuestionBank(jobId);
    if (bank.questions.length > 0) {
      if (bank.selectedIds.length > 0) {
        const picked = bank.questions.filter((q) => bank.selectedIds.includes(q.id));
        if (picked.length > 0) return picked;
      }
      return shuffle(bank.questions).slice(0, 10);
    }
  } catch {
    // Fall through to generator if DB table unavailable
  }

  const generated = await fallbackGenerator();
  if (generated.length > 0) {
    await saveLiveTaskQuestionBank(jobId, generated, []).catch(() => undefined);
  }
  return shuffle(generated).slice(0, 10);
}
