import { execFile } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../..");
import { CompanyPrismaClient, masterPrisma, MasterPrismaClient, PrismaClient, type Company } from "@verity/db";
import { env } from "../config/env.js";
import { hashPassword } from "./password.service.js";
import { HttpError } from "../utils/errors.js";
import { logger } from "../utils/logger.js";

const execFileAsync = promisify(execFile);

const ENC_KEY = crypto.createHash("sha256").update(env.SESSION_SECRET).digest();

export function encryptDbUrl(plainUrl: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(plainUrl, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

export function decryptDbUrl(stored: string): string {
  if (!stored.startsWith("enc:")) return stored;
  const [, ivHex, tagHex, dataHex] = stored.split(":");
  if (!ivHex || !tagHex || !dataHex) return stored;
  const decipher = crypto.createDecipheriv("aes-256-gcm", ENC_KEY, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
}

function replaceDbInUrl(baseUrl: string, targetDbName: string): string {
  const u = new URL(baseUrl);
  u.pathname = `/${targetDbName}`;
  return u.toString();
}

export function resolveBasePgUrl(): string {
  return env.DATABASE_URL || env.POSTGRES_ADMIN_URL || env.MASTER_DATABASE_URL || "";
}

export function deriveCompanyDbName(slug: string): string {
  const cleanSlug = slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `bh_company_${cleanSlug.replace(/-/g, "_")}`;
}

export function deriveDbUrlForName(dbName: string): string {
  const base = resolveBasePgUrl();
  if (!base) {
    throw new HttpError(500, "db_config_missing", "DATABASE_URL is not configured.");
  }
  return replaceDbInUrl(base, dbName);
}

export function deriveAdminDbUrl(): string {
  return env.POSTGRES_ADMIN_URL || deriveDbUrlForName("postgres");
}

export function deriveMasterDbUrl(): string {
  return env.MASTER_DATABASE_URL || deriveDbUrlForName("brutallyhired_master");
}

const companyRecordCache = new Map<string, { company: Company; at: number }>();
const companyClientPool = new Map<string, CompanyPrismaClient>();
const tenantClientPool = new Map<string, PrismaClient>();
const RECORD_TTL_MS = 15_000;
const PLATFORM_DEFAULT_SLUGS = new Set(["talentra", "talentraai", "brutallyhired"]);

export function invalidateCompanyCache(slugOrId?: string) {
  if (!slugOrId) {
    companyRecordCache.clear();
    return;
  }
  companyRecordCache.delete(slugOrId.toLowerCase());
}

export async function resolveDefaultActiveCompany(): Promise<Company | null> {
  const hit = companyRecordCache.get("__default__");
  if (hit && Date.now() - hit.at < RECORD_TTL_MS) return hit.company;
  const company = await masterPrisma.company.findFirst({
    where: { status: { in: ["ACTIVE", "TRIAL"] } },
    orderBy: { createdAt: "asc" },
  });
  if (company) {
    companyRecordCache.set("__default__", { company, at: Date.now() });
  }
  return company;
}

export async function resolveCompanyRecord(slugOrId: string): Promise<Company | null> {
  const raw = slugOrId.trim().toLowerCase();
  if (!raw) return null;

  const hit = companyRecordCache.get(raw);
  if (hit && Date.now() - hit.at < RECORD_TTL_MS) return hit.company;

  let company = await masterPrisma.company.findFirst({
    where: { OR: [{ slug: raw }, { id: slugOrId }] },
  });
  if (!company && PLATFORM_DEFAULT_SLUGS.has(raw)) {
    company = await resolveDefaultActiveCompany();
  }
  if (company) {
    companyRecordCache.set(raw, { company, at: Date.now() });
  }
  return company;
}

function resolveCompanyDbUrl(company: Company): string {
  let dbUrl = "";
  try {
    dbUrl = decryptDbUrl(company.databaseUrl);
    if (!dbUrl.startsWith("postgres")) dbUrl = "";
  } catch {
    dbUrl = "";
  }
  if (!dbUrl) {
    dbUrl = deriveDbUrlForName(company.dbName || deriveCompanyDbName(company.slug));
  }
  return dbUrl;
}

export async function assertCompanyActive(slugOrId: string): Promise<Company> {
  const company = await resolveCompanyRecord(slugOrId);
  if (!company) {
    throw new HttpError(404, "company_not_found", "Company workspace not found.");
  }
  if (company.status === "SUSPENDED" || company.status === "ARCHIVED") {
    throw new HttpError(
      403,
      "company_suspended",
      `Workspace "${company.name}" is currently ${company.status.toLowerCase()}. Please contact the Super Admin.`,
    );
  }
  return company;
}

export async function getTenantDb(slugOrId: string): Promise<{ company: Company; db: PrismaClient }> {
  const company = await assertCompanyActive(slugOrId);
  let client = tenantClientPool.get(company.id);
  if (!client) {
    const dbUrl = resolveCompanyDbUrl(company);
    client = new PrismaClient({
      datasources: { db: { url: dbUrl } },
      log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
    tenantClientPool.set(company.id, client);
  }
  return { company, db: client };
}

export async function getCompanyPrisma(slugOrId: string): Promise<{ company: Company; db: CompanyPrismaClient }> {
  const company = await assertCompanyActive(slugOrId);
  let client = companyClientPool.get(company.id);
  if (!client) {
    const dbUrl = resolveCompanyDbUrl(company);
    client = new CompanyPrismaClient({
      datasources: { db: { url: dbUrl } },
    });
    companyClientPool.set(company.id, client);
  }
  return { company, db: client };
}

export async function disconnectAllTenantClients(): Promise<void> {
  const disconnects: Promise<unknown>[] = [];
  for (const client of tenantClientPool.values()) {
    disconnects.push(client.$disconnect().catch(() => undefined));
  }
  for (const client of companyClientPool.values()) {
    disconnects.push(client.$disconnect().catch(() => undefined));
  }
  tenantClientPool.clear();
  companyClientPool.clear();
  await Promise.allSettled(disconnects);
}

export async function checkCompanyDbHealth(companyId: string): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    const { db } = await getCompanyPrisma(companyId);
    await db.$queryRawUnsafe("SELECT 1");
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err: any) {
    return { ok: false, latencyMs: Date.now() - start, error: err?.message || "DB connection failed" };
  }
}

export async function provisionCompanyDatabase(input: {
  name: string;
  slug: string;
  primaryAdminName: string;
  primaryAdminEmail: string;
  tempPassword: string;
  plan?: string;
  status?: "ACTIVE" | "TRIAL";
  maxAdmins?: number;
  maxJobs?: number;
}): Promise<Company> {
  const cleanSlug = input.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!cleanSlug) throw new HttpError(400, "invalid_slug", "Valid company slug is required.");

  const existing = await masterPrisma.company.findUnique({ where: { slug: cleanSlug } });
  if (existing) throw new HttpError(409, "slug_exists", `Company slug "${cleanSlug}" already exists.`);

  const dbName = deriveCompanyDbName(cleanSlug);
  const adminDbUrl = deriveAdminDbUrl();
  const companyDbUrl = deriveDbUrlForName(dbName);

  // 1. Programmatically create the isolated PostgreSQL database
  const pgAdmin = new MasterPrismaClient({ datasources: { db: { url: adminDbUrl } } });
  try {
    const rows = await pgAdmin.$queryRawUnsafe<Array<{ datname: string }>>(
      `SELECT datname FROM pg_database WHERE datname = $1`,
      dbName,
    );
    if (rows.length === 0) {
      await pgAdmin.$executeRawUnsafe(`CREATE DATABASE "${dbName}"`);
    }
  } finally {
    await pgAdmin.$disconnect();
  }

  // 2. Push the clean Company Prisma schema onto the newly created database
  const schemaPath = path.join(REPO_ROOT, "packages/db/prisma/company.schema.prisma");
  const prismaBin = path.join(REPO_ROOT, "node_modules/prisma/build/index.js");
  await execFileAsync(process.execPath, [prismaBin, "db", "push", `--schema=${schemaPath}`, "--skip-generate", "--accept-data-loss"], {
    env: { ...process.env, COMPANY_DATABASE_URL: companyDbUrl },
  });

  // 3. Seed the Pre-Admin (COMPANY_OWNER) & Company Settings inside the isolated Company DB
  const companyDb = new CompanyPrismaClient({ datasources: { db: { url: companyDbUrl } } });
  try {
    const passwordHash = await hashPassword(input.tempPassword);
    await companyDb.admin.upsert({
      where: { email: input.primaryAdminEmail.trim().toLowerCase() },
      create: {
        email: input.primaryAdminEmail.trim().toLowerCase(),
        passwordHash,
        fullName: input.primaryAdminName.trim() || `${input.name} Admin`,
        role: "COMPANY_OWNER",
        designation: "Primary Company Administrator",
        isActive: true,
      },
      update: {
        passwordHash,
        fullName: input.primaryAdminName.trim() || `${input.name} Admin`,
        isActive: true,
      },
    });

    await companyDb.companySetting.upsert({
      where: { companySlug: cleanSlug },
      create: {
        companyName: input.name.trim(),
        companySlug: cleanSlug,
        brandColor: "#008EC4",
      },
      update: {
        companyName: input.name.trim(),
      },
    });
  } finally {
    await companyDb.$disconnect();
  }

  // 4. Register company in Main Control Plane DB with encrypted databaseUrl
  const company = await masterPrisma.company.create({
    data: {
      name: input.name.trim(),
      slug: cleanSlug,
      status: input.status === "TRIAL" ? "TRIAL" : "ACTIVE",
      dbName,
      databaseUrl: encryptDbUrl(companyDbUrl),
      primaryAdminEmail: input.primaryAdminEmail.trim().toLowerCase(),
      plan: input.plan || "ENTERPRISE",
      maxAdmins: input.maxAdmins ?? 25,
      maxJobs: input.maxJobs ?? 100,
    },
  });

  logger.info({ companyId: company.id, slug: cleanSlug, dbName }, "Provisioned isolated company database");
  return company;
}
