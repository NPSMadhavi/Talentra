/**
 * Round 2 chemical live task: scenario generation, reference solution, candidate brief and checks.
 *
 * One reviewed scenario specification drives the brief text, the controls, the units, the alarms
 * and the grader (CHEMICAL_LIMITS / CHEMICAL_CONTROL_LIMITS). Generated variants only change the
 * fixed feed temperature, the starting upset and the QC batch data, and every variant is checked
 * before use: a passing reference answer, reachable on the real slider steps, must pass all checks
 * (disturbances included) through the same function the grader runs.
 */
import {
  CHEMICAL_CONTROL_KEYS,
  CHEMICAL_CONTROL_LIMITS,
  CHEMICAL_LIMITS as L,
  DEFAULT_CHEMICAL_ASSERTIONS,
  DEFAULT_CHEMICAL_CONTROLS,
  canonicalChemicalAssertions,
  simulateChemicalPlantState,
  type ChemicalBatchSample,
  type ChemicalControlInputs,
  type ChemicalSimulationState,
  type ChemicalStateAssertion,
} from "./chemicalPhysics.service.js";
import { int, rngFrom, ROUND2_PASS_PERCENTAGE, type Rng } from "./codingChallenge.service.js";

export const CHEMICAL_SCENARIO_VERSION = 3;

export type QcDecision = "RELEASE" | "REWORK" | "QUARANTINE";

export interface ChemicalRobustnessCheck {
  id: string;
  title: string;
  feedTempDeltaC?: number;
  feedFlowFactor?: number;
}

export interface ChemicalSandboxSpec {
  scenarioType: "CSTR_REACTOR";
  scenarioVersion?: number;
  initialControls: ChemicalControlInputs;
  batchSamples: ChemicalBatchSample[];
  targetAssertions: ChemicalStateAssertion[];
  qcRule: string;
  /** Server-only hidden disturbance tests. */
  robustnessChecks?: ChemicalRobustnessCheck[];
  /** Server-only: a verified full-marks answer on the real slider steps. */
  referenceControls?: ChemicalControlInputs;
  passPercentage: number;
}

// ── QC policy ──────────────────────────────────────────────────────────────

export const QC_SPEC = { specAssayMin: 99.0, specMoistureMax: 0.25, specImpurityMax: 100 };
const QC_ASSAY_GAP = 3;
const QC_IMPURITY_MULTIPLE = 3;

export function qcRuleText(spec: Pick<ChemicalBatchSample, "specAssayMin" | "specMoistureMax" | "specImpurityMax"> = QC_SPEC) {
  const assayCut = (spec.specAssayMin - QC_ASSAY_GAP).toFixed(1);
  return (
    `QUARANTINE if impurity is above ${QC_IMPURITY_MULTIPLE}× its limit (more than ${spec.specImpurityMax * QC_IMPURITY_MULTIPLE} ppm) ` +
    `or assay is more than ${QC_ASSAY_GAP.toFixed(1)} points below the minimum (below ${assayCut}%). ` +
    `Otherwise REWORK if any result is outside its limit (assay below ${spec.specAssayMin.toFixed(1)}%, water above ${spec.specMoistureMax}%, impurity above ${spec.specImpurityMax} ppm). ` +
    `Otherwise RELEASE. Release limits are inclusive: exactly ${spec.specAssayMin.toFixed(1)}%, ${spec.specMoistureMax}% and ${spec.specImpurityMax} ppm still pass; ` +
    `exactly ${assayCut}% or ${spec.specImpurityMax * QC_IMPURITY_MULTIPLE} ppm is REWORK, not QUARANTINE.`
  );
}

export const QC_RULE = qcRuleText();

/** Compare at 4 decimals so 99 − 3 vs 96.00 never turns on float noise. */
const q4 = (n: number) => Math.round(n * 10_000) / 10_000;

export function qcDecision(
  b: Pick<ChemicalBatchSample, "assayPct" | "moisturePct" | "impurityPpm" | "specAssayMin" | "specMoistureMax" | "specImpurityMax">,
): QcDecision {
  const assay = q4(b.assayPct);
  const water = q4(b.moisturePct);
  const imp = q4(b.impurityPpm);
  if (imp > q4(QC_IMPURITY_MULTIPLE * b.specImpurityMax) || assay < q4(b.specAssayMin - QC_ASSAY_GAP)) return "QUARANTINE";
  if (assay < q4(b.specAssayMin) || water > q4(b.specMoistureMax) || imp > q4(b.specImpurityMax)) return "REWORK";
  return "RELEASE";
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function generateBatches(r: Rng, count: number): ChemicalBatchSample[] {
  const kinds: QcDecision[] = ["RELEASE", "REWORK", "QUARANTINE"];
  while (kinds.length < count) kinds.push(kinds[int(r, 0, 2)]!);
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = int(r, 0, i);
    [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!];
  }
  const base = int(r, 2400, 2900);
  return kinds.map((kind, i) => {
    let assayPct = r2(99 + r() * 0.9);
    let moisturePct = r2(0.05 + r() * 0.17);
    let impurityPpm = int(r, 15, 95);
    if (kind === "REWORK") {
      const which = int(r, 0, 2);
      if (which === 0) assayPct = r2(97.2 + r() * 1.6);
      if (which === 1) moisturePct = r2(0.27 + r() * 0.3);
      if (which === 2) impurityPpm = int(r, 110, 280);
    } else if (kind === "QUARANTINE") {
      if (r() < 0.5) impurityPpm = int(r, 320, 900);
      else assayPct = r2(92 + r() * 3.5);
    }
    const sample = { batchId: `BATCH-${base + i}`, product: "Product B (finished lot)", assayPct, moisturePct, impurityPpm, ...QC_SPEC };
    return { ...sample, expectedDecision: qcDecision(sample) };
  });
}

// ── controls ───────────────────────────────────────────────────────────────

function snap(key: keyof typeof CHEMICAL_CONTROL_LIMITS, v: number) {
  const { min, max, step } = CHEMICAL_CONTROL_LIMITS[key];
  const clamped = Math.max(min, Math.min(max, v));
  const snapped = min + Math.round((clamped - min) / step) * step;
  return Math.round(snapped * 10) / 10;
}

/**
 * Candidate settings as the grader uses them: every control clamped to its published range and
 * step, the feed temperature fixed by the plant, the PSV ignored (automatic), and QC decisions kept
 * only for real batches with a real choice.
 */
export function sanitizeChemicalControls(
  raw: Partial<ChemicalControlInputs> | null | undefined,
  cfg: Pick<ChemicalSandboxSpec, "initialControls" | "batchSamples">,
): ChemicalControlInputs {
  const base = { ...DEFAULT_CHEMICAL_CONTROLS, ...cfg.initialControls };
  const out: ChemicalControlInputs = { ...base, feedTempC: base.feedTempC, batchDecisions: {} };
  for (const key of CHEMICAL_CONTROL_KEYS) {
    const v = Number((raw as Record<string, unknown> | null | undefined)?.[key]);
    out[key] = snap(key, Number.isFinite(v) ? v : Number(base[key]));
  }
  delete out.reliefValvePct;
  const ids = new Set(cfg.batchSamples.map((b) => b.batchId));
  const decisions: Record<string, QcDecision> = {};
  for (const [id, dec] of Object.entries(raw?.batchDecisions || {})) {
    if (ids.has(id) && (dec === "RELEASE" || dec === "REWORK" || dec === "QUARANTINE")) decisions[id] = dec;
  }
  out.batchDecisions = decisions;
  return out;
}

// ── checks (one function for live runs, grading and the reference solver) ───

export const ROBUSTNESS_CHECKS: ChemicalRobustnessCheck[] = [
  { id: "robust-feed-temp", title: "Disturbance: feed arrives 6 °C hotter (your settings held)", feedTempDeltaC: 6 },
  { id: "robust-feed-flow", title: "Disturbance: feed flow surges 10% (your settings held)", feedFlowFactor: 1.1 },
];

const ROBUST_MAX_TEMP_C = L.tempHighAlarmC;
const ROBUST_MAX_PRESSURE = L.pressureTargetBarg;

const CATEGORY_BY_ID: Record<string, string> = {
  "chem-temp": "Process targets",
  "chem-pressure": "Process targets",
  "chem-purity": "Process targets",
  "chem-yield": "Process targets",
  "chem-flood": "Process targets",
  "chem-safety": "Safety & disturbances",
};

export interface ChemicalCheckResult {
  id: string;
  title: string;
  category: string;
  hidden: boolean;
  passed: boolean;
  status: "PASSED" | "FAILED";
  expected?: string;
  actual?: string;
}

export function evaluateChemicalChecks(cfg: ChemicalSandboxSpec, rawControls: Partial<ChemicalControlInputs> | null | undefined, includeHidden: boolean) {
  const inputs = sanitizeChemicalControls(rawControls, cfg);
  const assertions = canonicalChemicalAssertions(cfg.targetAssertions);
  const { state, assertionResults } = simulateChemicalPlantState(inputs, cfg.batchSamples, assertions);
  const results: ChemicalCheckResult[] = assertionResults.map((a) => ({
    id: a.id,
    title: a.title,
    category: CATEGORY_BY_ID[a.id] ?? "Process targets",
    hidden: false,
    passed: a.passed,
    status: a.passed ? "PASSED" : "FAILED",
    expected: a.expected,
    actual: a.actual,
  }));
  if (includeHidden) {
    for (const check of cfg.robustnessChecks?.length ? cfg.robustnessChecks : ROBUSTNESS_CHECKS) {
      const canonical = ROBUSTNESS_CHECKS.find((c) => c.id === check.id) ?? check;
      const disturbed = {
        ...inputs,
        feedTempC: inputs.feedTempC + (canonical.feedTempDeltaC || 0),
        feedFlowLpm: Math.round(Number(inputs.feedFlowLpm) * (canonical.feedFlowFactor || 1) * 10) / 10,
      };
      const s = simulateChemicalPlantState(disturbed, [], []).state;
      const ok = s.safetyStatus !== "CRITICAL" && s.reactorTempC <= ROBUST_MAX_TEMP_C && s.reactorPressureBar <= ROBUST_MAX_PRESSURE;
      results.push({
        id: canonical.id,
        title: canonical.title,
        category: "Safety & disturbances",
        hidden: true,
        passed: ok,
        status: ok ? "PASSED" : "FAILED",
        expected: `≤ ${ROBUST_MAX_TEMP_C} °C, ≤ ${ROBUST_MAX_PRESSURE.toFixed(2)} barg, no critical alarm`,
        actual: `${s.reactorTempC} °C, ${s.reactorPressureBar.toFixed(2)} barg, ${s.criticalAlarms.length ? s.alarmDetails.filter((a) => a.level === "CRITICAL").map((a) => a.code.replaceAll("_", " ").toLowerCase()).join(", ") : "no critical alarm"}`,
      });
    }
    const decisions = inputs.batchDecisions || {};
    for (const b of cfg.batchSamples) {
      const got = decisions[b.batchId];
      results.push({
        id: `qc-${b.batchId}`,
        title: `QC classification ${b.batchId}`,
        category: "QC batch classification",
        hidden: true,
        passed: got === b.expectedDecision,
        status: got === b.expectedDecision ? "PASSED" : "FAILED",
        expected: b.expectedDecision,
        actual: got || "No decision",
      });
    }
  }
  return { inputs, state, results };
}

/** Mandatory safety condition for passing (a veto, not points): no critical alarm at the submitted settings. */
export function chemicalSafetyVeto(state: ChemicalSimulationState) {
  return { safe: state.safetyStatus !== "CRITICAL", criticalAlarms: state.criticalAlarms };
}

// ── scenario generation ────────────────────────────────────────────────────

const PLANT_ASSERTIONS = DEFAULT_CHEMICAL_ASSERTIONS.filter((a) => a.metric !== "batchQcScore");

function range(min: number, max: number, step: number) {
  const out: number[] = [];
  for (let v = min; v <= max + 1e-9; v += step) out.push(Math.round(v * 10) / 10);
  return out;
}

/** Start off-spec (≥ 3 targets failing) but not in an incident (no critical alarm). */
function upsetControls(r: Rng, feedTempC: number): ChemicalControlInputs {
  for (let i = 0; i < 600; i++) {
    const c: ChemicalControlInputs = {
      feedFlowLpm: int(r, 30, 95),
      feedTempC,
      coolantValvePct: int(r, 10, 95),
      agitatorRpm: int(r, 8, 50) * 10,
      catalystDoseGpm: int(r, 8, 42),
      refluxRatio: int(r, 6, 50) / 10,
      reboilerDutyKw: int(r, 16, 72) * 5,
      batchDecisions: {},
    };
    const { state, assertionResults } = simulateChemicalPlantState(c, [], PLANT_ASSERTIONS);
    const failing = assertionResults.filter((a) => !a.passed).length;
    if (failing >= 3 && state.safetyStatus !== "CRITICAL") return c;
  }
  return { ...DEFAULT_CHEMICAL_CONTROLS, feedTempC, coolantValvePct: 22, catalystDoseGpm: 30, refluxRatio: 1.2, batchDecisions: {} };
}

/**
 * Search the real slider grid for a full-marks answer (all visible targets and both disturbance
 * checks). Reactor settings first, then the column for each feasible reactor setting.
 */
export function findReferenceSolution(cfg: ChemicalSandboxSpec): ChemicalControlInputs | null {
  const feedTempC = cfg.initialControls.feedTempC;
  const decisions = Object.fromEntries(cfg.batchSamples.map((b) => [b.batchId, b.expectedDecision]));
  const reactorOk = (c: ChemicalControlInputs) => {
    const s = simulateChemicalPlantState(c, [], []).state;
    if (s.reactorTempC < L.tempTargetMinC + 1 || s.reactorTempC > L.tempTargetMaxC - 1) return null;
    if (s.yieldPct < L.yieldTargetPct + 0.5 || s.reactorPressureBar > L.pressureTargetBarg) return null;
    const hot = simulateChemicalPlantState({ ...c, feedTempC: feedTempC + 6 }, [], []).state;
    const surge = simulateChemicalPlantState({ ...c, feedFlowLpm: Math.round(c.feedFlowLpm * 1.1 * 10) / 10 }, [], []).state;
    for (const d of [hot, surge]) {
      if (d.reactorTempC > ROBUST_MAX_TEMP_C || d.reactorPressureBar > ROBUST_MAX_PRESSURE || d.criticalAlarms.length) return null;
    }
    return s;
  };
  const reactorSets: Array<{ c: ChemicalControlInputs; margin: number }> = [];
  for (const feedFlowLpm of range(20, 100, 5))
    for (const agitatorRpm of [150, 250, 350, 450, 550])
      for (const catalystDoseGpm of range(5, 45, 2))
        for (const coolantValvePct of range(0, 100, 5)) {
          const c: ChemicalControlInputs = { feedFlowLpm, feedTempC, coolantValvePct, agitatorRpm, catalystDoseGpm, refluxRatio: 2.5, reboilerDutyKw: 150, batchDecisions: {} };
          const s = reactorOk(c);
          if (s) reactorSets.push({ c, margin: -Math.abs(s.reactorTempC - 84) });
        }
  reactorSets.sort((a, b) => b.margin - a.margin);
  for (const { c } of reactorSets.slice(0, 25)) {
    for (const refluxRatio of range(1, 5.5, 0.5))
      for (const reboilerDutyKw of range(60, 380, 10)) {
        const candidate = { ...c, refluxRatio, reboilerDutyKw, batchDecisions: decisions };
        const { state, results } = evaluateChemicalChecks(cfg, candidate, true);
        if (results.every((r) => r.passed) && chemicalSafetyVeto(state).safe) return sanitizeChemicalControls(candidate, cfg);
      }
  }
  return null;
}

/** Rejects a variant with an unknown control, a wrong answer key, an impossible task or a critical start. */
export function validateChemicalScenario(cfg: ChemicalSandboxSpec): string[] {
  const problems: string[] = [];
  for (const key of Object.keys(cfg.initialControls)) {
    if (key !== "feedTempC" && key !== "batchDecisions" && !(CHEMICAL_CONTROL_KEYS as string[]).includes(key)) problems.push(`unknown control ${key}`);
  }
  for (const b of cfg.batchSamples) {
    if (![b.assayPct, b.moisturePct, b.impurityPpm].every((n) => Number.isFinite(n) && n >= 0)) problems.push(`${b.batchId}: incomplete measurements`);
    else if (b.expectedDecision !== qcDecision(b)) problems.push(`${b.batchId}: answer key disagrees with the QC rule`);
  }
  const start = evaluateChemicalChecks(cfg, cfg.initialControls, false);
  if (start.state.safetyStatus === "CRITICAL") problems.push("starting state has a critical alarm");
  if (start.results.filter((r) => !r.passed).length < 3) problems.push("starting state is not upset");
  const ref = cfg.referenceControls;
  if (!ref) problems.push("no reference solution");
  else {
    const { state, results } = evaluateChemicalChecks(cfg, ref, true);
    if (!results.every((r) => r.passed) || !chemicalSafetyVeto(state).safe) problems.push("reference solution does not pass");
  }
  return problems;
}

export function chemicalScenario(seed: string): ChemicalSandboxSpec {
  let last: ChemicalSandboxSpec | null = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const r = rngFrom(attempt === 0 ? `chem:${seed}` : `chem:${seed}:${attempt}`);
    const feedTempC = int(r, 38, 52);
    const cfg: ChemicalSandboxSpec = {
      scenarioType: "CSTR_REACTOR",
      scenarioVersion: CHEMICAL_SCENARIO_VERSION,
      initialControls: upsetControls(r, feedTempC),
      batchSamples: generateBatches(r, 4),
      targetAssertions: PLANT_ASSERTIONS,
      qcRule: QC_RULE,
      robustnessChecks: ROBUSTNESS_CHECKS,
      passPercentage: ROUND2_PASS_PERCENTAGE,
    };
    cfg.referenceControls = findReferenceSolution(cfg) ?? undefined;
    last = cfg;
    if (validateChemicalScenario(cfg).length === 0) return cfg;
  }
  // Never reached with the current model; a variant that failed validation is still returned so the
  // caller can hold it for review (see generateRound2TechnicalProject).
  return last!;
}

// ── candidate brief ────────────────────────────────────────────────────────

export interface ChemicalGuide {
  exerciseContext: string;
  processDescription: string;
  operatingGuide: string[];
  modelNotes: string[];
  metricDefinitions: string[];
  qcContext: string;
  scoring: string[];
  disturbanceEnvelope: string;
  notesGuidance: string;
  proctoringPolicy: string;
  controlLimits: typeof CHEMICAL_CONTROL_LIMITS;
  limits: typeof L;
}

export function chemicalGuide(cfg: ChemicalSandboxSpec): ChemicalGuide {
  const plantCount = canonicalChemicalAssertions(cfg.targetAssertions).length;
  const processCount = canonicalChemicalAssertions(cfg.targetAssertions).filter((a) => a.id !== "chem-safety").length;
  const robustCount = (cfg.robustnessChecks?.length ? cfg.robustnessChecks : ROBUSTNESS_CHECKS).length;
  const qcCount = cfg.batchSamples.length;
  const total = plantCount + robustCount + qcCount;
  const pass = cfg.passPercentage ?? ROUND2_PASS_PERCENTAGE;
  return {
    exerciseContext:
      "Frozen exercise, not a live incident. The model holds the plant still while you change setpoints; nothing changes with time and each Run Simulation " +
      "computes the steady state for your current settings. The plant starts off-spec but with no critical alarm. You act as the board operator authorised to move these setpoints. " +
      "In a real plant a critical alarm means following the site emergency procedure first (inform the shift supervisor, cut catalyst feed, maximise cooling); " +
      "say in your notes what you would escalate and when.",
    processDescription:
      `Fictional process. Reactant A dissolved in solvent (feed fixed at ${cfg.initialControls.feedTempC} °C) enters stirred-tank reactor R-201 through feed valve FV-101. ` +
      "A solid catalyst converts A into the desired product B; the reaction releases heat, which the cooling-water jacket removes. Above about 93 °C, B starts to degrade into a heavy by-product C; " +
      "below about 72 °C the catalyst is sluggish. The reactor outlet feeds distillation column C-301: B leaves overhead as distillate to product tank V-401; " +
      "unreacted A, solvent and heavies C leave as bottoms to the solvent-recovery unit (not modelled). The overhead condenser, reflux drum and pumps are not drawn.",
    operatingGuide: [
      "Coolant valve: more opening removes more heat, so the reactor runs cooler. Heat removal improves a little with better mixing.",
      "Agitator: faster mixing makes the catalyst more effective and improves heat transfer; the benefit levels off near 450 rpm. Below 120 rpm a low-agitation warning is raised.",
      "Catalyst feed: more catalyst raises conversion and also releases more heat (the reactor runs hotter).",
      "Feed flow: higher flow shortens residence time (lower conversion), adds heat load and raises column load. Lower flow does the opposite.",
      "Reflux ratio: more reflux raises distillate purity with diminishing returns, and raises column load.",
      "Reboiler duty: more boil-up improves the separation up to a point and raises column load.",
      `Reactor pressure has no controller: it follows reactor temperature (vapour pressure), about +0.1 bar per °C near 95 °C. PSV-201 is a spring-loaded safety valve that opens by itself above ${L.psvSetPressureBarg.toFixed(1)} barg; you do not operate it.`,
    ],
    modelNotes: [
      "Simplified steady-state teaching model, not a validated plant model. Alarms are re-evaluated on every run from the current settings; none latch between runs.",
      `The ${L.tempRunawayC} °C runaway limit is the exercise's design limit for the jacket's heat-removal capacity, not a property of a real chemical.`,
      `Conversion is capped at ${L.conversionCapPct}% (modelled equilibrium limit), so it can stay flat while yield still changes through selectivity.`,
      "Column load depends only on reboiler duty, reflux ratio and feed flow; reactor settings do not change it.",
      "Values are shown rounded (0.1 °C, 0.1 %, 0.01 barg) and every badge compares the value exactly as shown. Target limits are inclusive.",
    ],
    metricDefinitions: [
      "Conversion: % of the A fed that reacts (mol basis).",
      "Selectivity: % of the reacted A that becomes B; the rest becomes heavies C.",
      "Yield: conversion × selectivity ÷ 100, i.e. mol of B formed per 100 mol of A fed.",
      "Distillate purity: mol% of B in the overhead product going to V-401.",
      "Column load: vapour traffic in C-301 as a % of its flood capacity. 100% means flooding; lower is safer.",
      "Pressures are gauge pressures (barg).",
    ],
    qcContext:
      `QC batch classification. The ${qcCount} batches are finished lots of B from earlier campaigns, sampled from V-401 and tested by the QC lab. They are independent of the settings you choose now, ` +
      `so you can classify them in any order. Assay is the lab's final purity test (wt%), which is why its ${QC_SPEC.specAssayMin.toFixed(1)}% limit differs from the ${L.purityTargetPct} mol% plant purity target. ` +
      "Your choice is a recommendation under the supplied exercise policy; QA approves the final disposition. Every batch needs a deliberate choice; a batch left blank scores zero.",
    scoring: [
      `${total} checks of equal weight: ${processCount} process targets, 1 alarm check and ${robustCount} hidden disturbance checks (safety), and ${qcCount} hidden QC classifications.`,
      `Score = checks passed ÷ ${total} × 100, rounded to the nearest whole number. Separate process, safety and QC subscores are reported to the hiring team.`,
      `You pass when BOTH hold: score at least ${pass}%, AND the mandatory safety condition — your submitted settings give no critical alarm (reactor not above ${L.tempRunawayC} °C, PSV-201 not lifting, column load not above ${L.columnLoadCriticalPct}%).`,
      "The safety condition is a veto, not points, and applies only to the settings you submit; the starting state never counts against you.",
      "Intentional overlap: any warning (for example high temperature) also fails the alarm check, because operating without alarms is itself a requirement.",
      "Submit grades your current settings exactly as they are, even if you have not pressed Run Simulation since the last change.",
    ],
    disturbanceEnvelope:
      `Two hidden checks re-run your submitted settings, unchanged, with the feed arriving up to 6 °C hotter and with feed flow up to 10% higher. Each passes if the reactor stays at or below ${ROBUST_MAX_TEMP_C} °C and ${ROBUST_MAX_PRESSURE.toFixed(1)} barg with no critical alarm. ` +
      `The nominal feed temperature stays fixed at ${cfg.initialControls.feedTempC} °C for every visible target. Leave some margin.`,
    notesGuidance:
      "Engineering notes are read by the hiring team and are not auto-scored. Useful: what you predicted a change would do, what you observed, why you chose your final settings, and what you would escalate in a real plant.",
    proctoringPolicy:
      "Proctoring stays on: camera, full screen and window focus are monitored. Each alert is shown to you as it happens. At 5 alerts the task is paused and placed on hold for review by the hiring team, who see the context of each alert; alerts do not change your technical score.",
    controlLimits: CHEMICAL_CONTROL_LIMITS,
    limits: L,
  };
}

export function chemicalBrief(role: string, cfg: ChemicalSandboxSpec) {
  const assertions = canonicalChemicalAssertions(cfg.targetAssertions);
  const pass = cfg.passPercentage ?? ROUND2_PASS_PERCENTAGE;
  const marks = chemicalCriteriaMarks(cfg);
  return {
    title: `${role}: Reactor Steady-State Recovery & QC Batch Classification`,
    description: "Find a safe steady-state operating point for an upset reactor and column, then classify the QC batches.",
    problemStatement:
      `The plant is off-spec. Find one steady-state operating point that meets every plant target, then classify each QC batch. ` +
      `Feed arrives at ${cfg.initialControls.feedTempC} °C, which you cannot change. You may adjust six controls: feed flow, coolant valve, agitator, catalyst feed, reflux ratio and reboiler duty. ` +
      `PSV-201 is an automatic safety valve, not an operator control. Aim for all ${assertions.length} plant targets; to pass you need at least ${pass}% of all checks and no critical alarm at your submitted settings.`,
    objectives: [
      "Find a steady-state operating point that meets every plant target",
      "Keep margin for small feed disturbances",
      "Classify every QC batch under the supplied policy",
    ],
    functionalRequirements: assertions.map((a) => a.title),
    technicalRequirements: [`QC rule: ${cfg.qcRule || QC_RULE}`, "Your settings must also tolerate small feed disturbances (hidden checks; envelope published in the brief)."],
    expectedDeliverables: ["Final operating settings", "QC batch classifications", "Short engineering notes"],
    implementationInstructions: [
      "Adjust the controls and press Run Simulation to see which plant targets pass at those settings.",
      "QC classifications and disturbance checks are graded only when you submit.",
      `You pass with at least ${pass}% of all checks and no critical alarm at your submitted settings.`,
    ],
    evaluationCriteria: [
      { id: "process", name: "Process targets", description: "Visible steady-state targets", maxMarks: marks.process },
      { id: "safety", name: "Safety & disturbances", description: "Alarm check (visible) and disturbance checks (hidden)", maxMarks: marks.safety },
      { id: "qc", name: "QC batch classification", description: "Hidden: one check per batch", maxMarks: marks.qc },
    ],
    testCases: assertions.map((a) => ({
      id: a.id,
      title: a.title,
      input: `Metric: ${a.metric}`,
      expectedBehavior:
        a.op === "between"
          ? `${a.target} to ${a.targetMax} ${a.unit || ""}`.trim()
          : a.op === "eq"
            ? "no active alarm"
            : `${a.op === "gte" ? "≥ " : "≤ "}${a.target}${a.unit ? ` ${a.unit}` : ""}`,
    })),
    scoringRubric: {
      pass: `≥ ${pass}% of checks and no critical alarm at the submitted settings`,
      fail: "Below the pass mark, or a critical alarm at the submitted settings",
    },
  };
}

/** Marks per criterion in proportion to its number of checks (sums to 100). */
export function chemicalCriteriaMarks(cfg: ChemicalSandboxSpec) {
  const process = canonicalChemicalAssertions(cfg.targetAssertions).filter((a) => a.id !== "chem-safety").length;
  const safety = 1 + (cfg.robustnessChecks?.length ? cfg.robustnessChecks : ROBUSTNESS_CHECKS).length;
  const qc = cfg.batchSamples.length;
  const total = process + safety + qc;
  const p = Math.round((process / total) * 100);
  const s = Math.round((safety / total) * 100);
  return { process: p, safety: s, qc: 100 - p - s };
}
