import { MasterPrismaClient, masterPrisma } from "@verity/db";
import {
  deriveAdminDbUrl,
  deriveCompanyDbName,
  repairCompanyDatabaseUrl,
} from "../services/tenantDbManager.service.js";

async function main() {
  const companies = await masterPrisma.company.findMany({
    orderBy: { createdAt: "asc" },
  });

  if (companies.length === 0) {
    console.log("No companies registered in master database.");
    return;
  }

  const pgAdmin = new MasterPrismaClient({ datasources: { db: { url: deriveAdminDbUrl() } } });
  let existingDbNames = new Set<string>();
  try {
    const rows = await pgAdmin.$queryRawUnsafe<Array<{ datname: string }>>(
      "SELECT datname FROM pg_database WHERE datistemplate = false",
    );
    existingDbNames = new Set(rows.map((r) => r.datname));
  } finally {
    await pgAdmin.$disconnect();
  }

  let repaired = 0;
  let skipped = 0;
  let failed = 0;

  for (const company of companies) {
    const expectedDbName = (company.dbName || deriveCompanyDbName(company.slug)).replace(/^\/+/, "");
    if (!existingDbNames.has(expectedDbName)) {
      skipped++;
      console.warn(
        `[SKIPPED] ${company.name} (slug=${company.slug}): target database "${expectedDbName}" does not exist on PostgreSQL server.`,
      );
      continue;
    }

    try {
      const res = await repairCompanyDatabaseUrl(company);
      repaired++;
      console.log(
        `[REPAIRED] ${company.name} (slug=${company.slug}) -> dbName="${res.dbName}" (${res.latencyMs}ms)`,
      );
    } catch (err: any) {
      failed++;
      console.error(
        `[FAILED] ${company.name} (slug=${company.slug}, dbName="${expectedDbName}"): ${err?.message || err}`,
      );
    }
  }

  console.log(`\nRepair summary: repaired=${repaired}, skipped=${skipped}, failed=${failed}, total=${companies.length}`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error("Repair runner error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await masterPrisma.$disconnect().catch(() => undefined);
  });
