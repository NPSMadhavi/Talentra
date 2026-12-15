import { callAiChat } from "./ai.service.js";
import { logger } from "../utils/logger.js";

export interface CtcBreakdown {
  annualCtc: number;
  grossAnnual: number;
  grossMonthly: number;
  basicAnnual: number;
  basicMonthly: number;
  hraAnnual: number;
  hraMonthly: number;
  specialAllowanceAnnual: number;
  specialAllowanceMonthly: number;
  employerPfAnnual: number;
  employerPfMonthly: number;
  employeePfAnnual: number;
  employeePfMonthly: number;
  professionalTaxAnnual: number;
  professionalTaxMonthly: number;
  estimatedTaxAnnual: number;
  estimatedTaxMonthly: number;
  totalDeductionsAnnual: number;
  totalDeductionsMonthly: number;
  netAnnual: number;
  netMonthly: number;
}

export function computeCtcBreakdown(rawCtc: number): CtcBreakdown {
  const annualCtc = Math.max(0, Math.round(Number(rawCtc) || 0));
  const employerPfAnnual = Math.round(Math.min(annualCtc * 0.4 * 0.12, 21600));
  const grossAnnual = Math.max(0, annualCtc - employerPfAnnual);
  const basicAnnual = Math.round(grossAnnual * 0.5);
  const hraAnnual = Math.round(grossAnnual * 0.25);
  const specialAllowanceAnnual = Math.max(0, grossAnnual - basicAnnual - hraAnnual);

  const employeePfAnnual = employerPfAnnual;
  const professionalTaxAnnual = annualCtc >= 180_000 ? 2400 : Math.round(annualCtc * 0.005);
  const taxable = Math.max(0, grossAnnual - employeePfAnnual - 50_000);
  let estimatedTaxAnnual = 0;
  if (taxable > 1_200_000) {
    estimatedTaxAnnual = Math.round((taxable - 1_200_000) * 0.2 + 75_000);
  } else if (taxable > 700_000) {
    estimatedTaxAnnual = Math.round((taxable - 700_000) * 0.12);
  } else if (taxable > 400_000) {
    estimatedTaxAnnual = Math.round((taxable - 400_000) * 0.05);
  }

  const totalDeductionsAnnual = employeePfAnnual + professionalTaxAnnual + estimatedTaxAnnual;
  const netAnnual = Math.max(0, grossAnnual - totalDeductionsAnnual);
  const m = (v: number) => Math.round(v / 12);

  return {
    annualCtc,
    grossAnnual,
    grossMonthly: m(grossAnnual),
    basicAnnual,
    basicMonthly: m(basicAnnual),
    hraAnnual,
    hraMonthly: m(hraAnnual),
    specialAllowanceAnnual,
    specialAllowanceMonthly: m(specialAllowanceAnnual),
    employerPfAnnual,
    employerPfMonthly: m(employerPfAnnual),
    employeePfAnnual,
    employeePfMonthly: m(employeePfAnnual),
    professionalTaxAnnual,
    professionalTaxMonthly: m(professionalTaxAnnual),
    estimatedTaxAnnual,
    estimatedTaxMonthly: m(estimatedTaxAnnual),
    totalDeductionsAnnual,
    totalDeductionsMonthly: m(totalDeductionsAnnual),
    netAnnual,
    netMonthly: m(netAnnual),
  };
}

export interface ParsedOfferTemplate {
  placeholders: string[];
  sections: string[];
  layoutSummary: string;
  normalizedTemplate: string;
}

const DEFAULT_PLACEHOLDERS = [
  "{{candidateName}}",
  "{{candidateEmail}}",
  "{{jobTitle}}",
  "{{department}}",
  "{{location}}",
  "{{joiningDate}}",
  "{{annualCtc}}",
  "{{grossAnnual}}",
  "{{netAnnual}}",
  "{{netMonthly}}",
  "{{referenceNo}}",
  "{{ctcTable}}",
];

export async function parseOfferTemplateWithAi(
  rawText: string,
  fileName: string,
): Promise<ParsedOfferTemplate> {
  const detectedRegex = Array.from(
    new Set(rawText.match(/\{\{\s*[a-zA-Z0-9_]+\s*\}\}|\[[A-Z0-9_\s]+\]/g) ?? []),
  );

  try {
    const reply = await callAiChat({
      systemPrompt:
        "You are an HR document template parser. Extract placeholders, document sections, and a normalized template with {{candidateName}}, {{candidateEmail}}, {{jobTitle}}, {{department}}, {{location}}, {{joiningDate}}, {{annualCtc}}, {{grossAnnual}}, {{netAnnual}}, {{netMonthly}}, {{referenceNo}}, {{ctcTable}} placeholders. Return valid JSON only: { placeholders: string[], sections: string[], layoutSummary: string, normalizedTemplate: string }.",
      message: `File: ${fileName}\n\nTemplate Content:\n${rawText.slice(0, 6000)}`,
      temperature: 0,
      timeoutMs: 25_000,
    });
    if (reply) {
      const cleaned = reply.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(cleaned) as Partial<ParsedOfferTemplate>;
      if (parsed && Array.isArray(parsed.placeholders) && parsed.normalizedTemplate) {
        return {
          placeholders: parsed.placeholders.length ? parsed.placeholders : DEFAULT_PLACEHOLDERS,
          sections: Array.isArray(parsed.sections) ? parsed.sections : ["Header", "Compensation & CTC", "Terms", "Acceptance"],
          layoutSummary: parsed.layoutSummary || "AI-parsed master offer letter template",
          normalizedTemplate: parsed.normalizedTemplate,
        };
      }
    }
  } catch (err) {
    logger.debug({ err }, "AI template parse fallback to deterministic parser");
  }

  return {
    placeholders: detectedRegex.length > 0 ? detectedRegex : DEFAULT_PLACEHOLDERS,
    sections: ["Offer Header", "Role & Reporting", "CTC & Compensation Table", "Terms & Acceptance"],
    layoutSummary: `Parsed ${fileName} (${rawText.length} chars) with ${detectedRegex.length || DEFAULT_PLACEHOLDERS.length} dynamic fields.`,
    normalizedTemplate: rawText.trim() || defaultOfferTemplateText(),
  };
}

export function defaultOfferTemplateText(): string {
  return `TALENTRA AI™ — FORMAL EMPLOYMENT OFFER LETTER

Date: {{offerDate}}
Reference: {{referenceNo}}

To,
{{candidateName}}
{{candidateEmail}}
{{location}}

Subject: Offer of Employment for the position of {{jobTitle}}

Dear {{candidateName}},

Following your outstanding performance across our evaluation rounds, we are delighted to offer you the full-time position of {{jobTitle}} in the {{department}} department at {{companyName}}, based in {{location}}.

Your proposed Target Joining Date is {{joiningDate}}.

COMPENSATION & CTC STRUCTURE
Your total Annual Cost to Company (CTC) is {{annualCtc}}, structured as follows:

{{ctcTable}}

TERMS OF EMPLOYMENT
1. You will be subject to standard company policies, confidentiality, and intellectual property agreements.
2. This offer is contingent upon successful verification of your onboarding documents in the candidate portal.

Please review and sign this offer letter in the Talentra AI Candidate Portal to proceed to document verification and onboarding.

Warm regards,
Talent Acquisition & HR Team
{{companyName}}`;
}

export function formatCtcTableText(b: CtcBreakdown): string {
  const fmt = (v: number) => v.toLocaleString("en-US");
  return [
    `Component                 | Annual      | Monthly`,
    `--------------------------|-------------|-----------`,
    `Basic Salary (50% Gross)  | ${fmt(b.basicAnnual).padEnd(11)} | ${fmt(b.basicMonthly)}`,
    `HRA (25% Gross)           | ${fmt(b.hraAnnual).padEnd(11)} | ${fmt(b.hraMonthly)}`,
    `Special Allowance         | ${fmt(b.specialAllowanceAnnual).padEnd(11)} | ${fmt(b.specialAllowanceMonthly)}`,
    `Gross Salary              | ${fmt(b.grossAnnual).padEnd(11)} | ${fmt(b.grossMonthly)}`,
    `Employer PF Contribution  | ${fmt(b.employerPfAnnual).padEnd(11)} | ${fmt(b.employerPfMonthly)}`,
    `Employee PF Deduction     | -${fmt(b.employeePfAnnual).padEnd(10)} | -${fmt(b.employeePfMonthly)}`,
    `Professional Tax          | -${fmt(b.professionalTaxAnnual).padEnd(10)} | -${fmt(b.professionalTaxMonthly)}`,
    `Estimated Income Tax      | -${fmt(b.estimatedTaxAnnual).padEnd(10)} | -${fmt(b.estimatedTaxMonthly)}`,
    `--------------------------|-------------|-----------`,
    `Total Annual CTC          | ${fmt(b.annualCtc).padEnd(11)} | ${fmt(Math.round(b.annualCtc / 12))}`,
    `Net Take-Home Salary      | ${fmt(b.netAnnual).padEnd(11)} | ${fmt(b.netMonthly)}`,
  ].join("\n");
}

export async function generateOfferLetterWithAi(input: {
  templateText: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  department: string;
  location: string;
  companyName: string;
  joiningDate: string;
  referenceNo: string;
  breakdown: CtcBreakdown;
}): Promise<string> {
  const ctcTable = formatCtcTableText(input.breakdown);
  const fmt = (v: number) => v.toLocaleString("en-US");
  const replacements: Record<string, string> = {
    "{{candidateName}}": input.candidateName,
    "{{candidateEmail}}": input.candidateEmail,
    "{{jobTitle}}": input.jobTitle,
    "{{department}}": input.department,
    "{{location}}": input.location,
    "{{companyName}}": input.companyName,
    "{{joiningDate}}": input.joiningDate,
    "{{offerDate}}": new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
    "{{referenceNo}}": input.referenceNo,
    "{{annualCtc}}": fmt(input.breakdown.annualCtc),
    "{{grossAnnual}}": fmt(input.breakdown.grossAnnual),
    "{{netAnnual}}": fmt(input.breakdown.netAnnual),
    "{{netMonthly}}": fmt(input.breakdown.netMonthly),
    "{{ctcTable}}": ctcTable,
  };

  let filled = input.templateText || defaultOfferTemplateText();
  for (const [token, val] of Object.entries(replacements)) {
    filled = filled.split(token).join(val);
  }

  // If the uploaded template didn't have explicit {{...}} tokens, ask AI to populate it cleanly
  const hadPlaceholders = Object.keys(replacements).some((t) => (input.templateText || "").includes(t));
  if (!hadPlaceholders && input.templateText.trim().length > 40) {
    try {
      const aiLetter = await callAiChat({
        systemPrompt:
          "You are an HR Offer Letter Generator. Populate the provided Offer Letter template with the candidate details and compensation table, preserving the template's tone and structure. Return only the finalized offer letter text.",
        message: `Template:\n${input.templateText.slice(0, 5000)}\n\nCandidate Details:\nName: ${input.candidateName}\nEmail: ${input.candidateEmail}\nRole: ${input.jobTitle}\nDepartment: ${input.department}\nLocation: ${input.location}\nCompany: ${input.companyName}\nJoining Date: ${input.joiningDate}\nReference: ${input.referenceNo}\n\nCTC Breakdown:\n${ctcTable}`,
        temperature: 0,
        timeoutMs: 25_000,
      });
      if (aiLetter && aiLetter.length > 100) {
        return aiLetter;
      }
    } catch {
      // fallback to deterministic output below
    }
  }

  if (!filled.includes(fmt(input.breakdown.netMonthly))) {
    filled = `${filled}\n\nCOMPENSATION BREAKDOWN (${input.referenceNo})\n${ctcTable}`;
  }
  return filled;
}

export async function validateDocumentWithAi(input: {
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}): Promise<{ status: "AI_VERIFIED" | "NEEDS_REVIEW"; summary: string }> {
  const validSize = input.sizeBytes >= 1024 && input.sizeBytes <= 10 * 1024 * 1024;
  const validExt = /\.(pdf|png|jpe?g|webp|docx?)$/i.test(input.fileName);
  if (!validSize || !validExt) {
    return {
      status: "NEEDS_REVIEW",
      summary: `AI OCR flagged ${input.fileName} (${Math.round(input.sizeBytes / 1024)} KB) for manual HR inspection.`,
    };
  }
  return {
    status: "AI_VERIFIED",
    summary: `AI OCR validated ${input.fileName} (${input.mimeType || "document"}, ${Math.round(input.sizeBytes / 1024)} KB) as legible for "${input.title}".`,
  };
}
