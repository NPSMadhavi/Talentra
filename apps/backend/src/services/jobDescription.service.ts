import { z } from "zod";
import { aiEnabled } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { callAiJson } from "./ai.service.js";

export const jobDescriptionInputSchema = z.object({
  title: z.string().trim().min(1, "Enter the role title").max(200),
  department: z.string().trim().max(120).optional().default(""),
  location: z.string().trim().max(200).optional().default(""),
  experience: z.string().trim().max(80).optional().default(""),
  keywords: z.string().trim().max(2000).optional().default(""),
  workplaceType: z.string().trim().max(20).optional().default("HYBRID"),
  employmentType: z.string().trim().max(80).optional().default("Full-time"),
});
export type JobDescriptionInput = z.output<typeof jobDescriptionInputSchema>;

interface JdSections {
  about: string;
  responsibilities: string[];
  skills: string[];
  qualifications: string[];
  benefits: string[];
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const workMode = (w: string) => (w === "REMOTE" ? "Remote" : w === "ONSITE" ? "On-site" : "Hybrid");

/** "Senior Chemical Engineer" → "Chemical Engineering"; otherwise a neutral phrase. */
function fieldOfStudy(title: string): string {
  const core = title.replace(/\b(senior|sr\.?|junior|jr\.?|lead|principal|associate|trainee|intern|head of|chief)\b/gi, "").trim();
  const eng = core.match(/^(.*\S)\s+engineer$/i);
  if (eng?.[1]) return `${eng[1]} Engineering`;
  return `a discipline relevant to the ${core || title} role`;
}

const splitKeywords = (k: string) =>
  k.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 30);

function renderHtml(input: JobDescriptionInput, s: JdSections): string {
  const list = (items: string[]) => `<ul>\n${items.map((i) => `  <li>${esc(i)}</li>`).join("\n")}\n</ul>`;
  const parts = [
    `<h2>About the Position</h2>\n<p>${esc(s.about)}</p>`,
    s.responsibilities.length ? `<h2>Key Responsibilities</h2>\n${list(s.responsibilities)}` : "",
    s.skills.length ? `<h2>Required Skills & Core Competencies</h2>\n${list(s.skills)}` : "",
    s.qualifications.length ? `<h2>Qualifications & Experience</h2>\n${list(s.qualifications)}` : "",
    s.benefits.length ? `<h2>Work Arrangement & Benefits</h2>\n${list(s.benefits)}` : "",
  ];
  return parts.filter(Boolean).join("\n\n");
}

/** Used when the AI is off or fails: neutral wording built only from what the recruiter entered. */
function templateSections(input: JobDescriptionInput): JdSections {
  const title = input.title;
  const dept = input.department || "our";
  const mode = workMode(input.workplaceType);
  const where = input.location ? `${input.location} (${mode})` : mode;
  const kws = splitKeywords(input.keywords);
  return {
    about: `We are looking for a ${title} to join ${input.department ? `our ${dept} team` : "our team"}, based in ${where}. You will apply your expertise${kws.length ? ` in ${kws.slice(0, 3).join(", ")}` : ""} to deliver safe, high-quality and efficient results, working closely with colleagues across the organisation.`,
    responsibilities: [
      `Carry out the day-to-day work of a ${title}, from planning through to delivery and review.`,
      kws.length ? `Apply ${kws.slice(0, 4).join(", ")} to solve practical problems and improve outcomes.` : `Apply sound professional judgement to solve practical problems and improve outcomes.`,
      `Follow and improve the standards, procedures and safety or quality requirements that apply to the role.`,
      `Prepare clear documentation, reports and recommendations for stakeholders.`,
      `Work with cross-functional teams to plan priorities, share knowledge and resolve issues.`,
    ],
    skills: kws.length
      ? [...kws.slice(0, 8).map((k) => `${k}`), "Strong analytical and problem-solving skills", "Clear written and verbal communication"]
      : ["Strong analytical and problem-solving skills", "Clear written and verbal communication", "Attention to detail and a commitment to quality"],
    qualifications: [
      `Degree in ${fieldOfStudy(title)}, or equivalent professional qualification.`,
      input.experience ? `${input.experience} of relevant professional experience as a ${title} or in a closely related role.` : `Relevant professional experience as a ${title} or in a closely related role.`,
      `Ability to work effectively in a ${mode.toLowerCase()} setting${input.location ? ` in ${input.location}` : ""}.`,
    ],
    benefits: [
      `Work model: ${mode}${input.location ? ` (${input.location})` : ""}.`,
      `Competitive compensation and benefits.`,
      `Learning, development and career growth opportunities.`,
    ],
  };
}

const SYSTEM_PROMPT = `You are an experienced recruiter writing a job description for the exact role given.
Write for that profession and industry only: never assume a software or IT role unless the title or keywords are about software.
Use the keywords as the required skills. Qualifications must name degrees or certifications that fit this profession.
Do not invent company names, salaries, benefits figures, or legal claims. Keep bullets short (under 25 words).
Return ONLY valid JSON:
{"about":"2-3 sentences","responsibilities":["5-7 bullets"],"skills":["5-8 bullets"],"qualifications":["3-5 bullets"],"benefits":["2-4 bullets"]}`;

const strList = (v: unknown, max: number) =>
  Array.isArray(v)
    ? v.map((x) => String(x ?? "").replace(/\s+/g, " ").trim()).filter((x) => x.length > 1).map((x) => x.slice(0, 300)).slice(0, max)
    : [];

/** Builds the job description HTML for the role, using the AI when available. */
export async function generateJobDescription(input: JobDescriptionInput): Promise<{ html: string; source: "ai" | "template" }> {
  if (aiEnabled) {
    const message = [
      `Role title: ${input.title}`,
      `Department: ${input.department || "not specified"}`,
      `Location: ${input.location || "not specified"}`,
      `Work mode: ${workMode(input.workplaceType)}`,
      `Employment type: ${input.employmentType}`,
      `Experience required: ${input.experience || "not specified"}`,
      `Keywords and core competencies: ${input.keywords || "not specified"}`,
    ].join("\n");
    try {
      const raw = await callAiJson<Record<string, unknown>>({ message, systemPrompt: SYSTEM_PROMPT, temperature: 0.3, timeoutMs: 90_000 });
      if (raw && typeof raw === "object") {
        const s: JdSections = {
          about: String(raw.about ?? "").replace(/\s+/g, " ").trim().slice(0, 1200),
          responsibilities: strList(raw.responsibilities, 8),
          skills: strList(raw.skills, 10),
          qualifications: strList(raw.qualifications, 6),
          benefits: strList(raw.benefits, 5),
        };
        if (s.about && s.responsibilities.length >= 3 && s.skills.length >= 2) {
          return { html: renderHtml(input, s), source: "ai" };
        }
      }
      logger.warn({ title: input.title }, "AI job description was incomplete; using template");
    } catch (err) {
      logger.warn({ err, title: input.title }, "AI job description failed; using template");
    }
  }
  return { html: renderHtml(input, templateSections(input)), source: "template" };
}
