import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function findRepoRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, "packages/db/prisma/schema.prisma"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(startDir, "../../..");
}
const REPO_ROOT = findRepoRoot(__dirname);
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
  return `talentra_${cleanSlug.replace(/-/g, "_")}`;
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
  return env.MASTER_DATABASE_URL || env.DATABASE_URL || "";
}

const companyRecordCache = new Map<string, { company: Company; at: number }>();
const companyClientPool = new Map<string, CompanyPrismaClient>();
const tenantClientPool = new Map<string, PrismaClient>();
const RECORD_TTL_MS = 15_000;
const PLATFORM_DEFAULT_SLUGS = new Set(["talentra", "talentraai", "brutallyhired"]);

export function isPlatformDefaultSlug(slug: string): boolean {
  return PLATFORM_DEFAULT_SLUGS.has(slug.trim().toLowerCase());
}

/** Finds only companies explicitly mapped to an administrator email in the Master DB. */
export async function findAdminCompaniesByEmail(rawEmail: string): Promise<Company[]> {
  const email = rawEmail.trim().toLowerCase();
  if (!email) return [];
  return masterPrisma.company.findMany({
    where: {
      OR: [
        { primaryAdminEmail: { equals: email, mode: "insensitive" } },
        { adminAccounts: { some: { email } } },
      ],
    },
    orderBy: { createdAt: "asc" },
  });
}

export function invalidateCompanyCache(slugOrId?: string) {
  if (!slugOrId) {
    companyRecordCache.clear();
    return;
  }
  companyRecordCache.delete(slugOrId.toLowerCase());
}

export async function evictCompanyClient(companyId: string): Promise<void> {
  const tc = tenantClientPool.get(companyId);
  if (tc) {
    tenantClientPool.delete(companyId);
    await tc.$disconnect().catch(() => undefined);
  }
  const cc = companyClientPool.get(companyId);
  if (cc) {
    companyClientPool.delete(companyId);
    await cc.$disconnect().catch(() => undefined);
  }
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
  const expectedDbName = (company.dbName || deriveCompanyDbName(company.slug)).replace(/^\/+/, "");
  const baseUrl = resolveBasePgUrl();
  let dbUrl = "";
  try {
    dbUrl = decryptDbUrl(company.databaseUrl);
    if (!dbUrl.startsWith("postgres")) {
      dbUrl = "";
    } else {
      const parsed = new URL(dbUrl);
      const urlDbName = parsed.pathname.replace(/^\/+/, "");
      if (expectedDbName && urlDbName !== expectedDbName) {
        // Stale encrypted URL points to a different DB (e.g. migrated from local); derive from current DATABASE_URL + dbName
        dbUrl = "";
      } else if (baseUrl.startsWith("postgres")) {
        const baseParsed = new URL(baseUrl);
        if (
          parsed.hostname !== baseParsed.hostname ||
          parsed.port !== baseParsed.port ||
          parsed.username !== baseParsed.username ||
          parsed.password !== baseParsed.password
        ) {
          // Credentials or host changed in .env (e.g. local -> Plesk); derive from current DATABASE_URL
          dbUrl = "";
        }
      }
    }
  } catch {
    dbUrl = "";
  }
  if (!dbUrl) {
    dbUrl = deriveDbUrlForName(expectedDbName);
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

const schemaSyncedTenants = new Map<string, Promise<void>>();

/**
 * Ensure additive columns introduced for candidate accounts & extended profiles
 * exist on tenant databases even if `db:migrate:tenants` was not run after deploy.
 */
async function ensureTenantAuthColumns(companyId: string, client: PrismaClient): Promise<void> {
  let pending = schemaSyncedTenants.get(companyId);
  if (!pending) {
    pending = (async () => {
      try {
        await client.$executeRawUnsafe(`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "username" TEXT`);
        await client.$executeRawUnsafe(`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "timezone" TEXT`);
        await client.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User"("username")`);
        await client.$executeRawUnsafe(`
          ALTER TABLE "Candidate"
          ADD COLUMN IF NOT EXISTS "dateOfBirth" TIMESTAMP(3),
          ADD COLUMN IF NOT EXISTS "gender" TEXT,
          ADD COLUMN IF NOT EXISTS "addressLine" TEXT,
          ADD COLUMN IF NOT EXISTS "state" TEXT,
          ADD COLUMN IF NOT EXISTS "country" TEXT,
          ADD COLUMN IF NOT EXISTS "postalCode" TEXT,
          ADD COLUMN IF NOT EXISTS "currentCompany" TEXT,
          ADD COLUMN IF NOT EXISTS "currentDesignation" TEXT,
          ADD COLUMN IF NOT EXISTS "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
          ADD COLUMN IF NOT EXISTS "linkedinUrl" TEXT,
          ADD COLUMN IF NOT EXISTS "portfolioUrl" TEXT,
          ADD COLUMN IF NOT EXISTS "education" JSONB
        `);
      } catch (err) {
        schemaSyncedTenants.delete(companyId);
        logger.warn({ companyId, err }, "auto-sync of candidate auth/profile columns skipped");
      }
    })();
    schemaSyncedTenants.set(companyId, pending);
  }
  await pending;
}

function getOrCreateTenantClient(company: Company): PrismaClient {
  let client = tenantClientPool.get(company.id);
  if (!client) {
    const dbUrl = resolveCompanyDbUrl(company);
    client = new PrismaClient({
      datasources: { db: { url: dbUrl } },
      log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
    tenantClientPool.set(company.id, client);
  }
  return client;
}

export async function getTenantDb(slugOrId: string): Promise<{ company: Company; db: PrismaClient }> {
  const company = await assertCompanyActive(slugOrId);
  const db = getOrCreateTenantClient(company);
  await ensureTenantAuthColumns(company.id, db);
  return { company, db };
}

/** Used only by password authentication to verify credentials before enforcing company status. */
export async function getTenantDbForAuthentication(companyId: string): Promise<{ company: Company; db: PrismaClient }> {
  const company = await masterPrisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new HttpError(404, "company_not_found");
  const db = getOrCreateTenantClient(company);
  await ensureTenantAuthColumns(company.id, db);
  return { company, db };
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

export function resolvePrismaPaths() {
  const schemaPath = path.join(REPO_ROOT, "packages/db/prisma/schema.prisma");
  const masterSchemaPath = path.join(REPO_ROOT, "packages/db/prisma/master.schema.prisma");
  const candidates = [
    path.join(REPO_ROOT, "node_modules/prisma/build/index.js"),
    path.join(REPO_ROOT, "apps/backend/node_modules/prisma/build/index.js"),
    path.join(REPO_ROOT, "packages/db/node_modules/prisma/build/index.js"),
  ];
  const prismaBin = candidates.find((p) => fs.existsSync(p)) || candidates[0]!;
  return { schemaPath, masterSchemaPath, prismaBin };
}

export async function migrateMasterDatabase(masterDbUrl?: string): Promise<void> {
  const targetUrl = masterDbUrl || deriveMasterDbUrl();
  if (!targetUrl) throw new HttpError(500, "db_config_missing", "Master DATABASE_URL is not configured.");
  const { masterSchemaPath, prismaBin } = resolvePrismaPaths();
  if (!fs.existsSync(masterSchemaPath)) throw new HttpError(500, "schema_not_found", `Master schema not found at ${masterSchemaPath}`);
  if (!fs.existsSync(prismaBin)) throw new HttpError(500, "prisma_bin_not_found", `Prisma CLI not found at ${prismaBin}`);
  await execFileAsync(
    process.execPath,
    [prismaBin, "db", "push", `--schema=${masterSchemaPath}`, "--skip-generate"],
    { env: { ...process.env, MASTER_DATABASE_URL: targetUrl } },
  );
}

export async function migrateTenantDatabase(companyDbUrl: string, allowDataLoss = false): Promise<void> {
  const { schemaPath, prismaBin } = resolvePrismaPaths();
  if (!fs.existsSync(schemaPath)) throw new HttpError(500, "schema_not_found", `Prisma schema not found at ${schemaPath}`);
  if (!fs.existsSync(prismaBin)) throw new HttpError(500, "prisma_bin_not_found", `Prisma CLI not found at ${prismaBin}`);
  const args = [prismaBin, "db", "push", `--schema=${schemaPath}`, "--skip-generate"];
  if (allowDataLoss) args.push("--accept-data-loss");
  await execFileAsync(process.execPath, args, {
    env: { ...process.env, DATABASE_URL: companyDbUrl },
  });
}

export async function repairCompanyDatabaseUrl(
  company: Company,
): Promise<{ company: Company; dbName: string; latencyMs: number }> {
  const expectedDbName = (company.dbName || deriveCompanyDbName(company.slug)).replace(/^\/+/, "");
  const dbUrl = deriveDbUrlForName(expectedDbName);

  const startedAt = Date.now();
  const testClient = new PrismaClient({
    datasources: { db: { url: dbUrl } },
    log: ["error"],
  });
  try {
    await testClient.$queryRawUnsafe("SELECT 1");
  } finally {
    await testClient.$disconnect().catch(() => undefined);
  }
  const latencyMs = Date.now() - startedAt;

  const updated = await masterPrisma.company.update({
    where: { id: company.id },
    data: {
      dbName: expectedDbName,
      databaseUrl: encryptDbUrl(dbUrl),
    },
  });

  invalidateCompanyCache(company.slug);
  invalidateCompanyCache(company.id);
  await evictCompanyClient(company.id);

  logger.info({ companyId: company.id, slug: company.slug, dbName: expectedDbName, latencyMs }, "Repaired company databaseUrl");
  return { company: updated, dbName: expectedDbName, latencyMs };
}

export async function checkCompanyDbHealth(companyId: string): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    const { db } = await getTenantDb(companyId);
    await db.$queryRawUnsafe("SELECT 1");
    return { ok: true, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, latencyMs: Date.now() - start, error: "Database connection failed." };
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
  } catch (err: any) {
    logger.error({ errorCode: err?.code || "database_create_failed" }, "Failed to create company PostgreSQL database");
    throw new HttpError(
      500,
      "db_create_failed",
      "Company database provisioning failed. Check the deployment database permissions.",
    );
  } finally {
    await pgAdmin.$disconnect();
  }

  // 2. Push the full Company Prisma schema (safe, without --accept-data-loss)
  try {
    await migrateTenantDatabase(companyDbUrl, false);
  } catch (err: any) {
    logger.error({ errorCode: err?.code || "schema_push_failed" }, "Failed to push new company database schema");
    throw new HttpError(500, "schema_push_failed", "Company database provisioning failed during schema setup.");
  }

  // 3. Seed the Tenant, primary Admin User, PasswordCredential & Admin record inside the isolated Company DB
  const tenantDb = new PrismaClient({ datasources: { db: { url: companyDbUrl } } });
  try {
    const adminEmail = input.primaryAdminEmail.trim().toLowerCase();
    const adminName = input.primaryAdminName.trim() || `${input.name.trim()} Admin`;
    const passwordHash = await hashPassword(input.tempPassword);

    const tenant = await tenantDb.tenant.upsert({
      where: { slug: cleanSlug },
      create: {
        slug: cleanSlug,
        name: input.name.trim(),
        brandColor: "#008EC4",
      },
      update: {
        name: input.name.trim(),
      },
    });

    const user = await tenantDb.user.upsert({
      where: { email: adminEmail },
      create: {
        email: adminEmail,
        displayName: adminName,
        emailVerifiedAt: new Date(),
      },
      update: {
        displayName: adminName,
        emailVerifiedAt: new Date(),
      },
    });

    await tenantDb.passwordCredential.upsert({
      where: { userId: user.id },
      create: { userId: user.id, passwordHash },
      update: { passwordHash },
    });

    await tenantDb.admin.upsert({
      where: { userId_tenantId: { userId: user.id, tenantId: tenant.id } },
      create: {
        userId: user.id,
        tenantId: tenant.id,
        email: adminEmail,
        displayName: adminName,
        role: "ADMIN",
        title: "Primary Company Administrator",
        isActive: true,
      },
      update: {
        email: adminEmail,
        displayName: adminName,
        role: "ADMIN",
        isActive: true,
      },
    });
  } finally {
    await tenantDb.$disconnect();
  }

  // 4. Register company in Main Control Plane DB with encrypted databaseUrl
  const primaryAdminEmail = input.primaryAdminEmail.trim().toLowerCase();
  const company = await masterPrisma.$transaction(async (tx) => {
    const createdCompany = await tx.company.create({
      data: {
        name: input.name.trim(),
        slug: cleanSlug,
        status: input.status === "TRIAL" ? "TRIAL" : "ACTIVE",
        dbName,
        databaseUrl: encryptDbUrl(companyDbUrl),
        primaryAdminEmail,
        plan: input.plan || "ENTERPRISE",
        maxAdmins: input.maxAdmins ?? 25,
        maxJobs: input.maxJobs ?? 100,
      },
    });
    await tx.companyAdminIdentity.create({
      data: { companyId: createdCompany.id, email: primaryAdminEmail },
    });
    return createdCompany;
  });

  logger.info({ companyId: company.id, slug: cleanSlug, dbName }, "Provisioned isolated company database");
  return company;
}
