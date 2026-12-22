/**
 * Quality gates for AI-written multiple-choice questions.
 *
 *  - The answer is taken as the exact text of the correct option (never a guessed index or letter),
 *    so "a": "B" can no longer silently become option A.
 *  - Exactly 4 distinct, non-empty options; no "All/None of the above", "Both A and B", "A and C"...
 *  - Near-duplicate questions (same wording, or the same idea with the same answer) are dropped.
 *  - Correct answers are spread evenly over positions A–D across a bank.
 */

export interface CleanMcq {
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  category?: string;
  explanation?: string;
}

/** Options that make a question ambiguous or guessable. */
const BANNED_OPTION = new RegExp(
  [
    String.raw`\b(all|none|neither|both)\s+(of\s+)?(the\s+)?(above|options|answers|choices)\b`,
    String.raw`^\s*(both|all|none|neither)\b.*\b(and|nor)\b`,
    String.raw`^\s*(options?\s+)?[a-d]\s*(,|and|&)\s*[a-d]\b`,
    String.raw`^\s*only\s+[a-d]\s*$`,
    String.raw`^\s*option\s*\d\s*$`,
    String.raw`\bcannot be determined\b`,
  ].join("|"),
  "i",
);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const LETTER_PREFIX = /^\s*(?:\(?[a-dA-D][).:\-]\s+)/;

export function cleanOption(raw: unknown): string {
  return String(raw ?? "").replace(LETTER_PREFIX, "").replace(/\s+/g, " ").trim();
}

/** Resolve the model's answer: exact option text first, then a letter, then an index. */
function resolveAnswer(raw: Record<string, unknown>, options: string[]): number {
  const candidates = [raw.ans, raw.answer, raw.correct, raw.correctAnswer];
  for (const c of candidates) {
    if (typeof c !== "string" || !c.trim()) continue;
    const text = norm(cleanOption(c));
    const exact = options.findIndex((o) => norm(o) === text);
    if (exact >= 0) return exact;
    const letter = c.trim().match(/^\(?([a-dA-D])\)?[.):]?$/);
    if (letter) return letter[1]!.toUpperCase().charCodeAt(0) - 65;
  }
  for (const c of [raw.a, raw.correctOptionIndex, raw.answerIndex]) {
    if (typeof c === "number" && Number.isInteger(c) && c >= 0 && c < options.length) return c;
    if (typeof c === "string" && /^[a-dA-D]$/.test(c.trim())) return c.trim().toUpperCase().charCodeAt(0) - 65;
  }
  return -1;
}

/** Validate and normalise one raw AI item. Returns null when it is not a sound question. */
export function normalizeMcq(raw: unknown): CleanMcq | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const prompt = String(r.q ?? r.prompt ?? r.question ?? "").replace(/\s+/g, " ").trim();
  if (prompt.length < 15) return null;
  const rawOpts = Array.isArray(r.o) ? r.o : Array.isArray(r.options) ? r.options : [];
  const options = rawOpts.map(cleanOption);
  if (options.length !== 4 || options.some((o) => o.length === 0 || o.length > 220)) return null;
  if (new Set(options.map(norm)).size !== 4) return null;
  if (options.some((o) => BANNED_OPTION.test(o))) return null;
  if (options.some((o) => norm(o) === norm(prompt))) return null;
  const correctOptionIndex = resolveAnswer(r, options);
  if (correctOptionIndex < 0 || correctOptionIndex > 3) return null;
  return {
    prompt,
    options,
    correctOptionIndex,
    category: typeof r.c === "string" ? r.c : typeof r.category === "string" ? r.category : undefined,
    explanation: typeof r.why === "string" ? r.why : undefined,
  };
}

const STOP = new Set(
  "the a an of to in on for and or is are was were be by with which what when how why who does do that this these those from as at it its your you their into most best following used use using".split(" "),
);
function tokens(text: string): Set<string> {
  return new Set(norm(text).split(" ").filter((w) => w.length > 2 && !STOP.has(w)));
}
function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Tracks accepted questions and rejects ones that repeat an earlier question. */
export class McqDeduper {
  private seen: Array<{ t: Set<string>; answer: string }> = [];

  isDuplicate(q: Pick<CleanMcq, "prompt" | "options" | "correctOptionIndex">): boolean {
    const t = tokens(q.prompt);
    const answer = norm(q.options[q.correctOptionIndex] ?? "");
    return this.seen.some((s) => {
      const sim = jaccard(s.t, t);
      return sim >= 0.6 || (sim >= 0.35 && s.answer === answer);
    });
  }

  add(q: Pick<CleanMcq, "prompt" | "options" | "correctOptionIndex">): boolean {
    if (this.isDuplicate(q)) return false;
    this.seen.push({ t: tokens(q.prompt), answer: norm(q.options[q.correctOptionIndex] ?? "") });
    return true;
  }
}

/**
 * Put each question's correct option at a position from an evenly balanced, shuffled sequence
 * (25% A, 25% B, 25% C, 25% D across the set) and shuffle the distractors.
 */
export function balanceAnswerPositions<T extends { options: string[]; correctOptionIndex: number }>(items: T[]): T[] {
  const slots = items.map((_, i) => i % 4);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slots[i], slots[j]] = [slots[j]!, slots[i]!];
  }
  return items.map((q, i) => {
    const correct = q.options[q.correctOptionIndex]!;
    const distractors = q.options.filter((_, k) => k !== q.correctOptionIndex);
    for (let k = distractors.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [distractors[k], distractors[j]] = [distractors[j]!, distractors[k]!];
    }
    const target = Math.min(slots[i]!, q.options.length - 1);
    const options = [...distractors];
    options.splice(target, 0, correct);
    return { ...q, options, correctOptionIndex: target };
  });
}
