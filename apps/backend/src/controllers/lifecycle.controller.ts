import mammoth from "mammoth";
import { getDocumentProxy } from "unpdf";
import { prisma, type Prisma } from "@verity/db";
import {
  ACCEPTED_DOCUMENT_MIME,
  buildExecutiveOfferPdfBytes,
  resolveOfferDate,
  titleCaseLocation,
} from "@verity/shared";
import { ah, HttpError, notFound } from "../utils/errors.js";
import { tenantOf } from "../utils/request.js";

const badRequest = (msg: string) => new HttpError(400, "bad_request", msg);
import { sendTemplate } from "../services/email.service.js";
import { autoPopulateEmployeePayroll, normalizeSalaryFigures } from "../services/employeeAutofill.service.js";
import { storeUpload } from "../services/file.service.js";
import {
  computeCtcBreakdown,
  defaultOfferTemplateText,
  generateOfferLetterWithAi,
  parseOfferTemplateWithAi,
  validateDocumentWithAi,
  type CtcBreakdown,
} from "../services/offerAi.service.js";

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

async function ensureApplicationTasks(tenantId: string, applicationId: string) {
  const existing = await prisma.onboardingTask.findMany({
    where: { applicationId },
    orderBy: { order: "asc" },
  });
  if (existing.length > 0) return existing;

  const configs = await ensureDocConfigs(tenantId);
  await prisma.onboardingTask.createMany({
    data: configs.map((c, idx) => ({
      applicationId,
      title: c.title,
      description: c.description,
      required: c.required,
      order: c.order ?? idx,
      status: "PENDING",
    })),
  });
  return prisma.onboardingTask.findMany({
    where: { applicationId },
    orderBy: { order: "asc" },
  });
}

async function transitionToPayroll(_tenantId: string, applicationId: string, confirmedDate: Date) {
  await prisma.application.update({
    where: { id: applicationId },
    data: { stage: "HIRED" },
  });
  return autoPopulateEmployeePayroll(applicationId, {
    joiningDate: confirmedDate,
    trigger: "onboarding_confirmed",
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
      parsedStructure: parsedStructure as unknown as Prisma.InputJsonValue,
      isActive: true,
    },
  });

  res.json({ ok: true, template });
});

/**
 * POST /api/t/:slug/lifecycle/offers/generate
 */
export const generateOfferForCandidate = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { applicationId, annualCtc, joiningDate, department, location, templateId } = req.body || {};
  if (!applicationId) throw badRequest("applicationId is required");
  const ctcNum = Number(annualCtc);
  if (!Number.isFinite(ctcNum) || ctcNum <= 0) throw badRequest("Valid annualCtc is required");

  const app = await prisma.application.findFirst({
    where: { id: String(applicationId), tenantId: tenant.id },
    include: { user: true, candidate: true, job: true },
  });
  if (!app) throw notFound("application");

  const template = templateId
    ? await prisma.offerTemplate.findFirst({ where: { id: String(templateId), tenantId: tenant.id } })
    : await prisma.offerTemplate.findFirst({
        where: { tenantId: tenant.id, isActive: true },
        orderBy: { createdAt: "desc" },
      });

  const parsedTpl = (template?.parsedStructure as { normalizedTemplate?: string } | null)?.normalizedTemplate;
  const templateText = parsedTpl || template?.rawText || defaultOfferTemplateText();

  const candidateName =
    app.user.displayName ||
    [app.candidate?.firstName, app.candidate?.lastName].filter(Boolean).join(" ") ||
    app.user.email;
  const dept = String(department || app.job.department || "Engineering");
  const loc = String(location || app.job.location || "Singapore (Hybrid)");
  const targetJoinDate =
    joiningDate ||
    new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

  const breakdown = computeCtcBreakdown(ctcNum);
  const generatedText = await generateOfferLetterWithAi({
    templateText,
    candidateName,
    candidateEmail: app.user.email,
    jobTitle: app.job.title,
    department: dept,
    location: loc,
    companyName: tenant.name || "Talentra AI",
    joiningDate: targetJoinDate,
    referenceNo: app.reference,
    breakdown,
  });

  const terms = [
    { label: "Position", value: app.job.title },
    { label: "Department", value: dept },
    { label: "Annual CTC", value: `${breakdown.annualCtc.toLocaleString("en-US")}` },
    { label: "Gross Annual Salary", value: `${breakdown.grossAnnual.toLocaleString("en-US")}` },
    { label: "Net Take-Home (Monthly)", value: `${breakdown.netMonthly.toLocaleString("en-US")}/mo` },
    { label: "Work Location", value: loc },
    { label: "Proposed Joining Date", value: targetJoinDate },
  ];

  const offer = await prisma.offer.upsert({
    where: { applicationId: app.id },
    create: {
      applicationId: app.id,
      status: "DRAFT",
      approvalStatus: "PENDING_APPROVAL",
      annualCtc: breakdown.annualCtc,
      ctcBreakdown: breakdown as unknown as Prisma.InputJsonValue,
      generatedText,
      terms: terms as unknown as Prisma.InputJsonValue,
      message: `AI-generated offer letter for ${candidateName} (${app.job.title}). Pending HR/Admin approval before dispatch.`,
      respondBy: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
    update: {
      status: "DRAFT",
      approvalStatus: "PENDING_APPROVAL",
      annualCtc: breakdown.annualCtc,
      ctcBreakdown: breakdown as unknown as Prisma.InputJsonValue,
      generatedText,
      terms: terms as unknown as Prisma.InputJsonValue,
      message: `AI-generated offer letter for ${candidateName} (${app.job.title}). Pending HR/Admin approval before dispatch.`,
      approvedBy: null,
      approvedAt: null,
    },
  });

  res.json({ ok: true, offer });
});

export const downloadOfferPdf = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const offerId = String(req.params.offerId || "");
  const offer = await prisma.offer.findFirst({
    where: { id: offerId, application: { tenantId: tenant.id } },
    include: {
      application: {
        include: {
          user: true,
          candidate: true,
          job: true,
        },
      },
    },
  });
  if (!offer) throw notFound("offer");

  const app = offer.application;
  const candidateName =
    app.user.displayName ||
    [app.candidate?.firstName, app.candidate?.lastName].filter(Boolean).join(" ") ||
    app.user.email;
  const loc = titleCaseLocation(app.job.location || app.candidate?.city || "Headquarters");
  const addr = titleCaseLocation(app.candidate?.city || app.job.location || "Headquarters");

  const pdfBytes = buildExecutiveOfferPdfBytes({
    companyName: tenant.name || "Talentra AI",
    companyEmail: tenant.supportEmail || undefined,
    referenceNo: app.reference,
    offerDate: resolveOfferDate(offer.updatedAt.toISOString(), 0),
    offerExpiryDate: resolveOfferDate(offer.respondBy?.toISOString(), 7),
    joiningDate: resolveOfferDate(undefined, 21),
    candidateName,
    candidateEmail: app.user.email,
    candidateAddress: addr,
    roleTitle: app.job.title,
    department: app.job.department || "Engineering",
    employmentType: app.job.employmentType || "Full-Time Permanent",
    workLocation: loc,
    annualCtc: offer.annualCtc || 0,
    bodyText: offer.generatedText || undefined,
    acceptedSignature: offer.signatureName || undefined,
    acceptedAt: offer.respondedAt?.toISOString() || undefined,
  });

  const safeName = candidateName.replace(/[^a-zA-Z0-9_-]+/g, "_") || "Candidate";
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${safeName}_Offer_Letter.pdf"`);
  res.send(Buffer.from(pdfBytes));
});

/**
 * POST /api/t/:slug/lifecycle/offers/:offerId/approve-send
 */
export const approveAndSendOffer = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { offerId } = req.params;
  const offer = await prisma.offer.findFirst({
    where: { id: offerId, application: { tenantId: tenant.id } },
    include: {
      application: {
        include: { user: true, job: true },
      },
    },
  });
  if (!offer) throw notFound("offer");

  const updated = await prisma.offer.update({
    where: { id: offer.id },
    data: {
      status: "SENT",
      approvalStatus: "SENT",
      approvedBy: req.user?.email || "Admin",
      approvedAt: new Date(),
      sentAt: new Date(),
    },
  });

  await prisma.application.update({
    where: { id: offer.applicationId },
    data: { stage: "OFFER" },
  });

  await ensureApplicationTasks(tenant.id, offer.applicationId);

  const respondByStr = offer.respondBy.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const candidateName = offer.application.user.displayName || offer.application.user.email;
  await sendTemplate({
    to: offer.application.user.email,
    template: "offer_sent",
    tenant,
    vars: {
      jobTitle: offer.application.job.title,
      respondBy: respondByStr,
    },
    heading: `Congratulations — Your Offer from ${tenant.name || "Talentra AI"}`,
    body: `Dear ${candidateName},\n\nCongratulations! We are thrilled to offer you the position of ${offer.application.job.title} at ${tenant.name || "Talentra AI"}.\n\nPlease find your official Offer Letter attached. You can also review and accept your offer in the Talentra AI Candidate Portal.`,
    path: `/${tenant.slug}/applications/${offer.applicationId}/offer`,
    buttonLabel: "Open Candidate Portal",
    attachments: offer.generatedText
      ? [
          {
            filename: `Offer_Letter_${offer.application.reference}.txt`,
            content: offer.generatedText,
            contentType: "text/plain",
          },
        ]
      : undefined,
  });

  res.json({ ok: true, offer: updated });
});

/**
 * POST /api/t/:slug/lifecycle/offers/:offerId/candidate-respond
 */
export const candidateRespondOffer = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { offerId } = req.params;
  const { action, signatureName, reason } = req.body || {};

  const offer = await prisma.offer.findFirst({
    where: { id: offerId, application: { tenantId: tenant.id } },
    include: { application: { include: { user: true, job: true } } },
  });
  if (!offer) throw notFound("offer");

  if (action === "ACCEPT") {
    const updated = await prisma.offer.update({
      where: { id: offer.id },
      data: {
        status: "ACCEPTED",
        respondedAt: new Date(),
        signatureName: String(signatureName || offer.application.user.displayName || "Candidate"),
      },
    });
    await ensureApplicationTasks(tenant.id, offer.applicationId);
    await sendTemplate({
      to: offer.application.user.email,
      template: "offer_accepted",
      tenant,
      vars: { jobTitle: offer.application.job.title },
      path: `/${tenant.slug}/applications/${offer.applicationId}/onboarding`,
      buttonLabel: "Upload Onboarding Documents",
    });
    return res.json({ ok: true, offer: updated });
  }

  const updated = await prisma.offer.update({
    where: { id: offer.id },
    data: {
      status: "DECLINED",
      respondedAt: new Date(),
      declineReason: String(reason || "Candidate declined offer"),
    },
  });
  return res.json({ ok: true, offer: updated });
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

  await prisma.onboardingTemplateItem.deleteMany({ where: { tenantId: tenant.id } });
  if (items.length > 0) {
    await prisma.onboardingTemplateItem.createMany({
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

  const saved = await prisma.onboardingTemplateItem.findMany({
    where: { tenantId: tenant.id },
    orderBy: { order: "asc" },
  });
  res.json({ ok: true, items: saved });
});

/**
 * POST /api/t/:slug/lifecycle/documents/upload
 */
export const uploadCandidateDocument = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { taskId, applicationId, fileName: bodyFileName, fileMime: bodyFileMime, sizeBytes: bodySize } = req.body || {};
  const file = req.file;

  const task = await prisma.onboardingTask.findFirst({
    where: {
      ...(taskId ? { id: String(taskId) } : {}),
      ...(applicationId ? { applicationId: String(applicationId) } : {}),
      application: { tenantId: tenant.id },
    },
  });
  if (!task) throw notFound("onboarding task");

  let storedFileId: string | null = task.fileId;
  const finalName = file?.originalname || String(bodyFileName || "document.pdf");
  const finalMime = file?.mimetype || String(bodyFileMime || "application/pdf");
  const finalSize = file?.size ?? Number(bodySize || 24_000);

  if (file) {
    const app = await prisma.application.findUnique({ where: { id: task.applicationId }, select: { userId: true } });
    const stored = await storeUpload({
      tenantId: tenant.id,
      ownerUserId: req.user?.id || app?.userId || null,
      purpose: "ONBOARDING_DOCUMENT",
      accept: ACCEPTED_DOCUMENT_MIME,
      file,
    });
    storedFileId = stored.id;
  }

  const aiCheck = await validateDocumentWithAi({
    title: task.title,
    fileName: finalName,
    mimeType: finalMime,
    sizeBytes: finalSize,
  });

  const updated = await prisma.onboardingTask.update({
    where: { id: task.id },
    data: {
      status: "SUBMITTED",
      fileId: storedFileId,
      fileName: finalName,
      fileMime: finalMime,
      aiOcrStatus: aiCheck.status,
      aiOcrSummary: aiCheck.summary,
      submittedAt: new Date(),
      reviewerNote: null,
    },
  });

  // Autonomous AI Agent: auto-populate HR Employee & Payroll profile (up through Annual Salary) on document submission
  const payrollRecord = await autoPopulateEmployeePayroll(task.applicationId, {
    trigger: "document_submission",
  }).catch(() => null);

  res.json({ ok: true, task: updated, payrollAutoFilled: Boolean(payrollRecord) });
});

/**
 * POST /api/t/:slug/lifecycle/documents/:taskId/verify
 */
export const verifyCandidateDocument = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { taskId } = req.params;
  const { verified, reviewerNote } = req.body || {};

  const task = await prisma.onboardingTask.findFirst({
    where: { id: taskId, application: { tenantId: tenant.id } },
    include: { application: { include: { job: true } } },
  });
  if (!task) throw notFound("onboarding task");

  const updated = await prisma.onboardingTask.update({
    where: { id: task.id },
    data: {
      status: verified === false ? "REJECTED" : "VERIFIED",
      reviewerNote: verified === false ? String(reviewerNote || "Please re-upload a clearer document.") : null,
      reviewedAt: new Date(),
    },
  });

  const allTasks = await prisma.onboardingTask.findMany({
    where: { applicationId: task.applicationId },
  });
  const allMandatoryVerified = allTasks
    .filter((t) => t.required)
    .every((t) => t.status === "VERIFIED");

  if (allMandatoryVerified) {
    const existingJoin = await prisma.joiningDetails.findUnique({
      where: { applicationId: task.applicationId },
    });
    if (!existingJoin) {
      const defaultStart = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      await prisma.joiningDetails.create({
        data: {
          applicationId: task.applicationId,
          startDate: defaultStart,
          proposedDate: defaultStart,
          arrivalTime: "09:30 AM",
          location: task.application.job.location || "Hybrid",
          negotiationStatus: "PROPOSED",
        },
      });
    }
    await autoPopulateEmployeePayroll(task.applicationId, {
      trigger: "documents_verified",
    }).catch(() => undefined);
  }

  res.json({ ok: true, task: updated, allMandatoryVerified });
});

/**
 * POST /api/t/:slug/lifecycle/onboarding/:appId/propose-date
 */
export const proposeJoiningDate = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { joiningDate, location, arrivalTime, notes } = req.body || {};
  if (!joiningDate) throw badRequest("joiningDate is required");

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: { user: true, job: true },
  });
  if (!app) throw notFound("application");

  const dateObj = new Date(joiningDate);
  if (Number.isNaN(dateObj.getTime())) throw badRequest("Invalid joiningDate");

  const joining = await prisma.joiningDetails.upsert({
    where: { applicationId: app.id },
    create: {
      applicationId: app.id,
      startDate: dateObj,
      proposedDate: dateObj,
      arrivalTime: arrivalTime || "09:30 AM",
      location: String(location || app.job.location || "Hybrid"),
      notes: notes ? String(notes) : null,
      negotiationStatus: "PROPOSED",
    },
    update: {
      startDate: dateObj,
      proposedDate: dateObj,
      arrivalTime: arrivalTime || "09:30 AM",
      location: String(location || app.job.location || "Hybrid"),
      notes: notes ? String(notes) : null,
      negotiationStatus: "PROPOSED",
    },
  });

  await prisma.onboardingNegotiation.create({
    data: {
      applicationId: app.id,
      actor: "HR",
      action: "PROPOSE",
      proposedDate: dateObj,
      reason: notes ? String(notes) : "Default joining date proposed by HR",
    },
  });

  const dateStr = dateObj.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  await sendTemplate({
    to: app.user.email,
    template: "onboarding_started",
    tenant,
    vars: { jobTitle: app.job.title },
    heading: `Joining Date Proposed: ${dateStr}`,
    body: `Congratulations! Your onboarding documents for ${app.job.title} are verified. HR has proposed ${dateStr} as your joining date. Please open the Candidate Portal to accept this date or request a different joining date.`,
    path: `/${tenant.slug}/applications/${app.id}/onboarding`,
    buttonLabel: "Confirm or Request Joining Date",
  });

  res.json({ ok: true, joining });
});

/**
 * POST /api/t/:slug/lifecycle/onboarding/:appId/candidate-date-action
 */
export const candidateJoiningDateAction = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { action, requestedDate, reason } = req.body || {};

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: { joiningDetails: true },
  });
  if (!app) throw notFound("application");

  if (action === "ACCEPT") {
    const confirmedDate = app.joiningDetails?.proposedDate || app.joiningDetails?.startDate || new Date(Date.now() + 14 * 86400_000);
    const joining = await prisma.joiningDetails.upsert({
      where: { applicationId: app.id },
      create: {
        applicationId: app.id,
        startDate: confirmedDate,
        proposedDate: confirmedDate,
        confirmedDate,
        location: "Hybrid",
        negotiationStatus: "ONBOARDED",
        onboardedAt: new Date(),
      },
      update: {
        startDate: confirmedDate,
        confirmedDate,
        negotiationStatus: "ONBOARDED",
        onboardedAt: new Date(),
      },
    });
    await prisma.onboardingNegotiation.create({
      data: {
        applicationId: app.id,
        actor: "CANDIDATE",
        action: "ACCEPT",
        proposedDate: confirmedDate,
        reason: "Candidate accepted the joining date",
      },
    });
    const payroll = await transitionToPayroll(tenant.id, app.id, confirmedDate);
    return res.json({ ok: true, joining, payroll });
  }

  if (!requestedDate) throw badRequest("requestedDate is required");
  const reqDateObj = new Date(requestedDate);
  if (Number.isNaN(reqDateObj.getTime())) throw badRequest("Invalid requestedDate");

  const joining = await prisma.joiningDetails.upsert({
    where: { applicationId: app.id },
    create: {
      applicationId: app.id,
      startDate: reqDateObj,
      proposedDate: reqDateObj,
      candidateRequestedDate: reqDateObj,
      candidateReason: String(reason || "Requested alternative joining date"),
      location: "Hybrid",
      negotiationStatus: "CANDIDATE_REQUESTED",
    },
    update: {
      candidateRequestedDate: reqDateObj,
      candidateReason: String(reason || "Requested alternative joining date"),
      negotiationStatus: "CANDIDATE_REQUESTED",
    },
  });

  await prisma.onboardingNegotiation.create({
    data: {
      applicationId: app.id,
      actor: "CANDIDATE",
      action: "COUNTER",
      proposedDate: reqDateObj,
      reason: String(reason || "Candidate requested joining date change"),
    },
  });

  return res.json({ ok: true, joining });
});

/**
 * POST /api/t/:slug/lifecycle/onboarding/:appId/hr-date-decision
 */
export const hrJoiningDateDecision = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const { appId } = req.params;
  const { action, counterDate, reason } = req.body || {};

  const app = await prisma.application.findFirst({
    where: { id: appId, tenantId: tenant.id },
    include: { user: true, job: true, joiningDetails: true },
  });
  if (!app) throw notFound("application");

  if (action === "ACCEPT") {
    const confirmedDate =
      app.joiningDetails?.candidateRequestedDate ||
      app.joiningDetails?.proposedDate ||
      app.joiningDetails?.startDate ||
      new Date();

    const joining = await prisma.joiningDetails.update({
      where: { applicationId: app.id },
      data: {
        startDate: confirmedDate,
        proposedDate: confirmedDate,
        confirmedDate,
        negotiationStatus: "ONBOARDED",
        onboardedAt: new Date(),
      },
    });
    await prisma.onboardingNegotiation.create({
      data: {
        applicationId: app.id,
        actor: "HR",
        action: "ACCEPT",
        proposedDate: confirmedDate,
        reason: String(reason || "HR accepted candidate requested joining date"),
      },
    });
    const payroll = await transitionToPayroll(tenant.id, app.id, confirmedDate);

    const dateStr = confirmedDate.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    await sendTemplate({
      to: app.user.email,
      template: "offer_accepted",
      tenant,
      vars: { jobTitle: app.job.title },
      heading: `Joining Date Confirmed: ${dateStr}`,
      body: `Great news! HR has approved your joining date (${dateStr}) for ${app.job.title}. Your onboarding is now complete and your Employee Payroll profile has been created.`,
      path: `/${tenant.slug}/applications/${app.id}/onboarding`,
      buttonLabel: "View Onboarding Status",
    });

    return res.json({ ok: true, joining, payroll });
  }

  if (!counterDate) throw badRequest("counterDate is required");
  const counterObj = new Date(counterDate);
  if (Number.isNaN(counterObj.getTime())) throw badRequest("Invalid counterDate");

  const joining = await prisma.joiningDetails.update({
    where: { applicationId: app.id },
    data: {
      startDate: counterObj,
      proposedDate: counterObj,
      negotiationStatus: "HR_COUNTERED",
    },
  });
  await prisma.onboardingNegotiation.create({
    data: {
      applicationId: app.id,
      actor: "HR",
      action: "COUNTER",
      proposedDate: counterObj,
      reason: String(reason || "HR proposed an alternative joining date"),
    },
  });

  const dateStr = counterObj.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  await sendTemplate({
    to: app.user.email,
    template: "onboarding_started",
    tenant,
    vars: { jobTitle: app.job.title },
    heading: `Updated Joining Date Proposed: ${dateStr}`,
    body: `HR has proposed an updated joining date of ${dateStr} for ${app.job.title}${reason ? ` (${reason})` : ""}. Please open the Candidate Portal to accept or request another date.`,
    path: `/${tenant.slug}/applications/${app.id}/onboarding`,
    buttonLabel: "Respond to Joining Date",
  });

  return res.json({ ok: true, joining });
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

  const updated = await prisma.employeePayroll.update({
    where: { id: existing.id },
    data: {
      ...(body.employeeId ? { employeeId: String(body.employeeId).trim() } : {}),
      ...(body.fullName ? { fullName: String(body.fullName).trim() } : {}),
      ...(body.email ? { email: String(body.email).trim() } : {}),
      ...(body.phoneCountryCode !== undefined ? { phoneCountryCode: body.phoneCountryCode ? String(body.phoneCountryCode).trim() : null } : {}),
      ...(body.phone !== undefined ? { phone: body.phone ? String(body.phone).trim() : null } : {}),
      ...(body.gender !== undefined ? { gender: body.gender ? String(body.gender).trim() : null } : {}),
      ...(body.dateOfBirth !== undefined ? { dateOfBirth: body.dateOfBirth ? String(body.dateOfBirth).trim() : null } : {}),
      ...(body.joiningDate ? { joiningDate: new Date(body.joiningDate) } : {}),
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
      ...(body.status ? { status: String(body.status).trim() } : {}),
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
