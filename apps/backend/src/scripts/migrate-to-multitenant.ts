import { execFile } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../..");
import { masterPrisma, MasterPrismaClient, prisma } from "@verity/db";
import { env } from "../config/env.js";
import { hashPassword } from "../services/password.service.js";
import { encryptDbUrl } from "../services/tenantDbManager.service.js";

const execFileAsync = promisify(execFile);

function replaceDbInUrl(baseUrl: string, targetDbName: string): string {
  const u = new URL(baseUrl);
  u.pathname = `/${targetDbName}`;
  return u.toString();
}

async function main() {
  const adminDbUrl = env.POSTGRES_ADMIN_URL || replaceDbInUrl(env.DATABASE_URL, "postgres");
  const masterDbUrl = env.MASTER_DATABASE_URL || env.DATABASE_URL;
  const masterDbName = new URL(masterDbUrl).pathname.replace(/^\//, "");
  if (!masterDbName) throw new Error("Master database name is missing from its configured URL.");

  // 1. Create Master Control Plane DB if missing
  const pgAdmin = new MasterPrismaClient({ datasources: { db: { url: adminDbUrl } } });
  try {
    const exists = await pgAdmin.$queryRawUnsafe<Array<{ datname: string }>>(
      `SELECT datname FROM pg_database WHERE datname = $1`,
      masterDbName,
    );
    if (exists.length === 0) {
      await pgAdmin.$executeRawUnsafe(`CREATE DATABASE "${masterDbName}"`);
      console.log(`Created Master DB: ${masterDbName}`);
    } else {
      console.log(`Master DB already exists: ${masterDbName}`);
    }
  } finally {
    await pgAdmin.$disconnect();
  }

  // 2. Push master.schema.prisma onto Master DB
  const masterSchemaPath = path.join(REPO_ROOT, "packages/db/prisma/master.schema.prisma");
  const prismaBin = path.join(REPO_ROOT, "node_modules/prisma/build/index.js");
  await execFileAsync(process.execPath, [prismaBin, "db", "push", `--schema=${masterSchemaPath}`, "--skip-generate"], {
    env: { ...process.env, MASTER_DATABASE_URL: masterDbUrl },
  });
  console.log("Pushed master.schema.prisma to Master DB");

  // 3. Seed Super Admin account
  const superEmail = "superadmin@talentra.sg";
  const superPassHash = await hashPassword("SuperAdmin@123456");
  const superAdmin = await masterPrisma.superAdmin.upsert({
    where: { email: superEmail },
    create: {
      email: superEmail,
      passwordHash: superPassHash,
      name: "Platform Super Admin",
      isActive: true,
    },
    update: {
      isActive: true,
    },
  });
  console.log(`Super Admin ready: ${superAdmin.email}`);

  // 4. Inspect existing DB (Hexacheme) without modifying/losing any existing data
  const existingAdmin = await prisma.admin.findFirst({ where: { isActive: true }, orderBy: { createdAt: "asc" } });
  const existingTenant = await prisma.tenant.findFirst({ orderBy: { createdAt: "asc" } });
  const existingDbName = new URL(env.DATABASE_URL).pathname.replace(/^\//, "") || "brutallyhired";
  const primaryAdminEmail = existingAdmin?.email || "hr@brutallyhired.com";

  // 5. Register Hexacheme in Master DB companies table
  const hexacheme = await masterPrisma.company.upsert({
    where: { slug: "hexacheme" },
    create: {
      name: "Hexacheme",
      slug: "hexacheme",
      status: "ACTIVE",
      dbName: existingDbName,
      databaseUrl: encryptDbUrl(env.DATABASE_URL),
      primaryAdminEmail,
      plan: "ENTERPRISE",
      maxAdmins: 50,
      maxJobs: 200,
    },
    update: {
      name: "Hexacheme",
      dbName: existingDbName,
      databaseUrl: encryptDbUrl(env.DATABASE_URL),
      primaryAdminEmail,
      status: "ACTIVE",
    },
  });

  if (existingTenant && existingTenant.name !== "Hexacheme") {
    await prisma.tenant.update({
      where: { id: existingTenant.id },
      data: { name: "Hexacheme" },
    });
  }

  await masterPrisma.superAdminAuditLog.create({
    data: {
      superAdminId: superAdmin.id,
      companyId: hexacheme.id,
      action: "MIGRATED_EXISTING_DB_TO_HEXACHEME",
      metadata: {
        dbName: existingDbName,
        primaryAdminEmail,
      },
    },
  });

  const [jobCount, appCount, adminCount, candCount] = await Promise.all([
    prisma.job.count(),
    prisma.application.count(),
    prisma.admin.count(),
    prisma.candidate.count(),
  ]);

  console.log(`Hexacheme registered in Master DB (status=${hexacheme.status}, db=${existingDbName})`);
  console.log(`Preserved Hexacheme data -> Admins: ${adminCount}, Candidates: ${candCount}, Jobs: ${jobCount}, Applications: ${appCount}`);
}

main()
  .catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await masterPrisma.$disconnect();
  });
