import { MasterPrismaClient, PrismaClient, masterPrisma } from "@verity/db";
import {
  decryptDbUrl,
  deriveAdminDbUrl,
  deriveCompanyDbName,
  deriveDbUrlForName,
  migrateMasterDatabase,
  migrateTenantDatabase,
  repairCompanyDatabaseUrl,
} from "../services/tenantDbManager.service.js";

function parseSlugArg(argv: string[]): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith("--slug=")) return a.slice("--slug=".length).trim().toLowerCase() || undefined;
    if (a === "--slug" && argv[i + 1]) return argv[i + 1]!.trim().toLowerCase() || undefined;
  }
  return undefined;
}

async function main() {
  const targetSlug = parseSlugArg(process.argv.slice(2));

  console.log("1. Syncing Master DB schema...");
  await migrateMasterDatabase();
  console.log("[OK] Master DB schema synced.");

  const companies = await masterPrisma.company.findMany({
    where: targetSlug ? { slug: targetSlug } : undefined,
    orderBy: { createdAt: "asc" },
  });

  if (companies.length === 0) {
    console.log(targetSlug ? `No company found with slug "${targetSlug}".` : "No companies registered in Master DB.");
    return;
  }

  const pgAdmin = new MasterPrismaClient({ datasources: { db: { url: deriveAdminDbUrl() } } });
  let existingDbs = new Set<string>();
  try {
    const rows = await pgAdmin.$queryRawUnsafe<Array<{ datname: string }>>(
      "SELECT datname FROM pg_database WHERE datistemplate = false",
    );
    existingDbs = new Set(rows.map((r) => r.datname));
  } finally {
    await pgAdmin.$disconnect();
  }

  let okCount = 0;
  let repairedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  console.log(`\n2. Migrating ${companies.length} tenant database(s)...`);
  for (const company of companies) {
    const expectedDbName = (company.dbName || deriveCompanyDbName(company.slug)).replace(/^\/+/, "");
    if (!existingDbs.has(expectedDbName)) {
      skippedCount++;
      console.warn(`[SKIPPED] ${company.name} (slug=${company.slug}): database "${expectedDbName}" does not exist.`);
      continue;
    }

    let dbUrl = "";
    try {
      const dec = decryptDbUrl(company.databaseUrl);
      if (dec.startsWith("postgres")) {
        const parsed = new URL(dec);
        if (parsed.pathname.replace(/^\/+/, "") === expectedDbName) {
          dbUrl = dec;
        }
      }
    } catch {
      dbUrl = "";
    }

    if (!dbUrl) {
      try {
        const rep = await repairCompanyDatabaseUrl(company);
        repairedCount++;
        dbUrl = deriveDbUrlForName(rep.dbName);
        console.log(`[REPAIRED_URL] ${company.name} (slug=${company.slug}) -> db="${rep.dbName}" (${rep.latencyMs}ms)`);
      } catch (err: any) {
        failedCount++;
        console.error(`[FAILED] ${company.name} (slug=${company.slug}): URL repair failed — ${err?.message || err}`);
        continue;
      }
    } else {
      const probe = new PrismaClient({ datasources: { db: { url: dbUrl } }, log: ["error"] });
      try {
        await probe.$queryRawUnsafe("SELECT 1");
      } catch (err: any) {
        failedCount++;
        console.error(`[FAILED] ${company.name} (slug=${company.slug}, db="${expectedDbName}"): unreachable — ${err?.message || err}`);
        continue;
      } finally {
        await probe.$disconnect().catch(() => undefined);
      }
    }

    try {
      await migrateTenantDatabase(dbUrl, false);
      okCount++;
      console.log(`[OK] ${company.name} (slug=${company.slug}, db="${expectedDbName}") migrated cleanly.`);
    } catch (err: any) {
      failedCount++;
      console.error(`[FAILED] ${company.name} (slug=${company.slug}, db="${expectedDbName}"): ${err?.stderr || err?.message || err}`);
    }
  }

  console.log(`\nMigration summary: ok=${okCount}, repairedUrl=${repairedCount}, skipped=${skippedCount}, failed=${failedCount}, total=${companies.length}`);
  if (failedCount > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error("Tenant migration runner error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await masterPrisma.$disconnect().catch(() => undefined);
  });
