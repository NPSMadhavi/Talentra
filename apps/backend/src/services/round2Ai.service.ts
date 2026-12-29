/**
 * Round 2 live task: generation, candidate-safe view and test-case grading.
 *
 *  IT:       console program checked against stdin/stdout test cases (codeRunner).
 *  CHEMICAL: plant-control + QC simulation checked against state assertions.
 *
 * Grading is decided by test results only; the AI review is feedback for staff.
 */
import crypto from "node:crypto";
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

export interface Round2LiveQuestion {
  id: string;
  title: string;
  prompt: string;
  skillTag: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  expectedFocus: string[];
  /** Hidden from candidates; shown to staff for review. */
  sampleAnswerPoints: string[];
}

export interface Round2LiveQuestionProgress {
  total: number;
  currentIndex: number;
  answeredCount: number;
  completed: boolean;
  currentQuestion: Omit<Round2LiveQuestion, "sampleAnswerPoints"> | null;
  currentAnswer: string;
}

export interface Round2TaskSpec {
  domain: "IT" | "CHEMICAL";
  orchestratorProfile?: Round2OrchestratorProfile;
  itSandbox?: { runtime: ItSandboxRuntime; runnerMode: "LOCAL_PROCESS"; entryFile: string };
  codingChallenge?: CodingChallenge;
  chemicalSandbox?: ChemicalSandboxSpec;
  /** 10 tailored practical live-task questions presented randomly one at a time. */
  liveQuestions?: Round2LiveQuestion[];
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

const LIVE_QUESTION_COUNT = 10;

export function shuffleQuestionIds(questions: Round2LiveQuestion[]): string[] {
  const ids = questions.map((q) => q.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = ids[i]!;
    ids[i] = ids[j]!;
    ids[j] = tmp;
  }
  return ids;
}

function normalizeLiveDifficulty(v: unknown, fallbackIdx: number): "EASY" | "MEDIUM" | "HARD" {
  const s = String(v ?? "").toUpperCase();
  if (s === "EASY" || s === "MEDIUM" || s === "HARD") return s;
  return fallbackIdx < 3 ? "EASY" : fallbackIdx < 7 ? "MEDIUM" : "HARD";
}

function buildFallbackLiveQuestions(input: {
  jobTitle: string;
  requiredSkills: string[];
  preferredSkills: string[];
  resumeSkills: string[];
  experience: string;
  domain: "IT" | "CHEMICAL";
}): Round2LiveQuestion[] {
  const pool = [...new Set([...input.requiredSkills, ...input.resumeSkills, ...input.preferredSkills].map((s) => s.trim()).filter(Boolean))];
  const fallbackSkills =
    input.domain === "CHEMICAL"
      ? ["Process Safety", "Mass Balance", "Reactor Control", "Quality Control", "GMP Compliance", "Distillation", "SOP Adherence", "Root Cause Analysis", "Troubleshooting", "Data Logging"]
      : ["System Design", "Debugging", "API Design", "Data Modeling", "Testing", "Performance", "Security", "Error Handling", "Edge Cases", "Code Review"];
  const skills = [...pool, ...fallbackSkills].slice(0, LIVE_QUESTION_COUNT);
  const expNote = input.experience ? ` based on your ${input.experience} of experience` : "";

  const templates = [
    (s: string) => ({
      title: `Practical application of ${s}`,
      prompt: `For the ${input.jobTitle} role, walk through a real problem you solved using ${s}${expNote}. What constraints did you face, what approach did you choose, and how did you verify the result?`,
      expectedFocus: [`Hands-on use of ${s}`, "Decision trade-offs", "Verification/metrics"],
    }),
    (s: string) => ({
      title: `Debugging a ${s} failure`,
      prompt: `A production issue involving ${s} suddenly causes degraded results or unexpected output. List the exact step-by-step checks you would run to isolate the root cause and safely recover.`,
      expectedFocus: ["Structured root-cause analysis", "Safety/rollback mindset", "Preventive follow-up"],
    }),
    (s: string) => ({
      title: `Designing a reliable ${s} workflow`,
      prompt: `Design a minimal, reliable workflow using ${s} for a core ${input.jobTitle} deliverable. Explain the inputs, outputs, validation checks, and how you handle edge cases.`,
      expectedFocus: ["Clear inputs/outputs", "Validation & edge cases", "Maintainability"],
    }),
    (s: string) => ({
      title: `Handling edge cases in ${s}`,
      prompt: `Name three common mistakes or edge cases engineers miss when working with ${s}, and explain how you prevent or detect each one before release.`,
      expectedFocus: ["Real-world failure modes", "Preventive controls", "Testing strategy"],
    }),
    (s: string) => ({
      title: `Optimizing ${s} under constraints`,
      prompt: `You need to improve efficiency, quality, or turnaround time in a ${s} task by 30% without sacrificing accuracy or safety. What changes would you prioritize first and why?`,
      expectedFocus: ["Prioritization", "Bottleneck identification", "Measurable impact"],
    }),
  ];

  return skills.map((skill, idx) => {
    const tpl = templates[idx % templates.length]!(skill);
    return {
      id: `q${idx + 1}`,
      title: tpl.title,
      prompt: tpl.prompt,
      skillTag: skill,
      difficulty: normalizeLiveDifficulty(undefined, idx),
      expectedFocus: tpl.expectedFocus,
      sampleAnswerPoints: [
        `Demonstrates direct practical familiarity with ${skill}`,
        `Explains reasoning clearly with concrete steps tailored to ${input.jobTitle}`,
        "Mentions validation, edge cases, or measurable outcomes",
      ],
    };
  });
}

export async function generateRound2LiveQuestions(input: {
  jobTitle: string;
  jobDescription?: string | null;
  requiredSkills: string[];
  preferredSkills: string[];
  resumeText?: string | null;
  resumeSummary?: ResumeSummary | null;
  domain: "IT" | "CHEMICAL";
  seniority: Round2OrchestratorProfile["seniority"];
}): Promise<Round2LiveQuestion[]> {
  const resumeSkills = (input.resumeSummary?.skills || []).slice(0, 15);
  const experience = input.resumeSummary?.totalExperience || "";
  const resumeSnippet = (input.resumeText || "").trim().slice(0, 2200);
  const fallback = buildFallbackLiveQuestions({
    jobTitle: input.jobTitle,
    requiredSkills: input.requiredSkills,
    preferredSkills: input.preferredSkills,
    resumeSkills,
    experience,
    domain: input.domain,
  });

  const parsed = await callAiJson<{ questions?: Array<Record<string, unknown>> }>({
    systemPrompt:
      "You are a senior hiring panelist designing 10 completely distinct, role-specific hands-on Round 2 live tasks. " +
      "Work across ANY industry or role (engineering, chemical/process, data, QA, finance, operations, sales, marketing, HR, design, etc.) by deeply understanding the Job Description and candidate's resume. " +
      "Output ONLY valid JSON matching {\"questions\": [...]}. Never return fewer or more than 10 tasks.",
    message: `Generate EXACTLY 10 completely different, practical, scenario-based Round 2 live tasks tailored to this Job Description and candidate profile.

STRICT DIVERSITY RULE — each of the 10 tasks MUST use a DIFFERENT task archetype (no two tasks may look, read, or test the same pattern):
1. Troubleshooting / Root-Cause Diagnosis (diagnose a real failure from concrete symptoms/numbers)
2. Design / Architecture / Workflow Creation (design a practical solution with clear constraints)
3. Quantitative Calculation / Estimation / Sizing (require specific numeric reasoning or formulas)
4. Quality Assurance / Testing / Verification Plan (define measurable checks and pass/fail criteria)
5. Safety / Risk / Compliance / Governance Audit (identify violations, risks, and controls)
6. Optimization / Performance / Cost Improvement (improve an underperforming metric with constraints)
7. Review & Critique (find concrete flaws in a short flawed proposal/artifact and fix them)
8. Trade-off & Prioritization Decision (choose between competing options under tight time/budget)
9. End-to-End Execution / Rollout Plan (step-by-step delivery with milestones and rollback)
10. Incident Recovery / Edge-Case Handling (handle an unexpected failure or edge case live)

Job Title: ${input.jobTitle}
Domain: ${input.domain}
Seniority: ${input.seniority}
Job Description: ${(input.jobDescription || "").slice(0, 1800)}
Required Skills: ${input.requiredSkills.join(", ") || "N/A"}
Preferred Skills: ${input.preferredSkills.join(", ") || "N/A"}
Candidate Skills (from resume): ${resumeSkills.join(", ") || "N/A"}
Candidate Experience: ${experience || "N/A"}
Resume Excerpt: ${resumeSnippet || "N/A"}

Rules:
- Every task must test a DIFFERENT skill/responsibility drawn from the JD and resume (no repeating the same skill tag or template wording).
- Include concrete realistic inputs, numbers, constraints, or artifacts inside each prompt — never ask generic textbook definitions.
- sampleAnswerPoints must be precise, verifiable grading criteria tailored to that exact task.
- Vary difficulty across EASY (3), MEDIUM (4), and HARD (3).

Return JSON:
{
  "questions": [
    {
      "id": "q1",
      "title": "Short specific task title (unique)",
      "prompt": "Concrete hands-on scenario with realistic data/constraints and exact deliverable expected (3-5 sentences)",
      "skillTag": "Specific skill tested (unique across tasks)",
      "difficulty": "EASY" | "MEDIUM" | "HARD",
      "expectedFocus": ["concrete check 1", "concrete check 2", "concrete check 3"],
      "sampleAnswerPoints": ["precise grading signal 1", "precise grading signal 2", "precise grading signal 3", "precise grading signal 4"]
    }
  ]
}`,
    temperature: 0.55,
    timeoutMs: 60_000,
  }).catch((err) => {
    logger.warn({ err }, "Round 2 live-question AI generation failed; using tailored fallback");
    return null;
  });

  const raw = Array.isArray(parsed?.questions) ? parsed.questions : [];
  const valid: Round2LiveQuestion[] = [];
  const seenPrompts = new Set<string>();
  const seenTitles = new Set<string>();
  for (let i = 0; i < raw.length && valid.length < LIVE_QUESTION_COUNT; i++) {
    const q = raw[i];
    if (!q || typeof q !== "object") continue;
    const prompt = String(q.prompt ?? "").trim();
    const title = String(q.title ?? "").trim();
    const promptKey = prompt.toLowerCase().slice(0, 100);
    const titleKey = title.toLowerCase();
    if (!prompt || prompt.length < 25 || seenPrompts.has(promptKey) || (titleKey && seenTitles.has(titleKey))) continue;
    seenPrompts.add(promptKey);
    if (titleKey) seenTitles.add(titleKey);
    valid.push({
      id: `q${valid.length + 1}`,
      title: title || `Practical Question ${valid.length + 1}`,
      prompt,
      skillTag: String(q.skillTag ?? (input.requiredSkills[valid.length] || resumeSkills[valid.length] || input.domain)).trim(),
      difficulty: normalizeLiveDifficulty(q.difficulty, valid.length),
      expectedFocus: Array.isArray(q.expectedFocus) ? q.expectedFocus.map((x) => String(x).trim()).filter(Boolean).slice(0, 4) : [],
      sampleAnswerPoints: Array.isArray(q.sampleAnswerPoints)
        ? q.sampleAnswerPoints.map((x) => String(x).trim()).filter(Boolean).slice(0, 5)
        : [],
    });
  }

  for (let i = 0; i < fallback.length && valid.length < LIVE_QUESTION_COUNT; i++) {
    const f = fallback[i]!;
    if (seenPrompts.has(f.prompt.toLowerCase())) continue;
    seenPrompts.add(f.prompt.toLowerCase());
    valid.push({ ...f, id: `q${valid.length + 1}` });
  }

  return valid.slice(0, LIVE_QUESTION_COUNT);
}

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
  liveQuestionsOverride?: Round2LiveQuestion[];
}): Promise<Round2TaskSpec> {
  const role = input.jobTitle.trim() || "Engineer";
  const difficulty = input.difficulty || "MEDIUM";
  const profile = detectOrchestratorProfile(input);
  const generatedAt = new Date().toISOString();
  const liveQuestionsPromise =
    input.liveQuestionsOverride && input.liveQuestionsOverride.length > 0
      ? Promise.resolve(input.liveQuestionsOverride)
      : generateRound2LiveQuestions({
          jobTitle: role,
          jobDescription: input.jobDescription,
          requiredSkills: input.requiredSkills || [],
          preferredSkills: input.preferredSkills || [],
          resumeText: input.resumeText,
          resumeSummary: input.resumeSummary,
          domain: profile.domain,
          seniority: profile.seniority,
        });

  if (profile.domain === "CHEMICAL") {
    const scenario = chemicalScenario(input.seed);
    const liveQuestions = await liveQuestionsPromise;
    const problems = validateChemicalScenario(scenario);
    if (problems.length) logger.warn({ problems }, "Chemical Round 2 variant failed validation");
    const brief = chemicalBrief(role, scenario);
    return {
      domain: "CHEMICAL",
      orchestratorProfile: profile,
      chemicalSandbox: scenario,
      liveQuestions,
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
  const [coding, liveQuestions] = await Promise.all([
    generateCodingTask({
      seed: input.seed,
      jobTitle: role,
      skills,
      seniority: profile.seniority,
      preferredRuntime: profile.runtime,
      jobDescription: input.jobDescription,
      useAi: input.useAi,
    }),
    liveQuestionsPromise,
  ]);
  const ch = coding.challenge;
  const durationMinutes = input.durationMinutes || 60;
  const hiddenCount = ch.tests.filter((t) => t.hidden).length;
  return {
    domain: "IT",
    orchestratorProfile: profile,
    itSandbox: { runtime: profile.runtime || "node", runnerMode: "LOCAL_PROCESS", entryFile: "main" },
    codingChallenge: ch,
    liveQuestions,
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

export function buildLiveQuestionProgress(
  spec: Round2TaskSpec | null | undefined,
  meta: Record<string, unknown> | null | undefined,
): Round2LiveQuestionProgress | null {
  const pool = Array.isArray(spec?.liveQuestions) ? spec.liveQuestions : [];
  if (pool.length === 0) return null;
  const byId = new Map(pool.map((q) => [q.id, q]));
  const rawOrder = Array.isArray(meta?.liveQuestionOrder) ? meta.liveQuestionOrder.map(String) : [];
  const order = rawOrder.length === pool.length && rawOrder.every((id) => byId.has(id)) ? rawOrder : pool.map((q) => q.id);
  const answers =
    meta?.liveQuestionAnswers && typeof meta.liveQuestionAnswers === "object"
      ? (meta.liveQuestionAnswers as Record<string, string>)
      : {};
  const rawIdx = typeof meta?.liveQuestionIndex === "number" && Number.isInteger(meta.liveQuestionIndex) ? meta.liveQuestionIndex : 0;
  const clampedIdx = Math.max(0, Math.min(rawIdx, order.length));
  const answeredCount = order.filter((id) => String(answers[id] ?? "").trim().length > 0).length;
  const completed = clampedIdx >= order.length;
  const activeId = completed ? null : order[clampedIdx] ?? null;
  const activeQ = activeId ? byId.get(activeId) ?? null : null;

  return {
    total: order.length,
    currentIndex: Math.min(clampedIdx, order.length - 1),
    answeredCount,
    completed,
    currentQuestion: activeQ
      ? {
          id: activeQ.id,
          title: activeQ.title,
          prompt: activeQ.prompt,
          skillTag: activeQ.skillTag,
          difficulty: activeQ.difficulty,
          expectedFocus: activeQ.expectedFocus,
        }
      : null,
    currentAnswer: activeId ? String(answers[activeId] ?? "") : "",
  };
}

/** What the candidate may see: no hidden tests, no expected QC decisions, only the single active live question. */
export function candidateTaskSpec(spec: Round2TaskSpec | null | undefined, meta?: Record<string, unknown> | null) {
  if (!spec) return spec;
  const { liveQuestions: _hiddenQuestions, ...baseSpec } = spec;
  const out: Record<string, unknown> = { ...baseSpec, testCases: (spec.testCases || []).filter((t) => !t.hidden) };
  const liveQuestionProgress = buildLiveQuestionProgress(spec, meta);
  if (liveQuestionProgress) out.liveQuestionProgress = liveQuestionProgress;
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
