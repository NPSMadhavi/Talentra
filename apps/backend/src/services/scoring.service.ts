import { prisma, type Prisma } from "@verity/db";
import { resumeSummarySchema } from "@verity/shared";
import { aiEnabled, env } from "../config/env.js";
import { callAiJson, evaluateCandidateWithAi, type AiEvaluationResult } from "./ai.service.js";
import { internalEvent } from "./notification.service.js";
import { normalizeSkillList, type StructuredResume } from "./resumeParser.service.js";
import { readJobScreeningPolicy } from "./screeningAi.service.js";

export interface ResumeScreeningAnalysis {
  resumeScore: number;
  skillMatchScore: number;
  experienceFitScore: number;
  impactRelevanceScore: number;
  educationLocationScore: number;
  matchedSkills: string[];
  missingMustHaveSkills: string[];
  strengths: string[];
  concernsOrGaps: string[];
  recommendation: "STRONG_SHORTLIST" | "SHORTLIST" | "REVIEW" | "REJECT";
  passedResumeCutoff: boolean;
  resumeCutoffThreshold: number;
  evaluatedModel: string;
  evaluatedAt: string;
}

/**
 * Talentra Score™ — internal, explainable resume & fit score.
 * Evaluates structured resume + extracted text against Job JD, requirements, and Talentra Score cutoffs.
 */
export async function scoreApplication(applicationId: string) {
  const app = await prisma.application.findUniqueOrThrow({
    where: { id: applicationId },
    include: {
      job: { include: { requirements: true, questions: true } },
      answers: true,
      tenant: true,
      candidate: true,
    },
  });

  const policy = await readJobScreeningPolicy(app.tenant.slug, app.jobId, app.job.title);
  const resumeCutoff = policy.resumeScoreThreshold || app.tenant.eligibilityThreshold || 75;

  const summary = resumeSummarySchema.safeParse(app.resumeSummary ?? {});
  const structuredResume = ((app.resumeSummary as any)?.structuredResume || null) as StructuredResume | null;

  const corpusParts = [
    app.resumeText ?? "",
    ...(summary.success
      ? [...summary.data.skills, ...summary.data.certifications, ...summary.data.education, summary.data.currentRole ?? ""]
      : []),
    ...(structuredResume ? [...structuredResume.skills, structuredResume.summary || "", structuredResume.currentTitle || ""] : []),
    ...app.answers.map((a) => (typeof a.value === "string" ? a.value : "")),
  ];
  const corpus = corpusParts.join("\n");
  const lower = corpus.toLowerCase();

  const evidenceFor = (keyword: string) => {
    const k = keyword.toLowerCase().trim();
    if (!k) return null;
    const re = new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i");
    const m = re.exec(lower);
    if (!m) return null;
    const start = Math.max(0, m.index - 60);
    return corpus
      .slice(start, m.index + k.length + 80)
      .replace(/\s+/g, " ")
      .trim();
  };

  // 1. Attempt deep AI evaluation (requirements + structured 4-pillar resume screening)
  let aiEval: AiEvaluationResult | null = null;
  let aiScreen: Partial<ResumeScreeningAnalysis> | null = null;

  if (aiEnabled && app.resumeText) {
    aiEval = await evaluateCandidateWithAi({
      jobTitle: app.job.title,
      jobDescription: (app.job as any).description || app.job.summary,
      requirements: app.job.requirements.map((r) => ({
        id: r.id,
        label: r.label,
        kind: r.kind,
        weight: r.weight,
      })),
      questions: app.job.questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        required: q.required,
      })),
      answers: app.answers.map((a) => ({
        questionId: a.questionId,
        value: a.value,
      })),
      resumeText: app.resumeText,
      resumeSummary: summary.success ? summary.data : null,
    });

    const jdPrompt = `Evaluate this candidate's structured resume and text against the Job Description.
Job Title: ${app.job.title}
Department: ${app.job.department || "Engineering"}
Experience Target: ${app.job.experienceText || "Not specified"}
Location: ${app.job.location} (${app.job.workplaceType || "HYBRID"})
Job Description:
${(app.job.summary || "").slice(0, 2200)}

Candidate Structured Profile:
- Headline/Role: ${structuredResume?.currentTitle || summary.data?.currentRole || "N/A"}
- Total Experience Years: ${structuredResume?.totalExperienceYears ?? summary.data?.totalExperience ?? "N/A"}
- Location: ${structuredResume?.location || app.candidate?.city || "N/A"}
- Skills: ${(structuredResume?.skills || summary.data?.skills || []).join(", ")}
- Experiences: ${(structuredResume?.experiences || []).slice(0, 5).map((e) => `${e.title} at ${e.company} (${e.startDate || "?"} - ${e.endDate || "?"})`).join("; ") || "See raw text"}

Resume Text Excerpt:
${app.resumeText.slice(0, 6000)}

Return ONLY valid JSON:
{
  "resumeScore": 0-100,
  "skillMatchScore": 0-100,
  "experienceFitScore": 0-100,
  "impactRelevanceScore": 0-100,
  "educationLocationScore": 0-100,
  "matchedSkills": ["skill1", "skill2"],
  "missingMustHaveSkills": ["missing1"],
  "strengths": ["2-4 concise evidence-backed bullets citing actual companies/projects"],
  "concernsOrGaps": ["concise gaps or risks if any"],
  "recommendation": "STRONG_SHORTLIST" | "SHORTLIST" | "REVIEW" | "REJECT"
}`;

    aiScreen = await callAiJson<Partial<ResumeScreeningAnalysis>>({
      message: jdPrompt,
      systemPrompt: "You are a Principal Technical Recruiter performing structured resume screening. Output ONLY valid JSON.",
      temperature: 0,
      timeoutMs: 18_000,
    }).catch(() => null);
  }

  // 2. Build requirements breakdown
  const breakdown = app.job.requirements.map((r) => {
    const aiItem = aiEval?.requirementsEvaluation?.find((e) => e.requirementId === r.id);
    if (aiItem) {
      return {
        requirementId: r.id,
        label: r.label,
        kind: r.kind,
        weight: r.weight,
        matched: aiItem.matched,
        matchedKeyword: aiItem.matched ? "AI Verified" : null,
        evidence: aiItem.evidence || aiItem.reasoning || null,
        reasoning: aiItem.reasoning || null,
      };
    }

    let evidence: string | null = null;
    let matchedKeyword: string | null = null;
    for (const kw of r.keywords) {
      evidence = evidenceFor(kw);
      if (evidence) {
        matchedKeyword = kw;
        break;
      }
    }
    return {
      requirementId: r.id,
      label: r.label,
      kind: r.kind,
      weight: r.weight,
      matched: Boolean(evidence),
      matchedKeyword,
      evidence,
      reasoning: null,
    };
  });

  const part = (kind: "HARD" | "PREFERRED") => {
    const items = breakdown.filter((b) => b.kind === kind);
    const total = items.reduce((s, b) => s + b.weight, 0);
    return total === 0 ? null : items.filter((b) => b.matched).reduce((s, b) => s + b.weight, 0) / total;
  };
  const hard = part("HARD");
  const pref = part("PREFERRED");
  const fit = hard === null && pref === null ? 0.5 : hard === null ? pref! : pref === null ? hard : 0.75 * hard + 0.25 * pref;

  const answered = app.job.questions.filter((q) => app.answers.some((a) => a.questionId === q.id)).length;
  const questionnaire = app.job.questions.length ? answered / app.job.questions.length : 1;

  const deterministicTotal = Math.round(100 * (0.9 * fit + 0.1 * questionnaire));
  const total =
    typeof aiScreen?.resumeScore === "number"
      ? Math.max(0, Math.min(100, Math.round(aiScreen.resumeScore)))
      : aiEval?.totalScore ?? deterministicTotal;

  const passedResumeCutoff = total >= resumeCutoff;
  const recommendation: ResumeScreeningAnalysis["recommendation"] =
    aiScreen?.recommendation && ["STRONG_SHORTLIST", "SHORTLIST", "REVIEW", "REJECT"].includes(aiScreen.recommendation)
      ? aiScreen.recommendation
      : total >= 85
        ? "STRONG_SHORTLIST"
        : total >= resumeCutoff
          ? "SHORTLIST"
          : total >= 50
            ? "REVIEW"
            : "REJECT";

  const resumeAnalysis: ResumeScreeningAnalysis = {
    resumeScore: total,
    skillMatchScore: typeof aiScreen?.skillMatchScore === "number" ? Math.round(aiScreen.skillMatchScore) : Math.round((hard ?? fit) * 100),
    experienceFitScore: typeof aiScreen?.experienceFitScore === "number" ? Math.round(aiScreen.experienceFitScore) : total,
    impactRelevanceScore: typeof aiScreen?.impactRelevanceScore === "number" ? Math.round(aiScreen.impactRelevanceScore) : total,
    educationLocationScore: typeof aiScreen?.educationLocationScore === "number" ? Math.round(aiScreen.educationLocationScore) : 80,
    matchedSkills: normalizeSkillList(
      Array.isArray(aiScreen?.matchedSkills) && aiScreen.matchedSkills.length > 0
        ? aiScreen.matchedSkills.map(String)
        : structuredResume?.skills.slice(0, 10) || [],
    ),
    missingMustHaveSkills: Array.isArray(aiScreen?.missingMustHaveSkills)
      ? aiScreen.missingMustHaveSkills.map(String)
      : aiEval?.missingOrWeakSkills || breakdown.filter((b) => b.kind === "HARD" && !b.matched).map((b) => b.label),
    strengths:
      Array.isArray(aiScreen?.strengths) && aiScreen.strengths.length > 0
        ? aiScreen.strengths.map(String).slice(0, 4)
        : [
            structuredResume?.currentTitle
              ? `Current/recent role as ${structuredResume.currentTitle}${structuredResume.currentCompany ? ` at ${structuredResume.currentCompany}` : ""}.`
              : `Resume parsed with ${structuredResume?.skills?.length || 0} normalized technical skills.`,
          ],
    concernsOrGaps: Array.isArray(aiScreen?.concernsOrGaps) ? aiScreen.concernsOrGaps.map(String) : [],
    recommendation,
    passedResumeCutoff,
    resumeCutoffThreshold: resumeCutoff,
    evaluatedModel: aiScreen ? env.AI_MODEL || "gateway-ai" : aiEval ? env.AI_MODEL || "gateway-ai" : "deterministic-rubric",
    evaluatedAt: new Date().toISOString(),
  };

  const missingInformation = [
    ...(app.resumeText ? [] : ["resume_text_unreadable"]),
    ...resumeAnalysis.missingMustHaveSkills,
    ...app.job.questions.filter((q) => q.required && !app.answers.some((a) => a.questionId === q.id)).map((q) => `question:${q.prompt}`),
  ];

  const confidence = aiScreen || aiEval ? 0.95 : !app.resumeText ? 0.3 : summary.success && app.resumeReadStatus === "READ" ? 0.85 : 0.6;
  const belowThreshold = !passedResumeCutoff;

  const score = await prisma.applicationScore.create({
    data: {
      applicationId,
      total,
      breakdown: {
        requirements: breakdown,
        hardFit: aiEval ? aiEval.hardScore / 100 : hard,
        preferredFit: aiEval ? aiEval.preferredScore / 100 : pref,
        questionnaire,
        executiveSummary: aiEval?.executiveSummary ?? null,
        resumeAnalysis,
      } as unknown as Prisma.InputJsonValue,
      confidence,
      missingInformation,
      jobVersion: app.jobVersion,
      rubricVersion: "v3-ai-resume-screening",
      modelVersion: resumeAnalysis.evaluatedModel,
      belowThreshold,
    },
  });

  // Persist resumeAnalysis on Application.screeningResult for fast UI access
  const prevScreening = (app.screeningResult && typeof app.screeningResult === "object" ? app.screeningResult : {}) as Record<string, unknown>;
  await prisma.application.update({
    where: { id: app.id },
    data: {
      screeningResult: {
        ...prevScreening,
        resumeAnalysis,
      } as unknown as Prisma.InputJsonValue,
    },
  });

  await internalEvent(applicationId, "scored", {
    total,
    belowThreshold,
    recommendation,
    passedResumeCutoff,
    model: resumeAnalysis.evaluatedModel,
  });

  return score;
}
