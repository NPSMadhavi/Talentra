import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient, masterPrisma } from "@verity/db";
import {
  decryptDbUrl,
  deriveCompanyDbName,
  deriveDbUrlForName,
} from "../services/tenantDbManager.service.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../..");

async function main() {
  let failures = 0;
  const fail = (msg: string) => {
    failures++;
    console.error(`[FAIL] ${msg}`);
  };
  const ok = (msg: string) => console.log(`[OK]   ${msg}`);

  console.log("=== Talentra AI · Plesk / GoDaddy Deployment Validation ===\n");

  // 1. Environment variables
  for (const key of ["DATABASE_URL", "SESSION_SECRET", "WEB_ORIGIN", "ADMIN_ORIGIN", "API_ORIGIN"]) {
    if (!process.env[key]?.trim()) fail(`Missing required env variable: ${key}`);
    else ok(`Env ${key} is set`);
  }

  // 2. Build artifacts & generated Prisma clients
  const requiredFiles = [
    "apps/backend/dist/index.js",
    "apps/candidate-portal/dist/index.html",
    "packages/db/generated/master/index.js",
    "packages/db/generated/company/index.js",
  ];
  for (const rel of requiredFiles) {
    const full = path.join(repoRoot, rel);
    if (!fs.existsSync(full)) fail(`Missing build artifact: ${rel}`);
    else ok(`Artifact exists: ${rel}`);
  }

  // 3. Master DB connectivity & schema check
  try {
    await masterPrisma.$queryRawUnsafe("SELECT 1");
    ok("Master DB connection succeeded");

    const [companiesCount, superAdminsCount, adminIdCount] = await Promise.all([
      masterPrisma.company.count(),
      masterPrisma.superAdmin.count(),
      masterPrisma.companyAdminIdentity.count(),
    ]);
    ok(`Master tables verified (companies=${companiesCount}, super_admins=${superAdminsCount}, admin_identities=${adminIdCount})`);

    // 4. Tenant DB connectivity & schema check
    const companies = await masterPrisma.company.findMany({ orderBy: { createdAt: "asc" } });
    for (const company of companies) {
      const dbName = company.dbName || deriveCompanyDbName(company.slug);
      let tenantUrl = "";
      if (company.databaseUrl) {
        try {
          tenantUrl = decryptDbUrl(company.databaseUrl);
        } catch {
          tenantUrl = deriveDbUrlForName(dbName);
        }
      } else {
        tenantUrl = deriveDbUrlForName(dbName);
      }

      const client = new PrismaClient({ datasources: { db: { url: tenantUrl } } });
      try {
        await client.$queryRawUnsafe("SELECT 1");
        const [usersCount, adminsCount, jobsCount, appsCount] = await Promise.all([
          client.user.count(),
          client.admin.count(),
          client.job.count(),
          client.application.count(),
        ]);
        ok(`Tenant "${company.slug}" (${dbName}): users=${usersCount}, admins=${adminsCount}, jobs=${jobsCount}, applications=${appsCount}`);
      } catch (err: any) {
        fail(`Tenant "${company.slug}" (${dbName}) failed check: ${err?.message || err}`);
      } finally {
        await client.$disconnect().catch(() => undefined);
      }
    }
  } catch (err: any) {
    fail(`Master DB check failed: ${err?.message || err}`);
  } finally {
    await masterPrisma.$disconnect().catch(() => undefined);
  }

  console.log(`\nValidation finished with ${failures} failure(s).`);
  if (failures > 0) process.exit(1);
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
