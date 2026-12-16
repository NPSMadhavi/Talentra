import crypto from "node:crypto";
import type { RequestHandler } from "express";
import { masterPrisma, runWithTenantDb, type PrismaClient } from "@verity/db";
import { getTenantDb } from "../services/tenantDbManager.service.js";

declare global {
  namespace Express {
    interface Request {
      apiTenantId?: string;
      apiKeyId?: string;
      apiScopes?: string[];
    }
  }
}

interface CachedApiKey {
  id: string;
  tenantId: string;
  companyId: string;
  keyHash: string;
  scopes: string[];
  allowedOrigins: string[];
  isActive: boolean;
  revokedAt: Date | null;
  cachedAt: number;
}

const KEY_CACHE = new Map<string, CachedApiKey>();
const LAST_USED_TOUCH = new Map<string, number>();
const CACHE_TTL_MS = 30_000;

export function invalidateApiKeyCache(keyHash?: string) {
  if (keyHash) {
    KEY_CACHE.delete(keyHash);
  } else {
    KEY_CACHE.clear();
  }
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

function isOriginAllowed(origin: string | undefined, allowedOrigins: string[]): boolean {
  if (!origin || allowedOrigins.length === 0) return true;
  const normalized = origin.trim().toLowerCase().replace(/\/+$/, "");
  return allowedOrigins.some((o) => {
    const clean = o.trim().toLowerCase().replace(/\/+$/, "");
    return clean === "*" || clean === normalized;
  });
}

function applyCorsHeaders(res: any, origin: string | undefined, allowedOrigins: string[]) {
  const allowOrigin =
    allowedOrigins.length === 0 ? origin || "*" : origin && isOriginAllowed(origin, allowedOrigins) ? origin : "";
  if (allowOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowOrigin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-API-Key");
}

export const apiKeyAuth: RequestHandler = async (req, res, next) => {
  // Handle CORS preflight cleanly
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-API-Key");
    res.setHeader("Access-Control-Max-Age", "600");
    return res.status(204).end();
  }

  // Never accept API keys in URL query params
  if (req.query?.apiKey || req.query?.api_key || req.query?.key) {
    return res.status(400).json({
      error: "api_key_in_query_forbidden",
      message: "Pass your API key using the X-API-Key request header, never in URL query parameters.",
    });
  }

  const rawKey = String(req.header("x-api-key") || "").trim();
  if (!rawKey) {
    return res.status(401).json({
      error: "missing_api_key",
      message: "Missing X-API-Key header.",
    });
  }

  const computedHash = hashApiKey(rawKey);
  const now = Date.now();
  let record = KEY_CACHE.get(computedHash);

  let activeDb: PrismaClient | null = null;
  if (!record || now - record.cachedAt > CACHE_TTL_MS) {
    const companies = await masterPrisma.company.findMany({
      where: { status: { in: ["ACTIVE", "TRIAL"] } },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    for (const company of companies) {
      try {
        const { db } = await getTenantDb(company.id);
        const dbKey = await db.tenantApiKey.findUnique({
          where: { keyHash: computedHash },
          select: {
            id: true,
            tenantId: true,
            keyHash: true,
            scopes: true,
            allowedOrigins: true,
            isActive: true,
            revokedAt: true,
          },
        });
        if (dbKey) {
          record = { ...dbKey, companyId: company.id, cachedAt: now };
          KEY_CACHE.set(computedHash, record);
          activeDb = db;
          break;
        }
      } catch {
        // Skip companies whose schema doesn't expose TenantApiKey yet
      }
    }
    if (!record) {
      return res.status(401).json({ error: "invalid_api_key", message: "Invalid API key." });
    }
  } else {
    const resolved = await getTenantDb(record.companyId);
    activeDb = resolved.db;
  }

  // Constant-time hash verification
  const a = Buffer.from(computedHash, "hex");
  const b = Buffer.from(record.keyHash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "invalid_api_key", message: "Invalid API key." });
  }

  if (!record.isActive || record.revokedAt) {
    return res.status(403).json({ error: "revoked_api_key", message: "This API key has been revoked or disabled." });
  }

  const origin = req.headers.origin;
  if (!isOriginAllowed(origin, record.allowedOrigins)) {
    return res.status(403).json({
      error: "origin_not_allowed",
      message: `Origin "${origin}" is not in this API key's allowedOrigins allowlist.`,
    });
  }

  applyCorsHeaders(res, origin, record.allowedOrigins);
  req.apiTenantId = record.tenantId;
  req.apiKeyId = record.id;
  req.apiScopes = record.scopes;

  // Throttle lastUsedAt DB updates to once per 60s per key
  const lastTouch = LAST_USED_TOUCH.get(record.id) || 0;
  if (now - lastTouch > 60_000 && activeDb) {
    LAST_USED_TOUCH.set(record.id, now);
    void activeDb.tenantApiKey
      .update({ where: { id: record.id }, data: { lastUsedAt: new Date() } })
      .catch(() => undefined);
  }

  if (activeDb) {
    return runWithTenantDb(activeDb, () => next());
  }
  next();
};
