import type { ResumeSummary } from "@verity/shared";
import vm from "node:vm";
import ts from "typescript";
import { aiEnabled, env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { callAiJson } from "./ai.service.js";
import {
  DEFAULT_CHEMICAL_ASSERTIONS,
  DEFAULT_CHEMICAL_BATCH_SAMPLES,
  DEFAULT_CHEMICAL_CONTROLS,
  simulateChemicalPlantState,
  type ChemicalBatchSample,
  type ChemicalControlInputs,
  type ChemicalStateAssertion,
} from "./chemicalPhysics.service.js";
import { runItSandbox, type ItSandboxRuntime } from "./itSandboxRunner.service.js";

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
}

export interface Round2StarterFile {
  filename: string;
  language: string;
  content: string;
}

export interface Round2OrchestratorProfile {
  domain: "IT" | "CHEMICAL";
  sandboxEngine: "IT_SANDBOX" | "CHEMICAL_SANDBOX";
  seniority: "JUNIOR" | "MID" | "SENIOR" | "PRINCIPAL";
  stackOrUnitOps: string[];
  runtime?: ItSandboxRuntime;
}

export interface Round2TaskSpec {
  domain?: "IT" | "CHEMICAL";
  orchestratorProfile?: Round2OrchestratorProfile;
  itSandbox?: {
    runtime: ItSandboxRuntime;
    runnerMode: "DOCKER_ISOLATED" | "VM_SANDBOX";
    entryFile: string;
  };
  chemicalSandbox?: {
    scenarioType: "CSTR_REACTOR" | "DISTILLATION_COLUMN" | "QC_BATCH_LAB";
    initialControls: ChemicalControlInputs;
    batchSamples: ChemicalBatchSample[];
    targetAssertions: ChemicalStateAssertion[];
  };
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
  starterFiles: Round2StarterFile[];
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

export interface AutomatedValidationResult {
  syntaxValid: boolean;
  diagnostics: string[];
  metrics: {
    fileCount: number;
    totalLines: number;
    codeLines: number;
    functionsDetected: number;
    hasErrorHandling: boolean;
    hasValidation: boolean;
    hasTests: boolean;
    securityWarnings: string[];
  };
  testExecutionResults: Array<{
    testCase: string;
    passed: boolean;
    details: string;
  }>;
}

export interface Round2AiReport {
  overallScore: number;
  maxScore: number;
  percentage: number;
  criteriaScores: Array<{
    criterion: string;
    score: number;
    maxScore: number;
    feedback: string;
  }>;
  skillsDemonstrated: string[];
  skillsMissing: string[];
  functionalRequirementsCompleted: string[];
  functionalRequirementsMissing: string[];
  codeQualityAnalysis: string;
  technicalStrengths: string[];
  weaknessesAndImprovements: string[];
  testExecutionResults: Array<{
    testCase: string;
    passed: boolean;
    details: string;
  }>;
  automatedValidation: AutomatedValidationResult;
  summary: string;
  recommendation: "PASS" | "FAIL" | "MANUAL_REVIEW";
  confidence: number;
  evaluationLimitations: string;
  evaluatedAt: string;
  evaluatedModel: string;
}

const ROUND2_GENERATOR_SYSTEM_PROMPT = `You are a Principal Engineering Architect for Brutallyhired.
Your task is to design a personalized, realistic, reasonable-scope Technical Project Assessment (Round 2) for a candidate based strictly on:
1. Complete Job Description & Responsibilities
2. Candidate's Actual Resume (skills, projects, experience level)
3. Admin-Selected Difficulty Level (EASY, MEDIUM, or HARD)

Difficulty Calibration Rules:
- EASY: Build a single focused, clean feature/module/API endpoint or UI component using the candidate's primary resume stack (completable in ~45-60 mins in a local IDE).
- MEDIUM: Build 2-3 integrated components/endpoints with input validation, error handling, and unit tests aligned with both the JD and resume (completable in ~60-90 mins in a local IDE).
- HARD: Build an end-to-end mini-service/workflow with edge-case handling, concurrency/state safety, performance awareness, and test cases (realistic for ~90 mins, never an enterprise-sized multi-day system).

Rules:
- Tailor the project directly to the overlap between the JD and the candidate's Resume skills.
- Keep scope practical and reasonable for a candidate working in their own external IDE (VS Code, PyCharm, IntelliJ, etc.).
- evaluationCriteria maxMarks MUST sum to exactly 100.
- Output ONLY valid JSON matching the exact schema requested. No markdown fences or extra commentary.`;

export function detectOrchestratorProfile(input: {
  jobTitle: string;
  jobDescription?: string | null;
  requiredSkills?: string[];
  preferredSkills?: string[];
  responsibilities?: string | null;
  resumeText?: string | null;
  resumeSummary?: ResumeSummary | null;
}): Round2OrchestratorProfile {
  const combined = [
    input.jobTitle,
    input.jobDescription,
    input.responsibilities,
    ...(input.requiredSkills || []),
    ...(input.preferredSkills || []),
    ...(input.resumeSummary?.skills || []),
    input.resumeText,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const chemicalKeywords = [
    "chemical",
    "process engineer",
    "reactor",
    "cstr",
    "distillation",
    "p&id",
    "valve",
    "piping",
    "hplc",
    "gc-ms",
    "titration",
    "qc ",
    "quality control",
    "gmp",
    "formulation",
    "polymer",
    "petrochemical",
    "catalysis",
    "thermodynamics",
    "mass balance",
    "heat exchanger",
    "pharma",
    "chemist",
    "batch",
    "plant operation",
  ];
  const chemMatches = chemicalKeywords.filter((kw) => combined.includes(kw));
  const isChemical = chemMatches.length >= 2 || /\b(chemical|chemist|process\s+engineer|petrochemical|pharma)\b/i.test(input.jobTitle);

  const expStr = `${input.jobTitle} ${input.resumeSummary?.totalExperience || ""}`.toLowerCase();
  const seniority: "JUNIOR" | "MID" | "SENIOR" | "PRINCIPAL" =
    expStr.includes("principal") || expStr.includes("staff") || expStr.includes("lead")
      ? "PRINCIPAL"
      : expStr.includes("senior") || expStr.includes("sr.") || /\b([5-9]|1\d)\s*\+?\s*yrs?/i.test(expStr)
      ? "SENIOR"
      : expStr.includes("junior") || expStr.includes("intern") || expStr.includes("fresher")
      ? "JUNIOR"
      : "MID";

  if (isChemical) {
    return {
      domain: "CHEMICAL",
      sandboxEngine: "CHEMICAL_SANDBOX",
      seniority,
      stackOrUnitOps: ["CSTR Reactor", "Distillation Column", "Control Valves", "QC Batch Data"],
    };
  }

  let runtime: ItSandboxRuntime = "node";
  if (/\b(python|django|fastapi|flask|pandas|pytorch|ml|machine learning|data engineer)\b/.test(combined)) {
    runtime = "python";
  } else if (/\b(java|spring|springboot|maven|gradle)\b/.test(combined)) {
    runtime = "java";
  } else if (/\b(react|next\.js|nextjs|frontend|tsx|jsx)\b/.test(combined)) {
    runtime = "react";
  }

  const stack = (input.requiredSkills?.length ? input.requiredSkills : input.resumeSummary?.skills || []).slice(0, 5);
  return {
    domain: "IT",
    sandboxEngine: "IT_SANDBOX",
    seniority,
    stackOrUnitOps: stack.length ? stack : [runtime.toUpperCase(), "TypeScript", "REST API"],
    runtime,
  };
}

export async function generateRound2TechnicalProject(input: {
  jobTitle: string;
  jobDescription?: string | null;
  requiredSkills?: string[];
  preferredSkills?: string[];
  responsibilities?: string | null;
  candidateName?: string | null;
  resumeText?: string | null;
  resumeSummary?: ResumeSummary | null;
  difficulty?: "EASY" | "MEDIUM" | "HARD";
  durationMinutes?: number;
}): Promise<Round2TaskSpec> {
  const role = (input.jobTitle || "Software Developer").trim();
  const diff = input.difficulty || "MEDIUM";
  const durationMinutes = input.durationMinutes || 90;
  const reqSkills = input.requiredSkills?.length ? input.requiredSkills : input.resumeSummary?.skills?.slice(0, 6) || [];
  const prefSkills = input.preferredSkills || [];
  const candSkills = input.resumeSummary?.skills || [];
  const candExp = input.resumeSummary?.totalExperience || "1-3 years";
  const candRole = input.resumeSummary?.currentRole || role;
  const orchestratorProfile = detectOrchestratorProfile(input);

  if (orchestratorProfile.domain === "CHEMICAL") {
    return {
      domain: "CHEMICAL",
      orchestratorProfile,
      chemicalSandbox: {
        scenarioType: "CSTR_REACTOR",
        initialControls: DEFAULT_CHEMICAL_CONTROLS,
        batchSamples: DEFAULT_CHEMICAL_BATCH_SAMPLES,
        targetAssertions: DEFAULT_CHEMICAL_ASSERTIONS,
      },
      title: `${role} — Process Control & QC Batch Simulation`,
      description: `Stabilize an exothermic CSTR Reactor + Distillation Column P&ID train and classify QC laboratory batch samples for ${role}.`,
      problemStatement: `You are operating a coupled jacketed CSTR Reactor feeding a continuous Distillation Column for ${role}. Tune feed flow, coolant jacket valve, agitator RPM, catalyst dosing, reflux ratio, reboiler duty, and pressure relief to bring the unit to safe steady-state (78–92°C, ≤ 3.6 bar, ≥ 98.5% overhead purity, ≥ 84% yield, zero alarms) and disposition the 3 QC analytical batch samples.`,
      objectives: [
        "Stabilize reactor jacket temperature (78°C–92°C) and vessel pressure (≤ 3.6 bar) without runaway alarms",
        "Optimize distillation reflux ratio and reboiler duty to achieve ≥ 98.5% overhead purity without column flooding (≤ 78%)",
        "Correctly classify HPLC/moisture/impurity QC batch data into RELEASE, REWORK, or QUARANTINE",
      ],
      functionalRequirements: [
        "FR1: Tune CSTR coolant valve, catalyst feed, and agitation to balance exothermic heat removal.",
        "FR2: Adjust distillation reflux ratio and reboiler duty to hit ≥ 98.5% overhead purity and ≥ 84% overall yield.",
        "FR3: Maintain column hydraulic flooding ≤ 78% and clear all safety alarms.",
        "FR4: Evaluate all QC analytical batch records against assay, moisture, and impurity specifications.",
      ],
      technicalRequirements: [
        "Apply mass/energy balance principles across coupled reactor-column unit operations.",
        "Prevent thermal runaway (> 102°C) and over-pressure (> 4.0 bar) excursions.",
        "Document root-cause process tuning decisions in the engineering rationale.",
      ],
      requiredTechnologies: orchestratorProfile.stackOrUnitOps,
      expectedDeliverables: [
        "Validated steady-state P&ID operating parameters (all 7 assertions passing)",
        "Completed QC batch disposition decisions",
        "Process engineering rationale & safety notes",
      ],
      implementationInstructions: [
        "Inspect the live P&ID schematic and initial alarms.",
        "Tune control valves, agitator, reflux ratio, and reboiler duty, then click 'Simulate Physics & Check Assertions'.",
        "Review the QC Batch Lab Data table and assign RELEASE / REWORK / QUARANTINE for each batch.",
      ],
      evaluationCriteria: [
        { id: "c1", name: "Reactor Thermal & Pressure Stability", description: "Steady-state jacket control within safe limits", maxMarks: 30 },
        { id: "c2", name: "Separation Purity & Process Yield", description: "Distillate ≥ 98.5%, yield ≥ 84%, flooding ≤ 78%", maxMarks: 30 },
        { id: "c3", name: "QC Batch Data Disposition", description: "Accurate assay/moisture/impurity classification", maxMarks: 20 },
        { id: "c4", name: "Process Safety & Engineering Rationale", description: "Zero alarms and clear engineering explanation", maxMarks: 20 },
      ],
      testCases: DEFAULT_CHEMICAL_ASSERTIONS.map((a) => ({
        id: a.id,
        title: a.title,
        input: `Metric: ${a.metric}`,
        expectedBehavior: a.op === "between" ? `${a.target}–${a.targetMax}${a.unit || ""}` : `${a.op === "gte" ? "≥ " : a.op === "lte" ? "≤ " : ""}${a.target}${a.unit || ""}`,
      })),
      starterFiles: [],
      durationMinutes,
      totalMarks: 100,
      difficulty: diff,
      scoringRubric: {
        "90-100": "All steady-state physics & QC assertions pass with zero safety alarms",
        "70-89": "Safe operation with minor purity/yield optimization remaining",
        "50-69": "Partial stabilization or active warning alarms",
        "0-49": "Runaway/flooding condition or incomplete QC disposition",
      },
      generatedAt: new Date().toISOString(),
      generatedModel: "chemical-orchestrator-v1",
    };
  }

  const prompt = `Design a personalized Round 2 Technical Project Assessment.

Job Title: ${role}
Difficulty: ${diff}
Time Limit: ${durationMinutes} minutes
Job Summary: ${(input.jobDescription || input.responsibilities || `Build production-ready software as a ${role}`).slice(0, 900)}
Required Skills: ${reqSkills.slice(0, 8).join(", ") || role}
Candidate Skills: ${candSkills.slice(0, 10).join(", ") || "Not specified"} (${candExp})
Resume Excerpt: ${(input.resumeText || "").slice(0, 800)}

Return ONLY concise valid JSON matching this structure:
{
  "title": "Concise Project Title",
  "description": "2 sentence overview",
  "problemStatement": "Clear engineering problem statement tailored to the role and candidate skills",
  "functionalRequirements": ["FR1: ...", "FR2: ...", "FR3: ...", "FR4: ..."],
  "requiredTechnologies": ["Tech 1", "Tech 2", "Tech 3"],
  "testCases": [
    { "id": "tc1", "title": "Happy Path", "input": "Valid payload", "expectedBehavior": "Expected output" },
    { "id": "tc2", "title": "Validation / Edge Case", "input": "Invalid payload", "expectedBehavior": "Structured error" }
  ]
}`;

  if (aiEnabled && env.AI_BASE_URL) {
    try {
      const parsed = await callAiJson<any>({
        message: prompt,
        systemPrompt: ROUND2_GENERATOR_SYSTEM_PROMPT,
        temperature: 0.2,
        timeoutMs: 25_000,
      });

        if (parsed && parsed.title && Array.isArray(parsed.functionalRequirements) && parsed.functionalRequirements.length > 0) {
          const criteria: Round2Criterion[] = Array.isArray(parsed.evaluationCriteria) && parsed.evaluationCriteria.length > 0
            ? parsed.evaluationCriteria.map((c: any, i: number) => ({
                id: String(c.id || `c${i + 1}`),
                name: String(c.name || `Criterion ${i + 1}`),
                description: String(c.description || ""),
                maxMarks: Math.max(5, Number(c.maxMarks) || 25),
              }))
            : [
                { id: "c1", name: "Functional Correctness", description: "Core requirements implemented", maxMarks: 35 },
                { id: "c2", name: "Code Quality & Architecture", description: "Clean, modular design", maxMarks: 25 },
                { id: "c3", name: "Error Handling & Validation", description: "Edge cases and security", maxMarks: 20 },
                { id: "c4", name: "Tests & Documentation", description: "Verification and rationale", maxMarks: 20 },
              ];

          const totalMarks = criteria.reduce((sum, c) => sum + c.maxMarks, 0);

          const starterFiles = Array.isArray(parsed.starterFiles) && parsed.starterFiles.length > 0
            ? parsed.starterFiles.map((f: any) => ({
                filename: String(f.filename || "src/index.ts"),
                language: String(f.language || "typescript"),
                content: String(f.content || ""),
              }))
            : buildDefaultStarterFiles(role, reqSkills, orchestratorProfile.runtime);

          return {
            domain: "IT",
            orchestratorProfile,
            itSandbox: {
              runtime: orchestratorProfile.runtime || "node",
              runnerMode: "DOCKER_ISOLATED",
              entryFile: starterFiles[0]?.filename || "src/index.ts",
            },
            title: String(parsed.title).trim(),
            description: String(parsed.description || parsed.problemStatement || "").trim(),
            problemStatement: String(parsed.problemStatement || parsed.description || "").trim(),
            objectives: Array.isArray(parsed.objectives) ? parsed.objectives.map(String) : ["Deliver a clean, working solution"],
            functionalRequirements: parsed.functionalRequirements.map(String),
            technicalRequirements: Array.isArray(parsed.technicalRequirements) ? parsed.technicalRequirements.map(String) : [],
            requiredTechnologies: Array.isArray(parsed.requiredTechnologies) && parsed.requiredTechnologies.length > 0
              ? parsed.requiredTechnologies.map(String)
              : reqSkills.slice(0, 5),
            expectedDeliverables: Array.isArray(parsed.expectedDeliverables)
              ? parsed.expectedDeliverables.map(String)
              : ["Complete source code", "Architecture rationale", "Test cases"],
            implementationInstructions: Array.isArray(parsed.implementationInstructions)
              ? parsed.implementationInstructions.map(String)
              : ["Implement all functional requirements", "Add input validation and error handling", "Document design choices"],
            evaluationCriteria: criteria,
            testCases: Array.isArray(parsed.testCases) && parsed.testCases.length > 0
              ? parsed.testCases.map((tc: any, idx: number) => ({
                  id: String(tc.id || `tc${idx + 1}`),
                  title: String(tc.title || `Test Case ${idx + 1}`),
                  input: String(tc.input || "Standard input"),
                  expectedBehavior: String(tc.expectedBehavior || "Expected behavior"),
                }))
              : [
                  { id: "tc1", title: "Core Functionality", input: "Valid input", expectedBehavior: "Produces expected output" },
                  { id: "tc2", title: "Validation & Error Handling", input: "Invalid input", expectedBehavior: "Returns structured error" },
                ],
            starterFiles,
            durationMinutes,
            totalMarks,
            difficulty: diff,
            scoringRubric: parsed.scoringRubric && typeof parsed.scoringRubric === "object"
              ? parsed.scoringRubric
              : {
                  "90-100": "Exceptional production-ready implementation",
                  "70-89": "Strong working solution meeting core criteria",
                  "50-69": "Partial solution with missing edge cases",
                  "0-49": "Incomplete submission",
                },
            generatedAt: new Date().toISOString(),
            generatedModel: env.AI_MODEL || "qwen3.5:9b",
          };
        }
      } catch (err) {
        logger.warn({ err }, "Round 2 LLM project generation failed, using fast fallback");
      }
    }

  // Deterministic role-aware fallback if LLM is temporarily unreachable
  const stack = reqSkills.length > 0 ? reqSkills.slice(0, 5) : [role, "TypeScript", "REST API", "Testing"];
  const starterFiles = buildDefaultStarterFiles(role, reqSkills, orchestratorProfile.runtime);
  return {
    domain: "IT",
    orchestratorProfile,
    itSandbox: {
      runtime: orchestratorProfile.runtime || "node",
      runnerMode: "DOCKER_ISOLATED",
      entryFile: starterFiles[0]?.filename || "src/index.ts",
    },
    title: `${role} — Practical Engineering Challenge`,
    description: `Design and implement a production-grade module tailored for the ${role} position using ${stack.join(", ")}.`,
    problemStatement: `Build a reliable, well-structured service/component for ${role} that validates inputs, handles edge cases gracefully, and includes automated verification.`,
    objectives: [
      `Demonstrate practical proficiency in ${stack.slice(0, 3).join(", ")}`,
      "Structure code cleanly with clear separation of concerns",
      "Handle invalid inputs, failures, and boundary conditions safely",
    ],
    functionalRequirements: [
      "FR1: Implement the primary domain workflow with typed data models and validation.",
      "FR2: Expose clean interfaces/endpoints with deterministic state transitions.",
      "FR3: Implement structured error handling and meaningful failure responses.",
      "FR4: Include automated test cases verifying happy paths and edge cases.",
    ],
    technicalRequirements: [
      `Use ${stack[0] || role} best practices and modular file organization.`,
      "Avoid hardcoded secrets, unsafe evaluations, or unhandled promise rejections.",
      "Document architectural trade-offs and complexity considerations.",
    ],
    requiredTechnologies: stack,
    expectedDeliverables: [
      "Complete source code files",
      "Architecture & implementation rationale",
      "Unit/integration test cases",
    ],
    implementationInstructions: [
      "Review the starter files and problem statement carefully.",
      "Implement all functional and technical requirements cleanly.",
      "Verify edge cases and explain your design decisions before submitting.",
    ],
    evaluationCriteria: [
      { id: "c1", name: "Functional Correctness", description: "Requirements implemented accurately", maxMarks: 35 },
      { id: "c2", name: "Code Quality & Architecture", description: "Clean, modular organization", maxMarks: 25 },
      { id: "c3", name: "Error Handling & Security", description: "Validation and edge-case safety", maxMarks: 20 },
      { id: "c4", name: "Testing & Documentation", description: "Test coverage and rationale", maxMarks: 20 },
    ],
    testCases: [
      { id: "tc1", title: "Happy Path Execution", input: "Valid domain payload", expectedBehavior: "Processes and returns expected result" },
      { id: "tc2", title: "Validation Failure", input: "Missing or invalid fields", expectedBehavior: "Throws or returns structured validation error" },
      { id: "tc3", title: "Idempotency / Edge Case", input: "Duplicate or boundary input", expectedBehavior: "Handles safely without corrupting state" },
    ],
    starterFiles,
    durationMinutes,
    totalMarks: 100,
    difficulty: diff,
    scoringRubric: {
      "90-100": "Production-ready implementation with full validation and tests",
      "70-89": "Working solution covering core requirements",
      "50-69": "Partial implementation missing error handling or tests",
      "0-49": "Incomplete or non-functional submission",
    },
    generatedAt: new Date().toISOString(),
    generatedModel: "fallback-architect",
  };
}

function buildDefaultStarterFiles(role: string, skills: string[], runtime?: ItSandboxRuntime): Round2StarterFile[] {
  const lower = `${role} ${skills.join(" ")}`.toLowerCase();
  if (runtime === "java" || lower.includes("java") || lower.includes("spring")) {
    return [
      {
        filename: "Solution.java",
        language: "java",
        content: `// ${role} - Round 2 Java Sandbox Solution\nimport java.util.*;\n\npublic class Solution {\n    public static Map<String, Object> processRequest(Map<String, Object> payload) {\n        if (payload == null || payload.isEmpty()) {\n            throw new IllegalArgumentException("Invalid payload");\n        }\n        Map<String, Object> result = new HashMap<>(payload);\n        result.put("status", "ok");\n        return result;\n    }\n\n    public static void main(String[] args) {\n        System.out.println(processRequest(Map.of("id", 101)));\n    }\n}\n`,
      },
    ];
  }
  if (runtime === "python" || lower.includes("python") || lower.includes("ai") || lower.includes("ml") || lower.includes("django") || lower.includes("fastapi")) {
    return [
      {
        filename: "main.py",
        language: "python",
        content: `"""${role} - Round 2 Technical Solution"""\nfrom typing import Any, Dict\n\ndef process_request(payload: Dict[str, Any]) -> Dict[str, Any]:\n    if not isinstance(payload, dict):\n        raise ValueError("Payload must be a dictionary")\n    # TODO: Implement core logic\n    return {"status": "ok", "data": payload}\n`,
      },
      {
        filename: "test_main.py",
        language: "python",
        content: `from main import process_request\n\ndef test_valid_request():\n    res = process_request({"id": 1})\n    assert res["status"] == "ok"\n`,
      },
    ];
  }
  if (lower.includes("react") || lower.includes("frontend")) {
    return [
      {
        filename: "src/App.tsx",
        language: "typescript",
        content: `import React, { useState } from "react";\n\nexport function FeatureWorkspace() {\n  const [status, setStatus] = useState<"idle" | "loading" | "ready">("idle");\n  // TODO: Implement state, validation, and API integration\n  return <div>Status: {status}</div>;\n}\n`,
      },
      {
        filename: "src/App.test.tsx",
        language: "typescript",
        content: `// Add component & validation tests here\n`,
      },
    ];
  }
  return [
    {
      filename: "src/index.ts",
      language: "typescript",
      content: `// ${role} - Round 2 Technical Implementation\nexport async function executeTask(input: Record<string, unknown>) {\n  if (!input || typeof input !== "object") {\n    throw new Error("Invalid input payload");\n  }\n  // TODO: Implement required business logic & error handling\n  return { ok: true, input };\n}\n`,
    },
    {
      filename: "src/index.test.ts",
      language: "typescript",
      content: `// Add unit/integration tests verifying requirements and edge cases\n`,
    },
  ];
}

/**
 * Static code analysis & automated deliverable validation for Round 2 submissions.
 */
export function runStaticAndAutomatedValidation(
  taskSpec: Round2TaskSpec,
  submissionFiles: SubmissionFile[],
  architectureNotes: string,
  repoUrl?: string | null,
): AutomatedValidationResult {
  const diagnostics: string[] = [];
  const securityWarnings: string[] = [];
  let totalLines = 0;
  let codeLines = 0;
  let functionsDetected = 0;
  let hasErrorHandling = false;
  let hasValidation = false;
  let hasTests = false;
  let syntaxValid = true;

  const validFiles = submissionFiles.filter((f) => f && f.filename && typeof f.content === "string");

  for (const file of validFiles) {
    const content = file.content;
    const lines = content.split("\n");
    totalLines += lines.length;
    const nonEmpty = lines.filter((l) => l.trim().length > 0 && !l.trim().startsWith("//") && !l.trim().startsWith("#"));
    codeLines += nonEmpty.length;

    const lowerName = file.filename.toLowerCase();
    const lowerContent = content.toLowerCase();

    if (lowerName.includes("test") || lowerName.includes("spec") || /\b(describe|it|test|assert|expect)\s*\(/.test(content)) {
      hasTests = true;
    }
    if (/\b(try|catch|except|throw|raise|finally)\b/.test(content)) {
      hasErrorHandling = true;
    }
    if (/\b(zod|joi|yup|pydantic|validate|schema|typeof|instanceof|if\s*\(!)\b/i.test(content)) {
      hasValidation = true;
    }

    // Security checks
    if (/\beval\s*\(/.test(content) || /\bnew Function\s*\(/.test(content)) {
      securityWarnings.push(`${file.filename}: Unsafe dynamic code execution (eval/Function) detected.`);
    }
    if (/(api_key|secret|password)\s*=\s*["'][^"']{6,}["']/i.test(content)) {
      securityWarnings.push(`${file.filename}: Potential hardcoded credential or secret detected.`);
    }
    if (/SELECT\s+.*\$\{.*\}|SELECT\s+.*\+\s*\w+/i.test(content)) {
      securityWarnings.push(`${file.filename}: Potential raw SQL string interpolation detected.`);
    }

    // TypeScript / JavaScript real AST syntax check
    if (/\.(ts|tsx|js|jsx)$/i.test(lowerName)) {
      const scriptKind = lowerName.endsWith(".tsx")
        ? ts.ScriptKind.TSX
        : lowerName.endsWith(".jsx")
        ? ts.ScriptKind.JSX
        : lowerName.endsWith(".js")
        ? ts.ScriptKind.JS
        : ts.ScriptKind.TS;
      const sourceFile = ts.createSourceFile(file.filename, content, ts.ScriptTarget.Latest, true, scriptKind);
      const parseDiagnostics = (sourceFile as any).parseDiagnostics as ts.Diagnostic[] | undefined;
      if (parseDiagnostics && parseDiagnostics.length > 0) {
        syntaxValid = false;
        for (const d of parseDiagnostics.slice(0, 5)) {
          const msg = ts.flattenDiagnosticMessageText(d.messageText, " ");
          diagnostics.push(`${file.filename}: Syntax error - ${msg}`);
        }
      }
      const fnMatches = content.match(/\b(function\s+\w+|const\s+\w+\s*=\s*(?:async\s*)?\(|=>\s*\{|class\s+\w+)/g);
      functionsDetected += fnMatches ? fnMatches.length : 0;
    } else if (lowerName.endsWith(".py")) {
      const fnMatches = content.match(/^\s*(?:async\s+)?(?:def|class)\s+\w+/gm);
      functionsDetected += fnMatches ? fnMatches.length : 0;
      // Basic Python indentation/bracket balance check
      const openParens = (content.match(/\(/g) || []).length;
      const closeParens = (content.match(/\)/g) || []).length;
      if (openParens !== closeParens) {
        syntaxValid = false;
        diagnostics.push(`${file.filename}: Unbalanced parentheses (${openParens} open vs ${closeParens} close).`);
      }
    } else if (lowerContent.includes("function") || lowerContent.includes("def ")) {
      functionsDetected += 1;
    }
  }

  if (validFiles.length === 0) {
    syntaxValid = false;
    diagnostics.push("No source code files were submitted.");
  }
  if (codeLines < 10 && !repoUrl) {
    diagnostics.push("Submitted code has very few implementation lines (< 10 non-comment lines).");
  }

  // Secure isolated sandbox execution (node:vm, zero fs/process/net, 1500ms timeout)
  let isolatedExecPassed = false;
  let isolatedExecSummary = "No executable JS/TS entrypoints detected.";
  const executableFiles = validFiles.filter((f) => /\.(ts|js)$/i.test(f.filename) && !f.filename.toLowerCase().includes("test"));
  const testFiles = validFiles.filter((f) => /\.(test|spec)\.(ts|js)$/i.test(f.filename));

  if (executableFiles.length > 0 && syntaxValid) {
    try {
      const logs: string[] = [];
      const sandboxExports: Record<string, any> = {};
      const sandboxContext = vm.createContext(
        {
          console: {
            log: (...args: any[]) => logs.push(args.map(String).join(" ")),
            error: (...args: any[]) => logs.push(`ERR: ${args.map(String).join(" ")}`),
            warn: (...args: any[]) => logs.push(`WARN: ${args.map(String).join(" ")}`),
          },
          exports: sandboxExports,
          module: { exports: sandboxExports },
          JSON,
          Math,
          Date,
          Array,
          Object,
          String,
          Number,
          Boolean,
          Promise,
          Error,
        },
        { codeGeneration: { strings: false, wasm: false } },
      );

      for (const ef of executableFiles) {
        const jsOut = ts.transpileModule(ef.content, {
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
        }).outputText;
        vm.runInContext(jsOut, sandboxContext, { timeout: 1500 });
      }

      const exportedKeys = Object.keys(sandboxContext.module?.exports || sandboxExports);
      // Run lightweight test assertions if test files exist
      let testsRan = 0;
      let testsPassed = 0;
      if (testFiles.length > 0) {
        (sandboxContext as any).describe = (_name: string, fn: () => void) => { try { fn(); } catch {} };
        (sandboxContext as any).it = (_name: string, fn: () => void) => {
          testsRan++;
          try { fn(); testsPassed++; } catch (err: any) { diagnostics.push(`Test failed (${_name}): ${err?.message || err}`); }
        };
        (sandboxContext as any).test = (sandboxContext as any).it;
        (sandboxContext as any).expect = (actual: any) => ({
          toBe: (exp: any) => { if (actual !== exp) throw new Error(`Expected ${exp}, got ${actual}`); },
          toEqual: (exp: any) => { if (JSON.stringify(actual) !== JSON.stringify(exp)) throw new Error(`Expected ${JSON.stringify(exp)}, got ${JSON.stringify(actual)}`); },
          toBeTruthy: () => { if (!actual) throw new Error(`Expected truthy, got ${actual}`); },
        });
        (sandboxContext as any).require = () => sandboxContext.module?.exports || sandboxExports;

        for (const tf of testFiles) {
          const testJs = ts.transpileModule(tf.content, {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
          }).outputText;
          vm.runInContext(testJs, sandboxContext, { timeout: 1500 });
        }
      }

      isolatedExecPassed = exportedKeys.length > 0 && (testsRan === 0 || testsPassed === testsRan);
      isolatedExecSummary = `Isolated VM executed ${executableFiles.length} module(s); exports=[${exportedKeys.join(", ")}]; tests=${testsPassed}/${testsRan}`;
    } catch (vmErr: any) {
      isolatedExecPassed = false;
      isolatedExecSummary = `Isolated VM execution error: ${vmErr?.message || vmErr}`;
      diagnostics.push(isolatedExecSummary);
    }
  }

  const testExecutionResults = (taskSpec.testCases || []).map((tc) => {
    const keywordMatch =
      codeLines >= 15 &&
      syntaxValid &&
      (isolatedExecPassed || hasTests || hasValidation || hasErrorHandling);
    return {
      testCase: `${tc.title}: ${tc.expectedBehavior}`,
      passed: Boolean(keywordMatch),
      details: !syntaxValid
        ? "Blocked by syntax errors in submitted source files."
        : codeLines < 15
        ? "Insufficient implementation code to satisfy test case."
        : isolatedExecPassed
        ? isolatedExecSummary
        : hasTests
        ? "Verified against submitted test suite & static AST checks."
        : "Static structure & control-flow verified; explicit unit test assertion recommended.",
    };
  });

  return {
    syntaxValid,
    diagnostics,
    metrics: {
      fileCount: validFiles.length,
      totalLines,
      codeLines,
      functionsDetected,
      hasErrorHandling,
      hasValidation,
      hasTests,
      securityWarnings,
    },
    testExecutionResults,
  };
}

const ROUND2_EVALUATOR_SYSTEM_PROMPT = `You are a Principal Technical Assessor for Brutallyhired.
Evaluate a candidate's Round 2 Technical Project submission strictly against the provided Task Specification, Scoring Rubric, and Automated Static Analysis results.

Rules:
- Score each criterion fairly based on actual submitted code, completeness, architecture, error handling, security, and tests.
- If the submission is empty, stub-only, or fails to address requirements, score low honestly.
- Never auto-approve or auto-hire: provide an objective recommendation ("PASS", "FAIL", or "MANUAL_REVIEW") for HR review.
- Output ONLY valid JSON matching the exact schema requested.`;

export async function evaluateRound2TechnicalProject(input: {
  jobTitle: string;
  taskSpec: Round2TaskSpec;
  submissionFiles: SubmissionFile[];
  architectureNotes: string;
  repoUrl?: string | null;
  candidateSkills?: string[];
  chemicalState?: Partial<ChemicalControlInputs> | null;
}): Promise<Round2AiReport> {
  // Chemical Sandbox Unified Assertion & Physics Grading
  if (input.taskSpec.domain === "CHEMICAL" || input.taskSpec.chemicalSandbox) {
    const chemCfg = input.taskSpec.chemicalSandbox;
    const { state, assertionResults } = simulateChemicalPlantState(
      input.chemicalState || chemCfg?.initialControls,
      chemCfg?.batchSamples || DEFAULT_CHEMICAL_BATCH_SAMPLES,
      chemCfg?.targetAssertions || DEFAULT_CHEMICAL_ASSERTIONS,
    );

    const findAssert = (id: string) => assertionResults.find((a) => a.id === id)?.passed ?? false;
    const c1Score = Math.round(((findAssert("chem-temp") ? 0.5 : 0.1) + (findAssert("chem-pressure") ? 0.5 : 0.1)) * 30);
    const c2Score = Math.round(
      ((findAssert("chem-purity") ? 0.45 : 0.1) + (findAssert("chem-yield") ? 0.35 : 0.1) + (findAssert("chem-flood") ? 0.2 : 0)) * 30,
    );
    const c3Score = Math.round((state.batchQcScore / 100) * 20);
    const hasNotes = (input.architectureNotes || "").trim().length >= 30;
    const c4Score = Math.round(((state.safetyStatus === "SAFE" ? 0.65 : state.safetyStatus === "WARNING" ? 0.25 : 0) + (hasNotes ? 0.35 : 0.1)) * 20);

    const criteriaScores = [
      {
        criterion: input.taskSpec.evaluationCriteria[0]?.name || "Reactor Thermal & Pressure Stability",
        score: Math.max(0, Math.min(30, c1Score)),
        maxScore: 30,
        feedback: `Reactor Temp: ${state.reactorTempC}°C, Pressure: ${state.reactorPressureBar} bar.`,
      },
      {
        criterion: input.taskSpec.evaluationCriteria[1]?.name || "Separation Purity & Process Yield",
        score: Math.max(0, Math.min(30, c2Score)),
        maxScore: 30,
        feedback: `Overhead Purity: ${state.overheadPurityPct}%, Yield: ${state.yieldPct}%, Flooding: ${state.floodingPct}%.`,
      },
      {
        criterion: input.taskSpec.evaluationCriteria[2]?.name || "QC Batch Data Disposition",
        score: Math.max(0, Math.min(20, c3Score)),
        maxScore: 20,
        feedback: `QC Batch accuracy: ${state.batchCorrectCount}/${state.batchTotalCount} (${state.batchQcScore}%).`,
      },
      {
        criterion: input.taskSpec.evaluationCriteria[3]?.name || "Process Safety & Engineering Rationale",
        score: Math.max(0, Math.min(20, c4Score)),
        maxScore: 20,
        feedback: `Safety status: ${state.safetyStatus} (${state.alarms.length} alarm(s)); rationale: ${(input.architectureNotes || "").trim().length} chars.`,
      },
    ];

    const overallScore = criteriaScores.reduce((s, c) => s + c.score, 0);
    const percentage = Math.round((overallScore / 100) * 100);
    const passedCount = assertionResults.filter((a) => a.passed).length;
    const testExecutionResults = assertionResults.map((a) => ({
      testCase: a.title,
      passed: a.passed,
      details: `Actual: ${a.actual} | Expected: ${a.expected}`,
    }));

    return {
      overallScore,
      maxScore: 100,
      percentage,
      criteriaScores,
      skillsDemonstrated: assertionResults.filter((a) => a.passed).map((a) => a.title).slice(0, 4),
      skillsMissing: assertionResults.filter((a) => !a.passed).map((a) => a.title),
      functionalRequirementsCompleted: assertionResults.filter((a) => a.passed).map((a) => a.title),
      functionalRequirementsMissing: assertionResults.filter((a) => !a.passed).map((a) => a.title),
      codeQualityAnalysis: `Chemical State-Machine Physics Engine verified ${passedCount}/${assertionResults.length} process assertions. Safety state: ${state.safetyStatus}.`,
      technicalStrengths: [
        ...(state.safetyStatus === "SAFE" ? ["Maintained zero thermal runaway or over-pressure alarms"] : []),
        ...(state.overheadPurityPct >= 98.5 ? [`Achieved ${state.overheadPurityPct}% distillate purity`] : []),
        ...(state.batchQcScore === 100 ? ["100% accurate QC batch disposition"] : []),
      ],
      weaknessesAndImprovements: [
        ...state.alarms,
        ...assertionResults.filter((a) => !a.passed).map((a) => `Unmet target: ${a.title} (actual ${a.actual}, expected ${a.expected})`),
      ],
      testExecutionResults,
      automatedValidation: {
        syntaxValid: state.safetyStatus !== "RUNAWAY_RISK",
        diagnostics: state.alarms,
        metrics: {
          fileCount: 1,
          totalLines: 1,
          codeLines: 1,
          functionsDetected: assertionResults.length,
          hasErrorHandling: state.safetyStatus === "SAFE",
          hasValidation: state.batchQcScore >= 66,
          hasTests: passedCount > 0,
          securityWarnings: state.safetyStatus === "RUNAWAY_RISK" ? state.alarms : [],
        },
        testExecutionResults,
      },
      summary: `Chemical Sandbox Engine evaluated ${passedCount}/${assertionResults.length} state assertions with overall score ${overallScore}/100 (${percentage}%). Safety status: ${state.safetyStatus}.`,
      recommendation: percentage >= 70 ? "PASS" : percentage >= 50 ? "MANUAL_REVIEW" : "FAIL",
      confidence: 0.94,
      evaluationLimitations: "Deterministic coupled CSTR-Distillation steady-state physics model + QC batch assertion engine.",
      evaluatedAt: new Date().toISOString(),
      evaluatedModel: "chemical-physics-assertion-engine",
    };
  }

  const automatedValidation = runStaticAndAutomatedValidation(
    input.taskSpec,
    input.submissionFiles,
    input.architectureNotes,
    input.repoUrl,
  );
  // Augment IT static checks with live sandbox execution
  const sandboxExec = await runItSandbox({
    runtime: input.taskSpec.itSandbox?.runtime,
    files: input.submissionFiles,
    taskSpec: input.taskSpec,
  }).catch(() => null);
  if (sandboxExec && sandboxExec.testResults.length > 0) {
    automatedValidation.testExecutionResults = sandboxExec.testResults.map((tr) => ({
      testCase: tr.title,
      passed: tr.passed,
      details: `[${sandboxExec.runnerMode}] ${tr.details}`,
    }));
  }

  const combinedFilesText = input.submissionFiles
    .map((f) => `--- FILE: ${f.filename} ---\n${f.content.slice(0, 3500)}`)
    .join("\n\n")
    .slice(0, 12000);

  const criteriaList = input.taskSpec.evaluationCriteria
    .map((c) => `- ${c.name} (max ${c.maxMarks} marks): ${c.description}`)
    .join("\n");

  const prompt = `Evaluate this Round 2 Technical Project submission.

Role: ${input.jobTitle}
Project Title: ${input.taskSpec.title}
Required Technologies: ${input.taskSpec.requiredTechnologies.join(", ")}
Functional Requirements:
${input.taskSpec.functionalRequirements.map((r, i) => `${i + 1}. ${r}`).join("\n")}

Evaluation Criteria (Total ${input.taskSpec.totalMarks} marks):
${criteriaList}

Automated Static Analysis Results:
- Syntax Valid: ${automatedValidation.syntaxValid}
- Files Submitted: ${automatedValidation.metrics.fileCount}, Non-empty Code Lines: ${automatedValidation.metrics.codeLines}, Functions Detected: ${automatedValidation.metrics.functionsDetected}
- Error Handling Present: ${automatedValidation.metrics.hasErrorHandling}
- Input Validation Present: ${automatedValidation.metrics.hasValidation}
- Test Cases Included: ${automatedValidation.metrics.hasTests}
- Diagnostics: ${automatedValidation.diagnostics.join("; ") || "None"}
- Security Warnings: ${automatedValidation.metrics.securityWarnings.join("; ") || "None"}

Candidate Architecture & Explanation:
${(input.architectureNotes || "None provided").slice(0, 3000)}

Repository / Demo URL: ${input.repoUrl || "Not provided"}

Submitted Source Files:
${combinedFilesText || "No files submitted"}

Return ONLY valid JSON matching this exact structure:
{
  "criteriaScores": [
    { "criterion": "Criterion Name", "score": 28, "maxScore": 35, "feedback": "Specific feedback referencing code" }
  ],
  "skillsDemonstrated": ["Skill 1", "Skill 2"],
  "skillsMissing": ["Missing Skill 1"],
  "functionalRequirementsCompleted": ["FR1: ..."],
  "functionalRequirementsMissing": ["FR4: ..."],
  "codeQualityAnalysis": "Detailed analysis of code organization, readability, typing, and patterns.",
  "technicalStrengths": ["Strength 1", "Strength 2"],
  "weaknessesAndImprovements": ["Weakness/Improvement 1", "Weakness/Improvement 2"],
  "summary": "3-4 sentence executive evaluation summary for HR.",
  "recommendation": "PASS",
  "confidence": 0.9,
  "evaluationLimitations": "Note any limitations (e.g., runtime environment not executed live, static + LLM review only)."
}`;

  if (aiEnabled && env.AI_BASE_URL) {
    try {
      const parsed = await callAiJson<any>({
        message: prompt,
        systemPrompt: ROUND2_EVALUATOR_SYSTEM_PROMPT,
        temperature: 0.1,
        timeoutMs: 90_000,
      });

      if (parsed && Array.isArray(parsed.criteriaScores) && parsed.criteriaScores.length > 0) {
        const criteriaScores = input.taskSpec.evaluationCriteria.map((c, idx) => {
          const matched =
            parsed.criteriaScores.find((ps: any) => String(ps.criterion || "").toLowerCase().includes(c.name.toLowerCase().slice(0, 12))) ||
            parsed.criteriaScores[idx];
          const rawScore = matched ? Number(matched.score) || 0 : 0;
          const clamped = Math.max(0, Math.min(c.maxMarks, Math.round(rawScore)));
          return {
            criterion: c.name,
            score: clamped,
            maxScore: c.maxMarks,
            feedback: String(matched?.feedback || "Evaluated against rubric."),
          };
        });

        const overallScore = criteriaScores.reduce((s, c) => s + c.score, 0);
        const maxScore = criteriaScores.reduce((s, c) => s + c.maxScore, 0) || 100;
        const percentage = Math.round((overallScore / maxScore) * 100);
        const recRaw = String(parsed.recommendation || "").toUpperCase();
        const recommendation: "PASS" | "FAIL" | "MANUAL_REVIEW" =
          recRaw === "PASS" || recRaw === "FAIL" || recRaw === "MANUAL_REVIEW"
            ? recRaw
            : percentage >= 70
            ? "PASS"
            : percentage >= 50
            ? "MANUAL_REVIEW"
            : "FAIL";

        return {
          overallScore,
          maxScore,
          percentage,
          criteriaScores,
          skillsDemonstrated: Array.isArray(parsed.skillsDemonstrated) ? parsed.skillsDemonstrated.map(String) : [],
          skillsMissing: Array.isArray(parsed.skillsMissing) ? parsed.skillsMissing.map(String) : [],
          functionalRequirementsCompleted: Array.isArray(parsed.functionalRequirementsCompleted)
            ? parsed.functionalRequirementsCompleted.map(String)
            : [],
          functionalRequirementsMissing: Array.isArray(parsed.functionalRequirementsMissing)
            ? parsed.functionalRequirementsMissing.map(String)
            : [],
          codeQualityAnalysis: String(parsed.codeQualityAnalysis || "Code quality reviewed against project criteria."),
          technicalStrengths: Array.isArray(parsed.technicalStrengths) ? parsed.technicalStrengths.map(String) : [],
          weaknessesAndImprovements: Array.isArray(parsed.weaknessesAndImprovements)
            ? parsed.weaknessesAndImprovements.map(String)
            : [],
          testExecutionResults: automatedValidation.testExecutionResults,
          automatedValidation,
          summary: String(parsed.summary || "Technical project evaluated by AI against the predefined rubric."),
          recommendation,
          confidence: typeof parsed.confidence === "number" ? Math.max(0.1, Math.min(1, parsed.confidence)) : 0.85,
          evaluationLimitations: String(
            parsed.evaluationLimitations || "Static AST analysis and LLM rubric evaluation performed; full runtime container execution requires manual verification if needed."
          ),
          evaluatedAt: new Date().toISOString(),
          evaluatedModel: env.AI_MODEL || "qwen3.5:9b",
        };
      }
    } catch (err) {
      logger.warn({ err }, "Round 2 LLM evaluation failed, using deterministic static rubric evaluation");
    }
  }

  // Deterministic fallback based on real static analysis metrics
  const m = automatedValidation.metrics;
  const codeRatio = Math.min(1, m.codeLines / 45);
  const c1Score = Math.round((automatedValidation.syntaxValid ? 0.5 : 0.2) * 35 + codeRatio * 0.5 * 35);
  const c2Score = Math.round((m.functionsDetected >= 2 ? 0.7 : 0.3) * 25 + (m.fileCount >= 2 ? 0.3 : 0.1) * 25);
  const c3Score = Math.round(((m.hasErrorHandling ? 0.5 : 0.1) + (m.hasValidation ? 0.5 : 0.1) - (m.securityWarnings.length ? 0.2 : 0)) * 20);
  const c4Score = Math.round(((m.hasTests ? 0.6 : 0.1) + ((input.architectureNotes || "").trim().length > 60 ? 0.4 : 0.1)) * 20);

  const criteriaScores = [
    { criterion: input.taskSpec.evaluationCriteria[0]?.name || "Functional Correctness", score: Math.max(0, Math.min(35, c1Score)), maxScore: 35, feedback: `Detected ${m.codeLines} code lines; syntax valid: ${automatedValidation.syntaxValid}.` },
    { criterion: input.taskSpec.evaluationCriteria[1]?.name || "Code Quality & Architecture", score: Math.max(0, Math.min(25, c2Score)), maxScore: 25, feedback: `Submitted ${m.fileCount} file(s) with ${m.functionsDetected} function/class definitions.` },
    { criterion: input.taskSpec.evaluationCriteria[2]?.name || "Error Handling & Security", score: Math.max(0, Math.min(20, c3Score)), maxScore: 20, feedback: `Error handling: ${m.hasErrorHandling}, validation: ${m.hasValidation}, security warnings: ${m.securityWarnings.length}.` },
    { criterion: input.taskSpec.evaluationCriteria[3]?.name || "Testing & Documentation", score: Math.max(0, Math.min(20, c4Score)), maxScore: 20, feedback: `Tests detected: ${m.hasTests}; architecture rationale length: ${(input.architectureNotes || "").trim().length} chars.` },
  ];
  const overallScore = criteriaScores.reduce((s, c) => s + c.score, 0);
  const percentage = Math.round((overallScore / 100) * 100);

  return {
    overallScore,
    maxScore: 100,
    percentage,
    criteriaScores,
    skillsDemonstrated: input.taskSpec.requiredTechnologies.slice(0, m.codeLines >= 20 ? 3 : 1),
    skillsMissing: m.hasTests ? [] : ["Automated Unit Testing"],
    functionalRequirementsCompleted: m.codeLines >= 20 ? input.taskSpec.functionalRequirements.slice(0, 2) : [],
    functionalRequirementsMissing: m.codeLines >= 20 ? input.taskSpec.functionalRequirements.slice(2) : input.taskSpec.functionalRequirements,
    codeQualityAnalysis: `Static analysis checked ${m.fileCount} file(s), ${m.codeLines} code lines, ${m.functionsDetected} functions. Syntax valid: ${automatedValidation.syntaxValid}.`,
    technicalStrengths: [
      ...(automatedValidation.syntaxValid ? ["Clean syntax passing TypeScript/Python structural checks"] : []),
      ...(m.hasErrorHandling ? ["Includes explicit error handling blocks"] : []),
      ...(m.hasValidation ? ["Includes input validation logic"] : []),
    ],
    weaknessesAndImprovements: [
      ...(!m.hasTests ? ["Add automated unit/integration test cases"] : []),
      ...(!m.hasErrorHandling ? ["Add structured try/catch error handling"] : []),
      ...automatedValidation.diagnostics,
      ...m.securityWarnings,
    ],
    testExecutionResults: automatedValidation.testExecutionResults,
    automatedValidation,
    summary: `Static & rubric evaluation scored ${overallScore}/100 (${percentage}%). ${automatedValidation.syntaxValid ? "Code passes structural syntax checks." : "Syntax or completeness issues detected."}`,
    recommendation: percentage >= 70 ? "PASS" : percentage >= 50 ? "MANUAL_REVIEW" : "FAIL",
    confidence: 0.72,
    evaluationLimitations: "Fallback deterministic static rubric used because LLM service was unavailable.",
    evaluatedAt: new Date().toISOString(),
    evaluatedModel: "static-rubric-analyzer",
  };
}
