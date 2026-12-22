/**
 * Per-attempt option shuffling.
 *
 * Questions are stored once (options + correct index in their canonical order) and can be shared
 * by many candidates. Each attempt sees every question's options in its own order, derived
 * deterministically from (attemptId, questionId) — so a refresh shows the same order, two candidates
 * get different orders, and nothing extra needs to be stored.
 *
 * The browser only ever sees "display" indices. They are converted to canonical indices before being
 * stored or graded, so scoring, HR review and reports keep working on the canonical question.
 */

function hashSeed(text: string): number {
  // xmur3
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

function rng(seed: number): () => number {
  // mulberry32
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** perm[displayIndex] = canonicalIndex */
export function optionPermutation(attemptId: string, questionId: string, n: number): number[] {
  const perm = Array.from({ length: n }, (_, i) => i);
  const next = rng(hashSeed(`${attemptId}:${questionId}`));
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [perm[i], perm[j]] = [perm[j]!, perm[i]!];
  }
  return perm;
}

interface ShuffleableQuestion {
  id: string;
  order: number;
  type: string;
  options: string[];
}

const isChoice = (q: { type: string }) => q.type !== "TEXT";

/** The attempt's questions in its own order, each with its own option order. */
export function questionsForAttempt<Q extends ShuffleableQuestion>(attemptId: string, questions: Q[]): Q[] {
  const ordered = [...questions].sort((a, b) => a.order - b.order);
  const next = rng(hashSeed(`${attemptId}:order`));
  for (let i = ordered.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [ordered[i], ordered[j]] = [ordered[j]!, ordered[i]!];
  }
  return ordered.map((q) => {
    if (!isChoice(q) || q.options.length < 2) return q;
    const perm = optionPermutation(attemptId, q.id, q.options.length);
    return { ...q, options: perm.map((c) => q.options[c]!) };
  });
}

type AnswerMap = Record<string, unknown>;

function mapAnswers(
  attemptId: string,
  questions: ShuffleableQuestion[],
  answers: AnswerMap,
  direction: "toCanonical" | "toDisplay",
): AnswerMap {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const out: AnswerMap = {};
  for (const [qid, value] of Object.entries(answers ?? {})) {
    const q = byId.get(qid);
    if (!q || !isChoice(q) || !Array.isArray(value)) {
      out[qid] = value;
      continue;
    }
    const perm = optionPermutation(attemptId, q.id, q.options.length);
    out[qid] = value
      .map(Number)
      .filter((i) => Number.isInteger(i) && i >= 0 && i < perm.length)
      .map((i) => (direction === "toCanonical" ? perm[i]! : perm.indexOf(i)));
  }
  return out;
}

/** Browser (display) indices → stored (canonical) indices. */
export function answersToCanonical(attemptId: string, questions: ShuffleableQuestion[], answers: AnswerMap): AnswerMap {
  return mapAnswers(attemptId, questions, answers, "toCanonical");
}

/** Stored (canonical) indices → this attempt's display indices. */
export function answersToDisplay(attemptId: string, questions: ShuffleableQuestion[], answers: AnswerMap): AnswerMap {
  return mapAnswers(attemptId, questions, answers, "toDisplay");
}
