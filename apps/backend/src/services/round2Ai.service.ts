/**
 * Round 2 live task: generation, candidate-safe view and test-case grading.
 *
 *  IT:       console program checked against stdin/stdout test cases (codeRunner).
 *  CHEMICAL: plant-control + QC simulation checked against state assertions.
 *
 * Grading is decided by test results only; the AI review is feedback for staff.
 */
import type { ResumeSummary } from "@verity/shared";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { callAiJson } from "./ai.service.js";
import { canonicalChemicalAssertions, type ChemicalControlInputs } from "./chemicalPhysics.service.js";
import {
  CHEMICAL_SCENARIO_VERSION,
  QC_RULE as QC_RULE_TEXT,
  ROBUSTNESS_CHECKS,
  chemicalBrief,
  chemicalGuide,
  chemicalSafetyVeto,
  chemicalScenario,
  evaluateChemicalChecks,
  validateChemicalScenario,
  type ChemicalRobustnessCheck,
  type ChemicalSandboxSpec,
} from "./chemicalTask.service.js";
import { isCodeLanguage, LANGUAGE_LABELS, runCodeTests, type CodeLanguage, type CodeRunSummary, type CodeTestStatus } from "./codeRunner.service.js";
import {
  generateCodingTask,
  ROUND2_PASS_PERCENTAGE,
  type CodingChallenge,
} from "./codingChallenge.service.js";

export type ItSandboxRuntime = "node" | "typescript" | "python" | "java" | "react";

export interface Round2Criterion {
  id: string;
  name: string;
  description: string;
  maxMarks: number;
}

export interface Round2TestCase {
  id: string;
  title: string;
  input: string;
  expectedBehavior: string;
  hidden?: boolean;
}

export interface Round2OrchestratorProfile {
  domain: "IT" | "CHEMICAL";
  sandboxEngine: "IT_SANDBOX" | "CHEMICAL_SANDBOX";
  seniority: "JUNIOR" | "MID" | "SENIOR" | "PRINCIPAL";
  stackOrUnitOps: string[];
  runtime?: ItSandboxRuntime;
}

export type { ChemicalRobustnessCheck };

export interface Round2TaskSpec {
  domain: "IT" | "CHEMICAL";
  orchestratorProfile?: Round2OrchestratorProfile;
  itSandbox?: { runtime: ItSandboxRuntime; runnerMode: "LOCAL_PROCESS"; entryFile: string };
  codingChallenge?: CodingChallenge;
  chemicalSandbox?: ChemicalSandboxSpec;
  title: string;
  description: string;
  problemStatement: string;
  objectives: string[];
  functionalRequirements: string[];
  technicalRequirements: string[];
  requiredTechnologies: string[];
  expectedDeliverables: string[];
  implementationInstructions: string[];
  evaluationCriteria: Round2Criterion[];
  testCases: Round2TestCase[];
  starterFiles: Array<{ filename: string; language: string; content: string }>;
  durationMinutes: number;
  totalMarks: number;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  scoringRubric: Record<string, string>;
  generatedAt: string;
  generatedModel: string;
}

export interface SubmissionFile {
  filename: string;
  language?: string;
  content: string;
}

export interface Round2TestResult {
  id: string;
  title: string;
  category: string;
  hidden: boolean;
  passed: boolean;
  status: CodeTestStatus | "PASSED" | "FAILED";
  expected?: string;
  actual?: string;
  timeMs?: number;
  stderr?: string;
  input?: string;
}

export interface Round2AiReport {
  overallScore: number;
  maxScore: number;
  percentage: number;
  passPercentage: number;
  passed: boolean;
  testSummary: { passed: number; total: number; visiblePassed: number; visibleTotal: number; hiddenPassed: number; hiddenTotal: number };
  testResults: Round2TestResult[];
  /** Same data, legacy shape used by the admin workflow screen. */
  testExecutionResults: Array<{ testCase: string; passed: boolean; details: string }>;
  criteriaScores: Array<{ criterion: string; score: number; maxScore: number; feedback: string }>;
  language?: CodeLanguage;
  compileOutput?: string;
  chemicalState?: unknown;
  skillsDemonstrated: string[];
  skillsMissing: string[];
  codeQualityAnalysis: string;
  technicalStrengths: string[];
  weaknessesAndImprovements: string[];
  summary: string;
  recommendation: "PASS" | "FAIL";
  confidence: number;
  evaluationLimitations: string;
  evaluatedAt: string;
  evaluatedModel: string;
}

// ── orchestrator ───────────────────────────────────────────────────────────

export function detectOrchestratorProfile(input: {
  jobTitle: string;
  jobDescription?: string | null;
  requiredSkills?: string[];
  preferredSkills?: string[];
  responsibilities?: string | null;
  resumeText?: string | null;
  resumeSummary?: ResumeSummary | null;
}): Round2OrchestratorProfile {
  // Domain is decided by the job, never by the candidate's resume.
  const jobText = [input.jobTitle, input.jobDescription, input.responsibilities, ...(input.requiredSkills || []), ...(input.preferredSkills || [])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const chemicalKeywords = [
    "chemical", "process engineer", "reactor", "cstr", "distillation", "p&id", "hplc", "gc-ms", "titration",
    "quality control", "gmp", "formulation", "polymer", "petrochemical", "catalysis", "thermodynamics",
    "mass balance", "heat exchanger", "pharma", "chemist", "plant operation",
  ];
  const chemMatches = chemicalKeywords.filter((kw) => jobText.includes(kw));
  const isChemical = chemMatches.length >= 2 || /\b(chemical|chemist|process\s+engineer|petrochemical|pharma\w*)\b/i.test(input.jobTitle);

  const expStr = `${input.jobTitle} ${input.resumeSummary?.totalExperience || ""}`.toLowerCase();
  const seniority: Round2OrchestratorProfile["seniority"] =
    /principal|staff|lead/.test(expStr)
      ? "PRINCIPAL"
      : expStr.includes("senior") || expStr.includes("sr.") || /\b([5-9]|1\d)\s*\+?\s*(yrs?|years?)/i.test(expStr)
        ? "SENIOR"
        : /junior|intern|fresher|graduate/.test(expStr)
          ? "JUNIOR"
          : "MID";

  if (isChemical) {
    return { domain: "CHEMICAL", sandboxEngine: "CHEMICAL_SANDBOX", seniority, stackOrUnitOps: ["CSTR Reactor", "Distillation Column", "Control Valves", "QC Batch Data"] };
  }

  const combined = `${jobText} ${(input.resumeSummary?.skills || []).join(" ")}`.toLowerCase();
  let runtime: ItSandboxRuntime = "node";
  if (/\b(python|django|fastapi|flask|pandas|pytorch|machine learning|data engineer)\b/.test(combined)) runtime = "python";
  else if (/\b(java|spring|springboot|maven|gradle|kotlin)\b/.test(combined)) runtime = "java";
  else if (/\b(typescript|react|next\.js|nextjs|angular|frontend)\b/.test(combined)) runtime = "typescript";

  const stack = (input.requiredSkills?.length ? input.requiredSkills : input.resumeSummary?.skills || []).slice(0, 5);
  return { domain: "IT", sandboxEngine: "IT_SANDBOX", seniority, stackOrUnitOps: stack.length ? stack : [runtime], runtime };
}

// ── chemical scenario ──────────────────────────────────────────────────────
// Scenario, brief, checks and the reference solver live in chemicalTask.service.ts.
export { QC_RULE, chemicalScenario, qcDecision } from "./chemicalTask.service.js";

// ── generation ─────────────────────────────────────────────────────────────

export async function generateRound2TechnicalProject(input: {
  seed: string;
  jobTitle: string;
  jobDescription?: string | null;
  requiredSkills?: string[];
  preferredSkills?: string[];
  responsibilities?: string | null;
  resumeText?: string | null;
  resumeSummary?: ResumeSummary | null;
  difficulty?: "EASY" | "MEDIUM" | "HARD";
  durationMinutes?: number;
  useAi?: boolean;
}): Promise<Round2TaskSpec> {
  const role = input.jobTitle.trim() || "Engineer";
  const difficulty = input.difficulty || "MEDIUM";
  const profile = detectOrchestratorProfile(input);
  const generatedAt = new Date().toISOString();

  if (profile.domain === "CHEMICAL") {
    const scenario = chemicalScenario(input.seed);
    const problems = validateChemicalScenario(scenario);
    if (problems.length) logger.warn({ problems }, "Chemical Round 2 variant failed validation");
    const brief = chemicalBrief(role, scenario);
    return {
      domain: "CHEMICAL",
      orchestratorProfile: profile,
      chemicalSandbox: scenario,
      ...brief,
      requiredTechnologies: profile.stackOrUnitOps,
      starterFiles: [],
      durationMinutes: input.durationMinutes || 45,
      totalMarks: 100,
      difficulty,
      generatedAt,
      generatedModel: `chemical-scenario-v${CHEMICAL_SCENARIO_VERSION}`,
    };
  }

  const skills = (input.requiredSkills?.length ? input.requiredSkills : input.resumeSummary?.skills || []).slice(0, 8);
  const coding = await generateCodingTask({
    seed: input.seed,
    jobTitle: role,
    skills,
    seniority: profile.seniority,
    preferredRuntime: profile.runtime,
    jobDescription: input.jobDescription,
    useAi: input.useAi,
  });
  const ch = coding.challenge;
  const durationMinutes = input.durationMinutes || 60;
  const hiddenCount = ch.tests.filter((t) => t.hidden).length;
  return {
    domain: "IT",
    orchestratorProfile: profile,
    itSandbox: { runtime: profile.runtime || "node", runnerMode: "LOCAL_PROCESS", entryFile: "main" },
    codingChallenge: ch,
    title: coding.title,
    description: coding.description,
    problemStatement: coding.problemStatement,
    objectives: ["Read the input from stdin and print the exact expected output", "Handle edge cases", "Stay within the time limit on large inputs"],
    functionalRequirements: [`Input: ${ch.inputFormat}`, `Output: ${ch.outputFormat}`],
    technicalRequirements: ch.constraints,
    requiredTechnologies: ch.languages.map((l) => LANGUAGE_LABELS[l]),
    expectedDeliverables: ["A program that passes the test cases"],
    implementationInstructions: [
      "Choose a language. Your program reads stdin and writes stdout.",
      `Run executes the ${ch.samples.length} sample tests. Submit runs all ${ch.tests.length} tests (${hiddenCount} hidden).`,
      `You pass with at least ${ch.passPercentage}% of test cases.`,
    ],
    evaluationCriteria: [
      { id: "samples", name: "Sample tests", description: "Visible examples", maxMarks: Math.round((ch.samples.length / ch.tests.length) * 100) },
      { id: "hidden", name: "Hidden tests", description: "Edge cases, typical cases and a large input", maxMarks: 100 - Math.round((ch.samples.length / ch.tests.length) * 100) },
    ],
    testCases: ch.tests.map((t) => ({ id: t.id, title: t.title || t.id, input: t.input, expectedBehavior: t.expectedOutput, hidden: Boolean(t.hidden) })),
    starterFiles: [],
    durationMinutes,
    totalMarks: 100,
    difficulty,
    scoringRubric: { pass: `≥ ${ch.passPercentage}% of test cases`, fail: `< ${ch.passPercentage}% of test cases` },
    generatedAt,
    generatedModel: ch.source === "ai" ? env.AI_MODEL || "ai" : "problem-bank",
  };
}

/** What the candidate may see: no hidden tests, no expected QC decisions. */
export function candidateTaskSpec(spec: Round2TaskSpec | null | undefined) {
  if (!spec) return spec;
  const out: Record<string, unknown> = { ...spec, testCases: (spec.testCases || []).filter((t) => !t.hidden) };
  if (spec.codingChallenge) {
    const { tests, ...rest } = spec.codingChallenge;
    out.codingChallenge = { ...rest, totalTests: tests.length, hiddenTestCount: tests.filter((t) => t.hidden).length };
  }
  if (spec.chemicalSandbox) {
    const { robustnessChecks, referenceControls: _ref, ...rest } = spec.chemicalSandbox;
    // The brief is always rebuilt from the scenario, so tasks generated before a wording fix get it too.
    const role = String(spec.title || "").split(":")[0]?.trim() || "Engineer";
    const brief = chemicalBrief(role, spec.chemicalSandbox);
    Object.assign(out, brief, { testCases: brief.testCases });
    const { reliefValvePct: _psv, ...initialControls } = rest.initialControls;
    out.chemicalSandbox = {
      ...rest,
      initialControls,
      targetAssertions: canonicalChemicalAssertions(rest.targetAssertions),
      qcRule: QC_RULE_TEXT,
      batchSamples: rest.batchSamples.map(({ expectedDecision: _hidden, ...b }) => b),
      hiddenCheckCount: rest.batchSamples.length + (robustnessChecks?.length || ROBUSTNESS_CHECKS.length),
      robustnessCheckCount: robustnessChecks?.length || ROBUSTNESS_CHECKS.length,
      guide: chemicalGuide(spec.chemicalSandbox),
    };
  }
  return out;
}

// ── chemical grading ───────────────────────────────────────────────────────

export function runChemicalChecks(spec: Round2TaskSpec, controls: Partial<ChemicalControlInputs> | null | undefined, includeHidden: boolean) {
  const cfg = spec.chemicalSandbox!;
  const { inputs, state, results } = evaluateChemicalChecks(cfg, controls, includeHidden);
  const decided = Object.values(inputs.batchDecisions || {}).filter(Boolean).length;
  return {
    inputs,
    state,
    results: results as Round2TestResult[],
    /** Candidate-safe live state: does not reveal whether QC decisions are right. */
    publicState: { ...state, batchCorrectCount: decided, batchQcScore: undefined },
  };
}

// ── grading ────────────────────────────────────────────────────────────────

function summarise(results: Round2TestResult[]) {
  const vis = results.filter((r) => !r.hidden);
  const hid = results.filter((r) => r.hidden);
  return {
    passed: results.filter((r) => r.passed).length,
    total: results.length,
    visiblePassed: vis.filter((r) => r.passed).length,
    visibleTotal: vis.length,
    hiddenPassed: hid.filter((r) => r.passed).length,
    hiddenTotal: hid.length,
  };
}

function byCategory(results: Round2TestResult[], totalMarks = 100) {
  const cats = [...new Set(results.map((r) => r.category))];
  return cats.map((c) => {
    const rs = results.filter((r) => r.category === c);
    const passed = rs.filter((r) => r.passed).length;
    const max = Math.round((rs.length / Math.max(1, results.length)) * totalMarks);
    return { criterion: c, score: Math.round((passed / rs.length) * max), maxScore: max, feedback: `${passed}/${rs.length} passed` };
  });
}

export async function gradeRound2Submission(input: {
  spec: Round2TaskSpec;
  language?: string;
  code?: string;
  chemicalState?: Partial<ChemicalControlInputs> | null;
}): Promise<Round2AiReport> {
  const { spec } = input;
  const evaluatedAt = new Date().toISOString();

  if (spec.domain === "CHEMICAL" && spec.chemicalSandbox) {
    const { inputs, state, results } = runChemicalChecks(spec, input.chemicalState, true);
    const summary = summarise(results);
    const pct = Math.round((summary.passed / Math.max(1, summary.total)) * 100);
    const passPct = spec.chemicalSandbox.passPercentage ?? ROUND2_PASS_PERCENTAGE;
    const veto = chemicalSafetyVeto(state);
    const passed = pct >= passPct && veto.safe;
    const undecided = spec.chemicalSandbox.batchSamples.filter((b) => !inputs.batchDecisions?.[b.batchId]).map((b) => b.batchId);
    const p2 = (n: number) => n.toFixed(2);
    return {
      overallScore: pct,
      maxScore: 100,
      percentage: pct,
      passPercentage: passPct,
      passed,
      testSummary: summary,
      testResults: results,
      testExecutionResults: results.map((r) => ({ testCase: r.title, passed: r.passed, details: `expected ${r.expected ?? "-"}, got ${r.actual ?? "-"}` })),
      criteriaScores: byCategory(results),
      chemicalState: { ...state, submittedSettings: inputs, mandatorySafetyMet: veto.safe },
      skillsDemonstrated: [...new Set(results.filter((r) => r.passed).map((r) => r.category))],
      skillsMissing: [...new Set(results.filter((r) => !r.passed).map((r) => r.category))],
      codeQualityAnalysis: `Submitted settings: feed ${inputs.feedFlowLpm} L/min, coolant ${inputs.coolantValvePct}%, agitator ${inputs.agitatorRpm} rpm, catalyst ${inputs.catalystDoseGpm} g/min, reflux ${inputs.refluxRatio}, reboiler ${inputs.reboilerDutyKw} kW. Final state: ${state.reactorTempC} °C, ${p2(state.reactorPressureBar)} barg, purity ${state.overheadPurityPct}%, yield ${state.yieldPct}%, column load ${state.floodingPct}% of flood, PSV-201 ${state.psvStatus.toLowerCase()}, ${state.safetyStatus}.`,
      technicalStrengths: results.filter((r) => r.passed).map((r) => r.title),
      weaknessesAndImprovements: [
        ...results.filter((r) => !r.passed).map((r) => `${r.title}: expected ${r.expected}, got ${r.actual}`),
        ...(undecided.length ? [`No QC decision for ${undecided.join(", ")}`] : []),
      ],
      summary:
        `${summary.passed}/${summary.total} checks passed (${pct}%).` +
        (veto.safe ? " Mandatory safety condition met." : ` Mandatory safety condition not met: ${veto.criticalAlarms.join("; ")}.`) +
        ` ${passed ? "Meets" : "Does not meet"} the pass rule (≥ ${passPct}% and no critical alarm).`,
      recommendation: passed ? "PASS" : "FAIL",
      confidence: 1,
      evaluationLimitations: "Graded by a deterministic steady-state simulation and the published QC rule; the server recomputes every check from the submitted settings. Engineering notes are for the hiring team and are not auto-scored.",
      evaluatedAt,
      evaluatedModel: `chemical-simulator-v${CHEMICAL_SCENARIO_VERSION}`,
    };
  }

  const ch = spec.codingChallenge;
  if (!ch) throw new Error("round2_task_has_no_tests");
  const language: CodeLanguage = isCodeLanguage(input.language) && ch.languages.includes(input.language) ? input.language : ch.defaultLanguage;
  const code = String(input.code || "");
  const run: CodeRunSummary = code.trim()
    ? await runCodeTests({ language, code, tests: ch.tests })
    : {
        language,
        compiled: false,
        compileOutput: "No code submitted.",
        results: ch.tests.map((t) => ({ id: t.id, title: t.title || t.id, hidden: Boolean(t.hidden), passed: false, status: "COMPILE_ERROR" as const, timeMs: 0 })),
        passed: 0,
        total: ch.tests.length,
        scorePct: 0,
      };
  const results: Round2TestResult[] = run.results.map((r) => ({
    id: r.id,
    title: r.title,
    category: r.hidden ? "Hidden tests" : "Sample tests",
    hidden: r.hidden,
    passed: r.passed,
    status: r.status,
    timeMs: r.timeMs,
    ...(r.hidden ? {} : { input: r.input, expected: r.expectedOutput, actual: r.actualOutput, stderr: r.stderr }),
  }));
  const summary = summarise(results);
  const pct = run.scorePct;
  const passed = pct >= ch.passPercentage;
  const failing = results.filter((r) => !r.passed);
  return {
    overallScore: pct,
    maxScore: 100,
    percentage: pct,
    passPercentage: ch.passPercentage,
    passed,
    testSummary: summary,
    testResults: results,
    testExecutionResults: results.map((r) => ({ testCase: r.title, passed: r.passed, details: `${r.status}${r.timeMs ? ` · ${r.timeMs} ms` : ""}` })),
    criteriaScores: byCategory(results),
    language,
    compileOutput: run.compileOutput || undefined,
    skillsDemonstrated: passed ? [LANGUAGE_LABELS[language]] : [],
    skillsMissing: [],
    codeQualityAnalysis: run.compiled ? "Automated review pending." : `Compilation failed: ${run.compileOutput.slice(0, 300)}`,
    technicalStrengths: [],
    weaknessesAndImprovements: failing.map((r) => `${r.title}: ${r.status}`),
    summary: `${summary.passed}/${summary.total} test cases passed (${pct}%) in ${LANGUAGE_LABELS[language]}. ${passed ? "Meets" : "Does not meet"} the ${ch.passPercentage}% pass mark.`,
    recommendation: passed ? "PASS" : "FAIL",
    confidence: 1,
    evaluationLimitations: "Pass/fail is decided by test cases only; the code review below is advisory.",
    evaluatedAt,
    evaluatedModel: "test-runner",
  };
}

/** Advisory AI code review for staff. Never changes the pass/fail decision. */
export async function aiCodeReview(input: { jobTitle: string; spec: Round2TaskSpec; language: string; code: string; report: Round2AiReport }) {
  const parsed = await callAiJson<{ summary?: string; strengths?: string[]; improvements?: string[] }>({
    systemPrompt: "You are a senior engineer reviewing a hiring live-coding submission. Output ONLY valid JSON.",
    message: `Role: ${input.jobTitle}
Problem: ${input.spec.title}: ${input.spec.problemStatement.slice(0, 800)}
Language: ${input.language}
Test result: ${input.report.summary}
Code:
${input.code.slice(0, 6000)}

Return JSON {"summary": "2-3 sentences on correctness approach, complexity and readability", "strengths": ["..."], "improvements": ["..."]}`,
    temperature: 0.1,
    timeoutMs: 60_000,
  }).catch((err) => {
    logger.warn({ err }, "Round 2 AI code review failed");
    return null;
  });
  if (!parsed?.summary) return null;
  return {
    codeQualityAnalysis: String(parsed.summary),
    technicalStrengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String).slice(0, 6) : [],
    weaknessesAndImprovements: Array.isArray(parsed.improvements) ? parsed.improvements.map(String).slice(0, 6) : [],
    reviewModel: env.AI_MODEL || "ai",
  };
}
