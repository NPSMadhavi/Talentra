import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { PrismaClient as MasterPrismaClient, type Company, type SuperAdmin, CompanyStatus } from "../generated/master/index.js";
import { PrismaClient as CompanyPrismaClient } from "../generated/company/index.js";

export * from "@prisma/client";
export { MasterPrismaClient, CompanyPrismaClient, CompanyStatus, type Company, type SuperAdmin };

function ensureRootEnvLoaded() {
  if (process.env.DATABASE_URL || process.env.MASTER_DATABASE_URL) return;
  try {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const rootEnv = path.resolve(__dirname, "../../../.env");
    if (!fs.existsSync(rootEnv)) return;
    const text = fs.readFileSync(rootEnv, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx <= 0) continue;
      const key = trimmed.slice(0, idx).trim();
      let val = trimmed.slice(idx + 1).trim();
      if ((val.startsWith("'") && val.endsWith("'")) || (val.startsWith('"') && val.endsWith('"'))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {}
}

ensureRootEnvLoaded();

const globalForPrisma = globalThis as unknown as {
  __verityPrisma?: PrismaClient;
  __verityMasterPrisma?: MasterPrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.__verityPrisma ??
  new PrismaClient({ log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"] });

function resolveMasterDbUrl(): string | undefined {
  if (process.env.MASTER_DATABASE_URL) return process.env.MASTER_DATABASE_URL;
  const base = process.env.DATABASE_URL || process.env.POSTGRES_ADMIN_URL;
  if (!base) return undefined;
  try {
    const u = new URL(base);
    u.pathname = "/brutallyhired_master";
    return u.toString();
  } catch {
    return undefined;
  }
}

const masterUrl = resolveMasterDbUrl();

export const masterPrisma: MasterPrismaClient =
  globalForPrisma.__verityMasterPrisma ??
  new MasterPrismaClient({
    ...(masterUrl ? { datasources: { db: { url: masterUrl } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__verityPrisma = prisma;
  globalForPrisma.__verityMasterPrisma = masterPrisma;
}
