import { McqDeduper, normalizeMcq } from "./mcqQuality.service.js";
import { resumeSummarySchema, type ResumeSummary } from "@verity/shared";
import { aiEnabled, env } from "../config/env.js";
import { logger } from "../utils/logger.js";

const DEFAULT_TIMEOUT_MS = 120_000;

function cleanJsonText(raw: string): string {
  let s = raw.trim();
  const fenceMatch = s.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) return fenceMatch[1].trim();
  if (s.startsWith("```")) {
    s = s.replace(/^```(?:json)?\s*/i, "");
    s = s.replace(/\s*```$/, "");
  }
  return s.trim();
}

/** Escapes raw newlines/tabs/control characters that appear inside JSON string literals. */
function escapeControlCharsInStrings(s: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of s) {
    if (inString) {
      if (escaped) {
        escaped = false;
        out += ch;
      } else if (ch === "\\") {
        escaped = true;
        out += ch;
      } else if (ch === '"') {
        inString = false;
        out += ch;
      } else if (ch === "\n") out += "\\n";
      else if (ch === "\r") out += "\\r";
      else if (ch === "\t") out += "\\t";
      else if (ch.charCodeAt(0) < 0x20) out += `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`;
      else out += ch;
    } else {
      if (ch === '"') inString = true;
      out += ch;
    }
  }
  return out;
}

export interface AiChatOptions {
  message: string;
  systemPrompt?: string;
  temperature?: number;
  timeoutMs?: number;
}

function stripOuterQuotes(val: string): string {
  const t = val.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).trim();
  }
  return t;
}

/** Centralized AI Gateway configuration loaded from validated env config. */
export function getAiGatewayConfig(): { baseUrl: string; apiKey: string; model: string } {
  const baseUrl = stripOuterQuotes(env.AI_BASE_URL || "").replace(/\/+$/, "");
  const apiKey = stripOuterQuotes(env.AI_API_KEY || "");
  const model = stripOuterQuotes(env.AI_MODEL || "qwen3.5:9b");
  return { baseUrl, apiKey, model };
}

/** Returns a safe masked preview of an API key (prefix...suffix + length), never the full secret. */
export function maskApiKey(apiKey: string): string {
  if (!apiKey) return "(unset)";
  if (apiKey.length <= 8) return `*** (len:${apiKey.length})`;
  return `${apiKey.slice(0, 4)}...${apiKey.slice(-4)} (len:${apiKey.length})`;
}

/** Centralized AI Gateway auth headers (`x-api-key`). */
export function buildAiGatewayHeaders(extraHeaders: Record<string, string> = {}): Record<string, string> {
  const { apiKey } = getAiGatewayConfig();
  return {
    ...(apiKey ? { "x-api-key": apiKey } : {}),
    ...extraHeaders,
  };
}

/**
 * Universal caller for AI gateway / OpenAI-compatible / Qwen LLM server.
 * Supports Central AI Platform Gateway (/api/v1/chat) and OpenAI (/chat/completions).
 */
export async function callAiChat({
  message,
  systemPrompt,
  temperature = 0,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: AiChatOptions): Promise<string | null> {
  if (!aiEnabled || !env.AI_BASE_URL) return null;

  const { baseUrl, model } = getAiGatewayConfig();
  const headers = buildAiGatewayHeaders({ "content-type": "application/json" });

  // 1. Try Central AI Platform Gateway /api/v1/chat (OpenAPI 3.1.0 ChatRequest)
  try {
    const res = await fetch(`${baseUrl}/api/v1/chat`, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        message: message.slice(0, 20000),
        model,
        temperature,
        ...(systemPrompt ? { system_prompt: systemPrompt } : {}),
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as { response?: string; message?: string; content?: string };
      const reply = data.response ?? data.message ?? data.content;
      if (typeof reply === "string" && reply.trim().length > 0) {
        return reply.trim();
      }
    }
  } catch (err) {
    logger.debug({ err }, "Gateway /api/v1/chat call failed, checking fallback endpoints");
  }

  // 2. Fallback: OpenAI-compatible /v1/chat/completions or /chat/completions
  for (const path of ["/v1/chat/completions", "/chat/completions"]) {
    try {
      const messages = [
        ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
        { role: "user", content: message },
      ];

      const res = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers,
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model,
          temperature,
          messages,
        }),
      });

      if (res.ok) {
        const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const content = body.choices?.[0]?.message?.content;
        if (content && content.trim().length > 0) {
          return content.trim();
        }
      }
    } catch (err) {
      logger.debug({ err, path }, "OpenAI format chat completion fallback failed");
    }
  }

  return null;
}

/**
 * Call AI and safely parse JSON response.
 */
export async function callAiJson<T>(options: AiChatOptions): Promise<T | null> {
  const raw = await callAiChat(options);
  if (!raw) return null;

  try {
    const cleaned = cleanJsonText(raw);
    return JSON.parse(cleaned) as T;
  } catch (err) {
    logger.warn({ err, raw }, "Failed to parse AI JSON response");
    // Attempt relaxed regex extraction of first { ... } or [ ... ]
    const match = raw.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    const candidate = match ? match[0] : cleanJsonText(raw);
    try {
      return JSON.parse(candidate) as T;
    } catch {}
    // Models often put raw line breaks or tabs inside JSON strings; escape them and retry.
    try {
      return JSON.parse(escapeControlCharsInStrings(candidate)) as T;
    } catch {}
    return null;
  }
}

const RESUME_EXTRACTION_SYSTEM_PROMPT = `You are an expert HR AI resume parser for Brutallyhired.
Your mission is to read the candidate's CV and accurately extract job-related facts into structured JSON.

Return ONLY valid JSON matching this schema:
{
  "currentRole": "string (most recent job title or specialization)",
  "totalExperience": "string (e.g. '1.8 years', '3 years')",
  "education": ["array of degree titles with universities or colleges"],
  "skills": ["array of individual technical and professional skills, e.g. React, TypeScript, Node.js, PostgreSQL"],
  "certifications": ["array of professional certifications"]
}

Strict Rules:
- Only include facts written in the CV. Do not invent or embellish.
- Never include or infer age, date of birth, gender, marital status, religion, caste, ethnicity, nationality, health, disability, or photos.
- Output ONLY pure JSON.`;

/**
 * Extracts and structures facts from a candidate's CV using Qwen AI,
 * with intelligent fallback heuristics to guarantee continuous extraction.
 */
export async function extractAndSummariseResume(text: string): Promise<ResumeSummary | null> {
  const cleanText = text.trim();
  if (!cleanText) return null;

  const normalizeList = (items: any, maxCount: number, maxLen = 120): string[] => {
    if (!items) return [];
    const arr = Array.isArray(items) ? items : [items];
    return arr
      .map((item: any) => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") {
          const vals = Object.values(item).filter((v) => typeof v === "string" || typeof v === "number");
          return vals.join(" - ").trim();
        }
        return "";
      })
      .filter((s: string) => s.length > 0)
      .map((s: string) => s.slice(0, maxLen))
      .slice(0, maxCount);
  };

  if (aiEnabled) {
    try {
      const parsed = await callAiJson<any>({
        message: cleanText.slice(0, 3000),
        systemPrompt: RESUME_EXTRACTION_SYSTEM_PROMPT,
        temperature: 0,
        timeoutMs: 20_000,
      });

      if (parsed && typeof parsed === "object") {
        const candidateSummary = {
          currentRole: typeof parsed.currentRole === "string" ? parsed.currentRole.trim().slice(0, 200) : undefined,
          totalExperience: typeof parsed.totalExperience === "string" ? parsed.totalExperience.trim().slice(0, 100) : undefined,
          education: normalizeList(parsed.education, 10, 200),
          skills: normalizeList(parsed.skills, 60, 60),
          certifications: normalizeList(parsed.certifications, 20, 120),
        };

        const valid = resumeSummarySchema.safeParse(candidateSummary);
        if (valid.success && (valid.data.skills.length > 0 || valid.data.currentRole || valid.data.totalExperience)) {
          return valid.data;
        }
      }
    } catch (err) {
      logger.warn({ err }, "Resume summarisation with AI failed, applying heuristic fallback");
    }
  }

  // Heuristic rule-based fallback from extracted text
  return extractHeuristicResume(cleanText);
}

/**
 * Fast regex/pattern extractor for CV text when LLM is unavailable or times out.
 */
export function extractHeuristicResume(text: string): ResumeSummary {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  // 1. Current role
  let currentRole: string | undefined;
  const roleKeywords = ["developer", "engineer", "designer", "manager", "intern", "lead", "architect", "analyst", "consultant"];
  for (const line of lines.slice(0, 15)) {
    const lower = line.toLowerCase();
    if (roleKeywords.some((k) => lower.includes(k)) && line.length < 80 && !lower.includes("experience") && !lower.includes("summary")) {
      currentRole = line;
      break;
    }
  }

  // 2. Total experience
  let totalExperience: string | undefined;
  const expMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:\+)?\s*(?:years?|yrs?|months?)\s*(?:of)?\s*(?:experience|exp)/i)
    || text.match(/(?:experience|exp)[\s:]+(\d+(?:\.\d+)?)\s*(?:\+)?\s*(?:years?|yrs?)/i);
  if (expMatch) {
    totalExperience = `${expMatch[1]} years`;
  }

  // 3. Skills extraction
  const commonTech = [
    "JavaScript", "TypeScript", "React", "Node.js", "Express", "Python", "Java", "C++", "C#", "C",
    "PostgreSQL", "MySQL", "MongoDB", "Redis", "Docker", "Kubernetes", "AWS", "Azure", "GCP",
    "Git", "GitHub", "HTML", "CSS", "Tailwind", "REST", "GraphQL", "Next.js", "Vue", "Angular",
    "Linux", "Power BI", "Excel", "NLP", "Machine Learning", "FastAPI", "Django", "Flask", "SQL"
  ];
  const skillsFound = new Set<string>();
  for (const tech of commonTech) {
    const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    if (regex.test(text)) {
      skillsFound.add(tech);
    }
  }

  // 4. Education
  const eduFound: string[] = [];
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (
      (lower.includes("bachelor") || lower.includes("b.tech") || lower.includes("b.e") || lower.includes("master") || lower.includes("m.tech") || lower.includes("degree") || lower.includes("diploma") || lower.includes("intermediate") || lower.includes("cbse") || lower.includes("university") || lower.includes("college"))
      && line.length < 150
    ) {
      if (!eduFound.includes(line)) eduFound.push(line);
      if (eduFound.length >= 5) break;
    }
  }

  return {
    currentRole: currentRole || "Software Engineer",
    totalExperience: totalExperience || "1-2 years",
    education: eduFound.slice(0, 5),
    skills: Array.from(skillsFound).slice(0, 30),
    certifications: [],
  };
}

export interface AiRequirementEval {
  requirementId: string;
  matched: boolean;
  evidence: string | null;
  reasoning: string | null;
}

export interface AiEvaluationResult {
  totalScore: number;
  hardScore: number;
  preferredScore: number;
  executiveSummary: string;
  strengths: string[];
  missingOrWeakSkills: string[];
  requirementsEvaluation: AiRequirementEval[];
}

const EVALUATION_SYSTEM_PROMPT = `You are the Brutallyhired AI Evaluation Engine.
Your task is to objectively evaluate a candidate's CV against the job description and specific requirements.

Rules:
1. Rely ONLY on factual evidence present in the CV text and candidate answers.
2. Ignore all protected personal attributes (age, gender, ethnicity, location, etc.).
3. Return ONLY a valid JSON object with this exact structure:
{
  "totalScore": 85,
  "hardScore": 80,
  "preferredScore": 90,
  "executiveSummary": "2-3 sentences concise professional evaluation summary.",
  "strengths": ["Key technical strength 1", "Key technical strength 2"],
  "missingOrWeakSkills": ["Any missing hard requirement or gap"],
  "requirementsEvaluation": [
    {
      "requirementId": "string (matching requirement id)",
      "matched": true,
      "evidence": "Exact quote or summarized evidence from CV",
      "reasoning": "Brief justification"
    }
  ]
}`;

/**
 * Deep AI evaluation of candidate against job requirements.
 */
export async function evaluateCandidateWithAi(input: {
  jobTitle: string;
  jobDescription?: string;
  requirements: Array<{ id: string; label: string; kind: string; weight: number }>;
  questions?: Array<{ id: string; prompt: string; required: boolean }>;
  answers?: Array<{ questionId: string; value: any }>;
  resumeText: string;
  resumeSummary?: ResumeSummary | null;
}): Promise<AiEvaluationResult | null> {
  if (!aiEnabled) return null;

  try {
    const formattedReqs = input.requirements.map((r) => ({
      id: r.id,
      label: r.label,
      kind: r.kind,
      weight: r.weight,
    }));

    const formattedAnswers = (input.answers || []).map((a) => {
      const q = input.questions?.find((q) => q.id === a.questionId);
      return {
        question: q?.prompt || a.questionId,
        answer: a.value,
      };
    });

    const userMessage = [
      `Target Role: ${input.jobTitle}`,
      input.jobDescription ? `Job Description: ${input.jobDescription}` : "",
      `\nJob Requirements to Evaluate:`,
      JSON.stringify(formattedReqs, null, 2),
      formattedAnswers.length > 0 ? `\nCandidate Questionnaire Answers:\n${JSON.stringify(formattedAnswers, null, 2)}` : "",
      input.resumeSummary ? `\nStructured CV Read:\n${JSON.stringify(input.resumeSummary, null, 2)}` : "",
      `\nCandidate Full CV Text:\n${input.resumeText.slice(0, 20_000)}`,
    ]
      .filter(Boolean)
      .join("\n");

    const result = await callAiJson<AiEvaluationResult>({
      message: userMessage,
      systemPrompt: EVALUATION_SYSTEM_PROMPT,
      temperature: 0,
      timeoutMs: 60_000,
    });

    if (!result || typeof result !== "object") return null;

    // Sanitize and bound scores between 0 and 100
    const totalScore = Math.max(0, Math.min(100, Math.round(Number(result.totalScore) || 75)));
    const hardScore = Math.max(0, Math.min(100, Math.round(Number(result.hardScore) || 70)));
    const preferredScore = Math.max(0, Math.min(100, Math.round(Number(result.preferredScore) || 70)));

    return {
      totalScore,
      hardScore,
      preferredScore,
      executiveSummary: String(result.executiveSummary || "").trim(),
      strengths: Array.isArray(result.strengths) ? result.strengths.map(String).slice(0, 10) : [],
      missingOrWeakSkills: Array.isArray(result.missingOrWeakSkills)
        ? result.missingOrWeakSkills.map(String).slice(0, 10)
        : [],
      requirementsEvaluation: Array.isArray(result.requirementsEvaluation)
        ? result.requirementsEvaluation.map((re) => ({
            requirementId: String(re.requirementId),
            matched: Boolean(re.matched),
            evidence: re.evidence ? String(re.evidence).trim() : null,
            reasoning: re.reasoning ? String(re.reasoning).trim() : null,
          }))
        : [],
    };
  } catch (err) {
    logger.warn({ err }, "AI candidate evaluation failed");
    return null;
  }
}

export interface GeneratedMcqQuestion {
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  points: number;
  category: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
}

export interface GeneratedAssessment {
  title: string;
  topics: string[];
  durationMinutes: number;
  questions: GeneratedMcqQuestion[];
  /** "ai": written for this role by the AI; "template": generic fallback (never stored as the job's bank). */
  source?: "ai" | "template";
}

const ASSESSMENT_GENERATION_PROMPT = `You are an expert assessment writer for the profession named in the Target Role.
Your task is to write a multiple-choice examination that tests the knowledge a person needs to do that exact job.

Requirements:
1. The Target Role, its required skills and the Job Description decide the subject matter. Use the candidate's skills only to calibrate depth.
2. Write in that profession's own subject matter (e.g. a Chemical Engineer gets process, thermodynamics, safety and plant questions). Never ask about software, programming or IT unless the role is about them.
3. Calibrate difficulty to the stated experience level.
4. Generate practical, real-world questions with 4 distinct, plausible options and exactly one clearly correct answer. Every question tests a different concept.
5. Never use "All of the above", "None of the above", "Both A and B" or any combined option.
6. Add "answer": the EXACT text of the correct option, copied character for character.
7. Output ONLY valid JSON matching this exact structure:
{
  "title": "Title of the Assessment",
  "topics": ["Topic 1", "Topic 2", "Topic 3"],
  "durationMinutes": 45,
  "questions": [
    {
      "prompt": "Clear, practical technical question text?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answer": "Option A",
      "correctOptionIndex": 0,
      "points": 20,
      "category": "Core Competency",
      "difficulty": "MEDIUM"
    }
  ]
}`;

/**
 * Automatically generates customized technical assessment MCQs for a specific candidate.
 */
function shuffleQuestionOptions(q: GeneratedMcqQuestion): GeneratedMcqQuestion {
  const indexed = q.options.map((opt, idx) => ({ opt, isCorrect: idx === q.correctOptionIndex }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indexed[i], indexed[j]] = [indexed[j]!, indexed[i]!];
  }
  const newCorrectIdx = Math.max(0, indexed.findIndex((item) => item.isCorrect));
  return {
    ...q,
    options: indexed.map((item) => item.opt),
    correctOptionIndex: newCorrectIdx,
  };
}

export async function generateCandidateAssessmentQuestions(input: {
  jobTitle: string;
  jobDescription?: string;
  jobRequiredSkills?: string[];
  candidateName?: string;
  candidateSkills?: string[];
  candidateExperience?: string;
  candidateRole?: string;
  count?: number;
}): Promise<GeneratedAssessment | null> {
  const count = Math.max(1, Math.min(100, input.count || 30));
  const skills = (input.candidateSkills || []).slice(0, 15);
  const jobSkills = (input.jobRequiredSkills || []).slice(0, 15);
  const experience = input.candidateExperience || "Not specified";
  const role = input.jobTitle || "the advertised role";
  const plainJd = (input.jobDescription || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

  const message = [
    `Target Role: ${role}`,
    plainJd ? `Job Description: ${plainJd.slice(0, 2000)}` : "",
    jobSkills.length > 0 ? `Job Required Skills: ${jobSkills.join(", ")}` : "",
    input.candidateName ? `Candidate Name: ${input.candidateName}` : "",
    input.candidateRole ? `Candidate Recent Role: ${input.candidateRole}` : "",
    `Candidate Experience Level: ${experience}`,
    skills.length ? `Candidate Skills (for calibration only): ${skills.join(", ")}` : "",
    `Please generate exactly ${count} multiple choice questions (MCQs) testing the subject matter of the ${role} role and its required skills.`,
  ]
    .filter(Boolean)
    .join("\n");

  if (aiEnabled) {
    try {
      const parsed = await callAiJson<GeneratedAssessment>({
        message,
        systemPrompt: ASSESSMENT_GENERATION_PROMPT,
        temperature: 0.2,
        timeoutMs: 120_000,
      });

      if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
        // Strict validation (exact-text answer, 4 distinct options, no "all of the above"), no repeats.
        const deduper = new McqDeduper();
        const valid = parsed.questions
          .map((q) => ({ raw: q, clean: normalizeMcq(q) }))
          .filter((x): x is { raw: (typeof parsed.questions)[number]; clean: NonNullable<ReturnType<typeof normalizeMcq>> } =>
            Boolean(x.clean) && deduper.add(x.clean!),
          );
        const sanitizedQuestions: GeneratedMcqQuestion[] = valid
          .map(({ raw: q, clean }, idx) =>
            shuffleQuestionOptions({
              prompt: clean.prompt,
              options: clean.options,
              correctOptionIndex: clean.correctOptionIndex,
              points: Number(q.points) || Math.round(100 / count) || 20,
              category: String(q.category || jobSkills[idx % Math.max(1, jobSkills.length)] || role).trim(),
              difficulty: (["EASY", "MEDIUM", "HARD"].includes(String(q.difficulty).toUpperCase())
                ? String(q.difficulty).toUpperCase()
                : "MEDIUM") as "EASY" | "MEDIUM" | "HARD",
            }),
          );

        if (sanitizedQuestions.length > 0) {
          return {
            title: String(parsed.title || `${role} Assessment - ${input.candidateName || "Candidate"}`).trim(),
            topics: Array.isArray(parsed.topics) && parsed.topics.length > 0 ? parsed.topics.map(String) : jobSkills.slice(0, 5),
            durationMinutes: Number(parsed.durationMinutes) || 45,
            questions: sanitizedQuestions.slice(0, count),
            source: "ai",
          };
        }
      }
    } catch (err) {
      logger.warn({ err }, "AI candidate assessment generation failed, using structured fallback");
    }
  }

  // Fallback when the AI is unavailable: professional-judgement questions that hold for any role,
  // phrased for this role. Real subject-matter questions need the AI.
  const fallbackTopics = jobSkills.length > 0 ? jobSkills.slice(0, 4) : [role, "Professional Practice"];
  const skillA = jobSkills[0] || `your work as a ${role}`;
  const fallbackQuestions: GeneratedMcqQuestion[] = [
    {
      prompt: `As a ${role}, you notice a deviation from the standard procedure that could affect safety or quality. What should you do first?`,
      options: [
        "Contain the issue and report it through the agreed procedure before continuing",
        "Continue the work and mention it at the next team meeting",
        "Fix it quietly yourself so the schedule is not affected",
        "Wait to see whether the deviation corrects itself",
      ],
      correctOptionIndex: 0,
      points: 20,
      category: "Safety & Quality",
      difficulty: "EASY",
    },
    {
      prompt: `Before changing an established process or method in ${skillA}, what is the best practice?`,
      options: [
        "Assess the impact and risks, get the required approval, and document the change",
        "Make the change immediately if you believe it is an improvement",
        "Change it on one shift only and keep it informal",
        "Ask a colleague to make the change so you are not responsible",
      ],
      correctOptionIndex: 0,
      points: 20,
      category: "Change Management",
      difficulty: "MEDIUM",
    },
    {
      prompt: `A problem in your area as a ${role} keeps coming back after quick fixes. What is the most effective approach?`,
      options: [
        "Carry out a structured root-cause analysis and fix the underlying cause",
        "Apply the same quick fix more often",
        "Hand the problem to another team",
        "Record it as a known issue and stop investigating",
      ],
      correctOptionIndex: 0,
      points: 20,
      category: "Problem Solving",
      difficulty: "MEDIUM",
    },
    {
      prompt: `When handing over your work to another ${role} or team, what matters most?`,
      options: [
        "Clear, up-to-date records of status, open issues and next steps in the agreed system",
        "A short verbal update only",
        "Leaving notes on your personal device",
        "Letting them work it out from the results",
      ],
      correctOptionIndex: 0,
      points: 20,
      category: "Documentation & Communication",
      difficulty: "EASY",
    },
    {
      prompt: `Two stakeholders give you conflicting priorities for the same week. What should you do?`,
      options: [
        "Clarify the impact of each with them and agree the priority, escalating if needed",
        "Do whichever task is easier first",
        "Work on both partially without telling anyone",
        "Ignore the request from the less senior stakeholder",
      ],
      correctOptionIndex: 0,
      points: 20,
      category: "Planning & Prioritisation",
      difficulty: "MEDIUM",
    },
  ];

  return {
    title: `${role} Assessment - ${input.candidateName || "Candidate"}`,
    topics: fallbackTopics,
    durationMinutes: 45,
    questions: fallbackQuestions.slice(0, count).map(shuffleQuestionOptions),
    source: "template",
  };
}
