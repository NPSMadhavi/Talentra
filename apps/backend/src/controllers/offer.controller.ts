import { prisma, type Offer } from "@verity/db";
import { acceptOfferSchema, declineOfferSchema, type OfferDto } from "@verity/shared";
import { offerDto, onboardingDto, recruiterDto } from "../serializers/candidate.serializer.js";
import { ownedApplication } from "../services/access.service.js";
import { emailRecruiters, internalEvent, publishMilestone } from "../services/notification.service.js";
import { candidateNameOf, offerMeta, offerPdfFor } from "../services/offerFlow.service.js";
import { ah, conflict, HttpError, notFound, parse } from "../utils/errors.js";
import { tenantOf, userOf } from "../utils/request.js";

async function visibleOffer(applicationId: string) {
  const offer = await prisma.offer.findUnique({ where: { applicationId } });
  if (!offer || offer.status === "DRAFT" || offer.status === "WITHDRAWN") throw notFound("offer");
  if (offer.status === "SENT" && offer.respondBy < new Date()) {
    return prisma.offer.update({ where: { id: offer.id }, data: { status: "EXPIRED" } });
  }
  return offer;
}

async function documentsOf(applicationId: string) {
  const tasks = await prisma.onboardingTask.findMany({ where: { applicationId } });
  const files = await prisma.fileObject.findMany({ where: { id: { in: tasks.map((t) => t.fileId).filter((x): x is string => !!x) } } });
  const docs = onboardingDto(tasks.map((t) => ({ ...t, file: files.find((f) => f.id === t.fileId) ?? null })), null).tasks;
  const missing = docs.filter((d) => d.required && (d.status === "PENDING" || d.status === "REJECTED")).map((d) => d.title);
  return { docs, missing };
}

const COMPENSATION_ROWS: [string, string, string][] = [
  ["Basic salary", "basicMonthly", "basicAnnual"],
  ["House rent allowance", "hraMonthly", "hraAnnual"],
  ["Special allowance", "specialAllowanceMonthly", "specialAllowanceAnnual"],
  ["Gross salary", "grossMonthly", "grossAnnual"],
  ["Employer PF contribution", "employerPfMonthly", "employerPfAnnual"],
  ["Estimated deductions (PF, tax)", "totalDeductionsMonthly", "totalDeductionsAnnual"],
  ["Estimated take-home", "netMonthly", "netAnnual"],
];

function compensationOf(offer: Offer): OfferDto["compensation"] {
  const b = offer.ctcBreakdown as Record<string, unknown> | null;
  if (!b) return [];
  return COMPENSATION_ROWS.filter(([, m, a]) => typeof b[m] === "number" && typeof b[a] === "number").map(([label, m, a]) => ({
    label,
    monthly: b[m] as number,
    annual: b[a] as number,
  }));
}

export const getOffer = ah(async (req, res) => {
  const app = await ownedApplication(req, req.params.id!);
  const offer = await visibleOffer(app.id);
  const [letter, recruiter, { docs, missing }] = await Promise.all([
    offer.letterFileId ? prisma.fileObject.findUnique({ where: { id: offer.letterFileId } }) : null,
    app.recruiterUserId ? prisma.user.findUnique({ where: { id: app.recruiterUserId }, include: { admins: true } }) : null,
    documentsOf(app.id),
  ]);
  const meta = offerMeta(offer);
  const dto: OfferDto = {
    ...offerDto(offer, letter, recruiterDto(recruiter, app.tenantId)),
    annualCtc: offer.annualCtc,
    compensation: compensationOf(offer),
    joiningDate: meta?.joiningDate ?? null,
    location: meta?.location ?? null,
    letterText: offer.generatedText,
    pdfUrl: `/api/t/${tenantOf(req).slug}/lifecycle/offers/${offer.id}/pdf`,
    declineReason: offer.declineReason,
    documents: docs,
    missingDocuments: missing,
  };
  res.json(dto);
});

/** Candidate signs and submits: requires a typed signature, consent and every required document uploaded. */
export const acceptOffer = ah(async (req, res) => {
  const app = await ownedApplication(req, req.params.id!);
  const offer = await visibleOffer(app.id);
  if (offer.status !== "SENT") throw conflict(`offer_${offer.status.toLowerCase()}`);
  const { signatureName } = parse(acceptOfferSchema, req.body);
  const { missing } = await documentsOf(app.id);
  if (missing.length) {
    throw new HttpError(409, "documents_required", `Upload these documents before signing: ${missing.join(", ")}`);
  }
  const actorId = userOf(req).id;
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.offer.updateMany({
      where: { id: offer.id, status: "SENT" },
      data: { status: "ACCEPTED", respondedAt: new Date(), signatureName, signatureIp: req.ip ?? null },
    });
    if (claimed.count === 0) throw conflict("offer_already_answered");

    const curApp = await tx.application.findUniqueOrThrow({ where: { id: app.id }, select: { stage: true } });
    if (curApp.stage !== "ONBOARDING") {
      await tx.application.update({
        where: { id: app.id },
        data: { stage: "ONBOARDING", closedAt: null },
      });
      await tx.applicationEvent.create({
        data: {
          applicationId: app.id,
          type: "stage_changed",
          visibility: "INTERNAL",
          data: { from: curApp.stage, to: "ONBOARDING", note: "Offer signed by candidate" },
          actorUserId: actorId,
        },
      });
    }
  });

  const tenant = tenantOf(req);
  const signed = await offerPdfFor(offer.id, tenant);
  await publishMilestone({
    applicationId: app.id,
    type: "offer_accepted",
    actorUserId: actorId,
    path: `/${tenant.slug}/applications/${app.id}/onboarding`,
    email: { vars: {}, attachments: [{ filename: signed.filename, content: signed.bytes, contentType: "application/pdf" }] },
  });
  await publishMilestone({ applicationId: app.id, type: "onboarding_started", email: false });
  const full = await prisma.application.findUniqueOrThrow({ where: { id: app.id }, include: { user: true, candidate: true } });
  await emailRecruiters(app.id, "staff_offer_accepted", { candidateName: candidateNameOf(full) });
  res.json({ ok: true });
});

export const declineOffer = ah(async (req, res) => {
  const app = await ownedApplication(req, req.params.id!);
  const offer = await visibleOffer(app.id);
  if (offer.status !== "SENT") throw conflict(`offer_${offer.status.toLowerCase()}`);
  const { reason } = parse(declineOfferSchema, req.body);
  const claimed = await prisma.offer.updateMany({
    where: { id: offer.id, status: "SENT" },
    data: { status: "DECLINED", respondedAt: new Date(), declineReason: reason ?? null },
  });
  if (claimed.count === 0) throw conflict("offer_already_answered");
  await internalEvent(app.id, "offer_declined_by_candidate", { reason: reason ?? null }, userOf(req).id);
  await publishMilestone({ applicationId: app.id, type: "offer_declined" });
  const full = await prisma.application.findUniqueOrThrow({ where: { id: app.id }, include: { user: true, candidate: true } });
  await emailRecruiters(app.id, "staff_offer_declined", { candidateName: candidateNameOf(full), reason: reason ?? "—" });
  res.json({ ok: true });
});
