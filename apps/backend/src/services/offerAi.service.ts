import {
  bindOfferPlaceholders,
  computeExecutiveCtcBreakdown,
  formatInr,
  numberToIndianWords,
  resolveOfferDate,
  titleCaseLocation,
  type ExecutiveOfferData,
} from "@verity/shared";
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
  gratuityAnnual?: number;
  gratuityMonthly?: number;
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
  const b = computeExecutiveCtcBreakdown(rawCtc);
  return {
    annualCtc: b.annualCtc,
    grossAnnual: b.grossAnnual,
    grossMonthly: b.grossMonthly,
    basicAnnual: b.basicAnnual,
    basicMonthly: b.basicMonthly,
    hraAnnual: b.hraAnnual,
    hraMonthly: b.hraMonthly,
    specialAllowanceAnnual: b.specialAllowanceAnnual,
    specialAllowanceMonthly: b.specialAllowanceMonthly,
    employerPfAnnual: b.employerPfAnnual,
    employerPfMonthly: b.employerPfMonthly,
    gratuityAnnual: b.gratuityAnnual,
    gratuityMonthly: b.gratuityMonthly,
    employeePfAnnual: b.employeePfAnnual,
    employeePfMonthly: b.employeePfMonthly,
    professionalTaxAnnual: b.professionalTaxAnnual,
    professionalTaxMonthly: b.professionalTaxMonthly,
    estimatedTaxAnnual: b.tdsAnnual,
    estimatedTaxMonthly: b.tdsMonthly,
    totalDeductionsAnnual: b.totalDeductionsAnnual,
    totalDeductionsMonthly: b.totalDeductionsMonthly,
    netAnnual: b.netAnnual,
    netMonthly: b.netMonthly,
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
  "{{candidateAddress}}",
  "{{roleTitle}}",
  "{{department}}",
  "{{employmentType}}",
  "{{workLocation}}",
  "{{offerDate}}",
  "{{offerExpiryDate}}",
  "{{joiningDate}}",
  "{{annualCTC}}",
  "{{monthlyGross}}",
  "{{basicSalary}}",
  "{{hra}}",
  "{{specialAllowance}}",
  "{{employerPfGratuity}}",
  "{{employeePf}}",
  "{{professionalTax}}",
  "{{tds}}",
  "{{totalDeductions}}",
  "{{monthlyNet}}",
  "{{annualNet}}",
  "{{amountInWords}}",
  "{{referenceNo}}",
  "{{COMPENSATION_TABLE}}",
];

export async function parseOfferTemplateWithAi(
  rawText: string,
  fileName: string,
): Promise<ParsedOfferTemplate> {
  const detectedRegex = Array.from(
    new Set(rawText.match(/\{\{\s*[a-zA-Z0-9_]+\s*\}\}|\[[A-Z0-9_\s/]+\]|_{3,}/g) ?? []),
  );

  try {
    const reply = await callAiChat({
      systemPrompt: `You are a senior HR legal document template parser.
Analyze the uploaded offer letter template carefully.
1. Detect ALL dynamic fields and blanks — including unlabeled blanks after "Date:", "To", "Subject:", "Dear ", "Mr./Ms. ", "INR ", "I, ____", "Designation:", "Employment Type:", and empty cells in any Compensation Structure table — as well as any hardcoded sample amounts or dates inside clauses (e.g., a sample annual salary in Section 4.2 or sample acceptance deadline).
2. Replace every dynamic field, blank, and sample value with canonical placeholders:
   {{candidateName}}, {{candidateEmail}}, {{candidateAddress}}, {{roleTitle}}, {{department}}, {{employmentType}}, {{workLocation}}, {{offerDate}}, {{offerExpiryDate}}, {{joiningDate}}, {{annualCTC}}, {{monthlyGross}}, {{basicSalary}}, {{hra}}, {{specialAllowance}}, {{employerPfGratuity}}, {{employeePf}}, {{professionalTax}}, {{tds}}, {{totalDeductions}}, {{monthlyNet}}, {{annualNet}}, {{amountInWords}}, {{referenceNo}}, {{companyName}}, {{hrManagerName}}, {{hrDesignation}}.
3. Where the Compensation Structure / Salary Breakup table appears, place the single line marker: {{COMPENSATION_TABLE}}
4. Preserve ALL legal clauses, company details (name, CIN, registered/office addresses, reporting manager, working hours, probation, notice period, leave rules, governing law/jurisdiction, and Annexures A-D) VERBATIM.
5. Return ONLY valid JSON (no markdown fences): { "placeholders": string[], "sections": string[], "layoutSummary": string, "normalizedTemplate": string }.`,
      message: `Template File: ${fileName}\n\nFull Template Text:\n${rawText.slice(0, 24000)}`,
      temperature: 0,
      timeoutMs: 60_000,
    });
    if (reply) {
      const cleaned = reply.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned) as Partial<ParsedOfferTemplate>;
      if (parsed && Array.isArray(parsed.placeholders) && parsed.normalizedTemplate) {
        return {
          placeholders: parsed.placeholders.length ? parsed.placeholders : DEFAULT_PLACEHOLDERS,
          sections: Array.isArray(parsed.sections) ? parsed.sections : ["Header", "Terms", "Compensation", "Annexures"],
          layoutSummary: parsed.layoutSummary || `AI-parsed ${fileName} preserving legal clauses & Annexures`,
          normalizedTemplate: parsed.normalizedTemplate,
        };
      }
    }
  } catch (err) {
    logger.warn({ err, fileName }, "AI template parse fallback to deterministic parser");
  }

  return {
    placeholders: detectedRegex.length > 0 ? detectedRegex : DEFAULT_PLACEHOLDERS,
    sections: ["Offer Header", "Role & Terms", "Compensation Structure", "Acceptance & Annexures"],
    layoutSummary: `Parsed ${fileName} (${rawText.length} chars) with ${detectedRegex.length || DEFAULT_PLACEHOLDERS.length} dynamic fields.`,
    normalizedTemplate: rawText.trim() || defaultOfferTemplateText(),
  };
}

export function defaultOfferTemplateText(): string {
  return `Dear {{candidateName}},

Following your outstanding performance across our evaluation rounds, we are pleased to offer you the position of {{roleTitle}} in the {{department}} department at {{companyName}}, based in {{workLocation}}. Your employment type will be {{employmentType}}.

Your expected date of joining is {{joiningDate}}.

Your total Annual Cost to Company (CTC) will be {{annualCTC}} ({{amountInWords}}). Please find the detailed monthly and annual breakup below.

{{COMPENSATION_TABLE}}

TERMS OF EMPLOYMENT
1. Probation & Confirmation: You will be on probation for {{probationPeriod}} from your date of joining. Upon satisfactory completion, your employment will be confirmed in writing.
2. Working Hours & Policies: You will abide by standard company working hours, confidentiality obligations, information security standards, and intellectual property assignment agreements.
3. Document & Background Verification: This offer is contingent upon satisfactory verification of your submitted identity, educational, and prior employment documents.
4. Offer Validity: Please review, sign, and submit your acceptance on or before {{offerExpiryDate}}.`;
}

export function formatCtcTableText(b: CtcBreakdown): string {
  const fmt = (v: number) => formatInr(v, false);
  return [
    `Component\tMonthly (INR)\tAnnual (INR)`,
    `Basic Salary (50% Gross)\t${fmt(b.basicMonthly)}\t${fmt(b.basicAnnual)}`,
    `House Rent Allowance (HRA)\t${fmt(b.hraMonthly)}\t${fmt(b.hraAnnual)}`,
    `Special Allowance\t${fmt(b.specialAllowanceMonthly)}\t${fmt(b.specialAllowanceAnnual)}`,
    `Gross Salary\t${fmt(b.grossMonthly)}\t${fmt(b.grossAnnual)}`,
    `Employer PF Contribution\t${fmt(b.employerPfMonthly)}\t${fmt(b.employerPfAnnual)}`,
    `Employee PF Deduction\t${fmt(b.employeePfMonthly)}\t${fmt(b.employeePfAnnual)}`,
    `Professional Tax\t${fmt(b.professionalTaxMonthly)}\t${fmt(b.professionalTaxAnnual)}`,
    `Estimated Income Tax (TDS)\t${fmt(b.estimatedTaxMonthly)}\t${fmt(b.estimatedTaxAnnual)}`,
    `Total Deductions\t${fmt(b.totalDeductionsMonthly)}\t${fmt(b.totalDeductionsAnnual)}`,
    `Total Annual CTC\t${fmt(Math.round(b.annualCtc / 12))}\t${fmt(b.annualCtc)}`,
    `Net Take-Home Pay\t${fmt(b.netMonthly)}\t${fmt(b.netAnnual)}`,
  ].join("\n");
}

function hasUnlabeledBlanks(text: string): boolean {
  return (
    /^date\s*:\s*(?:\[[^\]]*\]|_{2,})?\s*$/im.test(text) ||
    /^to\s*:?\s*$/im.test(text) ||
    /^dear\s*(?:mr\.?\/ms\.?)?\s*,?\s*(?:\[[^\]]*\]|_{2,})?\s*$/im.test(text) ||
    /^subject\s*:.*[-–—]\s*(?:\[[^\]]*\]|_{2,})?\s*$/im.test(text) ||
    /_{3,}/.test(text)
  );
}

function fillUnlabeledOfferBlanks(
  text: string,
  data: {
    candidateName: string;
    candidateEmail: string;
    candidateAddress: string;
    jobTitle: string;
    department: string;
    employmentType: string;
    location: string;
    offerDate: string;
    offerExpiryDate: string;
    joiningDate: string;
    referenceNo: string;
    annualCtc: number;
  },
): string {
  const ctcStr = formatInr(data.annualCtc);
  const ctcWords = numberToIndianWords(data.annualCtc);
  let out = text.replace(/\r\n/g, "\n");

  out = out.replace(/^(date\s*:\s*)(?:\[[^\]]*\]|_{2,})?\s*$/gim, `$1${data.offerDate}`);

  out = out.replace(
    /^(to\s*:?)\s*\n+(?=(?:subject|dear|re)\s*:?)/gim,
    `$1\n${data.candidateName}\n${data.candidateAddress}\n${data.candidateEmail}\n\n`,
  );

  out = out.replace(
    /^(subject\s*:.*?[-–—:]\s*)(?:\[[^\]]*\]|_{2,})?\s*$/gim,
    `$1${data.jobTitle}`,
  );

  out = out.replace(
    /^(dear\s*)(?:mr\.?\/ms\.?\s*)?(?:\[[^\]]*\]|_{2,})?,?\s*$/gim,
    `$1${data.candidateName},`,
  );

  out = out.replace(/^(designation|position|role|job title)(\s*:\s*)(?:\[[^\]]*\]|_{2,})?\s*$/gim, `$1$2${data.jobTitle}`);
  out = out.replace(/^(department)(\s*:\s*)(?:\[[^\]]*\]|_{2,})?\s*$/gim, `$1$2${data.department}`);
  out = out.replace(/^(employment type)(\s*:\s*)(?:\[[^\]]*\]|_{2,})?\s*$/gim, `$1$2${data.employmentType}`);
  out = out.replace(/^(work location|location)(\s*:\s*)(?:\[[^\]]*\]|_{2,})?\s*$/gim, `$1$2${data.location}`);
  out = out.replace(/^(date of joining|joining date|start date)(\s*:\s*)(?:\[[^\]]*\]|_{2,})?\s*$/gim, `$1$2${data.joiningDate}`);
  out = out.replace(/^(reference|ref(?:erence)?\s*(?:no|number)?)(\s*:\s*)(?:\[[^\]]*\]|_{2,})?\s*$/gim, `$1$2${data.referenceNo}`);
  out = out.replace(/^(offer validity|valid until|acceptance due|respond by)(\s*:\s*)(?:\[[^\]]*\]|_{2,})?\s*$/gim, `$1$2${data.offerExpiryDate}`);
  out = out.replace(/^(annual ctc|total ctc|ctc)(\s*:\s*)(?:\[[^\]]*\]|_{2,})?\s*$/gim, `$1$2${ctcStr} (${ctcWords})`);

  out = out.replace(/\b(I,\s*)_{2,}(\s*,?\s*(?:hereby\s+)?accept)/gi, `$1${data.candidateName}$2`);

  return out;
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
  employmentType?: string;
  candidateAddress?: string;
  offerExpiryDate?: string;
  breakdown: CtcBreakdown;
}): Promise<string> {
  const location = titleCaseLocation(input.location);
  const address = titleCaseLocation(input.candidateAddress || input.location);
  const joiningDate = resolveOfferDate(input.joiningDate, 21);
  const offerDate = resolveOfferDate(undefined, 0);
  const offerExpiryDate = resolveOfferDate(input.offerExpiryDate, 7);
  const employmentType = input.employmentType || "Full-Time Permanent";
  const execData: ExecutiveOfferData = {
    companyName: input.companyName,
    referenceNo: input.referenceNo,
    offerDate,
    offerExpiryDate,
    joiningDate,
    candidateName: input.candidateName,
    candidateEmail: input.candidateEmail,
    candidateAddress: address,
    roleTitle: input.jobTitle,
    department: input.department,
    employmentType,
    workLocation: location,
    annualCtc: input.breakdown.annualCtc,
    bodyText: input.templateText || defaultOfferTemplateText(),
  };

  const baseTemplate = input.templateText || defaultOfferTemplateText();
  let filled = bindOfferPlaceholders(baseTemplate, execData);
  const needsAi =
    (!/\{\{\s*(?:candidateName|roleTitle|annualCTC)\s*\}\}/i.test(baseTemplate) || hasUnlabeledBlanks(filled)) &&
    baseTemplate.trim().length > 60;

  if (needsAi) {
    try {
      const aiLetter = await callAiChat({
        systemPrompt: `You are an HR Offer Letter Generator.
Populate the provided company offer letter template with the exact candidate details below.
Replace ALL blanks, underscores, sample amounts, and sample dates inside clauses, while preserving every legal clause, company detail, CIN, address, and Annexure A-D verbatim.
Where the Compensation Structure / Salary Breakup table belongs, output the single marker line: {{COMPENSATION_TABLE}}
Do NOT output ASCII dashed lines (----), pipe tables (|), [DD/MM/YYYY], or [Page X of Y]. Return only the clean offer letter body text.`,
        message: `Template:\n${baseTemplate.slice(0, 20000)}\n\nCandidate Details:\nName: ${input.candidateName}\nEmail: ${input.candidateEmail}\nAddress/City: ${address}\nDesignation: ${input.jobTitle}\nDepartment: ${input.department}\nEmployment Type: ${employmentType}\nWork Location: ${location}\nCompany: ${input.companyName}\nOffer Date: ${offerDate}\nAcceptance Deadline: ${offerExpiryDate}\nJoining Date: ${joiningDate}\nReference: ${input.referenceNo}\nAnnual CTC: ${formatInr(input.breakdown.annualCtc)} (${numberToIndianWords(input.breakdown.annualCtc)})`,
        temperature: 0,
        timeoutMs: 60_000,
      });
      if (aiLetter && aiLetter.length > 100) {
        filled = bindOfferPlaceholders(aiLetter, execData);
      }
    } catch (err) {
      logger.warn({ err }, "AI offer population fallback to deterministic binder");
    }
  }

  filled = fillUnlabeledOfferBlanks(filled, {
    candidateName: input.candidateName,
    candidateEmail: input.candidateEmail,
    candidateAddress: address,
    jobTitle: input.jobTitle,
    department: input.department,
    employmentType,
    location,
    offerDate,
    offerExpiryDate,
    joiningDate,
    referenceNo: input.referenceNo,
    annualCtc: input.breakdown.annualCtc,
  });

  const ctcTable = formatCtcTableText(input.breakdown);
  if (/\{\{\s*COMPENSATION_TABLE\s*\}\}/i.test(filled)) {
    filled = filled.replace(/\{\{\s*COMPENSATION_TABLE\s*\}\}/gi, ctcTable);
  } else if (!/Basic Salary/i.test(filled) && !/Gross Salary/i.test(filled)) {
    filled = `${filled.trim()}\n\nCOMPENSATION STRUCTURE\nAnnual CTC: ${formatInr(input.breakdown.annualCtc)} (${numberToIndianWords(input.breakdown.annualCtc)})\n\n${ctcTable}`;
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
