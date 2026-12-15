import { prisma } from "@verity/db";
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
import { logger } from "./utils/logger.js";

const server = createServer(createApp());
attachSocket(server);

server.listen(env.API_PORT, "0.0.0.0", () => {
  logger.info(`API listening on :${env.API_PORT}`);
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

// Housekeeping: expired sessions, auth flows, codes and intents.
const sweep = setInterval(async () => {
  const now = new Date();
  try {
    await prisma.$transaction([
      prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      prisma.authFlow.deleteMany({ where: { expiresAt: { lt: now } } }),
      prisma.emailCode.deleteMany({ where: { expiresAt: { lt: now } } }),
      prisma.linkIntent.deleteMany({ where: { expiresAt: { lt: now } } }),
    ]);
  } catch (err) {
    logger.warn({ err }, "sweep failed");
  }
}, 15 * 60_000);

// Automation scheduler: 1-hour pre-slot Round 1 question generation & email dispatch (every 30s).
const automationSweep = setInterval(() => {
  void processScheduledRound1Assessments().catch((err) => logger.warn({ err }, "automation sweep failed"));
}, 30_000);

async function shutdown(signal: string) {
  logger.info({ signal }, "shutting down");
  clearInterval(sweep);
  clearInterval(automationSweep);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
