import assert from "node:assert/strict";
import { test } from "node:test";
import { bankChallenge, CODING_BANK } from "./codingChallenge.service.js";
import { normalizeOutput, runCodeTests, starterCode } from "./codeRunner.service.js";
import { candidateTaskSpec, chemicalScenario, gradeRound2Submission, qcDecision, runChemicalChecks, type Round2TaskSpec } from "./round2Ai.service.js";

const lines = (s: string) => s.replace(/\r\n?/g, "\n").split("\n");

test("every bank problem's reference solution passes all of its own tests in the runner", async () => {
  for (const p of CODING_BANK) {
    const ch = bankChallenge(`test-${p.id}`, "node", p.id).challenge;
    const program = `const lines = ${lines.toString()};\nconst solve = ${p.solve.toString()};\nprocess.stdout.write(solve(require("fs").readFileSync(0, "utf8")));`;
    const run = await runCodeTests({ language: "javascript", code: program, tests: ch.tests });
    assert.equal(run.passed, run.total, `${p.id}: ${JSON.stringify(run.results.filter((r) => !r.passed).map((r) => r.status))}`);
  }
});

test("starter code compiles but fails, wrong output and infinite loops are graded correctly", async () => {
  const ch = bankChallenge("seed", "node", "bracket-validator").challenge;
  const starter = await runCodeTests({ language: "javascript", code: starterCode("javascript"), tests: ch.tests.slice(0, 2) });
  assert.equal(starter.compiled, true);
  assert.equal(starter.passed, 0);
  const loop = await runCodeTests({ language: "javascript", code: "while (true) {}", tests: ch.tests.slice(0, 1) });
  assert.equal(loop.results[0]!.status, "TIME_LIMIT_EXCEEDED");
  const secret = await runCodeTests({ language: "javascript", code: "require('fs').readFileSync('../../.env')", tests: ch.tests.slice(0, 1) });
  assert.equal(secret.results[0]!.status, "RUNTIME_ERROR");
});

test("hidden test data never leaves the server", async () => {
  const ch = bankChallenge("seed", "node", "merge-booking-windows").challenge;
  const run = await runCodeTests({ language: "javascript", code: "console.log(1)", tests: ch.tests });
  for (const r of run.results.filter((x) => x.hidden)) {
    assert.equal(r.input, undefined);
    assert.equal(r.expectedOutput, undefined);
    assert.equal(r.actualOutput, undefined);
  }
  const spec = { domain: "IT", codingChallenge: ch, testCases: ch.tests.map((t) => ({ ...t, expectedBehavior: t.expectedOutput })) } as unknown as Round2TaskSpec;
  const view = candidateTaskSpec(spec) as Record<string, any>;
  assert.equal(view.codingChallenge.tests, undefined);
  assert.equal(view.codingChallenge.hiddenTestCount, ch.tests.filter((t) => t.hidden).length);
  assert.ok(view.testCases.every((t: { hidden?: boolean }) => !t.hidden));
});

test("output comparison ignores trailing whitespace and line endings only", () => {
  assert.equal(normalizeOutput("a 1\r\nb 2  \r\n\r\n"), "a 1\nb 2");
  assert.notEqual(normalizeOutput("a  1"), normalizeOutput("a 1"));
});

test("chemical scenario: QC rule, hidden answers stripped, starts upset, solvable", async () => {
  assert.equal(qcDecision({ assayPct: 99.2, moisturePct: 0.1, impurityPpm: 50, specAssayMin: 99, specMoistureMax: 0.25, specImpurityMax: 100 }), "RELEASE");
  assert.equal(qcDecision({ assayPct: 98.2, moisturePct: 0.1, impurityPpm: 50, specAssayMin: 99, specMoistureMax: 0.25, specImpurityMax: 100 }), "REWORK");
  assert.equal(qcDecision({ assayPct: 99.2, moisturePct: 0.1, impurityPpm: 301, specAssayMin: 99, specMoistureMax: 0.25, specImpurityMax: 100 }), "QUARANTINE");

  const sc = chemicalScenario("unit-test");
  for (const b of sc.batchSamples) assert.equal(b.expectedDecision, qcDecision(b));
  const spec = { domain: "CHEMICAL", chemicalSandbox: sc, testCases: [] } as unknown as Round2TaskSpec;
  const view = candidateTaskSpec(spec) as Record<string, any>;
  assert.ok(view.chemicalSandbox.batchSamples.every((b: object) => !("expectedDecision" in b)));
  assert.equal(view.chemicalSandbox.robustnessChecks, undefined);

  const initial = runChemicalChecks(spec, sc.initialControls, false).results;
  assert.ok(initial.filter((r) => !r.passed).length >= 3, "scenario should start upset");

  const decisions = Object.fromEntries(sc.batchSamples.map((b) => [b.batchId, qcDecision(b)]));
  let solved = false;
  for (const feedFlowLpm of [25, 35, 45]) for (const coolantValvePct of [20, 35, 50, 65]) for (const catalystDoseGpm of [8, 14, 20]) {
    const controls = { feedFlowLpm, coolantValvePct, agitatorRpm: 150, catalystDoseGpm, refluxRatio: 2.5, reboilerDutyKw: 100, reliefValvePct: 0, batchDecisions: decisions };
    const report = await gradeRound2Submission({ spec, chemicalState: controls });
    if (report.passed && report.overallScore === 100) solved = true;
  }
  assert.ok(solved, "a full-marks operating point must exist");
});
