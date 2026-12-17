import { masterPrisma } from "@verity/db";
import {
  disconnectAllTenantClients,
  getTenantDbForAuthentication,
  migrateMasterDatabase,
} from "../services/tenantDbManager.service.js";

async function main() {
  await migrateMasterDatabase();
  const companies = await masterPrisma.company.findMany({
    where: { status: { in: ["ACTIVE", "TRIAL"] } },
    orderBy: { createdAt: "asc" },
  });

  let identityCount = 0;
  for (const company of companies) {
    const { db } = await getTenantDbForAuthentication(company.id);
    const admins = await db.admin.findMany({
      select: { email: true, user: { select: { email: true } } },
    });
    const emails = [
      ...new Set(
        admins
          .flatMap((admin) => [admin.email, admin.user.email])
          .map((email) => email.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];
    if (emails.length === 0) continue;

    const result = await masterPrisma.companyAdminIdentity.createMany({
      data: emails.map((email) => ({ companyId: company.id, email })),
      skipDuplicates: true,
    });
    identityCount += result.count;
  }

  console.log(`Administrator identity mappings synchronized: ${identityCount} new mapping(s).`);
}

main()
  .catch(() => {
    console.error("Administrator identity synchronization failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectAllTenantClients();
    await masterPrisma.$disconnect();
  });
