import crypto from "node:crypto";
import type { RequestHandler } from "express";
import { CompanyStatus, MasterPrismaClient, masterPrisma } from "@verity/db";
import { env } from "../config/env.js";
import { hashPassword, verifyPassword } from "../services/password.service.js";
import {
  checkCompanyDbHealth,
  deriveAdminDbUrl,
  getCompanyPrisma,
  getTenantDb,
  invalidateCompanyCache,
  provisionCompanyDatabase,
} from "../services/tenantDbManager.service.js";
import { ah, HttpError, notFound } from "../utils/errors.js";

const SA_COOKIE = env.NODE_ENV === "production" ? "__Host-talentra_super_admin_session" : "talentra_super_admin_session";
const LEGACY_SA_COOKIE = "sa_session";
const badRequest = (msg: string) => new HttpError(400, "bad_request", msg);

function signToken(superAdminId: string): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = `${superAdminId}.${exp}`;
  const sig = crypto.createHmac("sha256", env.SESSION_SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

function verifyToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [id, expStr, sig] = parts;
  if (!id || !expStr || !sig) return null;
  if (Number(expStr) < Date.now()) return null;
  const expected = crypto.createHmac("sha256", env.SESSION_SECRET).update(`${id}.${expStr}`).digest("hex");
  const a = Buffer.from(sig, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return id;
}

export const requireSuperAdmin: RequestHandler = ah(async (req, res, next) => {
  const token = req.cookies?.[SA_COOKIE] || req.cookies?.[LEGACY_SA_COOKIE];
  const saId = verifyToken(token);
  if (!saId) {
    if (token) {
      res.clearCookie(SA_COOKIE, { path: "/" });
      res.clearCookie(LEGACY_SA_COOKIE, { path: "/" });
    }
    return next(new HttpError(401, "super_admin_unauthorized", "Super Admin sign-in required."));
  }
  const sa = await masterPrisma.superAdmin.findFirst({ where: { id: saId, isActive: true } });
  if (!sa) {
    res.clearCookie(SA_COOKIE, { path: "/" });
    res.clearCookie(LEGACY_SA_COOKIE, { path: "/" });
    return next(new HttpError(401, "super_admin_unauthorized", "Super Admin account inactive."));
  }
  (req as any).superAdmin = sa;
  next();
});

export const superAdminLogin = ah(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!email || !password) throw badRequest("Email and password are required.");

  const sa = await masterPrisma.superAdmin.findUnique({ where: { email } });
  if (!sa || !sa.isActive) throw new HttpError(401, "invalid_credentials", "Invalid Super Admin credentials.");
  const valid = await verifyPassword(password, sa.passwordHash);
  if (!valid) throw new HttpError(401, "invalid_credentials", "Invalid Super Admin credentials.");

  res.clearCookie(LEGACY_SA_COOKIE, { path: "/" });
  res.cookie(SA_COOKIE, signToken(sa.id), {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
  res.json({ ok: true, superAdmin: { id: sa.id, email: sa.email, name: sa.name } });
});

export const superAdminMe = ah(async (req, res) => {
  const token = req.cookies?.[SA_COOKIE] || req.cookies?.[LEGACY_SA_COOKIE];
  const saId = verifyToken(token);
  if (!saId) {
    if (token) {
      res.clearCookie(SA_COOKIE, { path: "/" });
      res.clearCookie(LEGACY_SA_COOKIE, { path: "/" });
    }
    return res.json({ superAdmin: null });
  }
  const sa = await masterPrisma.superAdmin.findFirst({
    where: { id: saId, isActive: true },
    select: { id: true, email: true, name: true },
  });
  if (!sa) {
    res.clearCookie(SA_COOKIE, { path: "/" });
    res.clearCookie(LEGACY_SA_COOKIE, { path: "/" });
  }
  res.json({ superAdmin: sa ?? null });
});

export const superAdminLogout = ah(async (_req, res) => {
  res.clearCookie(SA_COOKIE, { path: "/" });
  res.clearCookie(LEGACY_SA_COOKIE, { path: "/" });
  res.json({ ok: true });
});

export const listCompanies = ah(async (_req, res) => {
  const [companies, auditLogs] = await Promise.all([
    masterPrisma.company.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        status: true,
        dbName: true,
        primaryAdminEmail: true,
        plan: true,
        maxAdmins: true,
        maxJobs: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    masterPrisma.superAdminAuditLog.findMany({
      include: {
        superAdmin: { select: { email: true, name: true } },
        company: { select: { name: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);
  res.json({ ok: true, companies, auditLogs });
});

export const createCompany = ah(async (req, res) => {
  const sa = (req as any).superAdmin;
  const { name, slug, primaryAdminName, primaryAdminEmail, tempPassword, plan, status, maxAdmins, maxJobs } =
    req.body || {};
  if (!name || !slug || !primaryAdminEmail || !tempPassword) {
    throw badRequest("name, slug, primaryAdminEmail, and tempPassword are required.");
  }
  if (String(tempPassword).length < 8) {
    throw badRequest("Initial admin password must be at least 8 characters.");
  }
  const normalizedStatus = String(status || "ACTIVE").toUpperCase() === "TRIAL" ? "TRIAL" : "ACTIVE";

  const company = await provisionCompanyDatabase({
    name: String(name),
    slug: String(slug),
    primaryAdminName: String(primaryAdminName || `${name} Admin`),
    primaryAdminEmail: String(primaryAdminEmail),
    tempPassword: String(tempPassword),
    plan: plan ? String(plan) : "ENTERPRISE",
    status: normalizedStatus,
    maxAdmins: maxAdmins ? Number(maxAdmins) : 25,
    maxJobs: maxJobs ? Number(maxJobs) : 100,
  });

  await masterPrisma.superAdminAuditLog.create({
    data: {
      superAdminId: sa.id,
      companyId: company.id,
      action: "PROVISIONED_COMPANY_DB",
      metadata: {
        slug: company.slug,
        dbName: company.dbName,
        primaryAdminEmail: company.primaryAdminEmail,
        status: company.status,
      },
    },
  });

  res.status(201).json({
    ok: true,
    company: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      status: company.status,
      dbName: company.dbName,
      primaryAdminEmail: company.primaryAdminEmail,
      plan: company.plan,
      maxAdmins: company.maxAdmins,
      maxJobs: company.maxJobs,
    },
  });
});

export const updateCompanyStatus = ah(async (req, res) => {
  const sa = (req as any).superAdmin;
  const { id } = req.params;
  const status = String(req.body?.status || "").toUpperCase() as CompanyStatus;
  if (!["ACTIVE", "SUSPENDED", "TRIAL", "ARCHIVED"].includes(status)) {
    throw badRequest("Invalid status. Must be ACTIVE, SUSPENDED, TRIAL, or ARCHIVED.");
  }

  const company = await masterPrisma.company.findUnique({ where: { id } });
  if (!company) throw notFound("company");

  const updated = await masterPrisma.company.update({
    where: { id },
    data: { status },
  });
  invalidateCompanyCache(company.slug);
  invalidateCompanyCache(company.id);

  await masterPrisma.superAdminAuditLog.create({
    data: {
      superAdminId: sa.id,
      companyId: company.id,
      action: `COMPANY_STATUS_${status}`,
      metadata: { previousStatus: company.status, newStatus: status },
    },
  });

  res.json({ ok: true, company: updated });
});

export const getCompanyDbHealth = ah(async (req, res) => {
  const company = await masterPrisma.company.findUnique({ where: { id: req.params.id } });
  if (!company) throw notFound("company");
  const health = await checkCompanyDbHealth(company.id);
  res.json({
    ok: true,
    dbName: company.dbName,
    healthy: health.ok,
    latencyMs: health.latencyMs,
    error: health.error,
  });
});

export const resetCompanyAdminPassword = ah(async (req, res) => {
  const sa = (req as any).superAdmin;
  const company = await masterPrisma.company.findUnique({ where: { id: req.params.id } });
  if (!company) throw notFound("company");

  const newPassword = String(req.body?.newPassword || "");
  if (newPassword.length < 8) throw badRequest("newPassword must be at least 8 characters.");
  const passwordHash = await hashPassword(newPassword);

  // Support both tenant schema layouts (company.schema.prisma Admin.passwordHash and schema.prisma PasswordCredential)
  let updated = false;
  try {
    const { db } = await getCompanyPrisma(company.id);
    const res = await db.admin.updateMany({
      where: { email: company.primaryAdminEmail },
      data: { passwordHash },
    });
    if (res.count > 0) updated = true;
  } catch {
    // Fallback below if this tenant DB uses the full PascalCase schema
  }
  if (!updated) {
    const { db } = await getTenantDb(company.id);
    const admin = await db.admin.findFirst({ where: { email: company.primaryAdminEmail } });
    if (admin) {
      await db.passwordCredential.upsert({
        where: { userId: admin.userId },
        create: { userId: admin.userId, passwordHash },
        update: { passwordHash },
      });
    }
  }

  await masterPrisma.superAdminAuditLog.create({
    data: {
      superAdminId: sa.id,
      companyId: company.id,
      action: "RESET_PRIMARY_ADMIN_PASSWORD",
      metadata: { primaryAdminEmail: company.primaryAdminEmail },
    },
  });

  res.json({ ok: true, adminEmail: company.primaryAdminEmail });
});

export const listSuperAdmins = ah(async (_req, res) => {
  const superAdmins = await masterPrisma.superAdmin.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
  res.json({ ok: true, superAdmins });
});

export const createSuperAdmin = ah(async (req, res) => {
  const actor = (req as any).superAdmin;
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (!name || !email || !password) {
    throw badRequest("Name, email, and password are required.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw badRequest("Please enter a valid email address.");
  }
  if (password.length < 8) {
    throw badRequest("Password must be at least 8 characters.");
  }

  const existing = await masterPrisma.superAdmin.findUnique({ where: { email } });
  if (existing) {
    throw new HttpError(409, "super_admin_exists", `A Super Admin with email "${email}" already exists.`);
  }

  const passwordHash = await hashPassword(password);
  const created = await masterPrisma.superAdmin.create({
    data: {
      name,
      email,
      passwordHash,
      isActive: true,
    },
    select: {
      id: true,
      email: true,
      name: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await masterPrisma.superAdminAuditLog.create({
    data: {
      superAdminId: actor.id,
      action: "CREATED_SUPER_ADMIN",
      metadata: { createdSuperAdminId: created.id, email: created.email, name: created.name },
    },
  });

  res.status(201).json({ ok: true, superAdmin: created });
});

export const updateSuperAdminStatus = ah(async (req, res) => {
  const actor = (req as any).superAdmin;
  const { id } = req.params;
  const isActive = Boolean(req.body?.isActive);

  if (actor.id === id && !isActive) {
    throw badRequest("You cannot deactivate your own active Super Admin account.");
  }

  const target = await masterPrisma.superAdmin.findUnique({ where: { id } });
  if (!target) throw notFound("superAdmin");

  const updated = await masterPrisma.superAdmin.update({
    where: { id },
    data: { isActive },
    select: {
      id: true,
      email: true,
      name: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await masterPrisma.superAdminAuditLog.create({
    data: {
      superAdminId: actor.id,
      action: isActive ? "ACTIVATED_SUPER_ADMIN" : "DEACTIVATED_SUPER_ADMIN",
      metadata: { targetSuperAdminId: updated.id, email: updated.email },
    },
  });

  res.json({ ok: true, superAdmin: updated });
});

export const updateCompany = ah(async (req, res) => {
  const sa = (req as any).superAdmin;
  const { id } = req.params;
  const company = await masterPrisma.company.findUnique({ where: { id } });
  if (!company) throw notFound("company");

  const name = req.body?.name !== undefined ? String(req.body.name).trim() : company.name;
  const rawSlug = req.body?.slug !== undefined ? String(req.body.slug).trim().toLowerCase() : company.slug;
  const slug = rawSlug.replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  const primaryAdminEmail =
    req.body?.primaryAdminEmail !== undefined
      ? String(req.body.primaryAdminEmail).trim().toLowerCase()
      : company.primaryAdminEmail;
  const plan = req.body?.plan !== undefined ? String(req.body.plan).trim().toUpperCase() : company.plan;
  const status = req.body?.status !== undefined ? (String(req.body.status).toUpperCase() as CompanyStatus) : company.status;
  const dbName = req.body?.dbName !== undefined ? String(req.body.dbName).trim() : company.dbName;
  const maxAdmins = req.body?.maxAdmins !== undefined ? Number(req.body.maxAdmins) : company.maxAdmins;
  const maxJobs = req.body?.maxJobs !== undefined ? Number(req.body.maxJobs) : company.maxJobs;

  if (!name || !slug) throw badRequest("Company name and slug are required.");
  if (!["ACTIVE", "SUSPENDED", "TRIAL", "ARCHIVED"].includes(status)) {
    throw badRequest("Invalid status. Must be ACTIVE, SUSPENDED, TRIAL, or ARCHIVED.");
  }
  if (slug !== company.slug) {
    const taken = await masterPrisma.company.findUnique({ where: { slug } });
    if (taken) throw new HttpError(409, "slug_exists", `Company slug "${slug}" is already in use.`);
  }

  const clearEncUrl = dbName !== company.dbName;

  const updated = await masterPrisma.company.update({
    where: { id },
    data: {
      name,
      slug,
      primaryAdminEmail,
      plan,
      status,
      dbName,
      maxAdmins: Number.isFinite(maxAdmins) && maxAdmins > 0 ? Math.floor(maxAdmins) : company.maxAdmins,
      maxJobs: Number.isFinite(maxJobs) && maxJobs > 0 ? Math.floor(maxJobs) : company.maxJobs,
      ...(clearEncUrl ? { databaseUrl: "" } : {}),
    },
  });

  invalidateCompanyCache();

  await masterPrisma.superAdminAuditLog.create({
    data: {
      superAdminId: sa.id,
      companyId: updated.id,
      action: "UPDATED_COMPANY",
      metadata: { name: updated.name, slug: updated.slug, dbName: updated.dbName, status: updated.status, plan: updated.plan },
    },
  });

  res.json({ ok: true, company: updated });
});

export const deleteCompany = ah(async (req, res) => {
  const sa = (req as any).superAdmin;
  const { id } = req.params;
  const dropDatabase = String(req.query?.dropDatabase || req.body?.dropDatabase || "false") === "true";

  const company = await masterPrisma.company.findUnique({ where: { id } });
  if (!company) throw notFound("company");

  await masterPrisma.superAdminAuditLog.create({
    data: {
      superAdminId: sa.id,
      companyId: null,
      action: "DELETED_COMPANY",
      metadata: { deletedCompanyId: company.id, name: company.name, slug: company.slug, dbName: company.dbName, droppedDatabase: dropDatabase },
    },
  });

  await masterPrisma.company.delete({ where: { id } });
  invalidateCompanyCache();

  if (dropDatabase && company.dbName && /^[a-zA-Z0-9_]+$/.test(company.dbName)) {
    const adminDbUrl = deriveAdminDbUrl();
    const pgAdmin = new MasterPrismaClient({ datasources: { db: { url: adminDbUrl } } });
    try {
      await pgAdmin.$executeRawUnsafe(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        company.dbName,
      );
      await pgAdmin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${company.dbName}"`);
    } finally {
      await pgAdmin.$disconnect();
    }
  }

  res.json({ ok: true, deletedId: id, droppedDatabase: dropDatabase });
});

export const updateSuperAdmin = ah(async (req, res) => {
  const actor = (req as any).superAdmin;
  const { id } = req.params;
  const target = await masterPrisma.superAdmin.findUnique({ where: { id } });
  if (!target) throw notFound("superAdmin");

  const name = req.body?.name !== undefined ? String(req.body.name).trim() : target.name;
  const email = req.body?.email !== undefined ? String(req.body.email).trim().toLowerCase() : target.email;
  const isActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : target.isActive;
  const newPassword = req.body?.newPassword ? String(req.body.newPassword) : "";

  if (!name || !email) throw badRequest("Name and email are required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest("Please enter a valid email address.");
  if (actor.id === id && !isActive) throw badRequest("You cannot deactivate your own active Super Admin account.");
  if (newPassword && newPassword.length < 8) throw badRequest("New password must be at least 8 characters.");
  if (email !== target.email) {
    const taken = await masterPrisma.superAdmin.findUnique({ where: { email } });
    if (taken) throw new HttpError(409, "super_admin_exists", `Email "${email}" is already registered.`);
  }

  const passwordHash = newPassword ? await hashPassword(newPassword) : undefined;
  const updated = await masterPrisma.superAdmin.update({
    where: { id },
    data: {
      name,
      email,
      isActive,
      ...(passwordHash ? { passwordHash } : {}),
    },
    select: {
      id: true,
      email: true,
      name: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await masterPrisma.superAdminAuditLog.create({
    data: {
      superAdminId: actor.id,
      action: "UPDATED_SUPER_ADMIN",
      metadata: { targetSuperAdminId: updated.id, email: updated.email, passwordChanged: Boolean(passwordHash) },
    },
  });

  res.json({ ok: true, superAdmin: updated });
});

export const deleteSuperAdmin = ah(async (req, res) => {
  const actor = (req as any).superAdmin;
  const { id } = req.params;

  if (actor.id === id) {
    throw badRequest("You cannot delete your own active Super Admin account.");
  }

  const target = await masterPrisma.superAdmin.findUnique({ where: { id } });
  if (!target) throw notFound("superAdmin");

  const activeCount = await masterPrisma.superAdmin.count({ where: { isActive: true } });
  if (target.isActive && activeCount <= 1) {
    throw badRequest("Cannot delete the last active Super Admin account.");
  }

  await masterPrisma.superAdmin.delete({ where: { id } });

  await masterPrisma.superAdminAuditLog.create({
    data: {
      superAdminId: actor.id,
      action: "DELETED_SUPER_ADMIN",
      metadata: { deletedSuperAdminId: target.id, email: target.email, name: target.name },
    },
  });

  res.json({ ok: true, deletedId: id });
});
