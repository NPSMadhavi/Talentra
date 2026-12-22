import { prisma, type Offer, type Prisma, type Tenant } from "@verity/db";
import { buildExecutiveOfferPdfBytes, resolveOfferDate, titleCaseLocation } from "@verity/shared";
import { HttpError, notFound } from "../utils/errors.js";
import { computeCtcBreakdown, generateOfferLetterWithAi } from "./offerAi.service.js";
import { finalPosition, isLegacyLiveTaskBooking, pipelineForApplication } from "./pipeline.service.js";

/** Value stored on the final round's `hrDecision` when the candidate is selected for an offer. */
export const FINAL_ROUND_SELECTED = "HIRED";
/** Final round of the default pipeline; a job's own pipeline may end later (see finalRoundOf). */
export const FINAL_ROUND_SEQUENCE = 3;
export const OFFER_RESPONSE_DAYS = 7;

export type OfferTenant = Pick<Tenant, "id" | "slug" | "name" | "timezone" | "brandColor" | "logoUrl" | "supportEmail">;

/** Offer facts that have no column of their own; kept next to the CTC breakdown. */
export interface OfferMeta {
  joiningDate: string; // YYYY-MM-DD
  location: string;
  department: string;
  employmentType: string;
  templateId: string;
  templateName: string;
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** Today's calendar date (YYYY-MM-DD) in the tenant's time zone. */
export function todayIn(timeZone?: string | null): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** Parses a calendar date from "YYYY-MM-DD" or an ISO timestamp; returns YYYY-MM-DD or null. */
export function parseYmd(raw: unknown): string | null {
  const s = String(raw ?? "").trim().slice(0, 10);
  if (!YMD.test(s)) return null;
  const d = new Date(`${s}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

/** Calendar dates are stored at 12:00 UTC so they read as the same day in every time zone. */
export const ymdToDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`);
export const dateToYmd = (d: Date) => d.toISOString().slice(0, 10);

export function formatYmd(ymd: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(ymdToDate(ymd));
}

/** Requires a calendar date that is today or later in the tenant's zone. */
export function requireFutureYmd(raw: unknown, tenant: Pick<Tenant, "timezone">, field: string): string {
  const ymd = parseYmd(raw);
  if (!ymd) throw new HttpError(400, "invalid_date", `${field} must be a date (YYYY-MM-DD)`);
  if (ymd < todayIn(tenant.timezone)) throw new HttpError(400, "date_in_past", `${field} cannot be in the past`);
  return ymd;
}

export function offerMeta(offer: Pick<Offer, "ctcBreakdown"> | null | undefined): OfferMeta | null {
  const meta = (offer?.ctcBreakdown as { _meta?: OfferMeta } | null)?._meta;
  return meta && parseYmd(meta.joiningDate) ? meta : null;
}

/** The application's last pipeline round (the final interview, where the hire decision is made). */
export async function finalRoundOf(applicationId: string) {
  const sequence = finalPosition(await pipelineForApplication(applicationId));
  const rounds = await prisma.interviewRound.findMany({ where: { applicationId, sequence }, orderBy: { createdAt: "desc" } });
  const own = rounds.filter((r) => !isLegacyLiveTaskBooking(r));
  // A final round rejected before it took place is cancelled but still carries the decision.
  return own.find((r) => r.status !== "CANCELLED") ?? own.find((r) => r.hrDecision === "REJECTED") ?? own[0] ?? null;
}

export const candidateNameOf = (app: {
  user: { displayName: string | null; email: string };
  candidate: { firstName: string; lastName: string } | null;
}) => [app.candidate?.firstName, app.candidate?.lastName].filter(Boolean).join(" ") || app.user.displayName || app.user.email;

const money = (n: number) => n.toLocaleString("en-IN");

/**
 * Builds the offer letter from the tenant's uploaded template for a candidate selected in the final
 * round. The result is a DRAFT awaiting admin approval; nothing reaches the candidate yet.
 */
export async function generateOfferDraft(input: {
  tenant: OfferTenant;
  applicationId: string;
  annualCtc: unknown;
  joiningDate?: unknown;
  location?: unknown;
  department?: unknown;
  employmentType?: unknown;
  templateId?: unknown;
}) {
  const { tenant } = input;
  const ctc = Math.round(Number(input.annualCtc));
  if (!Number.isFinite(ctc) || ctc < 1000) throw new HttpError(400, "invalid_ctc", "Enter the annual CTC as a number");

  const app = await prisma.application.findFirst({
    where: { id: input.applicationId, tenantId: tenant.id },
    include: { user: true, candidate: true, job: true, offer: true },
  });
  if (!app) throw notFound("application");

  const round = await finalRoundOf(app.id);
  if (round?.hrDecision !== FINAL_ROUND_SELECTED) {
    throw new HttpError(409, "final_round_not_selected", "Offers can only be generated for candidates selected in the final round");
  }
  if (app.stage === "REJECTED" || app.stage === "WITHDRAWN" || app.stage === "NOT_SELECTED") {
    throw new HttpError(409, "application_closed", "This application is closed");
  }
  if (app.offer && app.offer.status !== "DRAFT") {
    throw new HttpError(409, `offer_${app.offer.status.toLowerCase()}`, `The offer was already ${app.offer.status.toLowerCase()}`);
  }

  const template = input.templateId
    ? await prisma.offerTemplate.findFirst({ where: { id: String(input.templateId), tenantId: tenant.id } })
    : await prisma.offerTemplate.findFirst({ where: { tenantId: tenant.id, isActive: true }, orderBy: { createdAt: "desc" } });
  if (!template) {
    throw new HttpError(409, "no_offer_template", "Upload your offer letter template in the Offers tab first");
  }

  const joiningYmd = input.joiningDate
    ? requireFutureYmd(input.joiningDate, tenant, "Joining date")
    : dateToYmd(new Date(Date.now() + 30 * 86_400_000));
  const meta: OfferMeta = {
    joiningDate: joiningYmd,
    location: String(input.location || app.job.location).trim(),
    department: String(input.department || app.job.department || "General").trim(),
    employmentType: String(input.employmentType || app.job.employmentType || "Full-time").trim(),
    templateId: template.id,
    templateName: template.name,
  };

  const breakdown = computeCtcBreakdown(ctc);
  const candidateName = candidateNameOf(app);
  const parsedTpl = (template.parsedStructure as { normalizedTemplate?: string } | null)?.normalizedTemplate;
  const respondBy = new Date(Date.now() + OFFER_RESPONSE_DAYS * 86_400_000);
  const generatedText = await generateOfferLetterWithAi({
    templateText: parsedTpl || template.rawText,
    candidateName,
    candidateEmail: app.user.email,
    jobTitle: app.job.title,
    department: meta.department,
    location: meta.location,
    companyName: tenant.name,
    joiningDate: joiningYmd,
    referenceNo: app.reference,
    employmentType: meta.employmentType,
    candidateAddress: app.candidate?.city || meta.location,
    offerExpiryDate: dateToYmd(respondBy),
    breakdown,
  });

  const terms = [
    { label: "Position", value: app.job.title },
    { label: "Department", value: meta.department },
    { label: "Employment type", value: meta.employmentType },
    { label: "Work location", value: meta.location },
    { label: "Annual CTC", value: money(breakdown.annualCtc) },
    { label: "Gross monthly salary", value: money(breakdown.grossMonthly) },
    { label: "Estimated monthly take-home", value: money(breakdown.netMonthly) },
    { label: "Proposed joining date", value: formatYmd(joiningYmd) },
  ];
  const data = {
    status: "DRAFT" as const,
    approvalStatus: "PENDING_APPROVAL",
    annualCtc: breakdown.annualCtc,
    ctcBreakdown: { ...breakdown, _meta: meta } as unknown as Prisma.InputJsonValue,
    generatedText,
    terms: terms as unknown as Prisma.InputJsonValue,
    message: null,
    respondBy,
    approvedBy: null,
    approvedAt: null,
    sentAt: null,
    respondedAt: null,
    signatureName: null,
    signatureIp: null,
    declineReason: null,
  };
  return prisma.offer.upsert({
    where: { applicationId: app.id },
    create: { applicationId: app.id, ...data },
    update: data,
  });
}

/** The offer letter PDF, including the candidate's signature once accepted. */
export async function offerPdfFor(offerId: string, tenant: OfferTenant) {
  const offer = await prisma.offer.findFirst({
    where: { id: offerId, application: { tenantId: tenant.id } },
    include: { application: { include: { user: true, candidate: true, job: true } } },
  });
  if (!offer) throw notFound("offer");
  const app = offer.application;
  const meta = offerMeta(offer);
  const candidateName = candidateNameOf(app);
  const bytes = buildExecutiveOfferPdfBytes({
    companyName: tenant.name,
    companyEmail: tenant.supportEmail || undefined,
    referenceNo: app.reference,
    offerDate: resolveOfferDate((offer.sentAt ?? offer.updatedAt).toISOString(), 0),
    offerExpiryDate: resolveOfferDate(offer.respondBy.toISOString(), OFFER_RESPONSE_DAYS),
    joiningDate: resolveOfferDate(meta?.joiningDate, 30),
    candidateName,
    candidateEmail: app.user.email,
    candidateAddress: titleCaseLocation(app.candidate?.city || meta?.location || app.job.location),
    roleTitle: app.job.title,
    department: meta?.department || app.job.department || "General",
    employmentType: meta?.employmentType || app.job.employmentType,
    workLocation: titleCaseLocation(meta?.location || app.job.location),
    annualCtc: offer.annualCtc || 0,
    bodyText: offer.generatedText || undefined,
    acceptedSignature: offer.status === "ACCEPTED" ? offer.signatureName || undefined : undefined,
    acceptedAt: offer.status === "ACCEPTED" ? offer.respondedAt?.toISOString() : undefined,
  });
  const safeName = candidateName.replace(/[^a-zA-Z0-9_-]+/g, "_") || "Candidate";
  return { offer, bytes: Buffer.from(bytes), filename: `${safeName}_Offer_Letter_${app.reference}.pdf` };
}

/** Creates the document checklist (from the admin's configured list) for an application once. */
export async function ensureOnboardingTasks(tenantId: string, applicationId: string) {
  const existing = await prisma.onboardingTask.findMany({ where: { applicationId }, orderBy: { order: "asc" } });
  if (existing.length > 0) return existing;
  const items = await prisma.onboardingTemplateItem.findMany({ where: { tenantId }, orderBy: { order: "asc" } });
  if (items.length === 0) return existing;
  await prisma.onboardingTask.createMany({
    data: items.map((c, idx) => ({
      applicationId,
      title: c.title,
      description: c.description,
      required: c.required,
      order: c.order ?? idx,
      status: "PENDING" as const,
    })),
  });
  return prisma.onboardingTask.findMany({ where: { applicationId }, orderBy: { order: "asc" } });
}
