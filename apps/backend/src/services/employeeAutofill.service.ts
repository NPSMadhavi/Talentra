import { prisma, type Prisma } from "@verity/db";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { aiEnabled, env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { callAiJson } from "./ai.service.js";
import { extractResumeDetailed } from "./resumeParser.service.js";

export interface EmployeeAutofillFields {
  employeeId: string;
  fullName: string;
  email: string;
  phoneCountryCode: string | null;
  phone: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  joiningDate: Date;
  department: string;
  jobTitle: string;
  employmentType: string;
  salaryType: string;
  perHourCharge: number;
  monthlySalary: number;
  annualSalary: number;
}

export function normalizeSalaryFigures(input: {
  annualSalary?: number | null;
  monthlySalary?: number | null;
  perHourCharge?: number | null;
  salaryType?: string | null;
}): { annualSalary: number; monthlySalary: number; perHourCharge: number; salaryType: string } {
  const salaryType =
    input.salaryType && ["Monthly", "Salaried", "Hourly"].includes(input.salaryType)
      ? input.salaryType
      : "Monthly";

  let annual = typeof input.annualSalary === "number" && input.annualSalary > 0 ? Math.round(input.annualSalary) : 0;
  let monthly = typeof input.monthlySalary === "number" && input.monthlySalary > 0 ? Math.round(input.monthlySalary) : 0;
  let hourly = typeof input.perHourCharge === "number" && input.perHourCharge > 0 ? Number(input.perHourCharge) : 0;

  if (annual > 0) {
    monthly = Math.round(annual / 12);
    hourly = Math.round((annual / 2080) * 100) / 100;
  } else if (monthly > 0) {
    annual = Math.round(monthly * 12);
    hourly = Math.round((annual / 2080) * 100) / 100;
  } else if (hourly > 0) {
    annual = Math.round(hourly * 2080);
    monthly = Math.round(annual / 12);
  } else {
    annual = 0;
    monthly = 0;
    hourly = 0;
  }

  return { annualSalary: annual, monthlySalary: monthly, perHourCharge: hourly, salaryType };
}

export function splitPhoneNumber(rawPhone?: string | null): { phoneCountryCode: string | null; phone: string | null } {
  if (!rawPhone || !rawPhone.trim()) return { phoneCountryCode: null, phone: null };
  const trimmed = rawPhone.trim();
  try {
    const parsed =
      parsePhoneNumberFromString(trimmed) ||
      parsePhoneNumberFromString(trimmed, "SG") ||
      parsePhoneNumberFromString(trimmed, "IN");
    if (parsed && parsed.isValid()) {
      return {
        phoneCountryCode: `+${parsed.countryCallingCode}`,
        phone: String(parsed.nationalNumber),
      };
    }
  } catch {
    // fallback
  }
  const ccMatch = trimmed.match(/^(\+\d{1,3})[\s-]*(.+)$/);
  if (ccMatch && ccMatch[1] && ccMatch[2]) {
    return { phoneCountryCode: ccMatch[1], phone: ccMatch[2].replace(/[^\d]/g, "") || trimmed };
  }
  return { phoneCountryCode: null, phone: trimmed };
}

export async function generateNextSequentialEmployeeId(tenantId: string): Promise<string> {
  const existing = await prisma.employeePayroll.findMany({
    where: { tenantId },
    select: { employeeId: true },
  });
  const used = new Set(existing.map((e) => e.employeeId.toUpperCase()));
  let maxNum = 0;
  for (const id of used) {
    const m = id.match(/^EMP-?(?:\d{4}-)?(\d+)$/i);
    if (m && m[1]) {
      const n = Number(m[1]);
      if (n > maxNum && n < 100_000) maxNum = n;
    }
  }
  let candidateNum = Math.max(1, maxNum + 1);
  while (used.has(`EMP${candidateNum}`)) {
    candidateNum += 1;
  }
  // Also ensure global uniqueness across DB
  while (await prisma.employeePayroll.findUnique({ where: { employeeId: `EMP${candidateNum}` }, select: { id: true } })) {
    candidateNum += 1;
  }
  return `EMP${candidateNum}`;
}

function normalizeEmploymentType(raw?: string | null): string {
  const s = String(raw || "").toLowerCase();
  if (s.includes("contract")) return "Contract";
  if (s.includes("intern")) return "Internship";
  if (s.includes("part")) return "Part-Time";
  return "Full-Time";
}

function computeDefaultCtcBreakdown(annualCtc: number) {
  const grossAnnual = Math.round(annualCtc * 0.94);
  const grossMonthly = Math.round(grossAnnual / 12);
  const basicAnnual = Math.round(grossAnnual * 0.5);
  const hraAnnual = Math.round(basicAnnual * 0.4);
  const specialAllowanceAnnual = Math.max(0, grossAnnual - basicAnnual - hraAnnual);
  const employerPfAnnual = Math.round(annualCtc - grossAnnual);
  const employeePfAnnual = employerPfAnnual;
  const professionalTaxAnnual = 2400;
  const estimatedTaxAnnual = annualCtc > 120_000 ? Math.round((annualCtc - 120_000) * 0.1) : 0;
  const totalDeductionsAnnual = employeePfAnnual + professionalTaxAnnual + estimatedTaxAnnual;
  const netAnnual = Math.max(0, grossAnnual - totalDeductionsAnnual);
  const netMonthly = Math.round(netAnnual / 12);

  return {
    annualCtc,
    grossAnnual,
    grossMonthly,
    basicAnnual,
    hraAnnual,
    specialAllowanceAnnual,
    employerPfAnnual,
    employeePfAnnual,
    professionalTaxAnnual,
    estimatedTaxAnnual,
    totalDeductionsAnnual,
    netAnnual,
    netMonthly,
  };
}

/**
 * Autonomous AI Agent: populates and generates the HR Employee & Payroll profile
 * up through `Annual Salary` ONLY (stopping before Nationality, NRIC, Passport, Bank Account, etc.).
 */
export async function autoPopulateEmployeePayroll(
  applicationId: string,
  opts: { joiningDate?: Date; trigger?: string; overwriteExisting?: boolean } = {},
) {
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      user: true,
      candidate: true,
      job: true,
      offer: true,
      joiningDetails: true,
      onboardingTasks: true,
    },
  });
  if (!app) return null;

  const existingPayroll = await prisma.employeePayroll.findUnique({
    where: { applicationId: app.id },
  });

  // Extract any readable text from submitted onboarding documents (IDs, offer, etc.) for DOB/Gender/Phone extraction
  const docSnippets: string[] = [];
  const docFileIds = app.onboardingTasks.map((t) => t.fileId).filter((x): x is string => Boolean(x));
  if (docFileIds.length > 0) {
    const files = await prisma.fileObject.findMany({ where: { id: { in: docFileIds } } });
    for (const f of files.slice(0, 4)) {
      const ext = await extractResumeDetailed(f.storageKey, f.mimeType).catch(() => null);
      if (ext?.text) {
        docSnippets.push(`[Doc: ${f.originalName}]\n${ext.text.slice(0, 1500)}`);
      }
    }
  }

  const structuredResume = (app.resumeSummary as any)?.structuredResume || null;
  // The name on the candidate's profile (and signed offer) is authoritative; the resume is a fallback.
  const baseFullName =
    [app.candidate?.firstName, app.candidate?.lastName].filter(Boolean).join(" ") ||
    app.user.displayName ||
    structuredResume?.fullName ||
    app.user.email.split("@")[0];

  const baseEmail = app.user.email || app.candidate?.email || structuredResume?.email || "";
  const rawPhone = app.candidate?.phone || structuredResume?.phone || null;
  const basePhone = splitPhoneNumber(rawPhone);

  const joiningDate =
    opts.joiningDate ||
    app.joiningDetails?.confirmedDate ||
    app.joiningDetails?.proposedDate ||
    app.joiningDetails?.startDate ||
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  const offerCtc = app.offer?.annualCtc ?? 0;
  let salaryNorm = normalizeSalaryFigures({
    annualSalary: offerCtc,
    salaryType: "Monthly",
  });

  let aiFields: Partial<{
    fullName: string;
    phoneCountryCode: string;
    phone: string;
    gender: string;
    dateOfBirth: string;
    department: string;
    designation: string;
    employmentType: string;
    salaryType: string;
    annualSalary: number;
    monthlySalary: number;
    perHourCharge: number;
  }> | null = null;

  if (aiEnabled && env.AI_BASE_URL) {
    const prompt = `You are an autonomous HR Employee & Payroll Auto-Fill Agent.
Extract and classify ONLY the employee fields up through Annual Salary (do NOT include Nationality, NRIC, Passport, Bank Account, Address, or Demobilization).

Candidate Profile:
- Name: ${baseFullName}
- Email: ${baseEmail}
- Phone: ${rawPhone || "N/A"}
- Location: ${app.candidate?.city || structuredResume?.location || "N/A"}

Job & Accepted Offer:
- Job Title: ${app.job.title}
- Job Department: ${app.job.department || "Engineering"}
- Job Employment Type: ${app.job.employmentType || "Full-time"}
- Offer Annual CTC: ${offerCtc}
- Offer Joining Date: ${joiningDate.toISOString().slice(0, 10)}

Resume Text Excerpt:
${(app.resumeText || "").slice(0, 3500)}

Submitted Onboarding Documents Excerpt:
${docSnippets.join("\n\n").slice(0, 3500) || "None yet"}

Return ONLY valid JSON:
{
  "fullName": "${baseFullName}",
  "phoneCountryCode": "+65 or null",
  "phone": "local digits or null",
  "gender": "Male" | "Female" | "Other" | null,
  "dateOfBirth": "YYYY-MM-DD or null",
  "department": "normalized department name",
  "designation": "${app.job.title}",
  "employmentType": "Full-Time" | "Contract" | "Internship" | "Part-Time",
  "salaryType": "Monthly" | "Salaried" | "Hourly",
  "annualSalary": ${offerCtc},
  "monthlySalary": ${Math.round(offerCtc / 12)},
  "perHourCharge": ${Math.round((offerCtc / 2080) * 100) / 100}
}`;

    aiFields = await callAiJson<any>({
      message: prompt,
      systemPrompt: "You are a precise HR Payroll Auto-Fill Agent. Output ONLY valid JSON.",
      temperature: 0,
      timeoutMs: 12_000,
    }).catch(() => null);
  }

  const finalPhone = aiFields?.phone
    ? {
        phoneCountryCode: aiFields.phoneCountryCode || basePhone.phoneCountryCode,
        phone: String(aiFields.phone).replace(/[^\d+]/g, "") || basePhone.phone,
      }
    : basePhone;

  salaryNorm = normalizeSalaryFigures({
    annualSalary: aiFields?.annualSalary ?? offerCtc,
    monthlySalary: aiFields?.monthlySalary,
    perHourCharge: aiFields?.perHourCharge,
    salaryType: aiFields?.salaryType || "Monthly",
  });

  const finalFullName = baseFullName;
  const finalDepartment = (aiFields?.department && String(aiFields.department).trim()) || app.job.department || "Engineering";
  const finalDesignation = (aiFields?.designation && String(aiFields.designation).trim()) || app.job.title;
  const finalEmploymentType = normalizeEmploymentType(aiFields?.employmentType || app.job.employmentType);
  const finalGender = aiFields?.gender && ["Male", "Female", "Other"].includes(aiFields.gender) ? aiFields.gender : null;
  const finalDob =
    aiFields?.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(String(aiFields.dateOfBirth))
      ? String(aiFields.dateOfBirth)
      : null;

  const verifiedDocs = app.onboardingTasks
    .filter((t) => t.status === "VERIFIED" || t.status === "SUBMITTED")
    .map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      fileName: t.fileName,
      verifiedAt: t.reviewedAt?.toISOString() ?? null,
    }));

  const ctcBreakdown = (app.offer?.ctcBreakdown as any) || computeDefaultCtcBreakdown(salaryNorm.annualSalary);
  const aiPrefillMeta = {
    trigger: opts.trigger || "onboarding_automation",
    generatedAt: new Date().toISOString(),
    model: aiFields ? env.AI_MODEL || "gateway-ai" : "deterministic-profile-sync",
    scope: "up_to_annual_salary_only",
    fieldsPopulated: [
      "employeeId",
      "fullName",
      "email",
      "phone",
      "gender",
      "dateOfBirth",
      "joiningDate",
      "department",
      "designation",
      "employmentType",
      "salaryType",
      "perHourCharge",
      "monthlySalary",
      "annualSalary",
    ],
  };

  if (existingPayroll) {
    return prisma.employeePayroll.update({
      where: { id: existingPayroll.id },
      data: {
        ...(opts.overwriteExisting
          ? {
              fullName: finalFullName,
              email: baseEmail,
              phoneCountryCode: finalPhone.phoneCountryCode,
              phone: finalPhone.phone,
              gender: finalGender ?? existingPayroll.gender,
              dateOfBirth: finalDob ?? existingPayroll.dateOfBirth,
              jobTitle: finalDesignation,
              department: finalDepartment,
              employmentType: finalEmploymentType,
              salaryType: salaryNorm.salaryType,
              perHourCharge: salaryNorm.perHourCharge,
              monthlySalary: salaryNorm.monthlySalary,
              annualSalary: salaryNorm.annualSalary,
              annualCtc: salaryNorm.annualSalary,
            }
          : {
              // Fill only missing fields without clobbering manual HR edits
              phoneCountryCode: existingPayroll.phoneCountryCode || finalPhone.phoneCountryCode,
              phone: existingPayroll.phone || finalPhone.phone,
              gender: existingPayroll.gender || finalGender,
              dateOfBirth: existingPayroll.dateOfBirth || finalDob,
            }),
        joiningDate,
        verifiedDocs: verifiedDocs as unknown as Prisma.InputJsonValue,
        ctcBreakdown: ctcBreakdown as unknown as Prisma.InputJsonValue,
        aiPrefillMeta: aiPrefillMeta as unknown as Prisma.InputJsonValue,
      },
    });
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const employeeId = await generateNextSequentialEmployeeId(app.tenantId);
    try {
      return await prisma.employeePayroll.create({
        data: {
          tenantId: app.tenantId,
          applicationId: app.id,
          userId: app.userId,
          employeeId,
          fullName: finalFullName,
          email: baseEmail,
          phoneCountryCode: finalPhone.phoneCountryCode,
          phone: finalPhone.phone,
          gender: finalGender,
          dateOfBirth: finalDob,
          jobTitle: finalDesignation,
          department: finalDepartment,
          location: app.job.location,
          employmentType: finalEmploymentType,
          salaryType: salaryNorm.salaryType,
          perHourCharge: salaryNorm.perHourCharge,
          monthlySalary: salaryNorm.monthlySalary,
          annualSalary: salaryNorm.annualSalary,
          joiningDate,
          annualCtc: salaryNorm.annualSalary,
          ctcBreakdown: ctcBreakdown as unknown as Prisma.InputJsonValue,
          verifiedDocs: verifiedDocs as unknown as Prisma.InputJsonValue,
          aiPrefillMeta: aiPrefillMeta as unknown as Prisma.InputJsonValue,
          status: "ACTIVE_EMPLOYEE",
        },
      });
    } catch (err) {
      if ((err as { code?: string })?.code === "P2002" && attempt < 4) continue;
      throw err;
    }
  }
  return null;
}
