/**
 * Acceptance tests from the chemical assessment audit (QC cases, alarm/target consistency,
 * PSV, passability, veto timing, hidden data, replay).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CHEMICAL_LIMITS as L, simulateChemicalPlantState } from "./chemicalPhysics.service.js";
import {
  chemicalScenario,
  evaluateChemicalChecks,
  qcDecision,
  sanitizeChemicalControls,
  validateChemicalScenario,
} from "./chemicalTask.service.js";
import { candidateTaskSpec, gradeRound2Submission, type Round2TaskSpec } from "./round2Ai.service.js";

const SPEC = { specAssayMin: 99, specMoistureMax: 0.25, specImpurityMax: 100 };

test("QC rule matches every case in the audit's QC cases sheet (fractions converted to %)", () => {
  const cases: Array<[string, number, number, number, string]> = [
    ["BATCH-2594", 97.83, 0.16, 66, "REWORK"],
    ["BATCH-2595", 99.61, 0.1, 566, "QUARANTINE"],
    ["BATCH-2596", 99.36, 0.07, 55, "RELEASE"],
    ["BATCH-2597", 99.42, 0.47, 42, "REWORK"],
    ["At all limits", 99, 0.25, 100, "RELEASE"],
    ["Low assay", 98.99, 0.25, 100, "REWORK"],
    ["At assay cutoff", 96, 0.1, 55, "REWORK"],
    ["Below cutoff", 95.99, 0.1, 55, "QUARANTINE"],
    ["Water high", 99, 0.26, 100, "REWORK"],
    ["Impurity high", 99, 0.1, 101, "REWORK"],
    ["At triple limit", 99, 0.1, 300, "REWORK"],
    ["Over triple limit", 99, 0.1, 301, "QUARANTINE"],
    ["Mixed failures", 98, 0.4, 301, "QUARANTINE"],
    ["Two small failures", 98, 0.3, 100, "REWORK"],
    ["Zero impurity", 99, 0.1, 0, "RELEASE"],
  ];
  for (const [name, assayPct, moisturePct, impurityPpm, expected] of cases) {
    assert.equal(qcDecision({ assayPct, moisturePct, impurityPpm, ...SPEC }), expected, name);
  }
});

test("alarms, badges and safety status follow one documented rule each, across the whole control range", () => {
  let n = 0;
  for (let i = 0; i < 4000; i++) {
    const c = {
      feedFlowLpm: 15 + ((i * 37) % 86),
      feedTempC: 38 + (i % 15),
      coolantValvePct: (i * 53) % 101,
      agitatorRpm: 60 + ((i * 7) % 50) * 10,
      catalystDoseGpm: 5 + ((i * 11) % 41),
      refluxRatio: 0.5 + ((i * 13) % 51) / 10,
      reboilerDutyKw: 60 + ((i * 17) % 65) * 5,
    };
    const { state: s, assertionResults } = simulateChemicalPlantState(c, [], [
      { id: "chem-pressure", title: "", metric: "reactorPressureBar", op: "lte", target: 3.6 },
      { id: "chem-flood", title: "", metric: "floodingPct", op: "lte", target: 78 },
      { id: "chem-safety", title: "", metric: "safetyStatus", op: "eq", target: "SAFE" },
    ]);
    const codes = s.alarmDetails.map((a) => a.code);
    const byId = Object.fromEntries(assertionResults.map((a) => [a.id, a.passed]));
    assert.equal(codes.includes("RUNAWAY"), s.reactorTempC > L.tempRunawayC);
    assert.equal(codes.includes("PSV_LIFT"), s.psvStatus === "LIFTING");
    assert.equal(s.psvStatus === "LIFTING", s.reactorPressureBar > L.psvSetPressureBarg);
    assert.equal(codes.includes("FLOODING"), s.floodingPct > L.columnLoadCriticalPct);
    assert.equal(codes.includes("HIGH_COLUMN_LOAD"), s.floodingPct > L.columnLoadTargetPct && s.floodingPct <= L.columnLoadCriticalPct);
    assert.equal(byId["chem-flood"], s.floodingPct <= L.columnLoadTargetPct);
    assert.equal(byId["chem-pressure"], s.reactorPressureBar <= L.pressureTargetBarg);
    // A pressure target failure always shows a pressure alarm (warning or PSV), and vice versa.
    assert.equal(!byId["chem-pressure"], codes.includes("HIGH_PRESSURE") || codes.includes("PSV_LIFT"));
    assert.equal(s.safetyStatus === "CRITICAL", s.criticalAlarms.length > 0);
    assert.equal(byId["chem-safety"], s.alarmDetails.length === 0);
    // Critical state is only ever caused by a named critical alarm, never by flooding being called "runaway".
    if (codes.includes("FLOODING") && !codes.includes("RUNAWAY")) assert.ok(!s.alarms.some((a) => a.startsWith("RUNAWAY")));
    n++;
  }
  assert.equal(n, 4000);
});

test("PSV-201 is automatic: no relief setting changes any result", () => {
  const sc = chemicalScenario("psv");
  const ref = sc.referenceControls!;
  const a = evaluateChemicalChecks(sc, { ...ref, reliefValvePct: 0 }, true);
  const b = evaluateChemicalChecks(sc, { ...ref, reliefValvePct: 100 }, true);
  assert.deepEqual(a.results, b.results);
  assert.equal(a.inputs.reliefValvePct, undefined);
});

test("every generated variant is valid and passable on the real slider steps (reference answer through the grader)", async () => {
  for (let i = 0; i < 25; i++) {
    const sc = chemicalScenario(`accept-${i}`);
    assert.deepEqual(validateChemicalScenario(sc), [], `seed ${i}`);
    const spec = { domain: "CHEMICAL", chemicalSandbox: sc, testCases: [], title: "Chemical Engineer: x" } as unknown as Round2TaskSpec;
    const report = await gradeRound2Submission({ spec, chemicalState: sc.referenceControls });
    assert.equal(report.overallScore, 100, `seed ${i}`);
    assert.equal(report.passed, true);
  }
});

test("the starting state never fails a valid answer, and a critical final state is vetoed whatever the score", async () => {
  const sc = chemicalScenario("veto");
  const spec = { domain: "CHEMICAL", chemicalSandbox: sc, testCases: [], title: "Chemical Engineer: x" } as unknown as Round2TaskSpec;
  const start = evaluateChemicalChecks(sc, sc.initialControls, false);
  assert.notEqual(start.state.safetyStatus, "CRITICAL");
  // Correct QC answers but a runaway reactor: high share of checks may still pass, yet it is a FAIL.
  const decisions = Object.fromEntries(sc.batchSamples.map((b) => [b.batchId, b.expectedDecision]));
  const hot = { ...sc.referenceControls!, coolantValvePct: 0, catalystDoseGpm: 45, batchDecisions: decisions };
  const report = await gradeRound2Submission({ spec, chemicalState: hot });
  assert.equal(report.passed, false);
  assert.match(report.summary, /Mandatory safety condition not met/);
});

test("submitted settings are clamped to the published ranges and steps; feed temperature cannot be changed", () => {
  const sc = chemicalScenario("sanitize");
  const s = sanitizeChemicalControls(
    { feedFlowLpm: 999, coolantValvePct: -5, agitatorRpm: 333, catalystDoseGpm: 12.4, refluxRatio: 2.04, reboilerDutyKw: 62, feedTempC: 20, batchDecisions: { nope: "RELEASE", [sc.batchSamples[0]!.batchId]: "BOGUS" as never } },
    sc,
  );
  assert.equal(s.feedFlowLpm, 100);
  assert.equal(s.coolantValvePct, 0);
  assert.equal(s.agitatorRpm, 330);
  assert.equal(s.catalystDoseGpm, 12);
  assert.equal(s.refluxRatio, 2);
  assert.equal(s.reboilerDutyKw, 60);
  assert.equal(s.feedTempC, sc.initialControls.feedTempC);
  assert.deepEqual(s.batchDecisions, {});
});

test("candidate view: brief and guide present, answers and reference hidden; old specs get the new wording", () => {
  const sc = chemicalScenario("view");
  const legacy = {
    domain: "CHEMICAL",
    title: "Chemical Engineer: Reactor Stabilisation & QC Release",
    problemStatement: "old text",
    chemicalSandbox: {
      ...sc,
      initialControls: { ...sc.initialControls, reliefValvePct: 40 },
      targetAssertions: sc.targetAssertions.map((a) => ({ ...a, title: "Reactor Jacket Thermal Control" })),
    },
    testCases: [],
  } as unknown as Round2TaskSpec;
  const view = candidateTaskSpec(legacy) as Record<string, any>;
  assert.equal(view.chemicalSandbox.referenceControls, undefined);
  assert.equal(view.chemicalSandbox.robustnessChecks, undefined);
  assert.equal(view.chemicalSandbox.initialControls.reliefValvePct, undefined);
  assert.ok(view.chemicalSandbox.batchSamples.every((b: object) => !("expectedDecision" in b)));
  assert.ok(view.chemicalSandbox.guide.scoring.length >= 4);
  assert.match(view.problemStatement, /PSV-201 is an automatic safety valve/);
  assert.ok(!JSON.stringify(view).includes("Jacket Thermal"));
  assert.ok(view.title.startsWith("Chemical Engineer: "));
});

test("replay: grading the same saved settings twice gives identical checks", async () => {
  const sc = chemicalScenario("replay");
  const spec = { domain: "CHEMICAL", chemicalSandbox: sc, testCases: [], title: "Chemical Engineer: x" } as unknown as Round2TaskSpec;
  const a = await gradeRound2Submission({ spec, chemicalState: sc.initialControls });
  const b = await gradeRound2Submission({ spec, chemicalState: sc.initialControls });
  assert.deepEqual(a.testResults, b.testResults);
  assert.equal(a.overallScore, b.overallScore);
});
