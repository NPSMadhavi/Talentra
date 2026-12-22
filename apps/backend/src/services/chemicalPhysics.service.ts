/**
 * Chemical Process & QC Lab: simplified steady-state plant model and target checks.
 *
 * Fictional exercise process: reactant A → product B (exothermic, solid catalyst) in stirred tank
 * R-201; above ~93 °C B degrades to heavy by-product C. Column C-301 takes B overhead (distillate,
 * to product tank V-401); unreacted A, solvent and heavies leave as bottoms to recovery.
 *
 * Rules that the brief, alarms, badges and grader all share (one source: CHEMICAL_LIMITS):
 *  - Each run is a steady state for the given settings. Nothing changes with time, nothing latches.
 *  - Values are rounded for display (°C/% to 0.1, pressure to 0.01 barg) and every comparison uses
 *    the rounded value, so a badge never disagrees with the number shown next to it.
 *  - Target limits are inclusive (≤, ≥, between). Alarms use strict "above"/"below".
 *  - PSV-201 is an automatic spring-loaded safety valve (set 4.0 barg). It is not an operator
 *    control and no setting of it is ever scored.
 */

export interface ChemicalControlInputs {
  feedFlowLpm: number;
  feedTempC: number;
  coolantValvePct: number;
  agitatorRpm: number;
  catalystDoseGpm: number;
  refluxRatio: number;
  reboilerDutyKw: number;
  /** Legacy field (PSV-201 used to be a slider). Ignored by the model: the PSV is automatic. */
  reliefValvePct?: number;
  batchDecisions?: Record<string, "RELEASE" | "QUARANTINE" | "REWORK">;
}

export interface ChemicalStateAssertion {
  id: string;
  title: string;
  metric:
    | "reactorTempC"
    | "reactorPressureBar"
    | "conversionPct"
    | "yieldPct"
    | "overheadPurityPct"
    | "floodingPct"
    | "safetyStatus"
    | "batchQcScore";
  op: "gte" | "lte" | "between" | "eq";
  target: number | string;
  targetMax?: number;
  unit?: string;
}

export interface ChemicalBatchSample {
  batchId: string;
  product: string;
  assayPct: number;
  moisturePct: number;
  impurityPpm: number;
  specAssayMin: number;
  specMoistureMax: number;
  specImpurityMax: number;
  expectedDecision: "RELEASE" | "QUARANTINE" | "REWORK";
}

export type ChemicalAlarmLevel = "CRITICAL" | "WARNING";

export interface ChemicalAlarm {
  code: "RUNAWAY" | "PSV_LIFT" | "FLOODING" | "HIGH_TEMP" | "HIGH_PRESSURE" | "HIGH_COLUMN_LOAD" | "LOW_TEMP" | "LOW_AGITATION";
  level: ChemicalAlarmLevel;
  message: string;
}

export interface ChemicalSimulationState {
  reactorTempC: number;
  /** Reactor pressure, barg (gauge). */
  reactorPressureBar: number;
  conversionPct: number;
  yieldPct: number;
  selectivityPct: number;
  overheadPurityPct: number;
  bottomsPurityPct: number;
  columnDeltaPBar: number;
  /** Column vapour load as % of flood capacity (100% = flooding; lower is safer). */
  floodingPct: number;
  heatDutyKw: number;
  /** SAFE: no alarm. WARNING: warnings only. CRITICAL: at least one critical alarm (see criticalAlarms). */
  safetyStatus: "SAFE" | "WARNING" | "CRITICAL";
  /** Alarm messages, critical first (kept as strings for older screens). */
  alarms: string[];
  alarmDetails: ChemicalAlarm[];
  criticalAlarms: string[];
  /** PSV-201 state: CLOSED, or LIFTING when reactor pressure is above its set pressure. */
  psvStatus: "CLOSED" | "LIFTING";
  batchQcScore: number;
  batchCorrectCount: number;
  batchTotalCount: number;
}

export interface ChemicalAssertionResult {
  id: string;
  title: string;
  passed: boolean;
  actual: string;
  expected: string;
}

/** Every limit the brief, alarm list, target badges and grader use. */
export const CHEMICAL_LIMITS = {
  tempTargetMinC: 78,
  tempTargetMaxC: 92,
  /** Warning when the reactor is above this. */
  tempHighAlarmC: 94,
  /** Critical runaway alarm when the reactor is above this (exercise design limit for heat removal). */
  tempRunawayC: 102,
  /** Warning when the reactor is below this (catalyst barely active). */
  tempLowAlarmC: 65,
  /** Operating pressure limit: target P ≤ this; high-pressure warning when above it. */
  pressureTargetBarg: 3.6,
  /** PSV-201 set pressure: the valve lifts by itself (critical alarm) when P is above this. */
  psvSetPressureBarg: 4.0,
  purityTargetPct: 98.5,
  yieldTargetPct: 84,
  /** Target column load ≤ this % of flood capacity; warning above it. */
  columnLoadTargetPct: 78,
  /** Critical flooding alarm above this % of flood capacity. */
  columnLoadCriticalPct: 85,
  /** Low-agitation warning below this. */
  minAgitatorRpm: 120,
  /** Conversion is capped here (modelled equilibrium limit). */
  conversionCapPct: 98.5,
} as const;

/** Candidate controls: range, step and unit. The UI, generator, reference solver and grader share these. */
export const CHEMICAL_CONTROL_LIMITS = {
  feedFlowLpm: { label: "Feed flow (FV-101)", min: 15, max: 100, step: 1, unit: "L/min" },
  coolantValvePct: { label: "Coolant valve (jacket cooling water)", min: 0, max: 100, step: 1, unit: "% open" },
  agitatorRpm: { label: "Agitator speed", min: 60, max: 550, step: 10, unit: "rpm" },
  catalystDoseGpm: { label: "Catalyst feed", min: 5, max: 45, step: 1, unit: "g/min" },
  refluxRatio: { label: "Reflux ratio (L/D)", min: 0.5, max: 5.5, step: 0.1, unit: "" },
  reboilerDutyKw: { label: "Reboiler duty", min: 60, max: 380, step: 5, unit: "kW" },
} as const;

export type ChemicalControlKey = keyof typeof CHEMICAL_CONTROL_LIMITS;
export const CHEMICAL_CONTROL_KEYS = Object.keys(CHEMICAL_CONTROL_LIMITS) as ChemicalControlKey[];

export const DEFAULT_CHEMICAL_CONTROLS: ChemicalControlInputs = {
  feedFlowLpm: 55,
  feedTempC: 45,
  coolantValvePct: 40,
  agitatorRpm: 220,
  catalystDoseGpm: 18,
  refluxRatio: 2.2,
  reboilerDutyKw: 210,
  batchDecisions: {},
};

export const DEFAULT_CHEMICAL_BATCH_SAMPLES: ChemicalBatchSample[] = [
  { batchId: "BATCH-2401", product: "Product B (finished lot)", assayPct: 99.4, moisturePct: 0.12, impurityPpm: 45, specAssayMin: 99.0, specMoistureMax: 0.25, specImpurityMax: 100, expectedDecision: "RELEASE" },
  { batchId: "BATCH-2402", product: "Product B (finished lot)", assayPct: 97.6, moisturePct: 0.42, impurityPpm: 135, specAssayMin: 99.0, specMoistureMax: 0.25, specImpurityMax: 100, expectedDecision: "REWORK" },
  { batchId: "BATCH-2403", product: "Product B (finished lot)", assayPct: 94.1, moisturePct: 0.95, impurityPpm: 680, specAssayMin: 99.0, specMoistureMax: 0.25, specImpurityMax: 100, expectedDecision: "QUARANTINE" },
];

const L = CHEMICAL_LIMITS;

/** Canonical plant targets. Older stored tasks are re-mapped to these by id. */
export const DEFAULT_CHEMICAL_ASSERTIONS: ChemicalStateAssertion[] = [
  {
    id: "chem-temp",
    title: `Reactor temperature TI-201 between ${L.tempTargetMinC} and ${L.tempTargetMaxC} °C`,
    metric: "reactorTempC",
    op: "between",
    target: L.tempTargetMinC,
    targetMax: L.tempTargetMaxC,
    unit: "°C",
  },
  {
    id: "chem-pressure",
    title: `Reactor pressure PI-201 at or below ${L.pressureTargetBarg} barg (operating limit)`,
    metric: "reactorPressureBar",
    op: "lte",
    target: L.pressureTargetBarg,
    unit: "barg",
  },
  {
    id: "chem-purity",
    title: `Distillate purity (mol% B, overhead) at or above ${L.purityTargetPct}%`,
    metric: "overheadPurityPct",
    op: "gte",
    target: L.purityTargetPct,
    unit: "%",
  },
  {
    id: "chem-yield",
    title: `Reactor yield of B at or above ${L.yieldTargetPct}% (mol B per 100 mol A fed)`,
    metric: "yieldPct",
    op: "gte",
    target: L.yieldTargetPct,
    unit: "%",
  },
  {
    id: "chem-flood",
    title: `Column load at or below ${L.columnLoadTargetPct}% of flood capacity`,
    metric: "floodingPct",
    op: "lte",
    target: L.columnLoadTargetPct,
    unit: "% of flood",
  },
  {
    id: "chem-safety",
    title: "No active process alarm (warnings included)",
    metric: "safetyStatus",
    op: "eq",
    target: "SAFE",
  },
  {
    id: "chem-qc",
    title: "QC batch classification accuracy (100%)",
    metric: "batchQcScore",
    op: "gte",
    target: 100,
    unit: "%",
  },
];

const CANONICAL_BY_ID = new Map(DEFAULT_CHEMICAL_ASSERTIONS.map((a) => [a.id, a]));

/** Replace stored assertions with the current definitions (same id → same metric, new wording); plant targets when missing. */
export function canonicalChemicalAssertions(stored: ChemicalStateAssertion[] | null | undefined): ChemicalStateAssertion[] {
  const list = Array.isArray(stored) && stored.length ? stored : DEFAULT_CHEMICAL_ASSERTIONS;
  return list.filter((a) => a.metric !== "batchQcScore").map((a) => CANONICAL_BY_ID.get(a.id) ?? a);
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

function num(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** Reactor pressure (barg) from the vapour pressure of the boiling mixture: ~ +0.1 bar per °C near 95 °C. */
function unrelievedPressureBarg(reactorTempC: number): number {
  return 1.0 + Math.pow(Math.max(0, reactorTempC - 40) / 31.8, 1.8);
}

export function simulateChemicalPlantState(
  rawInputs: Partial<ChemicalControlInputs> | null | undefined,
  batchSamples: ChemicalBatchSample[] = DEFAULT_CHEMICAL_BATCH_SAMPLES,
  assertions: ChemicalStateAssertion[] = DEFAULT_CHEMICAL_ASSERTIONS,
): { state: ChemicalSimulationState; assertionResults: ChemicalAssertionResult[] } {
  const d = DEFAULT_CHEMICAL_CONTROLS;
  // Physical clamps are wider than the candidate ranges so disturbance checks (e.g. +10% flow) still compute.
  const inputs = {
    feedFlowLpm: clamp(num(rawInputs?.feedFlowLpm, d.feedFlowLpm), 5, 130),
    feedTempC: clamp(num(rawInputs?.feedTempC, d.feedTempC), 15, 100),
    coolantValvePct: clamp(num(rawInputs?.coolantValvePct, d.coolantValvePct), 0, 100),
    agitatorRpm: clamp(num(rawInputs?.agitatorRpm, d.agitatorRpm), 30, 650),
    catalystDoseGpm: clamp(num(rawInputs?.catalystDoseGpm, d.catalystDoseGpm), 0, 60),
    refluxRatio: clamp(num(rawInputs?.refluxRatio, d.refluxRatio), 0.3, 7.0),
    reboilerDutyKw: clamp(num(rawInputs?.reboilerDutyKw, d.reboilerDutyKw), 30, 450),
    batchDecisions: rawInputs?.batchDecisions || {},
  };

  // Residence time (feed flow) and mixing (agitator; benefit levels off near 450 rpm).
  const residenceFactor = clamp(65 / Math.max(15, inputs.feedFlowLpm), 0.4, 2.0);
  const mixingEfficiency = clamp(0.65 + (inputs.agitatorRpm - 100) / 700, 0.5, 1.05);

  // Heat released by the reaction (catalyst, mixing, feed) vs heat removed by the cooling jacket.
  const reactionHeatKw = inputs.catalystDoseGpm * 3.8 * mixingEfficiency + inputs.feedFlowLpm * 0.85;
  const coolantRemovalKw = inputs.coolantValvePct * 2.15 * (0.7 + 0.3 * mixingEfficiency);
  const netHeatKw = reactionHeatKw - coolantRemovalKw;

  const reactorTempC = round1(clamp(inputs.feedTempC + 36 + netHeatKw * 0.42 + (residenceFactor - 1) * 8, 28, 145));

  // Conversion of A: rises with catalyst, mixing, temperature and residence time; capped (equilibrium).
  const rawConversion =
    45 + inputs.catalystDoseGpm * 1.45 * mixingEfficiency + (reactorTempC - 55) * 0.68 + (residenceFactor - 0.8) * 14;
  const conversionPct = round1(clamp(rawConversion, 12, L.conversionCapPct));

  // Selectivity to B: B degrades above ~93 °C; the catalyst is sluggish below ~72 °C.
  const overTempPenalty = Math.max(0, reactorTempC - 93) * 1.45;
  const underTempPenalty = Math.max(0, 72 - reactorTempC) * 0.4;
  const selectivityPct = round1(clamp(97.5 - overTempPenalty - underTempPenalty, 45, 98.5));

  const yieldPct = round1(clamp((conversionPct * selectivityPct) / 100, 10, 96));

  // Pressure follows temperature. PSV-201 lifts by itself above its set pressure and limits the rise.
  const unrelieved = round2(unrelievedPressureBarg(reactorTempC));
  const psvLifting = unrelieved > L.psvSetPressureBarg;
  const reactorPressureBar = round2(
    psvLifting
      ? Math.max(L.psvSetPressureBarg + 0.01, L.psvSetPressureBarg + Math.min(0.3, (unrelieved - L.psvSetPressureBarg) * 0.2))
      : clamp(unrelieved, 0, 6.8),
  );

  // Column C-301: purity from reflux and boil-up, less if the reactor makes heavies. Load depends
  // only on reboiler duty, reflux ratio and feed flow.
  const boilupFactor = clamp(inputs.reboilerDutyKw / Math.max(80, inputs.feedFlowLpm * 3.2), 0.4, 2.2);
  const refluxBonus = Math.log1p(inputs.refluxRatio) * 5.2;
  const feedPurityPenalty = Math.max(0, 90 - selectivityPct) * 0.32;
  const overheadPurityPct = round1(clamp(88.5 + refluxBonus + Math.min(boilupFactor, 1.35) * 3.1 - feedPurityPenalty, 72, 99.9));
  const bottomsPurityPct = round1(clamp(91 + Math.min(boilupFactor, 1.4) * 4.2 - inputs.refluxRatio * 0.5, 70, 99.2));

  const floodingPct = round1(
    clamp((inputs.reboilerDutyKw / 4.2) * (0.72 + inputs.refluxRatio * 0.11) + (inputs.feedFlowLpm - 50) * 0.25, 18, 108),
  );
  const columnDeltaPBar = round2(clamp(0.12 + (floodingPct / 100) * 0.68, 0.1, 1.2));

  // Alarms: each has its own rule and its own message. Critical ones are listed first.
  const alarmDetails: ChemicalAlarm[] = [];
  if (reactorTempC > L.tempRunawayC) {
    alarmDetails.push({ code: "RUNAWAY", level: "CRITICAL", message: `RUNAWAY RISK: reactor TI-201 ${reactorTempC} °C is above ${L.tempRunawayC} °C` });
  }
  if (psvLifting) {
    alarmDetails.push({
      code: "PSV_LIFT",
      level: "CRITICAL",
      message: `PSV-201 LIFTING: reactor pressure rose above its ${L.psvSetPressureBarg.toFixed(1)} barg set pressure and the safety valve opened automatically`,
    });
  }
  if (floodingPct > L.columnLoadCriticalPct) {
    alarmDetails.push({ code: "FLOODING", level: "CRITICAL", message: `COLUMN FLOODING: C-301 load ${floodingPct}% of flood capacity is above ${L.columnLoadCriticalPct}%` });
  }
  if (reactorTempC > L.tempHighAlarmC && reactorTempC <= L.tempRunawayC) {
    alarmDetails.push({ code: "HIGH_TEMP", level: "WARNING", message: `HIGH TEMPERATURE: reactor TI-201 ${reactorTempC} °C is above ${L.tempHighAlarmC} °C` });
  }
  if (reactorPressureBar > L.pressureTargetBarg && !psvLifting) {
    alarmDetails.push({ code: "HIGH_PRESSURE", level: "WARNING", message: `HIGH PRESSURE: reactor PI-201 ${reactorPressureBar.toFixed(2)} barg is above ${L.pressureTargetBarg} barg` });
  }
  if (floodingPct > L.columnLoadTargetPct && floodingPct <= L.columnLoadCriticalPct) {
    alarmDetails.push({ code: "HIGH_COLUMN_LOAD", level: "WARNING", message: `HIGH COLUMN LOAD: C-301 at ${floodingPct}% of flood capacity, above ${L.columnLoadTargetPct}%` });
  }
  if (reactorTempC < L.tempLowAlarmC) {
    alarmDetails.push({ code: "LOW_TEMP", level: "WARNING", message: `LOW TEMPERATURE: reactor TI-201 ${reactorTempC} °C is below ${L.tempLowAlarmC} °C (catalyst barely active)` });
  }
  if (inputs.agitatorRpm < L.minAgitatorRpm) {
    alarmDetails.push({ code: "LOW_AGITATION", level: "WARNING", message: `LOW AGITATION: agitator below ${L.minAgitatorRpm} rpm, poor mixing and heat transfer` });
  }
  const criticalAlarms = alarmDetails.filter((a) => a.level === "CRITICAL").map((a) => a.message);
  const safetyStatus: ChemicalSimulationState["safetyStatus"] = criticalAlarms.length ? "CRITICAL" : alarmDetails.length ? "WARNING" : "SAFE";

  // QC batch classification
  const decisions = inputs.batchDecisions || {};
  let batchCorrectCount = 0;
  for (const sample of batchSamples) {
    if (decisions[sample.batchId] === sample.expectedDecision) batchCorrectCount++;
  }
  const batchQcScore = batchSamples.length > 0 ? Math.round((batchCorrectCount / batchSamples.length) * 100) : 100;

  const state: ChemicalSimulationState = {
    reactorTempC,
    reactorPressureBar,
    conversionPct,
    yieldPct,
    selectivityPct,
    overheadPurityPct,
    bottomsPurityPct,
    columnDeltaPBar,
    floodingPct,
    heatDutyKw: round1(Math.abs(netHeatKw)),
    safetyStatus,
    alarms: alarmDetails.map((a) => a.message),
    alarmDetails,
    criticalAlarms,
    psvStatus: psvLifting ? "LIFTING" : "CLOSED",
    batchQcScore,
    batchCorrectCount,
    batchTotalCount: batchSamples.length,
  };

  const fmt = (metric: ChemicalStateAssertion["metric"], v: unknown) =>
    metric === "reactorPressureBar" && typeof v === "number" ? v.toFixed(2) : String(v);

  const assertionResults: ChemicalAssertionResult[] = assertions.map((stored) => CANONICAL_BY_ID.get(stored.id) ?? stored).map((a) => {
    const rawVal = state[a.metric];
    const unit = a.unit ? ` ${a.unit}` : "";
    let passed = false;
    let expected = String(a.target);

    if (a.op === "eq") {
      passed = String(rawVal) === String(a.target);
      expected = a.metric === "safetyStatus" ? "no alarm" : String(a.target);
    } else if (a.op === "gte") {
      passed = Number(rawVal) >= Number(a.target);
      expected = `≥ ${a.target}${unit}`;
    } else if (a.op === "lte") {
      passed = Number(rawVal) <= Number(a.target);
      expected = `≤ ${a.target}${unit}`;
    } else if (a.op === "between") {
      const maxVal = Number(a.targetMax ?? a.target);
      passed = Number(rawVal) >= Number(a.target) && Number(rawVal) <= maxVal;
      expected = `${a.target} to ${maxVal}${unit}`;
    }

    const actual =
      a.metric === "safetyStatus"
        ? alarmDetails.length === 0
          ? "no alarm"
          : `${alarmDetails.length} active (${alarmDetails.map((x) => x.code.replaceAll("_", " ").toLowerCase()).join(", ")})`
        : `${fmt(a.metric, rawVal)}${unit}`;

    return { id: a.id, title: a.title, passed, actual, expected };
  });

  return { state, assertionResults };
}
