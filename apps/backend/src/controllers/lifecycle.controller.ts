import mammoth from "mammoth";
import { getDocumentProxy } from "unpdf";
import { prisma, type Prisma } from "@verity/db";
import { ACCEPTED_DOCUMENT_MIME } from "@verity/shared";
import type { Request } from "express";
import { emailRecruiters, internalEvent, publishMilestone } from "../services/notification.service.js";
import { autoPopulateEmployeePayroll, normalizeSalaryFigures } from "../services/employeeAutofill.service.js";
import { storeUpload } from "../services/file.service.js";
import {
  computeCtcBreakdown,
  defaultOfferTemplateText,
  parseOfferTemplateWithAi,
  validateDocumentWithAi,
} from "../services/offerAi.service.js";
import {
  candidateNameOf,
  dateToYmd,
  ensureOnboardingTasks,
  FINAL_ROUND_SELECTED,
  finalRoundOf,
  formatYmd,
  generateOfferDraft,
  getEmployerSignature,
  OFFER_RESPONSE_DAYS,
  offerMeta,
  offerPdfFor,
  requireFutureYmd,
  todayIn,
  ymdToDate,
} from "../services/offerFlow.service.js";
import { changeStage } from "../services/stage.service.js";
import { finalPosition, isLegacyLiveTaskBooking, pipelinesFor } from "../services/pipeline.service.js";
import { ah, conflict, HttpError, notFound } from "../utils/errors.js";
import { tenantOf, userOf } from "../utils/request.js";

const badRequest = (msg: string) => new HttpError(400, "bad_request", msg);

async function isActiveStaff(req: Request): Promise<boolean> {
  if (!req.user) return false;
  const staff = await prisma.admin.findUnique({
    where: { userId_tenantId: { userId: req.user.id, tenantId: tenantOf(req).id } },
  });
  return Boolean(staff?.isActive);
}

/** True when the signed-in user is the candidate on this application or active staff of the tenant. */
async function canAccessApplication(req: Request, applicationUserId: string): Promise<boolean> {
  if (!req.user) return false;
  return req.user.id === applicationUserId || isActiveStaff(req);
}

const DEFAULT_DOC_CONFIGS = [
  {
    title: "Government Photo ID (Passport / Aadhaar / NRIC)",
    description: "Clear front & back scan of valid government-issued photo identification.",
    category: "IDENTITY",
    acceptedFormats: "PDF,JPG,PNG",
    required: true,
    order: 0,
  },
  {
    title: "PAN / Tax Identification Card",
    description: "Official tax identification document for payroll & statutory compliance.",
    category: "FINANCE",
    acceptedFormats: "PDF,JPG,PNG",
    required: true,
    order: 1,
  },
  {
    title: "Educational Degree & Marksheets",
    description: "Highest degree certificate and consolidated academic transcripts.",
    category: "EDUCATION",
    acceptedFormats: "PDF",
    required: true,
    order: 2,
  },
  {
    title: "Previous Payslips & Relieving Letter",
    description: "Last 3 months payslips and relieving/experience letter from prior employer.",
    category: "EXPERIENCE",
    acceptedFormats: "PDF",
    required: false,
    order: 3,
  },
];

async function ensureDocConfigs(tenantId: string) {
  const existing = await prisma.onboardingTemplateItem.findMany({
    where: { tenantId },
    orderBy: { order: "asc" },
  });
  if (existing.length > 0) return existing;

  await prisma.onboardingTemplateItem.createMany({
    data: DEFAULT_DOC_CONFIGS.map((d) => ({ ...d, tenantId })),
  });
  return prisma.onboardingTemplateItem.findMany({
    where: { tenantId },
    orderBy: { order: "asc" },
  });
}

/**
 * GET /api/t/:slug/lifecycle/state
 */
export const getLifecycleState = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const [templates, offers, docConfigs, applications, payrollEmployees] = await Promise.all([
    prisma.offerTemplate.findMany({
      where: { tenantId: tenant.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.offer.findMany({
      where: { application: { tenantId: tenant.id } },
      include: {
        application: {
          include: {
            user: { select: { id: true, email: true, displayName: true } },
            candidate: true,
            job: { select: { id: true, title: true, department: true, location: true } },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
    ensureDocConfigs(tenant.id),
    prisma.application.findMany({
      where: { tenantId: tenant.id },
      include: {
        user: { select: { id: true, email: true, displayName: true } },
        candidate: true,
        job: { select: { id: true, title: true, department: true, location: true } },
        offer: true,
        onboardingTasks: { orderBy: { order: "asc" } },
        joiningDetails: true,
        negotiations: { orderBy: { createdAt: "asc" } },
        payroll: true,
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.employeePayroll.findMany({
      where: { tenantId: tenant.id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const pendingBackfill = applications.filter(
    (a) =>
      !a.payroll &&
      (a.joiningDetails?.negotiationStatus === "CONFIRMED" || a.joiningDetails?.negotiationStatus === "ONBOARDED") &&
      a.joiningDetails?.confirmedDate,
  );
  if (pendingBackfill.length > 0) {
    const created = await Promise.all(
      pendingBackfill.map((a) =>
        autoPopulateEmployeePayroll(a.id, {
          joiningDate: a.joiningDetails!.confirmedDate!,
          trigger: "joining_date_confirmed",
          overwriteExisting: false,
        }).catch(() => null),
      ),
    );
    const byAppId = new Map(created.filter(Boolean).map((p) => [p!.applicationId, p!]));
    const syncedApplications = applications.map((a) =>
      !a.payroll && byAppId.has(a.id) ? { ...a, payroll: byAppId.get(a.id)! } : a,
    );
    const refreshedPayroll = await prisma.employeePayroll.findMany({
      where: { tenantId: tenant.id },
      orderBy: { createdAt: "desc" },
    });
    return res.json({
      ok: true,
      offerTemplates: templates,
      offers,
      documentConfigs: docConfigs,
      applications: syncedApplications,
      payrollEmployees: refreshedPayroll,
    });
  }

  res.json({
    ok: true,
    offerTemplates: templates,
    offers,
    documentConfigs: docConfigs,
    applications,
    payrollEmployees,
  });
});

/**
 * GET /api/t/:slug/lifecycle/onboarding/:appId
 * One application's joining details, negotiation history and payroll record (owner or staff only).
 */
export const getCandidateOnboardingState = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const app = await prisma.application.findFirst({
    where: { id: String(req.params.appId ?? ""), tenantId: tenant.id },
    select: {
      id: true,
      joiningDetails: true,
      negotiations: { orderBy: { createdAt: "asc" } },
      payroll: true,
    },
  });
  if (!app) throw notFound("application");
  // Internal payroll records are staff-only; never expose salary/employee metadata to candidates.
  res.json({ ok: true, joiningDetails: app.joiningDetails, negotiations: app.negotiations, payroll: req.staff ? app.payroll : null });
});

/**
 * POST /api/t/:slug/lifecycle/offer-template
 */
export const uploadOfferTemplate = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const file = req.file;
  const name = String(req.body?.name || file?.originalname || "Master Offer Letter Template").trim();
  const fileName = String(req.body?.fileName || file?.originalname || "offer-template.txt").trim();

  let rawText = typeof req.body?.rawText === "string" ? req.body.rawText : "";
  if (!rawText && file?.buffer) {
    const lowerName = fileName.toLowerCase();
    try {
      if (lowerName.endsWith(".docx")) {
        const res = await mammoth.extractRawText({ buffer: file.buffer });
        rawText = (res.value || "").replace(/\r\n/g, "\n").trim();
      } else if (lowerName.endsWith(".pdf") || file.mimetype === "application/pdf") {
        const doc = await getDocumentProxy(new Uint8Array(file.buffer));
        const pageTexts: string[] = [];
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const content = await page.getTextContent();
          const lines = (content.items as Array<{ str?: string; hasEOL?: boolean }>)
            .map((it) => `${it.str || ""}${it.hasEOL ? "\n" : " "}`)
            .join("");
          pageTexts.push(lines.trim());
        }
        rawText = pageTexts.filter(Boolean).join("\n\n").trim();
      } else {
        rawText = file.buffer.toString("utf8").replace(/\r\n/g, "\n").trim();
      }
    } catch {
      rawText = "";
    }
    if (rawText.length < 40) {
      rawText = defaultOfferTemplateText();
    }
  }
  if (!rawText.trim()) {
    rawText = defaultOfferTemplateText();
  }

  const existingSig = await getEmployerSignature(tenant.id);
  const parsedStructure = await parseOfferTemplateWithAi(rawText, fileName);

  await prisma.offerTemplate.updateMany({
    where: { tenantId: tenant.id, isActive: true },
    data: { isActive: false },
  });

  const template = await prisma.offerTemplate.create({
    data: {
      tenantId: tenant.id,
      name,
      fileName,
      rawText,
      parsedStructure: {
        ...(parsedStructure as unknown as Record<string, unknown>),
        ...(existingSig ? { employerSignature: existingSig } : {}),
      } as Prisma.InputJsonValue,
      isActive: true,
    },
  });

  res.json({ ok: true, template });
});

/**
 * PUT /api/t/:slug/lifecycle/offer-signature
 * Saves the company's authorized e-signature (name, designation, and optional JPEG data URL)
 * to be embedded automatically into every offer letter PDF sent to candidates.
 */
export const saveOfferSignature = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const name = String(req.body?.name ?? "").trim().slice(0, 120);
  const title = String(req.body?.title ?? "").trim().slice(0, 120) || "Authorized Signatory";
  const rawImg = typeof req.body?.imageDataUrl === "string" ? req.body.imageDataUrl.trim() : "";

  if (!name && !rawImg) {
    throw badRequest("Enter a signatory name or draw/upload an e-signature.");
  }
  if (rawImg && (!/^data:image\/jpe?g;base64,[A-Za-z0-9+/=]+$/i.test(rawImg) || rawImg.length > 500_000)) {
    throw badRequest("Signature image must be a valid JPEG under 350 KB.");
  }

  const employerSignature = {
    name: name || "Authorized Signatory",
    title,
    imageDataUrl: rawImg || null,
    updatedAt: new Date().toISOString(),
  };

  const target = await prisma.offerTemplate.findFirst({
    where: { tenantId: tenant.id },
    orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
  });
  if (target) {
    const prev = (target.parsedStructure && typeof target.parsedStructure === "object"
      ? target.parsedStructure
      : {}) as Record<string, unknown>;
    await prisma.offerTemplate.update({
      where: { id: target.id },
      data: { parsedStructure: { ...prev, employerSignature } as Prisma.InputJsonValue },
    });
  } else {
    await prisma.offerTemplate.create({
      data: {
        tenantId: tenant.id,
        name: "Default Offer Template",
        fileName: "default-signature-store.txt",
        rawText: defaultOfferTemplateText(),
        parsedStructure: { employerSignature } as Prisma.InputJsonValue,
        isActive: false,
      },
    });
  }

  res.json({ ok: true, employerSignature });
});

/**
 * POST /api/t/:slug/lifecycle/offers/generate
 * Builds the offer letter from the uploaded template once the admin sets the CTC. Only for
 * candidates selected in the final round; the result is a draft until the admin approves it.
 */
export const generateOfferForCandidate = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { applicationId, annualCtc, joiningDate, department, location, employmentType, templateId } = req.body || {};
  if (!applicationId) throw badRequest("applicationId is required");
  const offer = await generateOfferDraft({
    tenant,
    applicationId: String(applicationId),
    annualCtc,
    joiningDate,
    department,
    location,
    employmentType,
    templateId,
  });
  await internalEvent(offer.applicationId, "offer_generated", { offerId: offer.id, annualCtc: offer.annualCtc }, userOf(req).id);
  res.json({ ok: true, offer });
});

/**
 * PUT /api/t/:slug/lifecycle/offers/:offerId/letter
 * Lets the admin correct the generated letter text before approving it.
 */
export const updateOfferLetterText = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const text = String(req.body?.generatedText ?? "").trim();
  if (text.length < 40) throw badRequest("The letter text is too short");
  const offer = await prisma.offer.findFirst({ where: { id: String(req.params.offerId), application: { tenantId: tenant.id } } });
  if (!offer) throw notFound("offer");
  if (offer.status !== "DRAFT") throw conflict(`offer_${offer.status.toLowerCase()}`);
  const updated = await prisma.offer.update({ where: { id: offer.id }, data: { generatedText: text.slice(0, 60_000) } });
  res.json({ ok: true, offer: updated });
});

/**
 * GET /api/t/:slug/lifecycle/offers/:offerId/pdf
 * Staff can download drafts; the candidate only sees the letter once it was sent.
 */
export const downloadOfferPdf = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { offer, bytes, filename } = await offerPdfFor(String(req.params.offerId || ""), tenant);
  const staff = await isActiveStaff(req);
  const isCandidate = req.user?.id === offer.application.userId;
  if (!staff && !(isCandidate && offer.status !== "DRAFT" && offer.status !== "WITHDRAWN")) throw notFound("offer");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `${req.query.inline ? "inline" : "attachment"}; filename="${filename}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(bytes);
});

/**
 * POST /api/t/:slug/lifecycle/offers/:offerId/approve-send
 * Admin approval: the offer goes to the candidate's portal and inbox (PDF attached) together with
 * the documents checklist the admin configured.
 */
export const approveAndSendOffer = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const offer = await prisma.offer.findFirst({
    where: { id: String(req.params.offerId), application: { tenantId: tenant.id } },
    include: { application: { include: { user: true, job: true } } },
  });
  if (!offer) throw notFound("offer");
  if (offer.status !== "DRAFT") throw conflict(`offer_${offer.status.toLowerCase()}`);
  const round = await finalRoundOf(offer.applicationId);
  if (round?.hrDecision !== FINAL_ROUND_SELECTED) throw conflict("final_round_not_selected");

  await ensureDocConfigs(tenant.id);
  const tasks = await ensureOnboardingTasks(tenant.id, offer.applicationId);

  const actor = userOf(req);
  const now = new Date();
  const respondBy = new Date(now.getTime() + OFFER_RESPONSE_DAYS * 86_400_000);
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.offer.updateMany({
      where: { id: offer.id, status: "DRAFT" },
      data: {
        status: "SENT",
        approvalStatus: "SENT",
        approvedBy: actor.email,
        approvedAt: now,
        sentAt: now,
        respondBy,
      },
    });
    if (claimed.count === 0) throw conflict("offer_already_sent");

    const curApp = await tx.application.findUniqueOrThrow({ where: { id: offer.applicationId }, select: { stage: true } });
    if (curApp.stage !== "OFFER") {
      await tx.application.update({
        where: { id: offer.applicationId },
        data: { stage: "OFFER", closedAt: null },
      });
      await tx.applicationEvent.create({
        data: {
          applicationId: offer.applicationId,
          type: "stage_changed",
          visibility: "INTERNAL",
          data: { from: curApp.stage, to: "OFFER", note: "Offer approved and sent" },
          actorUserId: actor.id,
        },
      });
    }
  });

  const pdf = await offerPdfFor(offer.id, tenant);
  await publishMilestone({
    applicationId: offer.applicationId,
    type: "offer_sent",
    actorUserId: userOf(req).id,
    data: { offerId: offer.id, respondBy: respondBy.toISOString() },
    path: `/${tenant.slug}/applications/${offer.applicationId}/offer`,
    email: {
      vars: {
        respondBy: formatYmd(dateToYmd(respondBy)),
        documents: tasks.length ? tasks.map((t) => `• ${t.title}${t.required ? "" : " (optional)"}`).join("\n") : "• None",
      },
      attachments: [{ filename: pdf.filename, content: pdf.bytes, contentType: "application/pdf" }],
    },
  });

  const updated = await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } });
  res.json({ ok: true, offer: updated, documents: tasks.length });
});

/**
 * GET /api/t/:slug/lifecycle/document-configs
 */
export const getDocumentConfigs = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const items = await ensureDocConfigs(tenant.id);
  res.json({ ok: true, items });
});

/**
 * PUT /api/t/:slug/lifecycle/document-configs
 */
export const saveDocumentConfigs = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const items = Array.isArray(req.body?.items) ? req.body.items : [];

  await prisma.$transaction(async (tx) => {
    await tx.onboardingTemplateItem.deleteMany({ where: { tenantId: tenant.id } });
    if (items.length > 0) {
      await tx.onboardingTemplateItem.createMany({
        data: items.map((it: any, idx: number) => ({
          tenantId: tenant.id,
          title: String(it.title || `Document ${idx + 1}`).trim(),
          description: it.description ? String(it.description) : null,
          category: String(it.category || "DOCUMENTS"),
          acceptedFormats: String(it.acceptedFormats || "PDF,JPG,PNG"),
          required: it.required !== false,
          order: idx,
        })),
      });
    }
  });

  const saved = await prisma.onboardingTemplateItem.findMany({
    where: { tenantId: tenant.id },
    orderBy: { order: "asc" },
  });
  res.json({ ok: true, items: saved });
});

/**
 * POST /api/t/:slug/lifecycle/documents/upload
 * Upload for one checklist item (candidate on their own application, or staff on their behalf).
 */
export const uploadCandidateDocument = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { taskId } = req.body || {};
  const file = req.file;
  if (!taskId) throw badRequest("taskId is required");
  if (!file) throw badRequest("Attach a file");

  const task = await prisma.onboardingTask.findFirst({
    where: { id: String(taskId), application: { tenantId: tenant.id } },
    include: { application: { select: { userId: true, stage: true, offer: { select: { status: true } } } } },
  });
  if (!task || !(await canAccessApplication(req, task.application.userId))) throw notFound("onboarding task");
  if (!["OFFER", "ONBOARDING"].includes(task.application.stage)) throw conflict("documents_locked");
  if (task.application.offer && ["DECLINED", "EXPIRED"].includes(task.application.offer.status)) {
    throw conflict("offer_closed");
  }
  if (task.status === "VERIFIED") throw conflict("task_already_verified");

  const stored = await storeUpload({
    tenantId: tenant.id,
    ownerUserId: task.application.userId,
    purpose: "ONBOARDING_DOCUMENT",
    accept: ACCEPTED_DOCUMENT_MIME,
    file,
  });
  const aiCheck = await validateDocumentWithAi({
    title: task.title,
    fileName: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
  }).catch(() => null);

  const updated = await prisma.onboardingTask.update({
    where: { id: task.id },
    data: {
      status: "SUBMITTED",
      fileId: stored.id,
      fileName: file.originalname,
      fileMime: file.mimetype,
      submittedAt: new Date(),
      reviewerNote: null,
      ...(aiCheck ? { aiOcrStatus: aiCheck.status, aiOcrSummary: aiCheck.summary } : {}),
    },
  });
  await internalEvent(task.applicationId, "onboarding_document_submitted", { taskId: task.id }, userOf(req).id);
  res.json({ ok: true, task: updated });
});

/**
 * POST /api/t/:slug/lifecycle/documents/:taskId/verify
 * Admin verifies or rejects one uploaded document; the candidate is told either way.
 */
export const verifyCandidateDocument = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { verified, reviewerNote } = req.body || {};

  const task = await prisma.onboardingTask.findFirst({
    where: { id: String(req.params.taskId), application: { tenantId: tenant.id } },
    include: { application: { select: { stage: true } } },
  });
  if (!task) throw notFound("onboarding task");
  if (!task.fileId) throw conflict("document_not_uploaded");
  const reject = verified === false;
  const note = reject ? String(reviewerNote || "").trim() || "Please upload a clearer, complete copy of this document." : null;

  const updated = await prisma.onboardingTask.update({
    where: { id: task.id },
    data: { status: reject ? "REJECTED" : "VERIFIED", reviewerNote: note, reviewedAt: new Date() },
  });

  const docPage = task.application.stage === "OFFER" ? "offer" : "onboarding";
  await publishMilestone({
    applicationId: task.applicationId,
    type: reject ? "onboarding_document_rejected" : "onboarding_document_verified",
    actorUserId: userOf(req).id,
    data: { taskId: task.id, title: task.title },
    path: `/${tenant.slug}/applications/${task.applicationId}/${docPage}`,
    email: { vars: { taskTitle: task.title, note: note ?? "" } },
  });

  const allTasks = await prisma.onboardingTask.findMany({ where: { applicationId: task.applicationId } });
  const allMandatoryVerified = allTasks.filter((t) => t.required).every((t) => t.status === "VERIFIED");
  res.json({ ok: true, task: updated, allMandatoryVerified });
});

// ---------------------------------------------------------------------------------------------
// Joining date: HR proposes → candidate accepts or asks for another date → HR approves or
// proposes again (and so on) until both sides agree. Agreement confirms the date; the candidate
// becomes an employee only when the admin marks them joined on/after that date.
// ---------------------------------------------------------------------------------------------

async function joiningContext(req: Request) {
  const tenant = tenantOf(req);
  const app = await prisma.application.findFirst({
    where: { id: String(req.params.appId ?? ""), tenantId: tenant.id },
    include: { user: true, candidate: true, job: true, offer: true, joiningDetails: true },
  });
  if (!app) throw notFound("application");
  if (app.offer?.status !== "ACCEPTED") throw conflict("offer_not_accepted");
  if (app.stage === "HIRED" || app.joiningDetails?.negotiationStatus === "ONBOARDED") throw conflict("already_joined");
  return { tenant, app };
}

const portalPath = (slug: string, appId: string) => `/${slug}/applications/${appId}/onboarding`;

async function recordNegotiation(applicationId: string, actor: "HR" | "CANDIDATE", action: string, ymd: string, reason?: string | null) {
  await prisma.onboardingNegotiation.create({
    data: { applicationId, actor, action, proposedDate: ymdToDate(ymd), reason: reason ? String(reason).slice(0, 500) : null },
  });
}

/** POST /api/t/:slug/lifecycle/onboarding/:appId/propose-date (staff) */
export const proposeJoiningDate = ah(async (req, res) => {
  const { tenant, app } = await joiningContext(req);
  const { joiningDate, location, arrivalTime, notes } = req.body || {};
  const ymd = requireFutureYmd(joiningDate, tenant, "Joining date");
  const meta = offerMeta(app.offer);
  const fields = {
    startDate: ymdToDate(ymd),
    proposedDate: ymdToDate(ymd),
    candidateRequestedDate: null,
    candidateReason: null,
    confirmedDate: null,
    arrivalTime: arrivalTime ? String(arrivalTime).slice(0, 40) : app.joiningDetails?.arrivalTime ?? "09:30",
    location: String(location || app.joiningDetails?.location || meta?.location || app.job.location).slice(0, 200),
    notes: notes ? String(notes).slice(0, 1000) : app.joiningDetails?.notes ?? null,
    negotiationStatus: "PROPOSED",
  };
  const joining = await prisma.joiningDetails.upsert({
    where: { applicationId: app.id },
    create: { applicationId: app.id, ...fields },
    update: fields,
  });
  await prisma.employeePayroll.updateMany({
    where: { applicationId: app.id, tenantId: tenant.id },
    data: { joiningDate: ymdToDate(ymd) },
  });
  await recordNegotiation(app.id, "HR", "PROPOSE", ymd, notes);
  await publishMilestone({
    applicationId: app.id,
    type: "joining_date_proposed",
    actorUserId: userOf(req).id,
    data: { startDate: joining.startDate.toISOString() },
    path: portalPath(tenant.slug, app.id),
    email: { vars: { startDate: formatYmd(ymd), location: joining.location, note: notes ? `\n\nNote from HR: ${notes}` : "" } },
  });
  res.json({ ok: true, joining });
});

/** POST /api/t/:slug/lifecycle/onboarding/:appId/candidate-date-action (candidate) */
export const candidateJoiningDateAction = ah(async (req, res) => {
  const { tenant, app } = await joiningContext(req);
  if (app.userId !== userOf(req).id) throw notFound("application");
  const joining = app.joiningDetails;
  if (!joining || (joining.negotiationStatus !== "PROPOSED" && joining.negotiationStatus !== "HR_COUNTERED")) {
    throw conflict("no_date_to_respond_to");
  }
  const { action, requestedDate, reason } = req.body || {};
  const name = candidateNameOf(app);

  if (action === "ACCEPT") {
    const ymd = dateToYmd(joining.proposedDate ?? joining.startDate);
    const updated = await prisma.joiningDetails.update({
      where: { applicationId: app.id },
      data: { startDate: ymdToDate(ymd), confirmedDate: ymdToDate(ymd), negotiationStatus: "CONFIRMED" },
    });
    await recordNegotiation(app.id, "CANDIDATE", "ACCEPT", ymd, "Candidate accepted the joining date");
    const employee = await autoPopulateEmployeePayroll(app.id, {
      joiningDate: ymdToDate(ymd),
      trigger: "joining_date_confirmed",
      overwriteExisting: false,
    });
    await publishMilestone({
      applicationId: app.id,
      type: "joining_date_confirmed",
      actorUserId: userOf(req).id,
      data: { startDate: updated.startDate.toISOString() },
      path: portalPath(tenant.slug, app.id),
      email: { vars: { startDate: formatYmd(ymd), location: updated.location, arrivalTime: updated.arrivalTime ?? "" } },
    });
    await emailRecruiters(app.id, "staff_joining_update", {
      candidateName: name,
      message: `${name} accepted ${formatYmd(ymd)} as their joining date. The date is now confirmed.`,
    });
    return res.json({ ok: true, joining: updated, employee });
  }

  if (action !== "COUNTER") throw badRequest("action must be ACCEPT or COUNTER");
  const ymd = requireFutureYmd(requestedDate, tenant, "Requested date");
  const why = String(reason || "").trim();
  if (why.length < 3) throw badRequest("Please give a short reason for the new date");
  const updated = await prisma.joiningDetails.update({
    where: { applicationId: app.id },
    data: { candidateRequestedDate: ymdToDate(ymd), candidateReason: why.slice(0, 500), negotiationStatus: "CANDIDATE_REQUESTED" },
  });
  await recordNegotiation(app.id, "CANDIDATE", "COUNTER", ymd, why);
  await internalEvent(app.id, "joining_date_requested", { date: ymd, reason: why }, userOf(req).id);
  await emailRecruiters(app.id, "staff_joining_update", {
    candidateName: name,
    message: `${name} asked to join on ${formatYmd(ymd)} instead. Reason: ${why}. Approve it or propose another date in the Offers & Onboarding tab.`,
  });
  return res.json({ ok: true, joining: updated });
});

function formatArrivalTime(raw: string | null | undefined): string {
  const s = String(raw || "").trim();
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return s;
  const h24 = Number(m[1]);
  const min = m[2];
  if (h24 < 0 || h24 > 23) return s;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${min} ${suffix}`;
}

/** POST /api/t/:slug/lifecycle/onboarding/:appId/hr-date-decision (staff) */
export const hrJoiningDateDecision = ah(async (req, res) => {
  const { tenant, app } = await joiningContext(req);
  const joining = app.joiningDetails;
  if (!joining || joining.negotiationStatus !== "CANDIDATE_REQUESTED" || !joining.candidateRequestedDate) {
    throw conflict("no_candidate_request");
  }
  const { action, counterDate, arrivalTime, reason } = req.body || {};
  const nextArrivalTime = arrivalTime ? String(arrivalTime).slice(0, 40) : joining.arrivalTime ?? "09:30";

  if (action === "ACCEPT") {
    const ymd = dateToYmd(joining.candidateRequestedDate);
    if (ymd < todayIn(tenant.timezone)) throw new HttpError(400, "date_in_past", "The requested date has passed; propose a new date instead");
    const updated = await prisma.joiningDetails.update({
      where: { applicationId: app.id },
      data: {
        startDate: ymdToDate(ymd),
        proposedDate: ymdToDate(ymd),
        confirmedDate: ymdToDate(ymd),
        arrivalTime: nextArrivalTime,
        negotiationStatus: "CONFIRMED",
      },
    });
    await recordNegotiation(app.id, "HR", "ACCEPT", ymd, reason || "HR approved the requested joining date");
    const employee = await autoPopulateEmployeePayroll(app.id, {
      joiningDate: ymdToDate(ymd),
      trigger: "joining_date_confirmed",
      overwriteExisting: false,
    });
    await publishMilestone({
      applicationId: app.id,
      type: "joining_date_confirmed",
      actorUserId: userOf(req).id,
      data: { startDate: updated.startDate.toISOString() },
      path: portalPath(tenant.slug, app.id),
      email: { vars: { startDate: formatYmd(ymd), location: updated.location, arrivalTime: formatArrivalTime(updated.arrivalTime) } },
    });
    return res.json({ ok: true, joining: updated, employee });
  }

  if (action !== "COUNTER") throw badRequest("action must be ACCEPT or COUNTER");
  const ymd = requireFutureYmd(counterDate, tenant, "Counter date");
  const updated = await prisma.joiningDetails.update({
    where: { applicationId: app.id },
    data: { startDate: ymdToDate(ymd), proposedDate: ymdToDate(ymd), arrivalTime: nextArrivalTime, negotiationStatus: "HR_COUNTERED" },
  });
  await recordNegotiation(app.id, "HR", "COUNTER", ymd, reason);
  await publishMilestone({
    applicationId: app.id,
    type: "joining_date_proposed",
    actorUserId: userOf(req).id,
    data: { startDate: updated.startDate.toISOString() },
    path: portalPath(tenant.slug, app.id),
    email: { vars: { startDate: formatYmd(ymd), location: updated.location, note: reason ? `\n\nNote from HR: ${reason}` : "" } },
  });
  return res.json({ ok: true, joining: updated });
});

/**
 * POST /api/t/:slug/lifecycle/onboarding/:appId/confirm-joined (staff)
 * "Accept as employee": on or after the confirmed joining date, with every required document
 * verified, the candidate becomes an employee (stage HIRED + employee/payroll record).
 */
export const confirmJoined = ah(async (req, res) => {
  const { tenant, app } = await joiningContext(req);
  const joining = app.joiningDetails;
  if (!joining || joining.negotiationStatus !== "CONFIRMED" || !joining.confirmedDate) throw conflict("joining_date_not_confirmed");
  const ymd = dateToYmd(joining.confirmedDate);
  if (todayIn(tenant.timezone) < ymd) {
    throw new HttpError(409, "before_joining_date", `You can accept ${candidateNameOf(app)} as an employee from ${formatYmd(ymd)}`);
  }
  const tasks = await prisma.onboardingTask.findMany({ where: { applicationId: app.id } });
  const pending = tasks.filter((t) => t.required && t.status !== "VERIFIED");
  if (pending.length) {
    throw new HttpError(409, "documents_not_verified", `Verify these documents first: ${pending.map((t) => t.title).join(", ")}`);
  }

  const claimed = await prisma.joiningDetails.updateMany({
    where: { applicationId: app.id, negotiationStatus: "CONFIRMED" },
    data: { negotiationStatus: "ONBOARDED", onboardedAt: new Date() },
  });
  if (claimed.count === 0) throw conflict("already_joined");
  await recordNegotiation(app.id, "HR", "JOINED", ymd, `Accepted as employee by ${userOf(req).email}`);

  const employee = await autoPopulateEmployeePayroll(app.id, { joiningDate: ymdToDate(ymd), trigger: "joined", overwriteExisting: false });
  if (employee) {
    await prisma.employeePayroll.update({ where: { id: employee.id }, data: { status: "ACTIVE_EMPLOYEE", joiningDate: ymdToDate(ymd) } });
  }
  await changeStage(app.id, "HIRED", userOf(req).id, "Joined — accepted as employee");
  res.json({ ok: true, employee });
});

// ---------------------------------------------------------------------------------------------
// Admin pipeline: everyone who reached the final round, from decision to employee.
// ---------------------------------------------------------------------------------------------

type PipelinePhase =
  | "AWAITING_BOOKING"
  | "INTERVIEW_SCHEDULED"
  | "AWAITING_DECISION"
  | "NOT_SELECTED"
  | "NEEDS_OFFER"
  | "OFFER_DRAFT"
  | "OFFER_SENT"
  | "OFFER_DECLINED"
  | "OFFER_EXPIRED"
  | "ONBOARDING"
  | "EMPLOYEE";

/** GET /api/t/:slug/lifecycle/pipeline */
export const getOfferPipeline = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const now = new Date();
  const [apps, template, docConfigs] = await Promise.all([
    prisma.application.findMany({
      where: { tenantId: tenant.id, interviewRounds: { some: { sequence: { gte: 2 } } } },
      include: {
        user: { select: { email: true, displayName: true } },
        candidate: { select: { firstName: true, lastName: true, phone: true, city: true } },
        job: { select: { id: true, title: true, department: true, location: true, employmentType: true } },
        offer: true,
        onboardingTasks: { orderBy: { order: "asc" } },
        joiningDetails: true,
        negotiations: { orderBy: { createdAt: "asc" } },
        payroll: { select: { id: true, employeeId: true, status: true, joiningDate: true } },
        interviewRounds: { where: { sequence: { gte: 2 } }, orderBy: { createdAt: "desc" } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.offerTemplate.findFirst({ where: { tenantId: tenant.id, isActive: true }, orderBy: { createdAt: "desc" } }),
    ensureDocConfigs(tenant.id),
  ]);
  const today = todayIn(tenant.timezone);
  const pipelines = await pipelinesFor(apps);
  // Only candidates who reached the last round of their pipeline (the final interview).
  const finalRoundOfApp = (app: (typeof apps)[number]) => {
    const seq = finalPosition(pipelines.get(app.id)!);
    const own = app.interviewRounds.filter((r) => r.sequence === seq && !isLegacyLiveTaskBooking(r));
    return own.find((r) => r.status !== "CANCELLED") ?? own.find((r) => r.hrDecision === "REJECTED") ?? own[0] ?? null;
  };

  const items = apps.flatMap((app) => {
    const round = finalRoundOfApp(app);
    if (!round) return [];
    const offer = app.offer;
    const attended = Boolean(round.attendanceJoinedAt);
    const hasDecisionOrOffer = Boolean(offer || round.hrDecision === FINAL_ROUND_SELECTED || round.hrDecision === "REJECTED" || app.stage === "HIRED");
    // Show completed final interviews even if attendance telemetry was missed or manually completed by HR.
    if (!hasDecisionOrOffer && round.status !== "COMPLETED") {
      return [];
    }
    const offerStatus = offer?.status === "SENT" && offer.respondBy < now ? "EXPIRED" : offer?.status;
    const held = round.status === "COMPLETED" || Boolean(round.scheduledStart && round.scheduledStart <= now);
    const joining = app.joiningDetails;
    let phase: PipelinePhase;
    if (app.stage === "HIRED" || joining?.negotiationStatus === "ONBOARDED" || joining?.negotiationStatus === "CONFIRMED" || Boolean(app.payroll)) phase = "EMPLOYEE";
    else if (round.hrDecision === "REJECTED") phase = "NOT_SELECTED";
    else if (round.hrDecision === FINAL_ROUND_SELECTED) {
      if (!offer) phase = "NEEDS_OFFER";
      else if (offerStatus === "DRAFT") phase = "OFFER_DRAFT";
      else if (offerStatus === "SENT") phase = "OFFER_SENT";
      else if (offerStatus === "DECLINED") phase = "OFFER_DECLINED";
      else if (offerStatus === "EXPIRED") phase = "OFFER_EXPIRED";
      else phase = "ONBOARDING";
    } else if (round.status === "AWAITING_BOOKING") phase = "AWAITING_BOOKING";
    else if (!held) phase = "INTERVIEW_SCHEDULED";
    else phase = "AWAITING_DECISION";

    const requiredPending = app.onboardingTasks.filter((t) => t.required && t.status !== "VERIFIED").map((t) => t.title);
    const confirmedYmd = joining?.confirmedDate ? dateToYmd(joining.confirmedDate) : null;
    const meta = offerMeta(offer);
    return {
      id: app.id,
      reference: app.reference,
      stage: app.stage,
      phase,
      candidate: { name: candidateNameOf(app), email: app.user.email, phone: app.candidate?.phone ?? null, city: app.candidate?.city ?? null },
      job: app.job,
      finalRound: {
        id: round.id,
        title: round.title,
        status: round.status,
        roomName: round.roomName,
        scheduledStart: round.scheduledStart,
        scheduledEnd: round.scheduledEnd,
        held,
        attendedAt: round.attendanceJoinedAt,
        decision: round.hrDecision,
        score: round.hrScore,
        feedback: round.hrFeedback,
        decidedBy: round.hrDecidedBy,
        decidedAt: round.hrDecidedAt,
      },
      offer: offer
        ? {
          id: offer.id,
          status: offerStatus,
          annualCtc: offer.annualCtc,
          ctc: offer.ctcBreakdown,
          joiningDate: meta?.joiningDate ?? null,
          location: meta?.location ?? null,
          department: meta?.department ?? null,
          templateName: meta?.templateName ?? null,
          generatedText: offer.generatedText,
          terms: offer.terms,
          approvedBy: offer.approvedBy,
          sentAt: offer.sentAt,
          respondBy: offer.respondBy,
          respondedAt: offer.respondedAt,
          signatureName: offer.signatureName,
          declineReason: offer.declineReason,
        }
        : null,
      documents: app.onboardingTasks.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        required: t.required,
        status: t.status,
        fileId: t.fileId,
        fileName: t.fileName,
        submittedAt: t.submittedAt,
        reviewedAt: t.reviewedAt,
        reviewerNote: t.reviewerNote,
        aiStatus: t.aiOcrStatus,
        aiSummary: t.aiOcrSummary,
      })),
      joining: joining
        ? {
          status: joining.negotiationStatus,
          proposedDate: joining.proposedDate ? dateToYmd(joining.proposedDate) : null,
          candidateRequestedDate: joining.candidateRequestedDate ? dateToYmd(joining.candidateRequestedDate) : null,
          candidateReason: joining.candidateReason,
          confirmedDate: confirmedYmd,
          location: joining.location,
          arrivalTime: joining.arrivalTime,
          notes: joining.notes,
          onboardedAt: joining.onboardedAt,
        }
        : null,
      negotiations: app.negotiations.map((n) => ({
        id: n.id,
        actor: n.actor,
        action: n.action,
        date: dateToYmd(n.proposedDate),
        reason: n.reason,
        at: n.createdAt,
      })),
      employee: app.payroll,
      requiredDocumentsPending: requiredPending,
      canAcceptAsEmployee:
        phase === "ONBOARDING" && joining?.negotiationStatus === "CONFIRMED" && !!confirmedYmd && confirmedYmd <= today && requiredPending.length === 0,
    };
  });

  const employerSignature = await getEmployerSignature(tenant.id);
  res.json({
    ok: true,
    today,
    template: template ? { id: template.id, name: template.name, fileName: template.fileName, createdAt: template.createdAt } : null,
    employerSignature,
    documentConfigs: docConfigs,
    items,
  });
});


/**
 * PUT /api/t/:slug/lifecycle/payroll/:payrollId/employee
 * Updates any HR Employee & Payroll field up through Annual Salary.
 */
export const updatePayrollEmployee = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { payrollId } = req.params;
  const body = req.body || {};

  const existing = await prisma.employeePayroll.findFirst({
    where: { id: payrollId, tenantId: tenant.id },
  });
  if (!existing) throw notFound("payroll employee");

  const hasSalaryChange =
    body.annualSalary !== undefined ||
    body.monthlySalary !== undefined ||
    body.perHourCharge !== undefined ||
    body.salaryType !== undefined;

  const salaryNorm = hasSalaryChange
    ? normalizeSalaryFigures({
      annualSalary: body.annualSalary !== undefined ? Number(body.annualSalary) : existing.annualSalary,
      monthlySalary: body.monthlySalary !== undefined ? Number(body.monthlySalary) : undefined,
      perHourCharge: body.perHourCharge !== undefined ? Number(body.perHourCharge) : undefined,
      salaryType: body.salaryType || existing.salaryType,
    })
    : null;

  const nextBreakdown = salaryNorm
    ? computeCtcBreakdown(salaryNorm.annualSalary)
    : existing.ctcBreakdown;

  const ALLOWED_PAYROLL_STATUS = new Set(["ACTIVE_EMPLOYEE", "ON_LEAVE", "NOTICE_PERIOD", "EXITED", "INACTIVE", "PENDING_ONBOARDING"]);
  let parsedJoiningDate: Date | undefined;
  if (body.joiningDate) {
    parsedJoiningDate = new Date(body.joiningDate);
    if (Number.isNaN(parsedJoiningDate.getTime())) throw badRequest("Invalid joining date");
  }
  let nextEmployeeId: string | undefined;
  if (body.employeeId) {
    nextEmployeeId = String(body.employeeId).trim();
    if (nextEmployeeId !== existing.employeeId) {
      const dup = await prisma.employeePayroll.findFirst({
        where: { employeeId: nextEmployeeId, id: { not: existing.id } },
        select: { id: true },
      });
      if (dup) throw conflict("employee_id_taken");
    }
  }
  let nextStatus: string | undefined;
  if (body.status) {
    const s = String(body.status).trim().toUpperCase();
    if (!ALLOWED_PAYROLL_STATUS.has(s)) throw badRequest("Invalid employee status");
    nextStatus = s;
  }

  const updated = await prisma.employeePayroll.update({
    where: { id: existing.id },
    data: {
      ...(nextEmployeeId ? { employeeId: nextEmployeeId } : {}),
      ...(body.fullName ? { fullName: String(body.fullName).trim() } : {}),
      ...(body.email ? { email: String(body.email).trim() } : {}),
      ...(body.phoneCountryCode !== undefined ? { phoneCountryCode: body.phoneCountryCode ? String(body.phoneCountryCode).trim() : null } : {}),
      ...(body.phone !== undefined ? { phone: body.phone ? String(body.phone).trim() : null } : {}),
      ...(body.gender !== undefined ? { gender: body.gender ? String(body.gender).trim() : null } : {}),
      ...(body.dateOfBirth !== undefined ? { dateOfBirth: body.dateOfBirth ? String(body.dateOfBirth).trim() : null } : {}),
      ...(parsedJoiningDate ? { joiningDate: parsedJoiningDate } : {}),
      ...(body.department ? { department: String(body.department).trim() } : {}),
      ...(body.jobTitle || body.designation ? { jobTitle: String(body.jobTitle || body.designation).trim() } : {}),
      ...(body.employmentType ? { employmentType: String(body.employmentType).trim() } : {}),
      ...(salaryNorm
        ? {
          salaryType: salaryNorm.salaryType,
          perHourCharge: salaryNorm.perHourCharge,
          monthlySalary: salaryNorm.monthlySalary,
          annualSalary: salaryNorm.annualSalary,
          annualCtc: salaryNorm.annualSalary,
          ctcBreakdown: nextBreakdown as unknown as Prisma.InputJsonValue,
        }
        : {}),
      ...(nextStatus ? { status: nextStatus } : {}),
    },
  });
  res.json({ ok: true, employee: updated });
});

/**
 * POST /api/t/:slug/lifecycle/payroll/:appId/ai-autofill
 * Manually triggers or refreshes AI auto-fill (up through Annual Salary) for a candidate.
 */
export const triggerAiPayrollAutofill = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const app = await prisma.application.findFirst({ where: { id: appId, tenantId: tenant.id } });
  if (!app) throw notFound("application");

  const employee = await autoPopulateEmployeePayroll(app.id, {
    trigger: "manual_ai_refresh",
    overwriteExisting: Boolean(req.body?.overwriteExisting ?? true),
  });
  res.json({ ok: true, employee });
});
