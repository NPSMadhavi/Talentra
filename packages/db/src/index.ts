import { PrismaClient } from "@prisma/client";
import { PrismaClient as MasterPrismaClient, type Company, type SuperAdmin, CompanyStatus } from "../generated/master/index.js";
import { PrismaClient as CompanyPrismaClient } from "../generated/company/index.js";

export * from "@prisma/client";
export { MasterPrismaClient, CompanyPrismaClient, CompanyStatus, type Company, type SuperAdmin };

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
