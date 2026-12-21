import { prisma, type StaffRole } from "@verity/db";
import type { NextFunction, Request, Response } from "express";
import { findTenantBySlug } from "../services/tenant.service.js";
import { resolveCompanyRecord } from "../services/tenantDbManager.service.js";
import { HttpError, notFound } from "../utils/errors.js";
import { tenantOf } from "../utils/request.js";

/** Resolve the company from /t/:tenantSlug. */
export async function loadTenant(req: Request, _res: Response, next: NextFunction) {
  try {
    const rawSlug = String(req.params.tenantSlug ?? "");
    const companyRecord = await resolveCompanyRecord(rawSlug);
    if (companyRecord && (companyRecord.status === "SUSPENDED" || companyRecord.status === "ARCHIVED")) {
      throw new HttpError(
        403,
        "company_suspended",
        `Workspace "${companyRecord.name}" is currently ${companyRecord.status.toLowerCase()}. Contact your Super Admin.`,
      );
    }
    const tenant = await findTenantBySlug(rawSlug);
    if (!tenant) throw notFound("tenant");
    req.tenant = tenant;
    next();
  } catch (e) {
    next(e);
  }
}

/** Active internal team member (Admin, Recruiter, or Interviewer) of the current tenant. */
export const requireStaff =
  (...roles: StaffRole[]) =>
  async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.user) throw new HttpError(401, "unauthenticated");
      const tenant = tenantOf(req);
      const staff = await prisma.admin.findUnique({
        where: { userId_tenantId: { userId: req.user.id, tenantId: tenant.id } },
      });
      if (!staff || !staff.isActive || (roles.length > 0 && !roles.includes(staff.role))) {
        throw new HttpError(403, "forbidden");
      }
      req.staff = staff;
      next();
    } catch (e) {
      next(e);
    }
  };

/** Strictly enforced ONLY for creating and editing internal team members. */
export const adminOnly = requireStaff("ADMIN");
/** All active team members (Admin, Recruiter, Interviewer) have equal operational access. */
export const recruiterOnly = requireStaff();

/** Signed-in staff member of this tenant, or null. Never throws for non-staff. */
async function activeStaffOf(req: Request) {
  if (!req.user) return null;
  if (req.staff) return req.staff;
  const staff = await prisma.admin.findUnique({
    where: { userId_tenantId: { userId: req.user.id, tenantId: tenantOf(req).id } },
  });
  if (!staff || !staff.isActive) return null;
  req.staff = staff;
  return staff;
}

/**
 * Application-scoped access: the candidate who owns `:appId` (or `body.applicationId`),
 * or an active staff member of the tenant. Everyone else gets 404 so ids cannot be probed.
 */
export const requireApplicationAccess = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    if (!req.user) throw new HttpError(401, "unauthenticated");
    const appId = String(req.params.appId ?? req.body?.applicationId ?? "");
    if (!appId) throw new HttpError(400, "application_id_required");
    const app = await prisma.application.findFirst({
      where: { id: appId, tenantId: tenantOf(req).id },
      select: { id: true, userId: true },
    });
    if (!app) throw notFound("application");
    if (app.userId !== req.user.id && !(await activeStaffOf(req))) throw notFound("application");
    next();
  } catch (e) {
    next(e);
  }
};
