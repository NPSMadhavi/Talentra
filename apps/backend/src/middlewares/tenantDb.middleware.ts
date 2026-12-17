import { runWithTenantDb } from "@verity/db";
import type { NextFunction, Request, Response } from "express";
import { ADMIN_COMPANY_COOKIE, readAdminCompanyCookie, resolvePortalFromRequest } from "../services/session.service.js";
import {
  getTenantDb,
  isPlatformDefaultSlug,
  resolveDefaultActiveCompany,
} from "../services/tenantDbManager.service.js";

/**
 * Resolves the active company database from the Master DB (`DATABASE_URL`)
 * and binds its isolated PrismaClient to AsyncLocalStorage for the request lifecycle.
 * Skips `/super-admin` and `/health` so the Super Admin control plane never depends
 * on any tenant database being present.
 */
export async function attachTenantDbContext(req: Request, res: Response, next: NextFunction) {
  try {
    const reqPath = req.path || "";
    if (
      reqPath === "/health" ||
      reqPath.startsWith("/super-admin") ||
      reqPath.startsWith("/public/v1/careers") ||
      reqPath === "/auth/providers"
    ) {
      return next();
    }

    const pathMatch = reqPath.match(/^\/t\/([^/]+)/);
    const explicitSlug = pathMatch?.[1] ? decodeURIComponent(pathMatch[1]) : "";
    const headerSlug = String(req.header("x-tenant-slug") || "").trim();
    const querySlug = typeof req.query?.tenantSlug === "string" ? req.query.tenantSlug.trim() : "";
    const bodySlug = typeof req.body?.tenantSlug === "string" ? req.body.tenantSlug.trim() : "";
    const isAuthRoute = reqPath.startsWith("/auth/");
    const isLoginRoute =
      reqPath === "/auth/password/login" ||
      reqPath === "/auth/password/reset/request" ||
      reqPath === "/auth/password/reset";
    const cookieSlug = isLoginRoute
      ? ""
      : typeof req.cookies?.verity_tenant === "string"
        ? req.cookies.verity_tenant.trim()
        : "";

    const directSlug = explicitSlug || headerSlug || querySlug || bodySlug;

    // Generic /admin login/reset (common /admin URL) resolves the correct company DB by admin email
    // inside the auth controller using the master database. Skip tenant DB attach here.
    if (isLoginRoute && (!directSlug || isPlatformDefaultSlug(directSlug))) {
      return next();
    }

    const portal = resolvePortalFromRequest(req);
    const adminCompany = portal === "admin" ? readAdminCompanyCookie(req) : null;

    // An unauthenticated common admin entry must not depend on the default tenant DB.
    if (reqPath === "/auth/me" && portal === "admin" && !adminCompany && !directSlug) {
      return next();
    }

    // For common /admin login, clients may still call /t/<default>/admin/* before they know the company slug.
    // Prefer the authenticated admin company cookie when the direct slug is missing or a platform default alias.
    let targetSlug = directSlug || adminCompany?.companyId || cookieSlug;
    if (adminCompany && (!directSlug || isPlatformDefaultSlug(directSlug))) {
      targetSlug = adminCompany.companyId;
    }

    if (!targetSlug) {
      const def = await resolveDefaultActiveCompany();
      if (!def) return next();
      targetSlug = def.id;
    }

    try {
      const { db } = await getTenantDb(targetSlug);
      return runWithTenantDb(db, () => next());
    } catch (err) {
      if (!directSlug && adminCompany) {
        res.clearCookie(ADMIN_COMPANY_COOKIE, { path: "/" });
        if (isAuthRoute) return next();
      }
      // Never let a stale verity_tenant cookie break /auth/* or other routes when a default company is available.
      if (!directSlug && cookieSlug) {
        res.clearCookie("verity_tenant", { path: "/" });
        const def = await resolveDefaultActiveCompany();
        if (def) {
          const { db } = await getTenantDb(def.id);
          return runWithTenantDb(db, () => next());
        }
        if (isAuthRoute) return next();
      }
      throw err;
    }
  } catch (err) {
    return next(err);
  }
}
