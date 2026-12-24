import { prisma, type Prisma } from "@verity/db";
import type { ResumeSummary } from "@verity/shared";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { aiEnabled, env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { callAiChat } from "./ai.service.js";
import { storage } from "./storage.service.js";

const MAX_CHARS = 35_000;

export type ExtractionMethod = "PDF_TEXT" | "DOCX" | "PLAIN_TEXT" | "RTF" | "OCR_FALLBACK" | "FAILED";

export interface ResumeExtractionResult {
  text: string | null;
  pageCount: number;
  extractionMethod: ExtractionMethod;
  extractionConfidence: number;
  status: "READ" | "UNAVAILABLE";
  error?: string;
}

export interface ParsedExperience {
  company: string;
  title: string;
  employmentType?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  isCurrent: boolean;
  durationMonths: number;
  responsibilities: string[];
  achievements: string[];
  technologiesUsed: string[];
}

export interface ParsedEducation {
  institution: string;
  degree: string;
  fieldOfStudy?: string;
  startYear?: string;
  endYear?: string;
  gpaOrPercentage?: string;
}

export interface ParsedProject {
  name: string;
  description: string;
  techStack: string[];
  url?: string;
}

export interface ParsedCertification {
  name: string;
  issuer?: string;
  year?: string;
}

export interface StructuredResume {
  fullName?: string;
  email?: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
  headline?: string;
  summary?: string;
  totalExperienceYears: number;
  currentTitle?: string;
  currentCompany?: string;
  noticePeriodDays?: number | null;
  currentCtc?: string;
  expectedCtc?: string;
  experiences: ParsedExperience[];
  skills: string[];
  primarySkills: string[];
  secondarySkills: string[];
  toolsAndPlatforms: string[];
  domainSkills: string[];
  education: ParsedEducation[];
  projects: ParsedProject[];
  certifications: ParsedCertification[];
  languages: string[];
}

const CANONICAL_SKILLS: Record<string, string> = {
  "react.js": "React",
  reactjs: "React",
  react: "React",
  "next.js": "Next.js",
  nextjs: "Next.js",
  nodejs: "Node.js",
  "node.js": "Node.js",
  node: "Node.js",
  ts: "TypeScript",
  typescript: "TypeScript",
  js: "JavaScript",
  javascript: "JavaScript",
  postgres: "PostgreSQL",
  postgresql: "PostgreSQL",
  mongo: "MongoDB",
  mongodb: "MongoDB",
  "aws": "AWS",
  "amazon web services": "AWS",
  gcp: "Google Cloud",
  "google cloud platform": "Google Cloud",
  k8s: "Kubernetes",
  kubernetes: "Kubernetes",
  docker: "Docker",
  "c#": "C#",
  "c++": "C++",
  golang: "Go",
  py: "Python",
  python: "Python",
  "tailwind css": "Tailwind CSS",
  tailwindcss: "Tailwind CSS",
  graphql: "GraphQL",
  rest: "REST APIs",
  "restful api": "REST APIs",
  "rest api": "REST APIs",
};

export function normalizeSkillName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  return CANONICAL_SKILLS[lower] || trimmed;
}

export function normalizeSkillList(skills: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of skills) {
    const norm = normalizeSkillName(String(s || ""));
    if (!norm) continue;
    const key = norm.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(norm);
    }
  }
  return out;
}

export function normalizePhone(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim();
  if (!cleaned) return undefined;
  try {
    const parsed = parsePhoneNumberFromString(cleaned, "SG") || parsePhoneNumberFromString(cleaned, "IN") || parsePhoneNumberFromString(cleaned, "US");
    if (parsed && parsed.isValid()) return parsed.format("E.164");
  } catch {
    // fallback to cleaned digits
  }
  const digits = cleaned.replace(/[^\d+]/g, "");
  return digits.length >= 8 ? digits : undefined;
}

function parseMonthYearToMonths(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const s = dateStr.trim().toLowerCase();
  if (!s) return null;
  if (s === "present" || s === "current" || s === "now" || s === "till date" || s === "ongoing") {
    const now = new Date();
    return now.getFullYear() * 12 + now.getMonth();
  }
  const yearOnly = s.match(/^(19\d{2}|20\d{2})$/);
  if (yearOnly && yearOnly[1]) {
    return Number(yearOnly[1]) * 12;
  }
  const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const mMatch = s.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,/-]*(19\d{2}|20\d{2})/i);
  if (mMatch && mMatch[1] && mMatch[2]) {
    const mIdx = monthNames.indexOf(mMatch[1].toLowerCase());
    return Number(mMatch[2]) * 12 + (mIdx >= 0 ? mIdx : 0);
  }
  const numMatch = s.match(/(\d{1,2})[/-](19\d{2}|20\d{2})/);
  if (numMatch && numMatch[1] && numMatch[2]) {
    const m = Math.max(0, Math.min(11, Number(numMatch[1]) - 1));
    return Number(numMatch[2]) * 12 + m;
  }
  const isoMatch = s.match(/(19\d{2}|20\d{2})[/-](\d{1,2})/);
  if (isoMatch && isoMatch[1] && isoMatch[2]) {
    const m = Math.max(0, Math.min(11, Number(isoMatch[2]) - 1));
    return Number(isoMatch[1]) * 12 + m;
  }
  const anyYear = s.match(/(19\d{2}|20\d{2})/);
  if (anyYear && anyYear[1]) return Number(anyYear[1]) * 12;
  return null;
}

/**
 * Merges overlapping work-experience intervals so concurrent roles are never double-counted.
 */
export function computeMergedExperienceYears(experiences: ParsedExperience[]): number {
  const intervals: Array<[number, number]> = [];
  const nowMonths = new Date().getFullYear() * 12 + new Date().getMonth();

  for (const exp of experiences) {
    const start = parseMonthYearToMonths(exp.startDate);
    const end = exp.isCurrent ? nowMonths : parseMonthYearToMonths(exp.endDate);
    if (start !== null && end !== null && end >= start) {
      intervals.push([start, Math.max(start + 1, end)]);
    } else if (exp.durationMonths > 0) {
      intervals.push([0, exp.durationMonths]);
    }
  }

  if (intervals.length === 0) return 0;
  intervals.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const iv of intervals) {
    const last = merged[merged.length - 1];
    if (!last || iv[0] > last[1]) {
      merged.push([iv[0], iv[1]]);
    } else {
      last[1] = Math.max(last[1], iv[1]);
    }
  }
  const totalMonths = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
  return Math.round((totalMonths / 12) * 10) / 10;
}

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c as string));
  return Buffer.concat(chunks);
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u2022\u25AA\u25CF\u25E6\u2023]/g, "- ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function stripRtf(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, "\n")
    .replace(/\{\\\*[^{}]*\}/g, "")
    .replace(/\\'[0-9a-f]{2}/gi, "")
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/[{}]/g, "")
    .trim();
}

function stripHtmlTablesToText(html: string): string {
  return html
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/t[dh]>/gi, " | ")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+\|\s+/g, " | ")
    .trim();
}

/**
 * Layout-aware PDF text extraction: groups glyphs into lines by Y coordinate
 * and detects multi-column blocks so columns are read cleanly without interleaving.
 */
async function extractLayoutAwarePdfText(buf: Buffer): Promise<{ text: string; pageCount: number }> {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const pageCount = pdf.numPages || 1;
  const pageTexts: string[] = [];

  for (let p = 1; p <= pageCount; p++) {
    try {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = (content.items || []) as Array<{ str?: string; transform?: number[]; width?: number }>;

      const tokens = items
        .filter((it) => typeof it.str === "string" && it.str.trim().length > 0 && Array.isArray(it.transform))
        .map((it) => ({
          str: it.str!,
          x: Number(it.transform![4] ?? 0),
          y: Number(it.transform![5] ?? 0),
        }));

      if (tokens.length === 0) continue;

      // Detect strong two-column split (e.g. sidebar + main body)
      const midX = viewport.width * 0.42;
      const leftCount = tokens.filter((t) => t.x < midX - 20).length;
      const rightCount = tokens.filter((t) => t.x > midX + 20).length;
      const crossMid = tokens.filter((t) => t.x >= midX - 20 && t.x <= midX + 20).length;
      const isTwoColumn = leftCount > 15 && rightCount > 15 && crossMid < Math.min(leftCount, rightCount) * 0.25;

      const groupLines = (subset: typeof tokens) => {
        const rows = new Map<number, typeof tokens>();
        for (const t of subset) {
          const yKey = Math.round(t.y / 4) * 4;
          const arr = rows.get(yKey) || [];
          arr.push(t);
          rows.set(yKey, arr);
        }
        return Array.from(rows.entries())
          .sort((a, b) => b[0] - a[0])
          .map(([, row]) =>
            row
              .sort((a, b) => a.x - b.x)
              .map((t) => t.str)
              .join(" ")
              .replace(/\s+/g, " ")
              .trim(),
          )
          .filter(Boolean)
          .join("\n");
      };

      if (isTwoColumn) {
        const leftCol = tokens.filter((t) => t.x <= midX);
        const rightCol = tokens.filter((t) => t.x > midX);
        pageTexts.push(`${groupLines(leftCol)}\n\n${groupLines(rightCol)}`);
      } else {
        pageTexts.push(groupLines(tokens));
      }
    } catch {
      // ignore single page layout error
    }
  }

  const combined = normalizeExtractedText(pageTexts.join("\n\n"));
  if (combined.length >= 60) {
    return { text: combined.slice(0, MAX_CHARS), pageCount };
  }

  // Fallback to unpdf default extractor
  const { text } = await extractText(pdf, { mergePages: true });
  const raw = Array.isArray(text) ? text.join("\n") : String(text || "");
  return { text: normalizeExtractedText(raw).slice(0, MAX_CHARS), pageCount };
}

export async function extractResumeDetailed(storageKey: string, mime: string): Promise<ResumeExtractionResult> {
  const buf = await streamToBuffer(storage.read(storageKey));
  return extractResumeDetailedFromBuffer(buf, mime);
}

export async function extractResumeDetailedFromBuffer(buf: Buffer, mime: string): Promise<ResumeExtractionResult> {
  try {
    if (mime === "application/pdf") {
      const { text, pageCount } = await extractLayoutAwarePdfText(buf);
      if (text.length >= 80) {
        return {
          text,
          pageCount,
          extractionMethod: "PDF_TEXT",
          extractionConfidence: 0.95,
          status: "READ",
        };
      }
      // Scanned PDF (< 80 chars extracted): attempt optional tesseract.js OCR if available
      try {
        const dynamicImport = new Function("m", "return import(m)") as (m: string) => Promise<any>;
        const tess = await dynamicImport("tesseract.js").catch(() => null);
        if (tess && typeof tess.recognize === "function") {
          const { data } = await tess.recognize(buf, "eng").catch(() => ({ data: { text: "" } }));
          const ocrText = normalizeExtractedText(String(data?.text || "")).slice(0, MAX_CHARS);
          if (ocrText.length >= 40) {
            return {
              text: ocrText,
              pageCount,
              extractionMethod: "OCR_FALLBACK",
              extractionConfidence: 0.72,
              status: "READ",
            };
          }
        }
      } catch {
        // OCR package not installed or buffer not image-decodable
      }

      if (text.length > 0) {
        return {
          text,
          pageCount,
          extractionMethod: "PDF_TEXT",
          extractionConfidence: 0.45,
          status: "READ",
        };
      }
      return {
        text: null,
        pageCount,
        extractionMethod: "FAILED",
        extractionConfidence: 0,
        status: "UNAVAILABLE",
        error: "Scanned or empty PDF with no extractable text.",
      };
    }

    if (
      mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      mime === "application/msword"
    ) {
      const [rawRes, htmlRes] = await Promise.all([
        mammoth.extractRawText({ buffer: buf }),
        mammoth.convertToHtml({ buffer: buf }).catch(() => ({ value: "" })),
      ]);
      const rawText = normalizeExtractedText(rawRes.value || "");
      const htmlTableText = normalizeExtractedText(stripHtmlTablesToText(htmlRes.value || ""));
      const best = htmlTableText.length > rawText.length * 1.05 ? htmlTableText : rawText;
      if (!best) {
        return {
          text: null,
          pageCount: 1,
          extractionMethod: "FAILED",
          extractionConfidence: 0,
          status: "UNAVAILABLE",
          error: "Empty DOCX document.",
        };
      }
      return {
        text: best.slice(0, MAX_CHARS),
        pageCount: 1,
        extractionMethod: "DOCX",
        extractionConfidence: 0.94,
        status: "READ",
      };
    }

    if (mime === "application/rtf") {
      const text = normalizeExtractedText(stripRtf(buf.toString("latin1"))).slice(0, MAX_CHARS);
      return text
        ? { text, pageCount: 1, extractionMethod: "RTF", extractionConfidence: 0.85, status: "READ" }
        : { text: null, pageCount: 1, extractionMethod: "FAILED", extractionConfidence: 0, status: "UNAVAILABLE", error: "Empty RTF file." };
    }

    if (mime.startsWith("text/")) {
      const text = normalizeExtractedText(buf.toString("utf-8").replace(/^\uFEFF/, "")).slice(0, MAX_CHARS);
      return text
        ? { text, pageCount: 1, extractionMethod: "PLAIN_TEXT", extractionConfidence: 0.98, status: "READ" }
        : { text: null, pageCount: 1, extractionMethod: "FAILED", extractionConfidence: 0, status: "UNAVAILABLE", error: "Empty text file." };
    }
  } catch (err) {
    logger.warn({ err, mime }, "Detailed resume text extraction failed");
  }

  return {
    text: null,
    pageCount: 0,
    extractionMethod: "FAILED",
    extractionConfidence: 0,
    status: "UNAVAILABLE",
    error: "Unsupported or corrupted resume file.",
  };
}

function tryParseJsonWithRepair<T>(raw: string): T | null {
  let s = raw.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fence && fence[1]) s = fence[1].trim();
  const firstBrace = s.indexOf("{");
  const lastBrace = s.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    s = s.slice(firstBrace, lastBrace + 1);
  }
  try {
    return JSON.parse(s) as T;
  } catch {
    // Repair trailing commas
    try {
      const repaired = s.replace(/,\s*([}\]])/g, "$1");
      return JSON.parse(repaired) as T;
    } catch {
      return null;
    }
  }
}

const SKILL_HEADINGS = /^(?:technical\s+|key\s+|core\s+|professional\s+)?(?:skills?|skill\s*set|competenc(?:y|ies)|expertise|technical\s+proficienc(?:y|ies)|tools(?:\s*(?:&|and)\s*technologies)?)\s*:?\s*(.*)$/i;
const EDUCATION_HEADINGS = /^(?:education(?:al)?(?:\s+(?:qualifications?|background|details))?|academic(?:s|\s+(?:qualifications?|background|details))?|qualifications?)\s*:?\s*(.*)$/i;
const ANY_HEADING =
  /^(?:experience|work\s+experience|professional\s+experience|employment(?:\s+history)?|projects?|certifications?|achievements?|awards?|summary|profile|objective|career\s+objective|languages?|interests|hobbies|declaration|personal\s+(?:details|information)|references|internships?|publications|training|extra[-\s]?curricular.*|education.*|academic.*|qualifications?|(?:technical\s+|key\s+|core\s+)?skills?.*)\s*:?$/i;
const DEGREE_RE =
  /\b(?:b\.?\s?tech|m\.?\s?tech|b\.?\s?e|m\.?\s?e|b\.?\s?sc|m\.?\s?sc|b\.?\s?com|m\.?\s?com|b\.?\s?a|m\.?\s?a|bca|mca|mba|ph\.?\s?d|diploma|bachelor|master|doctorate|12th|10th|hsc|ssc|intermediate)\b/i;

/** The lines under a heading (up to the next heading), split into items by commas, bullets and pipes. */
function sectionItems(lines: string[], heading: RegExp): string[] {
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = heading.exec(lines[i]!);
    if (!m || lines[i]!.length > 60) continue;
    const body = [m[1] ?? ""];
    for (let j = i + 1; j < lines.length && j < i + 40; j++) {
      if (ANY_HEADING.test(lines[j]!) && lines[j]!.length <= 60) break;
      body.push(lines[j]!);
    }
    for (const line of body) {
      for (const part of line.split(/[,;|•·▪●◦\u2022]|\s{2,}/)) {
        const item = part.replace(/^[-*–>\s]+/, "").replace(/^[A-Za-z ]{2,30}:\s*/, "").trim();
        if (item.length >= 2) out.push(item);
      }
    }
    break;
  }
  return out;
}

export function extractDeterministicFallback(text: string): StructuredResume {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}/);
  const linkedinMatch = text.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  const githubMatch = text.match(/https?:\/\/(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);
  const expMatch = text.match(/(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp)/i);

  // Skills come only from the CV's own skills section: no fixed list of technologies, which would
  // invent skills for other professions (e.g. "React" out of "reactor" in a chemical engineer's CV).
  const foundSkills = normalizeSkillList(sectionItems(lines, SKILL_HEADINGS).filter((item) => item.length <= 60).slice(0, 60));
  const education = sectionItems(lines, EDUCATION_HEADINGS)
    .filter((l) => DEGREE_RE.test(l))
    .slice(0, 6)
    .map((l) => ({ institution: "", degree: l.slice(0, 160) }));

  return {
    fullName: lines[0] && lines[0].length < 60 && !lines[0].includes("@") ? lines[0] : undefined,
    email: emailMatch?.[0],
    phone: normalizePhone(phoneMatch?.[0]),
    linkedinUrl: linkedinMatch?.[0],
    githubUrl: githubMatch?.[0],
    totalExperienceYears: expMatch ? Number(expMatch[1]) : 0,
    experiences: [],
    skills: foundSkills,
    primarySkills: foundSkills.slice(0, 8),
    secondarySkills: foundSkills.slice(8),
    toolsAndPlatforms: [],
    domainSkills: [],
    education,
    projects: [],
    certifications: [],
    languages: [],
  };
}

export async function parseStructuredResumeWithAi(text: string): Promise<StructuredResume> {
  const heuristic = extractDeterministicFallback(text);
  if (!aiEnabled || !env.AI_BASE_URL || text.trim().length < 40) {
    return heuristic;
  }

  const prompt = `Extract structured resume details from the following CV text.
Return ONLY valid JSON matching this exact structure (no markdown, no commentary):
{
  "fullName": "string or null",
  "email": "string or null",
  "phone": "string or null",
  "location": "City, Country or null",
  "linkedinUrl": "string or null",
  "githubUrl": "string or null",
  "portfolioUrl": "string or null",
  "headline": "concise professional headline",
  "summary": "2-3 sentence career summary",
  "totalExperienceYears": 0,
  "currentTitle": "string or null",
  "currentCompany": "string or null",
  "noticePeriodDays": null,
  "currentCtc": "string or null",
  "expectedCtc": "string or null",
  "experiences": [
    {
      "company": "...",
      "title": "...",
      "employmentType": "Full-time",
      "location": "...",
      "startDate": "MMM YYYY",
      "endDate": "MMM YYYY or Present",
      "isCurrent": false,
      "durationMonths": 12,
      "responsibilities": ["..."],
      "achievements": ["..."],
      "technologiesUsed": ["..."]
    }
  ],
  "skills": ["normalized skill names"],
  "primarySkills": ["top core skills"],
  "secondarySkills": ["supporting skills"],
  "toolsAndPlatforms": ["cloud, DBs, CI/CD, tools"],
  "domainSkills": ["domain/industry skills"],
  "education": [
    {
      "institution": "...",
      "degree": "...",
      "fieldOfStudy": "...",
      "startYear": "2018",
      "endYear": "2022",
      "gpaOrPercentage": "..."
    }
  ],
  "projects": [
    {
      "name": "...",
      "description": "...",
      "techStack": ["..."],
      "url": null
    }
  ],
  "certifications": [
    {
      "name": "...",
      "issuer": "...",
      "year": "..."
    }
  ],
  "languages": ["English"]
}

Resume Text:
${text.slice(0, 18000)}`;

  let raw = await callAiChat({
    message: prompt,
    systemPrompt: "You are a high-precision Resume Parser. Output ONLY valid JSON.",
    temperature: 0,
    timeoutMs: 25_000,
  });

  let parsed = raw ? tryParseJsonWithRepair<Partial<StructuredResume>>(raw) : null;

  // Retry once with JSON repair prompt if first attempt produced malformed JSON
  if (!parsed && raw) {
    const repairedRaw = await callAiChat({
      message: `Fix this malformed JSON so it is valid RFC 8259 JSON and return ONLY the fixed JSON:\n${raw.slice(0, 12000)}`,
      systemPrompt: "Output ONLY valid JSON.",
      temperature: 0,
      timeoutMs: 12_000,
    });
    if (repairedRaw) {
      parsed = tryParseJsonWithRepair<Partial<StructuredResume>>(repairedRaw);
    }
  }

  if (!parsed) return heuristic;

  const experiences: ParsedExperience[] = Array.isArray(parsed.experiences)
    ? parsed.experiences.map((e: any) => ({
        company: String(e?.company || "").trim(),
        title: String(e?.title || "").trim(),
        employmentType: e?.employmentType ? String(e.employmentType) : undefined,
        location: e?.location ? String(e.location) : undefined,
        startDate: e?.startDate ? String(e.startDate) : undefined,
        endDate: e?.endDate ? String(e.endDate) : undefined,
        isCurrent: Boolean(e?.isCurrent) || String(e?.endDate || "").toLowerCase().includes("present"),
        durationMonths: typeof e?.durationMonths === "number" ? Math.max(0, Math.round(e.durationMonths)) : 0,
        responsibilities: Array.isArray(e?.responsibilities) ? e.responsibilities.map(String).filter(Boolean) : [],
        achievements: Array.isArray(e?.achievements) ? e.achievements.map(String).filter(Boolean) : [],
        technologiesUsed: normalizeSkillList(Array.isArray(e?.technologiesUsed) ? e.technologiesUsed.map(String) : []),
      }))
    : [];

  const mergedExpYears = computeMergedExperienceYears(experiences);
  const aiYears = typeof parsed.totalExperienceYears === "number" ? parsed.totalExperienceYears : 0;
  const totalExperienceYears = mergedExpYears > 0 ? mergedExpYears : aiYears > 0 ? aiYears : heuristic.totalExperienceYears;

  const primarySkills = normalizeSkillList(Array.isArray(parsed.primarySkills) ? parsed.primarySkills.map(String) : []);
  const secondarySkills = normalizeSkillList(Array.isArray(parsed.secondarySkills) ? parsed.secondarySkills.map(String) : []);
  const toolsAndPlatforms = normalizeSkillList(Array.isArray(parsed.toolsAndPlatforms) ? parsed.toolsAndPlatforms.map(String) : []);
  const domainSkills = normalizeSkillList(Array.isArray(parsed.domainSkills) ? parsed.domainSkills.map(String) : []);
  const allSkills = normalizeSkillList([
    ...(Array.isArray(parsed.skills) ? parsed.skills.map(String) : []),
    ...primarySkills,
    ...secondarySkills,
    ...toolsAndPlatforms,
  ]);

  return {
    fullName: parsed.fullName ? String(parsed.fullName).trim() : heuristic.fullName,
    email: parsed.email ? String(parsed.email).trim() : heuristic.email,
    phone: normalizePhone(parsed.phone || heuristic.phone),
    location: parsed.location ? String(parsed.location).trim() : undefined,
    linkedinUrl: parsed.linkedinUrl ? String(parsed.linkedinUrl).trim() : heuristic.linkedinUrl,
    githubUrl: parsed.githubUrl ? String(parsed.githubUrl).trim() : heuristic.githubUrl,
    portfolioUrl: parsed.portfolioUrl ? String(parsed.portfolioUrl).trim() : undefined,
    headline: parsed.headline ? String(parsed.headline).trim() : undefined,
    summary: parsed.summary ? String(parsed.summary).trim() : undefined,
    totalExperienceYears,
    currentTitle: parsed.currentTitle ? String(parsed.currentTitle).trim() : experiences[0]?.title,
    currentCompany: parsed.currentCompany ? String(parsed.currentCompany).trim() : experiences[0]?.company,
    noticePeriodDays: typeof parsed.noticePeriodDays === "number" ? parsed.noticePeriodDays : null,
    currentCtc: parsed.currentCtc ? String(parsed.currentCtc) : undefined,
    expectedCtc: parsed.expectedCtc ? String(parsed.expectedCtc) : undefined,
    experiences,
    skills: allSkills,
    primarySkills: primarySkills.length > 0 ? primarySkills : allSkills.slice(0, 8),
    secondarySkills,
    toolsAndPlatforms,
    domainSkills,
    education: Array.isArray(parsed.education)
      ? parsed.education.map((ed: any) => ({
          institution: String(ed?.institution || "").trim(),
          degree: String(ed?.degree || "").trim(),
          fieldOfStudy: ed?.fieldOfStudy ? String(ed.fieldOfStudy) : undefined,
          startYear: ed?.startYear ? String(ed.startYear) : undefined,
          endYear: ed?.endYear ? String(ed.endYear) : undefined,
          gpaOrPercentage: ed?.gpaOrPercentage ? String(ed.gpaOrPercentage) : undefined,
        }))
      : [],
    projects: Array.isArray(parsed.projects)
      ? parsed.projects.map((pr: any) => ({
          name: String(pr?.name || "").trim(),
          description: String(pr?.description || "").trim(),
          techStack: normalizeSkillList(Array.isArray(pr?.techStack) ? pr.techStack.map(String) : []),
          url: pr?.url ? String(pr.url) : undefined,
        }))
      : [],
    certifications: Array.isArray(parsed.certifications)
      ? parsed.certifications.map((c: any) =>
          typeof c === "string"
            ? { name: c }
            : { name: String(c?.name || "").trim(), issuer: c?.issuer ? String(c.issuer) : undefined, year: c?.year ? String(c.year) : undefined },
        )
      : [],
    languages: Array.isArray(parsed.languages) ? parsed.languages.map(String).filter(Boolean) : [],
  };
}

export function toLegacyResumeSummary(structured: StructuredResume, extractionMeta?: Omit<ResumeExtractionResult, "text">): ResumeSummary & Record<string, unknown> {
  return {
    currentRole: structured.currentTitle || structured.headline || undefined,
    totalExperience: structured.totalExperienceYears > 0 ? `${structured.totalExperienceYears} years` : undefined,
    education: structured.education
      .map((e) => [e.degree, e.fieldOfStudy, e.institution].filter(Boolean).join(" — "))
      .filter(Boolean)
      .slice(0, 10),
    skills: structured.skills.slice(0, 60),
    certifications: structured.certifications.map((c) => c.name).filter(Boolean).slice(0, 20),
    structuredResume: structured,
    extractionMeta,
  };
}

function mapNoticePeriodDays(days?: number | null): "IMMEDIATE" | "D15" | "D30" | "D60" | "D90" | "OVER_90" | undefined {
  if (days === null || days === undefined || !Number.isFinite(days)) return undefined;
  if (days <= 0) return "IMMEDIATE";
  if (days <= 15) return "D15";
  if (days <= 30) return "D30";
  if (days <= 60) return "D60";
  if (days <= 90) return "D90";
  return "OVER_90";
}

function inferEducationLevel(degree: string): "HIGH_SCHOOL" | "DIPLOMA" | "BACHELORS" | "MASTERS" | "DOCTORATE" | "OTHER" {
  const d = degree.toLowerCase();
  if (/\b(ph\.?d|doctorate|d\.?phil)\b/.test(d)) return "DOCTORATE";
  if (/\b(m\.?tech|m\.?sc|m\.?e|m\.?s|mba|mca|m\.?com|m\.?a|master|post\s*grad)/i.test(d)) return "MASTERS";
  if (/\b(b\.?tech|b\.?e|b\.?sc|b\.?com|b\.?a|bca|bba|bachelor|under\s*grad|b\.?pharm)/i.test(d)) return "BACHELORS";
  if (/\b(diploma|polytechnic)\b/.test(d)) return "DIPLOMA";
  if (/\b(10th|12th|hsc|ssc|cbse|icse|high school|intermediate)\b/.test(d)) return "HIGH_SCHOOL";
  return "OTHER";
}

/**
 * Fills empty Candidate profile columns from a parsed StructuredResume.
 * Never overwrites explicitly populated human fields unless overwriteExisting is true.
 */
export async function syncStructuredResumeToCandidate(
  candidateId: string,
  structured: StructuredResume,
  overwriteExisting = false,
): Promise<string[]> {
  const c = await prisma.candidate.findUnique({ where: { id: candidateId } });
  if (!c) return [];

  const updateData: Prisma.CandidateUpdateInput = {};
  const updatedFields: string[] = [];

  if (structured.fullName && (overwriteExisting || !c.displayName || c.displayName === c.email.split("@")[0])) {
    updateData.displayName = structured.fullName;
    const parts = structured.fullName.trim().split(/\s+/);
    if (parts[0] && (overwriteExisting || !c.firstName)) updateData.firstName = parts[0];
    if (parts.length > 1 && (overwriteExisting || !c.lastName)) updateData.lastName = parts.slice(1).join(" ");
    updatedFields.push("name");
  }
  if (structured.phone && (overwriteExisting || !c.phone)) {
    updateData.phone = structured.phone;
    updatedFields.push("phone");
  }
  if (structured.location && (overwriteExisting || !c.city)) {
    updateData.city = structured.location;
    updatedFields.push("city");
  }
  if (structured.totalExperienceYears > 0 && (overwriteExisting || !c.experience)) {
    const yrs = structured.totalExperienceYears;
    updateData.experience = yrs < 2 ? "LT_2" : yrs <= 5 ? "Y2_5" : yrs <= 10 ? "Y6_10" : "GT_10";
    updatedFields.push("experience");
  }
  const noticeEnum = mapNoticePeriodDays(structured.noticePeriodDays);
  if (noticeEnum && (overwriteExisting || !c.noticePeriod)) {
    updateData.noticePeriod = noticeEnum;
    updatedFields.push("noticePeriod");
  }
  if (structured.currentCompany?.trim() && (overwriteExisting || !c.currentCompany)) {
    updateData.currentCompany = structured.currentCompany.trim();
    updatedFields.push("currentCompany");
  }
  if (structured.currentTitle?.trim() && (overwriteExisting || !c.currentDesignation)) {
    updateData.currentDesignation = structured.currentTitle.trim();
    updatedFields.push("currentDesignation");
  }
  const cleanSkills = normalizeSkillList(structured.skills ?? []);
  if (cleanSkills.length > 0 && (overwriteExisting || (c.skills?.length ?? 0) === 0)) {
    updateData.skills = cleanSkills;
    updatedFields.push("skills");
  }
  if (structured.linkedinUrl?.trim() && (overwriteExisting || !c.linkedinUrl)) {
    updateData.linkedinUrl = structured.linkedinUrl.trim();
    updatedFields.push("linkedinUrl");
  }
  const portfolio = structured.portfolioUrl?.trim() || structured.githubUrl?.trim();
  if (portfolio && (overwriteExisting || !c.portfolioUrl)) {
    updateData.portfolioUrl = portfolio;
    updatedFields.push("portfolioUrl");
  }
  const existingEdu = Array.isArray(c.education) ? c.education : [];
  const parsedEdu = (structured.education ?? [])
    .filter((e) => e.degree?.trim() || e.institution?.trim())
    .map((e) => ({
      level: inferEducationLevel(e.degree || ""),
      degree: (e.degree || "").trim(),
      fieldOfStudy: e.fieldOfStudy?.trim() || null,
      institution: (e.institution || "").trim(),
      location: null,
      startYear: e.startYear?.trim() || "",
      endYear: e.endYear?.trim() || "",
      score: e.gpaOrPercentage?.trim() || null,
    }));
  if (parsedEdu.length > 0 && (overwriteExisting || existingEdu.length === 0)) {
    updateData.education = parsedEdu as unknown as Prisma.InputJsonValue;
    updatedFields.push("education");
  }

  if (Object.keys(updateData).length > 0) {
    await prisma.candidate.update({
      where: { id: c.id },
      data: updateData,
    });
  }

  return updatedFields;
}

/**
 * Syncs extracted structured resume fields to Application and Candidate profile
 * without overwriting explicitly populated human fields unless overwriteExisting is true.
 */
export async function syncParsedResumeToProfileAndApplication(params: {
  applicationId: string;
  rawText: string;
  structured: StructuredResume;
  extractionMeta: Omit<ResumeExtractionResult, "text">;
  overwriteExisting?: boolean;
}) {
  const { applicationId, rawText, structured, extractionMeta, overwriteExisting = false } = params;
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { candidate: true },
  });
  if (!app) return;

  const summaryPayload = toLegacyResumeSummary(structured, extractionMeta);

  await prisma.application.update({
    where: { id: app.id },
    data: {
      resumeText: rawText,
      resumeSummary: summaryPayload as unknown as Prisma.InputJsonValue,
      resumeReadStatus: extractionMeta.status,
    },
  });

  if (app.candidate) {
    await syncStructuredResumeToCandidate(app.candidate.id, structured, overwriteExisting);
  }
}
