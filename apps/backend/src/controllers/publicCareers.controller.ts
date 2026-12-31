import crypto from "node:crypto";
import { prisma } from "@verity/db";
import { ACCEPTED_DOCUMENT_MIME } from "@verity/shared";
import { ah, HttpError, notFound } from "../utils/errors.js";
import { storeUpload } from "../services/file.service.js";
import { sendTemplate } from "../services/email.service.js";

const badRequest = (msg: string) => new HttpError(400, "bad_request", msg);

/**
 * GET /api/public/v1/careers/jobs
 */
export const listPublicJobs = ah(async (req, res) => {
  const tenantId = req.apiTenantId;
  if (!tenantId) throw new HttpError(401, "unauthorized", "Missing tenant scope");
  if (req.apiScopes && !req.apiScopes.includes("careers:read")) {
    throw new HttpError(403, "insufficient_scope", "This API key does not have careers:read permission.");
  }

  const department = typeof req.query.department === "string" ? req.query.department.trim() : "";
  const location = typeof req.query.location === "string" ? req.query.location.trim() : "";
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";

  const jobs = await prisma.job.findMany({
    where: {
      tenantId,
      status: "OPEN",
      isExternallyPublished: true,
      ...(department ? { department: { contains: department, mode: "insensitive" } } : {}),
      ...(location ? { location: { contains: location, mode: "insensitive" } } : {}),
    },
    include: {
      requirements: { select: { id: true, label: true, kind: true } },
    },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
  });

  const filtered = search
    ? jobs.filter(
        (j) =>
          j.title.toLowerCase().includes(search) ||
          (j.department || "").toLowerCase().includes(search) ||
          j.location.toLowerCase().includes(search) ||
          j.summary.toLowerCase().includes(search),
      )
    : jobs;

  res.json({
    ok: true,
    count: filtered.length,
    jobs: filtered.map((j) => ({
      jobId: j.id,
      externalRef: j.externalRef,
      title: j.title,
      department: j.department || "Engineering",
      location: j.location,
      employmentType: j.employmentType,
      workplaceType: j.workplaceType || "HYBRID",
      experience: j.experienceText || "",
      description: j.summary,
      requirements: j.requirements,
      postedAt: (j.publishedAt || j.createdAt).toISOString(),
    })),
  });
});

/**
 * GET /api/public/v1/careers/jobs/:jobId
 */
export const getPublicJob = ah(async (req, res) => {
  const tenantId = req.apiTenantId;
  if (!tenantId) throw new HttpError(401, "unauthorized", "Missing tenant scope");
  if (req.apiScopes && !req.apiScopes.includes("careers:read")) {
    throw new HttpError(403, "insufficient_scope", "This API key does not have careers:read permission.");
  }

  const jobId = String(req.params.jobId || "").trim();
  const job = await prisma.job.findFirst({
    where: {
      tenantId,
      status: "OPEN",
      isExternallyPublished: true,
      OR: [{ id: jobId }, { externalRef: jobId }],
    },
    include: {
      requirements: { select: { id: true, label: true, kind: true } },
      questions: { select: { id: true, prompt: true, required: true, options: true }, orderBy: { order: "asc" } },
    },
  });
  if (!job) throw notFound("job");

  res.json({
    ok: true,
    job: {
      jobId: job.id,
      externalRef: job.externalRef,
      title: job.title,
      department: job.department || "Engineering",
      location: job.location,
      employmentType: job.employmentType,
      workplaceType: job.workplaceType || "HYBRID",
      experience: job.experienceText || "",
      description: job.summary,
      requirements: job.requirements,
      questions: job.questions,
      postedAt: (job.publishedAt || job.createdAt).toISOString(),
    },
  });
});

/**
 * POST /api/public/v1/careers/jobs/:jobId/apply
 */
export const applyPublicJob = ah(async (req, res) => {
  const tenantId = req.apiTenantId;
  if (!tenantId) throw new HttpError(401, "unauthorized", "Missing tenant scope");
  if (req.apiScopes && !req.apiScopes.includes("careers:apply")) {
    throw new HttpError(403, "insufficient_scope", "This API key does not have careers:apply permission.");
  }

  const jobId = String(req.params.jobId || "").trim();
  const job = await prisma.job.findFirst({
    where: {
      tenantId,
      status: "OPEN",
      isExternallyPublished: true,
      OR: [{ id: jobId }, { externalRef: jobId }],
    },
    include: { tenant: true },
  });
  if (!job) throw notFound("job");

  const name = String(req.body?.name || req.body?.fullName || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const phone = String(req.body?.phone || "").trim() || null;
  const city = String(req.body?.city || req.body?.location || "").trim() || null;
  const resumeText = String(req.body?.resumeText || req.body?.resumeUrl || "").trim() || null;
  const coverLetterText = String(req.body?.coverLetterText || "").trim() || null;

  if (!name) throw badRequest("name is required");
  if (!email || !email.includes("@")) throw badRequest("Valid email is required");

  const [firstName, ...restName] = name.split(/\s+/);
  const lastName = restName.join(" ") || "";

  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        displayName: name,
        emailVerifiedAt: new Date(),
      },
    });
  }

  const candidate = await prisma.candidate.upsert({
    where: { userId_tenantId: { userId: user.id, tenantId } },
    create: {
      userId: user.id,
      tenantId,
      email,
      firstName: firstName || name,
      lastName,
      phone,
      city,
    },
    update: {
      ...(phone ? { phone } : {}),
      ...(city ? { city } : {}),
    },
  });

  let resumeFileId: string | null = null;
  if (req.file) {
    const stored = await storeUpload({
      tenantId,
      ownerUserId: user.id,
      purpose: "RESUME",
      accept: ACCEPTED_DOCUMENT_MIME,
      file: req.file,
    });
    resumeFileId = stored.id;
  }

  const existingApp = await prisma.application.findUnique({
    where: { jobId_userId: { jobId: job.id, userId: user.id } },
  });
  if (existingApp) {
    return res.status(200).json({
      ok: true,
      duplicate: true,
      applicationId: existingApp.id,
      reference: existingApp.reference,
      stage: existingApp.stage,
    });
  }

  const reference = `BRU-${new Date().getFullYear().toString().slice(-2)}${String(new Date().getMonth() + 1).padStart(2, "0")}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const application = await prisma.application.create({
    data: {
      reference,
      tenantId,
      jobId: job.id,
      userId: user.id,
      candidateId: candidate.id,
      stage: "SUBMITTED",
      source: "CLIENT_CAREER_API",
      jobVersion: job.version,
      resumeFileId,
      resumeText,
      coverLetterText,
      consentAccuracy: true,
      consentPrivacy: true,
      submittedAt: new Date(),
    },
  });

  await prisma.applicationEvent.create({
    data: {
      applicationId: application.id,
      visibility: "INTERNAL",
      type: "applied_external_career_api",
      actorUserId: user.id,
      data: { source: "CLIENT_CAREER_API", email },
    },
  });

  void sendTemplate({
    to: email,
    template: "application_submitted",
    tenant: job.tenant,
    vars: { jobTitle: job.title, reference },
    path: `/${job.tenant.slug}/applications/${application.id}`,
  });

  res.status(201).json({
    ok: true,
    applicationId: application.id,
    reference: application.reference,
    stage: application.stage,
    source: application.source,
  });
});

/**
 * GET /embed/careers.js
 * Drop-in widget script for any external HTML / React / WordPress site.
 */
export const serveEmbedScript = ah(async (_req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.send(`(function () {
  var script = document.currentScript;
  if (!script) return;
  var apiKey = script.getAttribute("data-api-key") || "";
  var targetId = script.getAttribute("data-target") || "brutallyhired-jobs";
  var origin = script.getAttribute("data-api-origin") || (new URL(script.src)).origin;
  var container = document.getElementById(targetId);
  if (!container || !apiKey) return;

  container.innerHTML = '<div style="font-family:Inter,system-ui,sans-serif;padding:16px;color:#0B1F4D">Loading open positions...</div>';

  fetch(origin + "/api/public/v1/careers/jobs", {
    headers: { "X-API-Key": apiKey }
  })
    .then(function (r) { return r.json(); })
    .then(function (data) {
      var jobs = (data && data.jobs) || [];
      if (!jobs.length) {
        container.innerHTML = '<div style="font-family:Inter,system-ui,sans-serif;padding:24px;border:1px solid #E2EAF3;border-radius:14px;color:#5B6B88">No open positions right now.</div>';
        return;
      }
      var html = '<div style="font-family:Inter,system-ui,sans-serif;display:grid;gap:14px">';
      jobs.forEach(function (j) {
        html += '<div style="border:1px solid #E2EAF3;border-radius:14px;padding:18px;background:#fff;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap">'
          + '<div><div style="font-size:16px;font-weight:700;color:#0B1F4D">' + escapeHtml(j.title) + '</div>'
          + '<div style="font-size:12px;color:#5B6B88;margin-top:4px">' + escapeHtml(j.department) + ' &bull; ' + escapeHtml(j.location) + ' &bull; ' + escapeHtml(j.employmentType) + '</div></div>'
          + '<button data-apply-job="' + escapeHtml(j.jobId) + '" data-apply-title="' + escapeHtml(j.title) + '" style="background:#0B1F4D;color:#fff;border:none;border-radius:9999px;padding:10px 20px;font-size:13px;font-weight:600;cursor:pointer">Apply Now</button>'
          + '</div>';
      });
      html += '</div>';
      container.innerHTML = html;

      container.querySelectorAll("[data-apply-job]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          openApplyModal(btn.getAttribute("data-apply-job"), btn.getAttribute("data-apply-title"));
        });
      });
    })
    .catch(function () {
      container.innerHTML = '<div style="font-family:Inter,system-ui,sans-serif;padding:16px;color:#9B2C2C">Unable to load jobs. Check your API key or allowed domain.</div>';
    });

  function openApplyModal(jobId, title) {
    var overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(11,31,77,0.55);display:flex;align-items:center;justify-content:center;z-index:99999;padding:16px;font-family:Inter,system-ui,sans-serif";
    overlay.innerHTML = '<div style="background:#fff;border-radius:16px;max-width:440px;width:100%;padding:24px;box-shadow:0 24px 60px rgba(0,0,0,0.2)">'
      + '<div style="font-size:18px;font-weight:800;color:#0B1F4D">Apply for ' + escapeHtml(title) + '</div>'
      + '<form id="bh-embed-form" style="display:grid;gap:10px;margin-top:14px">'
      + '<input name="name" required placeholder="Full Name" style="padding:10px 12px;border:1px solid #CFDCEB;border-radius:10px;font-size:13px" />'
      + '<input name="email" type="email" required placeholder="Email Address" style="padding:10px 12px;border:1px solid #CFDCEB;border-radius:10px;font-size:13px" />'
      + '<input name="phone" placeholder="Phone Number" style="padding:10px 12px;border:1px solid #CFDCEB;border-radius:10px;font-size:13px" />'
      + '<textarea name="resumeText" rows="3" placeholder="Resume URL or brief summary" style="padding:10px 12px;border:1px solid #CFDCEB;border-radius:10px;font-size:13px"></textarea>'
      + '<div id="bh-embed-msg" style="font-size:12px;color:#008EC4"></div>'
      + '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px">'
      + '<button type="button" id="bh-embed-close" style="padding:9px 16px;border:1px solid #CFDCEB;background:#fff;border-radius:10px;font-size:13px;cursor:pointer">Cancel</button>'
      + '<button type="submit" style="padding:9px 18px;border:none;background:#008EC4;color:#fff;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer">Submit Application</button>'
      + '</div></form></div>';
    document.body.appendChild(overlay);
    overlay.querySelector("#bh-embed-close").onclick = function () { overlay.remove(); };
    overlay.querySelector("#bh-embed-form").onsubmit = function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      var msg = overlay.querySelector("#bh-embed-msg");
      msg.textContent = "Submitting...";
      fetch(origin + "/api/public/v1/careers/jobs/" + encodeURIComponent(jobId) + "/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
        body: JSON.stringify({
          name: fd.get("name"),
          email: fd.get("email"),
          phone: fd.get("phone"),
          resumeText: fd.get("resumeText")
        })
      }).then(function (r) { return r.json(); }).then(function (res) {
        if (res && res.ok) {
          msg.textContent = "Application submitted! Reference: " + res.reference;
          setTimeout(function () { overlay.remove(); }, 1800);
        } else {
          msg.style.color = "#9B2C2C";
          msg.textContent = (res && res.message) || "Submission failed.";
        }
      });
    };
  }

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
})();`);
});
