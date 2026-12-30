import type { NextFunction, Request, RequestHandler, Response } from "express";
import { env, isProd } from "../config/env.js";
import {
  ADMIN_SESSION_COOKIE,
  CANDIDATE_SESSION_COOKIE,
  cookieNameForPortal,
  resolvePortalFromRequest,
  userFromToken,
} from "../services/session.service.js";
import { HttpError } from "../utils/errors.js";

/** Prevent browser/proxy caching (304 or stale responses) on auth endpoints. */
export const noStoreAuthHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
};

/** Attach the signed-in user (if any) to the request, isolated per portal cookie. */
export const loadSession: RequestHandler = async (req, res, next) => {
  try {
    const portal = resolvePortalFromRequest(req);
    const primaryCookie = cookieNameForPortal(portal);
    let token = req.cookies?.[primaryCookie] as string | undefined;
    let activeCookieName = primaryCookie;

    // File downloads/previews and Offer PDFs in <img>, <iframe>, or <a> may not carry x-talentra-portal; allow either portal cookie.
    const isMediaOrPdf = req.path.startsWith("/files/") || /\/lifecycle\/offers\/[^/]+\/pdf$/i.test(req.path);
    if (!token && isMediaOrPdf) {
      const altCookie = portal === "admin" ? CANDIDATE_SESSION_COOKIE : ADMIN_SESSION_COOKIE;
      if (req.cookies?.[altCookie]) {
        token = req.cookies[altCookie];
        activeCookieName = altCookie;
      }
    }

    // A browser can be signed in to both portals; file/PDF access is checked against both accounts.
    if (isMediaOrPdf && activeCookieName === primaryCookie) {
      const altCookie = portal === "admin" ? CANDIDATE_SESSION_COOKIE : ADMIN_SESSION_COOKIE;
      const altToken = req.cookies?.[altCookie] as string | undefined;
      if (altToken) {
        const alt = await userFromToken(altToken).catch(() => null);
        if (alt) req.altUser = alt.user;
      }
    }

    if (token) {
      try {
        const found = await userFromToken(token);
        if (found) {
          req.user = found.user;
          req.sessionId = found.sessionId;
        } else {
          // Stale or expired session token: clear it so the client never stays stuck.
          res.clearCookie(activeCookieName, { path: "/" });
        }
      } catch {
        // If no tenant DB is attached yet (e.g., common /admin /auth/me) or session DB lookup fails,
        // clear the stale cookie and continue as unauthenticated instead of crashing with 503.
        res.clearCookie(activeCookieName, { path: "/" });
      }
    }
    next();
  } catch (e) {
    next(e);
  }
};

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, "unauthenticated"));
  next();
}

const DIRECT_NAV_ALLOW_RE = /^\/(?:health$|auth\/oidc\/|files\/|t\/[^/]+\/(?:interviews\/[^/]+\/calendar|lifecycle\/offers\/[^/]+\/pdf|.*\/download|.*\/letter|.*\/ics))/i;

/** Reject direct browser address-bar navigation to JSON API endpoints so raw data is never dumped in a tab. */
export function blockDirectApiNavigation(req: Request, _res: Response, next: NextFunction) {
  const mode = req.headers["sec-fetch-mode"];
  const dest = req.headers["sec-fetch-dest"];
  if ((mode === "navigate" || dest === "document") && !DIRECT_NAV_ALLOW_RE.test(req.path)) {
    return next(new HttpError(401, "unauthenticated", "Unauthorized"));
  }
  next();
}

/** Candidates must have a verified email before acting on applications. */
export function requireVerifiedUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, "unauthenticated"));
  if (!req.user.emailVerifiedAt) return next(new HttpError(403, "email_not_verified"));
  next();
}

/**
 * CSRF defence for cookie-authenticated mutations: SameSite=Lax cookies plus a custom header
 * that cross-site forms cannot send, plus an Origin check when the browser provides one.
 */
export const csrfGuard: RequestHandler = (req, _res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  const allowed = [new URL(env.WEB_ORIGIN).origin, new URL(env.ADMIN_ORIGIN).origin];
  if (req.path.startsWith("/lab")) return next();
  const isDevLanOrigin =
    !isProd &&
    origin &&
    /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(origin);
  if (origin && !allowed.includes(origin) && !isDevLanOrigin) return next(new HttpError(403, "bad_origin"));
  if (req.get("x-verity-csrf") !== "1") return next(new HttpError(403, "csrf_header_missing"));
  next();
};
