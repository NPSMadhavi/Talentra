import { masterPrisma, runWithTenantDb } from "@verity/db";
import { createServer } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { processScheduledRound1Assessments } from "./services/automation.service.js";
import { initBodyPosePipeline } from "./services/proctoring/body-pose.service.js";
import { initFaceMeshPipeline } from "./services/proctoring/face-mesh.service.js";
import { initObjectDetectionPipeline } from "./services/proctoring/object-detection.service.js";
import { initializeOnnxPipeline } from "./services/proctoring/onnx-pipeline.service.js";
import { getCachedRemoteHealth } from "./services/proctoring/remote-gpu.service.js";
import { attachSocket } from "./services/realtime.service.js";
import { disconnectAllTenantClients, getTenantDb } from "./services/tenantDbManager.service.js";
import { logger } from "./utils/logger.js";
import { hashPassword } from "./services/password.service.js";

/** First run: create the initial Super Admin from SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD if there is none. */
async function bootstrapSuperAdmin() {
  const email = env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.SUPER_ADMIN_PASSWORD;
  if (!email || !password) return;
  if ((await masterPrisma.superAdmin.count()) > 0) return;
  if (password.length < 12) {
    logger.warn("SUPER_ADMIN_PASSWORD must be at least 12 characters; initial Super Admin not created");
    return;
  }
  await masterPrisma.superAdmin.create({
    data: { email, name: email.split("@")[0] || "Super Admin", passwordHash: await hashPassword(password) },
  });
  logger.info({ email }, "Initial Super Admin created");
}

const server = createServer(createApp());
attachSocket(server);

server.listen(env.API_PORT, "0.0.0.0", () => {
  logger.info(`API listening on :${env.API_PORT}`);
  void bootstrapSuperAdmin().catch((err) => logger.error({ err }, "Super Admin bootstrap failed"));
  // Pre-warm remote GPU proctoring health check in the background
  void Promise.allSettled([
    initializeOnnxPipeline(false),
    initObjectDetectionPipeline("cuda", 0),
    initBodyPosePipeline("cuda", 0),
    initFaceMeshPipeline("cuda", 0),
  ]).then(([, objRes, bodyRes, faceRes]) => {
    const objectDetection = objRes.status === "fulfilled" && objRes.value === true;
    const bodyPose = bodyRes.status === "fulfilled" && bodyRes.value === true;
    const faceLandmarker = faceRes.status === "fulfilled" && faceRes.value === true;
    const health = getCachedRemoteHealth();

    if (health?.authError || health?.httpStatus === 401) {
      logger.error(
        { objectDetection, bodyPose, faceLandmarker, httpStatus: 401, error: health.error },
        "Remote GPU proctoring pipelines unavailable: authentication failed (HTTP 401)",
      );
    } else if (!objectDetection || !bodyPose || !faceLandmarker) {
      logger.warn(
        { objectDetection, bodyPose, faceLandmarker, error: health?.error },
        "Remote GPU proctoring pipelines degraded / unavailable",
      );
    } else {
      logger.info("Remote GPU proctoring pipelines verified");
    }
  });
});

// Housekeeping: expired sessions, auth flows, codes and intents across all active company DBs.
const sweep = setInterval(async () => {
  const now = new Date();
  try {
    const companies = await masterPrisma.company.findMany({
      where: { status: { in: ["ACTIVE", "TRIAL"] } },
      select: { id: true, slug: true },
    });
    for (const company of companies) {
      try {
        const { db } = await getTenantDb(company.id);
        await db.$transaction([
          db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
          db.authFlow.deleteMany({ where: { expiresAt: { lt: now } } }),
          db.emailCode.deleteMany({ where: { expiresAt: { lt: now } } }),
          db.linkIntent.deleteMany({ where: { expiresAt: { lt: now } } }),
        ]);
      } catch (err) {
        logger.debug({ company: company.slug, err }, "tenant sweep skipped");
      }
    }
  } catch (err) {
    logger.warn({ err }, "sweep failed");
  }
}, 15 * 60_000);

// Automation scheduler: 1-hour pre-slot Round 1 question generation & email dispatch (every 30s).
const automationSweep = setInterval(() => {
  void (async () => {
    const companies = await masterPrisma.company.findMany({
      where: { status: { in: ["ACTIVE", "TRIAL"] } },
      select: { id: true, slug: true },
    });
    for (const company of companies) {
      try {
        const { db } = await getTenantDb(company.id);
        await runWithTenantDb(db, () => processScheduledRound1Assessments());
      } catch (err) {
        logger.debug({ company: company.slug, err }, "tenant automation sweep skipped");
      }
    }
  })().catch((err) => logger.warn({ err }, "automation sweep failed"));
}, 30_000);

async function shutdown(signal: string) {
  logger.info({ signal }, "shutting down");
  clearInterval(sweep);
  clearInterval(automationSweep);
  server.close();
  await disconnectAllTenantClients();
  await masterPrisma.$disconnect();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
