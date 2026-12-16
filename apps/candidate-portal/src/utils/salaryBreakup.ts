import {
  buildExecutiveOfferPdfBytes,
  parseNumericAmount,
  resolveOfferDate,
  titleCaseLocation,
} from "@verity/shared";

export interface ThreePageOfferData {
  id: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  candidateAddress: string;
  jobTitle: string;
  department: string;
  reportingManager: string;
  companyName: string;
  companyAddress: string;
  companyEmail: string;
  companyWebsite: string;
  contactNumber: string;
  offerDate: string;
  referenceNo: string;
  joiningDate: string;
  workLocation: string;
  annualCtc: string;
  ctcInWords: string;
  employmentType: "Full-Time" | "Part-Time" | "Contract";
  probationPeriod: string;
  workingDays: string;
  workingHours: string;
  noticePeriodProbation: string;
  noticePeriodConfirmed: string;
  offerExpiryDate: string;
  hrManagerName: string;
  hrDesignation: string;
  status: "DRAFT" | "PENDING_SIGNATURE" | "ACCEPTED" | "DECLINED";
  issuedAt: string;
  signedAt?: string;
  signedName?: string;
  offerLetterName: string;
  filledTemplateText?: string;
  filledPages?: string[];
}

export type OfferRecord = ThreePageOfferData;

export interface OfferLetterTemplate {
  name: string;
  content: string;
  pages?: string[];
  pageCount?: number;
  uploadedAt: string;
}

export interface SalaryBreakup {
  annualCtc: number;
  basicAnnual: number;
  hraAnnual: number;
  specialAllowanceAnnual: number;
  employerPfAnnual: number;
  gratuityAnnual: number;
  grossAnnual: number;
  grossMonthly: number;
  employeePfAnnual: number;
  professionalTaxAnnual: number;
  estimatedTdsAnnual: number;
  totalDeductionsAnnual: number;
  netAnnual: number;
  netMonthly: number;
  fmt: (n: number) => string;
}

export function computeSalaryBreakup(annualCtcInput: string): SalaryBreakup {
  const numericCtc = Math.max(0, Number(String(annualCtcInput || "").replace(/[^0-9]/g, "")) || 0);
  const basicAnnual = Math.round(numericCtc * 0.4);
  const hraAnnual = Math.round(numericCtc * 0.2);
  const employerPfAnnual = Math.round(basicAnnual * 0.12);
  const gratuityAnnual = Math.round(basicAnnual * 0.0481);
  const grossAnnual = Math.max(0, numericCtc - employerPfAnnual - gratuityAnnual);
  const specialAllowanceAnnual = Math.max(0, grossAnnual - basicAnnual - hraAnnual);
  const employeePfAnnual = Math.round(basicAnnual * 0.12);
  const professionalTaxAnnual = numericCtc > 0 ? 2400 : 0;
  const estimatedTdsAnnual = numericCtc > 1200000 ? Math.round((numericCtc - 1200000) * 0.15) : 0;
  const totalDeductionsAnnual = employeePfAnnual + professionalTaxAnnual + estimatedTdsAnnual;
  const netAnnual = Math.max(0, grossAnnual - totalDeductionsAnnual);
  return {
    annualCtc: numericCtc,
    basicAnnual,
    hraAnnual,
    specialAllowanceAnnual,
    employerPfAnnual,
    gratuityAnnual,
    grossAnnual,
    grossMonthly: Math.round(grossAnnual / 12),
    employeePfAnnual,
    professionalTaxAnnual,
    estimatedTdsAnnual,
    totalDeductionsAnnual,
    netAnnual,
    netMonthly: Math.round(netAnnual / 12),
    fmt: (n: number) => n.toLocaleString("en-SG"),
  };
}

export function fillOfferTemplate(templateContent: string, offer: ThreePageOfferData): string {
  const b = computeSalaryBreakup(offer.annualCtc);
  const map: Record<string, string> = {
    "{{candidateName}}": offer.candidateName || "",
    "{{candidateEmail}}": offer.candidateEmail || "",
    "{{candidateAddress}}": offer.candidateAddress || "",
    "{{jobTitle}}": offer.jobTitle || "",
    "{{department}}": offer.department || "",
    "{{reportingManager}}": offer.reportingManager || "",
    "{{companyName}}": offer.companyName || "",
    "{{companyAddress}}": offer.companyAddress || "",
    "{{companyEmail}}": offer.companyEmail || "",
    "{{offerDate}}": offer.offerDate || "",
    "{{referenceNo}}": offer.referenceNo || "",
    "{{joiningDate}}": offer.joiningDate || "",
    "{{workLocation}}": offer.workLocation || "",
    "{{annualCtc}}": offer.annualCtc || "",
    "{{ctcInWords}}": offer.ctcInWords || "",
    "{{employmentType}}": offer.employmentType || "",
    "{{probationPeriod}}": offer.probationPeriod || "",
    "{{offerExpiryDate}}": offer.offerExpiryDate || "",
    "{{hrManagerName}}": offer.hrManagerName || "",
    "{{hrDesignation}}": offer.hrDesignation || "",
    "{{grossAnnual}}": b.fmt(b.grossAnnual),
    "{{grossMonthly}}": b.fmt(b.grossMonthly),
    "{{netAnnual}}": b.fmt(b.netAnnual),
    "{{netMonthly}}": b.fmt(b.netMonthly),
    "{{basicAnnual}}": b.fmt(b.basicAnnual),
    "{{hraAnnual}}": b.fmt(b.hraAnnual),
    "{{specialAllowanceAnnual}}": b.fmt(b.specialAllowanceAnnual),
    "{{employeePfAnnual}}": b.fmt(b.employeePfAnnual),
    "{{employerPfAnnual}}": b.fmt(b.employerPfAnnual),
    "{{gratuityAnnual}}": b.fmt(b.gratuityAnnual),
    "{{professionalTaxAnnual}}": b.fmt(b.professionalTaxAnnual),
    "{{estimatedTaxAnnual}}": b.fmt(b.estimatedTdsAnnual),
    "[Candidate Name]": offer.candidateName || "",
    "[Job Title]": offer.jobTitle || "",
    "[Annual CTC]": `S$${offer.annualCtc}`,
    "[Joining Date]": offer.joiningDate || "",
    "[Work Location]": offer.workLocation || "",
    "[Company Name]": offer.companyName || "",
  };
  let result = templateContent;
  for (const [token, val] of Object.entries(map)) {
    result = result.split(token).join(val);
  }
  return result;
}

export function fillOfferTemplatePages(
  template: OfferLetterTemplate,
  offer: ThreePageOfferData,
): { pages: string[]; combined: string } {
  const rawPages =
    template.pages && template.pages.length > 0
      ? template.pages
      : template.content
          .split(/\n--- Page \d+ ---\n|\f/g)
          .map((p) => p.trim())
          .filter(Boolean);

  const sourcePages = rawPages.length > 0 ? rawPages : [template.content];
  const b = computeSalaryBreakup(offer.annualCtc);

  const ctcSummaryBlock = [
    "",
    "----------------------------------------------------------------",
    `CANDIDATE & COMPENSATION SUMMARY (${offer.candidateName} — ${offer.jobTitle})`,
    `Annual CTC (SGD): S$${offer.annualCtc} (${offer.ctcInWords})`,
    `Base Salary (75%): S$${b.fmt(b.basicAnnual)}/yr | Flex Allowance (25%): S$${b.fmt(b.hraAnnual + b.specialAllowanceAnnual)}/yr`,
    `Gross Salary: S$${b.fmt(b.grossAnnual)}/yr (S$${b.fmt(b.grossMonthly)}/mo)`,
    `Est. Employee CPF & Statutory Deductions: S$${b.fmt(b.totalDeductionsAnnual)}/yr`,
    `Net Take-Home Pay: S$${b.fmt(b.netAnnual)}/yr (S$${b.fmt(b.netMonthly)}/month)`,
    `Joining Date: ${offer.joiningDate} | Location: ${offer.workLocation} | Ref: ${offer.referenceNo}`,
    "----------------------------------------------------------------",
  ].join("\n");

  const filledPages = sourcePages.map((pageText, idx) => {
    let filled = fillOfferTemplate(pageText, offer);
    if (idx === 0 && !pageText.includes("CANDIDATE & COMPENSATION SUMMARY")) {
      filled = `${filled.trimEnd()}\n${ctcSummaryBlock}`;
    }
    return filled;
  });

  const combined =
    filledPages.length === 1
      ? filledPages[0]!
      : filledPages.map((p, idx) => `--- Page ${idx + 1} ---\n${p}`).join("\n\n");

  return { pages: filledPages, combined };
}

// Generate executive-grade Offer Letter PDF via shared vector PDF-1.4 engine
export function generate3PageOfferLetterPdf(offer: ThreePageOfferData): { blob: Blob; url: string; filename: string } {
  const safeName = (offer.candidateName || "Candidate").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const filename = offer.offerLetterName || `${safeName}_Offer_Letter.pdf`;

  const bodyText =
    offer.filledPages && offer.filledPages.length > 0
      ? offer.filledPages.join("\n\n")
      : offer.filledTemplateText || undefined;

  const pdfBytes = buildExecutiveOfferPdfBytes({
    companyName: offer.companyName || "Talentra AI",
    companyAddress: offer.companyAddress || undefined,
    companyEmail: offer.companyEmail || undefined,
    referenceNo: offer.referenceNo || "OFFER-REF",
    offerDate: resolveOfferDate(offer.offerDate, 0),
    offerExpiryDate: resolveOfferDate(offer.offerExpiryDate, 7),
    joiningDate: resolveOfferDate(offer.joiningDate, 21),
    candidateName: offer.candidateName || "Candidate",
    candidateEmail: offer.candidateEmail || "",
    candidateAddress: titleCaseLocation(offer.candidateAddress || offer.workLocation),
    roleTitle: offer.jobTitle || "Role",
    department: offer.department || "Engineering",
    employmentType: offer.employmentType || "Full-Time Permanent",
    workLocation: titleCaseLocation(offer.workLocation || offer.candidateAddress),
    reportingManager: offer.reportingManager || undefined,
    probationPeriod: offer.probationPeriod || "3 Months",
    annualCtc: parseNumericAmount(offer.annualCtc),
    hrManagerName: offer.hrManagerName || "Authorized Signatory",
    hrDesignation: offer.hrDesignation || "Head of People & HR",
    bodyText,
  });

  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  return { blob, url, filename };
}
