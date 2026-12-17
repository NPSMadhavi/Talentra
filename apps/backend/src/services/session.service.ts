import { prisma, type User } from "@verity/db";
import { parse as parseCookie } from "cookie";
import type { Request, Response } from "express";
import { env, isProd } from "../config/env.js";
import { randomToken, sha256Hex } from "../utils/crypto.js";
import { addMs, days } from "../utils/time.js";

export type PortalKind = "admin" | "candidate";

export const ADMIN_SESSION_COOKIE = isProd ? "__Host-talentra_admin_session" : "talentra_admin_session";
export const CANDIDATE_SESSION_COOKIE = isProd ? "__Host-talentra_candidate_session" : "talentra_candidate_session";
export const LEGACY_SESSION_COOKIE = isProd ? "__Host-verity_sid" : "verity_sid";
export const SESSION_COOKIE = CANDIDATE_SESSION_COOKIE;
export const SESSION_COOKIE_CANDIDATE = "verity_lab_cand_sid";
export const SESSION_COOKIE_ADMIN = "verity_lab_admin_sid";

export function cookieNameForPortal(portal: PortalKind): string {
  return portal === "admin" ? ADMIN_SESSION_COOKIE : CANDIDATE_SESSION_COOKIE;
}

export function resolvePortalFromRequest(req: Request): PortalKind {
  const headerPortal = String(req.get("x-talentra-portal") || "").trim().toLowerCase();
  if (headerPortal === "admin") return "admin";
  if (headerPortal === "candidate") return "candidate";
  const queryPortal = typeof req.query?.portal === "string" ? req.query.portal.trim().toLowerCase() : "";
  if (queryPortal === "admin") return "admin";
  if (queryPortal === "candidate") return "candidate";
  const p = `${req.baseUrl || ""}${req.path || ""}`;
  if (p.includes("/auth/password") || /\/admin(\/|$)/.test(p)) return "admin";
  return "candidate";
}

export async function findOrCreateLabUser(email: string, displayName?: string): Promise<User> {
  const normalized = email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email: normalized } });
  if (existing) return existing;
  return prisma.user.create({
    data: { email: normalized, displayName: displayName || normalized.split("@")[0] || "Lab User", emailVerifiedAt: new Date() },
  });
}

export async function storeSessionToken(token: string, user: User, expiresAt: Date) {
  await prisma.session.create({
    data: { id: sha256Hex(token), userId: user.id, expiresAt },
  });
}

/** Opaque random token in an HttpOnly cookie; only its SHA-256 is stored. */
export async function startSession(req: Request, res: Response, userId: string, portal: PortalKind = "candidate") {
  const token = randomToken(32);
  const expiresAt = addMs(new Date(), days(env.SESSION_TTL_DAYS));
  await prisma.session.create({
    data: {
      id: sha256Hex(token),
      userId,
      expiresAt,
      userAgent: req.get("user-agent")?.slice(0, 300) ?? null,
      ip: req.ip ?? null,
    },
  });
  const cookieName = cookieNameForPortal(portal);
  res.cookie(cookieName, token, { httpOnly: true, secure: isProd, sameSite: "lax", path: "/", expires: expiresAt });
}

export async function endSession(req: Request, res: Response, portal?: PortalKind) {
  if (req.sessionId) await prisma.session.delete({ where: { id: req.sessionId } }).catch(() => undefined);
  const targetPortal = portal ?? resolvePortalFromRequest(req);
  res.clearCookie(cookieNameForPortal(targetPortal), { path: "/" });
  res.clearCookie(LEGACY_SESSION_COOKIE, { path: "/" });
}

export async function userFromToken(token: string | undefined): Promise<{ user: User; sessionId: string } | null> {
  if (!token) return null;
  const id = sha256Hex(token);
  const session = await prisma.session.findUnique({ where: { id }, include: { user: true } });
  if (!session || session.expiresAt < new Date()) return null;
  return { user: session.user, sessionId: id };
}

export function userFromCookieHeader(header: string | undefined) {
  if (!header) return Promise.resolve(null);
  const cookies = parseCookie(header);
  const token = cookies[CANDIDATE_SESSION_COOKIE] || cookies[ADMIN_SESSION_COOKIE] || cookies[LEGACY_SESSION_COOKIE];
  return userFromToken(token);
}
