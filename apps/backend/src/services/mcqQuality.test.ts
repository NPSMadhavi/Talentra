import assert from "node:assert/strict";
import test from "node:test";
import { balanceAnswerPositions, McqDeduper, normalizeMcq } from "./mcqQuality.service.js";
import { answersToCanonical, answersToDisplay, optionPermutation, questionsForAttempt } from "./optionShuffle.service.js";

const base = {
  q: "Which unit operation separates components by differences in boiling point?",
  o: ["Distillation", "Filtration", "Crystallisation", "Absorption"],
};

test("answer is resolved from the exact option text, a letter, or an index — never defaulted to A", () => {
  assert.equal(normalizeMcq({ ...base, ans: "Distillation" })?.correctOptionIndex, 0);
  assert.equal(normalizeMcq({ ...base, ans: "Crystallisation" })?.correctOptionIndex, 2);
  assert.equal(normalizeMcq({ ...base, a: "B" })?.correctOptionIndex, 1);
  assert.equal(normalizeMcq({ ...base, a: 3 })?.correctOptionIndex, 3);
  assert.equal(normalizeMcq({ ...base, ans: "Something not listed" }), null, "unknown answer is rejected, not set to A");
  assert.equal(normalizeMcq({ ...base, o: ["A) Distillation", "B) Filtration", "C) Crystallisation", "D) Absorption"], ans: "C) Crystallisation" })?.correctOptionIndex, 2);
});

test("ambiguous or malformed questions are rejected", () => {
  for (const bad of ["All of the above", "None of the above", "Both A and B", "A and C", "Option 4"]) {
    assert.equal(normalizeMcq({ ...base, o: ["Distillation", "Filtration", "Crystallisation", bad], ans: "Distillation" }), null, bad);
  }
  assert.equal(normalizeMcq({ ...base, o: ["Distillation", "distillation", "Filtration", "Absorption"], ans: "Filtration" }), null, "duplicate options");
  assert.equal(normalizeMcq({ ...base, o: ["Distillation", "Filtration", "Absorption"], ans: "Filtration" }), null, "3 options");
  assert.equal(normalizeMcq({ q: "Why?", o: base.o, ans: "Distillation" }), null, "too short");
});

test("near-duplicate questions are detected", () => {
  const d = new McqDeduper();
  const q1 = normalizeMcq({ ...base, ans: "Distillation" })!;
  assert.equal(d.add(q1), true);
  const rephrased = normalizeMcq({
    q: "Which unit operation separates the components based on their differences in boiling point?",
    o: ["Distillation", "Evaporation", "Drying", "Extraction"],
    ans: "Distillation",
  })!;
  assert.equal(d.add(rephrased), false);
  const different = normalizeMcq({
    q: "What is the main hazard controlled by a pressure relief valve on a reactor vessel?",
    o: ["Overpressure rupture", "Corrosion", "Fouling", "Cavitation"],
    ans: "Overpressure rupture",
  })!;
  assert.equal(d.add(different), true);
});

test("answer positions are balanced across A–D and the correct text is preserved", () => {
  const items = Array.from({ length: 100 }, (_, i) => ({
    options: [`right ${i}`, `w1 ${i}`, `w2 ${i}`, `w3 ${i}`],
    correctOptionIndex: 0,
  }));
  const out = balanceAnswerPositions(items);
  const counts = [0, 0, 0, 0];
  out.forEach((q, i) => {
    counts[q.correctOptionIndex]!++;
    assert.equal(q.options[q.correctOptionIndex], `right ${i}`);
  });
  assert.deepEqual(counts, [25, 25, 25, 25]);
});

test("per-candidate shuffle: same question, different option order, same correct answer", () => {
  const questions = Array.from({ length: 20 }, (_, i) => ({
    id: `q${i}`,
    order: i + 1,
    type: "SINGLE_CHOICE",
    options: [`correct-${i}`, `b-${i}`, `c-${i}`, `d-${i}`],
  }));
  const correctCanonical = 0;

  const a = questionsForAttempt("attempt-A", questions);
  const b = questionsForAttempt("attempt-B", questions);
  assert.deepEqual(questionsForAttempt("attempt-A", questions), a, "stable across refreshes");

  let samePosition = 0;
  for (const q of questions) {
    const qa = a.find((x) => x.id === q.id)!;
    const qb = b.find((x) => x.id === q.id)!;
    assert.deepEqual([...qa.options].sort(), [...q.options].sort(), "same options, just reordered");
    if (qa.options.indexOf(`correct-${q.order - 1}`) === qb.options.indexOf(`correct-${q.order - 1}`)) samePosition++;

    // Candidate A clicks the correct option where they see it; it is stored/graded as canonical 0.
    const shownAt = qa.options.indexOf(`correct-${q.order - 1}`);
    const stored = answersToCanonical("attempt-A", questions, { [q.id]: [shownAt] });
    assert.deepEqual(stored[q.id], [correctCanonical]);
    assert.deepEqual(answersToDisplay("attempt-A", questions, stored)[q.id], [shownAt], "round-trips back to the screen");
  }
  assert.ok(samePosition < 12, `two candidates should mostly see the answer in different places (same: ${samePosition}/20)`);

  // Every position is used across many candidates.
  const seen = new Set<number>();
  for (let k = 0; k < 40; k++) seen.add(optionPermutation(`att-${k}`, "q0", 4).indexOf(0));
  assert.equal(seen.size, 4);
});
