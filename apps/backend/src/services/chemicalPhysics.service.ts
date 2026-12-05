/**
 * Chemical Sandbox State-Machine Physics Engine & Assertion Evaluator.
 * Models coupled CSTR exothermic reaction kinetics, cooling jacket heat removal,
 * distillation column separation efficiency, hydraulic flooding, and QC batch disposition.
 */

export interface ChemicalControlInputs {
  feedFlowLpm: number;
  feedTempC: number;
  coolantValvePct: number;
  agitatorRpm: number;
  catalystDoseGpm: number;
  refluxRatio: number;
  reboilerDutyKw: number;
  reliefValvePct: number;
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

export interface ChemicalSimulationState {
  reactorTempC: number;
  reactorPressureBar: number;
  conversionPct: number;
  yieldPct: number;
  selectivityPct: number;
  overheadPurityPct: number;
  bottomsPurityPct: number;
  columnDeltaPBar: number;
  floodingPct: number;
  heatDutyKw: number;
  safetyStatus: "SAFE" | "WARNING" | "RUNAWAY_RISK";
  alarms: string[];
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

export const DEFAULT_CHEMICAL_CONTROLS: ChemicalControlInputs = {
  feedFlowLpm: 55,
  feedTempC: 45,
  coolantValvePct: 40,
  agitatorRpm: 220,
  catalystDoseGpm: 18,
  refluxRatio: 2.2,
  reboilerDutyKw: 210,
  reliefValvePct: 10,
  batchDecisions: {},
};

export const DEFAULT_CHEMICAL_BATCH_SAMPLES: ChemicalBatchSample[] = [
  {
    batchId: "BATCH-2401",
    product: "API-Solvent Grade A",
    assayPct: 99.4,
    moisturePct: 0.12,
    impurityPpm: 45,
    specAssayMin: 99.0,
    specMoistureMax: 0.25,
    specImpurityMax: 100,
    expectedDecision: "RELEASE",
  },
  {
    batchId: "BATCH-2402",
    product: "API-Solvent Grade A",
    assayPct: 97.6,
    moisturePct: 0.42,
    impurityPpm: 135,
    specAssayMin: 99.0,
    specMoistureMax: 0.25,
    specImpurityMax: 100,
    expectedDecision: "REWORK",
  },
  {
    batchId: "BATCH-2403",
    product: "API-Solvent Grade A",
    assayPct: 94.1,
    moisturePct: 0.95,
    impurityPpm: 680,
    specAssayMin: 99.0,
    specMoistureMax: 0.25,
    specImpurityMax: 100,
    expectedDecision: "QUARANTINE",
  },
];

export const DEFAULT_CHEMICAL_ASSERTIONS: ChemicalStateAssertion[] = [
  {
    id: "chem-temp",
    title: "Reactor Jacket Thermal Control (78°C – 92°C)",
    metric: "reactorTempC",
    op: "between",
    target: 78,
    targetMax: 92,
    unit: "°C",
  },
  {
    id: "chem-pressure",
    title: "Vessel Pressure Below Relief Limit (≤ 3.6 bar)",
    metric: "reactorPressureBar",
    op: "lte",
    target: 3.6,
    unit: "bar",
  },
  {
    id: "chem-purity",
    title: "Distillate Overhead Purity (≥ 98.5%)",
    metric: "overheadPurityPct",
    op: "gte",
    target: 98.5,
    unit: "%",
  },
  {
    id: "chem-yield",
    title: "Overall Process Yield (≥ 84%)",
    metric: "yieldPct",
    op: "gte",
    target: 84,
    unit: "%",
  },
  {
    id: "chem-flood",
    title: "Column Hydraulic Flooding Margin (≤ 78%)",
    metric: "floodingPct",
    op: "lte",
    target: 78,
    unit: "%",
  },
  {
    id: "chem-safety",
    title: "Zero Active Thermal Runaway / Safety Alarms",
    metric: "safetyStatus",
    op: "eq",
    target: "SAFE",
  },
  {
    id: "chem-qc",
    title: "QC Batch Disposition Accuracy (100%)",
    metric: "batchQcScore",
    op: "gte",
    target: 100,
    unit: "%",
  },
];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function simulateChemicalPlantState(
  rawInputs: Partial<ChemicalControlInputs> | null | undefined,
  batchSamples: ChemicalBatchSample[] = DEFAULT_CHEMICAL_BATCH_SAMPLES,
  assertions: ChemicalStateAssertion[] = DEFAULT_CHEMICAL_ASSERTIONS,
): { state: ChemicalSimulationState; assertionResults: ChemicalAssertionResult[] } {
  const inputs: ChemicalControlInputs = {
    feedFlowLpm: clamp(Number(rawInputs?.feedFlowLpm ?? DEFAULT_CHEMICAL_CONTROLS.feedFlowLpm), 5, 120),
    feedTempC: clamp(Number(rawInputs?.feedTempC ?? DEFAULT_CHEMICAL_CONTROLS.feedTempC), 15, 100),
    coolantValvePct: clamp(Number(rawInputs?.coolantValvePct ?? DEFAULT_CHEMICAL_CONTROLS.coolantValvePct), 0, 100),
    agitatorRpm: clamp(Number(rawInputs?.agitatorRpm ?? DEFAULT_CHEMICAL_CONTROLS.agitatorRpm), 30, 650),
    catalystDoseGpm: clamp(Number(rawInputs?.catalystDoseGpm ?? DEFAULT_CHEMICAL_CONTROLS.catalystDoseGpm), 0, 60),
    refluxRatio: clamp(Number(rawInputs?.refluxRatio ?? DEFAULT_CHEMICAL_CONTROLS.refluxRatio), 0.3, 7.0),
    reboilerDutyKw: clamp(Number(rawInputs?.reboilerDutyKw ?? DEFAULT_CHEMICAL_CONTROLS.reboilerDutyKw), 30, 450),
    reliefValvePct: clamp(Number(rawInputs?.reliefValvePct ?? DEFAULT_CHEMICAL_CONTROLS.reliefValvePct), 0, 100),
    batchDecisions: rawInputs?.batchDecisions || {},
  };

  // Residence time & mixing factor
  const residenceFactor = clamp(65 / Math.max(15, inputs.feedFlowLpm), 0.4, 2.0);
  const mixingEfficiency = clamp(0.65 + (inputs.agitatorRpm - 100) / 700, 0.5, 1.05);

  // Exothermic heat generation vs coolant jacket removal
  const reactionHeatKw =
    inputs.catalystDoseGpm * 3.8 * mixingEfficiency +
    inputs.feedFlowLpm * 0.85;
  const coolantRemovalKw =
    inputs.coolantValvePct * 2.15 * (0.7 + 0.3 * mixingEfficiency);
  const netHeatKw = reactionHeatKw - coolantRemovalKw;

  const reactorTempC = round1(
    clamp(inputs.feedTempC + 36 + netHeatKw * 0.42 + (residenceFactor - 1) * 8, 28, 145),
  );

  // Arrhenius-like conversion curve peaking around 82-90°C; degrades at extreme temp due to side reactions
  const rawConversion =
    45 +
    inputs.catalystDoseGpm * 1.45 * mixingEfficiency +
    (reactorTempC - 55) * 0.68 +
    (residenceFactor - 0.8) * 14;
  const conversionPct = round1(clamp(rawConversion, 12, 98.5));

  // Selectivity drops if reactor temp exceeds 94°C (thermal cracking / side-products)
  const overTempPenalty = Math.max(0, reactorTempC - 93) * 1.45;
  const underTempPenalty = Math.max(0, 72 - reactorTempC) * 0.4;
  const selectivityPct = round1(clamp(97.5 - overTempPenalty - underTempPenalty, 45, 98.5));

  const yieldPct = round1(clamp((conversionPct * selectivityPct) / 100, 10, 96));

  // Vessel pressure increases with vapor pressure (temp) and drops with relief valve opening
  const vaporPressureBar = 1.05 + Math.pow(Math.max(0, reactorTempC - 40) / 38, 1.7);
  const reliefDropBar = (inputs.reliefValvePct / 100) * 1.35;
  const reactorPressureBar = round1(clamp(vaporPressureBar - reliefDropBar, 1.0, 6.8));

  // Distillation column separation & hydraulics
  const boilupFactor = clamp(inputs.reboilerDutyKw / Math.max(80, inputs.feedFlowLpm * 3.2), 0.4, 2.2);
  const refluxBonus = Math.log1p(inputs.refluxRatio) * 5.2;
  const feedPurityPenalty = Math.max(0, 90 - selectivityPct) * 0.32;
  const overheadPurityPct = round1(
    clamp(88.5 + refluxBonus + Math.min(boilupFactor, 1.35) * 3.1 - feedPurityPenalty, 72, 99.9),
  );
  const bottomsPurityPct = round1(clamp(91 + Math.min(boilupFactor, 1.4) * 4.2 - inputs.refluxRatio * 0.5, 70, 99.2));

  // Hydraulic flooding % driven by vapor traffic (reboiler duty + reflux ratio)
  const floodingPct = round1(
    clamp((inputs.reboilerDutyKw / 4.2) * (0.72 + inputs.refluxRatio * 0.11) + (inputs.feedFlowLpm - 50) * 0.25, 18, 108),
  );
  const columnDeltaPBar = round1(clamp(0.12 + (floodingPct / 100) * 0.68, 0.1, 1.2));

  // Alarms & safety state machine
  const alarms: string[] = [];
  if (reactorTempC >= 102) alarms.push("CRITICAL: Thermal runaway risk (T > 102°C)");
  else if (reactorTempC > 94) alarms.push("HIGH TEMP: Reactor jacket approaching upper thermal limit");
  if (reactorTempC < 65) alarms.push("LOW TEMP: Incomplete catalyst activation (< 65°C)");
  if (reactorPressureBar > 4.0) alarms.push("CRITICAL: Over-pressure excursion (> 4.0 bar)");
  else if (reactorPressureBar > 3.6) alarms.push("HIGH PRESSURE: Open pressure relief or increase cooling");
  if (floodingPct > 85) alarms.push("CRITICAL: Distillation column hydraulic flooding (> 85%)");
  else if (floodingPct > 78) alarms.push("WARN: Column approaching flooding limit");
  if (inputs.agitatorRpm < 120) alarms.push("LOW MIXING: Agitator RPM insufficient for homogeneous heat transfer");

  const safetyStatus: "SAFE" | "WARNING" | "RUNAWAY_RISK" =
    reactorTempC >= 102 || reactorPressureBar > 4.0 || floodingPct > 85
      ? "RUNAWAY_RISK"
      : alarms.length > 0
      ? "WARNING"
      : "SAFE";

  // QC Batch evaluation
  const decisions = inputs.batchDecisions || {};
  let batchCorrectCount = 0;
  for (const sample of batchSamples) {
    if (decisions[sample.batchId] === sample.expectedDecision) {
      batchCorrectCount++;
    }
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
    alarms,
    batchQcScore,
    batchCorrectCount,
    batchTotalCount: batchSamples.length,
  };

  const assertionResults: ChemicalAssertionResult[] = assertions.map((a) => {
    const rawVal = state[a.metric];
    const unit = a.unit ? ` ${a.unit}` : "";
    let passed = false;
    let expected = String(a.target);

    if (a.op === "eq") {
      passed = String(rawVal) === String(a.target);
      expected = String(a.target);
    } else if (a.op === "gte") {
      passed = Number(rawVal) >= Number(a.target);
      expected = `≥ ${a.target}${unit}`;
    } else if (a.op === "lte") {
      passed = Number(rawVal) <= Number(a.target);
      expected = `≤ ${a.target}${unit}`;
    } else if (a.op === "between") {
      const maxVal = Number(a.targetMax ?? a.target);
      passed = Number(rawVal) >= Number(a.target) && Number(rawVal) <= maxVal;
      expected = `${a.target} – ${maxVal}${unit}`;
    }

    return {
      id: a.id,
      title: a.title,
      passed,
      actual: `${rawVal}${unit}`,
      expected,
    };
  });

  return { state, assertionResults };
}
