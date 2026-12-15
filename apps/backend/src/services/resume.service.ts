import { prisma } from "@verity/db";
import { type ResumeSummary } from "@verity/shared";
import { logger } from "../utils/logger.js";
import { extractAndSummariseResume } from "./ai.service.js";
import {
  extractDeterministicFallback,
  extractResumeDetailed,
  parseStructuredResumeWithAi,
  syncParsedResumeToProfileAndApplication,
} from "./resumeParser.service.js";

export async function extractResumeText(storageKey: string, mime: string): Promise<string | null> {
  const res = await extractResumeDetailed(storageKey, mime);
  return res.text;
}

/** Structured, job-related read of the CV via Central AI Gateway. */
export async function summariseResume(text: string): Promise<ResumeSummary | null> {
  return extractAndSummariseResume(text);
}

/** Background job: extract CV text, auto-fill structured profile, and run AI enrichment. */
export async function readResumeForApplication(applicationId: string, fileId: string, onDone: () => void) {
  try {
    const file = await prisma.fileObject.findUniqueOrThrow({ where: { id: fileId } });
    const extraction = await extractResumeDetailed(file.storageKey, file.mimeType);
    const current = await prisma.application.findUnique({ where: { id: applicationId }, select: { resumeFileId: true } });
    if (current?.resumeFileId !== fileId) return; // a newer upload replaced this one

    const extractionMeta = {
      pageCount: extraction.pageCount,
      extractionMethod: extraction.extractionMethod,
      extractionConfidence: extraction.extractionConfidence,
      status: extraction.status,
      error: extraction.error,
    };

    if (!extraction.text) {
      await prisma.application.update({
        where: { id: applicationId },
        data: {
          resumeText: null,
          resumeReadStatus: "UNAVAILABLE",
          resumeSummary: { extractionMeta } as any,
        },
      });
      onDone();
      return;
    }

    // 1. Instant deterministic structured read (<10ms) + profile auto-fill
    const instant = extractDeterministicFallback(extraction.text);
    await syncParsedResumeToProfileAndApplication({
      applicationId,
      rawText: extraction.text,
      structured: instant,
      extractionMeta,
      overwriteExisting: false,
    });
    onDone();

    // 2. Non-blocking high-precision AI structured parsing in the background
    void (async () => {
      try {
        const structured = await parseStructuredResumeWithAi(extraction.text!);
        const stillCurrent = await prisma.application.findUnique({
          where: { id: applicationId },
          select: { resumeFileId: true },
        });
        if (stillCurrent?.resumeFileId !== fileId) return;
        await syncParsedResumeToProfileAndApplication({
          applicationId,
          rawText: extraction.text!,
          structured,
          extractionMeta,
          overwriteExisting: false,
        });
        onDone();
      } catch (aiErr) {
        logger.debug({ aiErr, applicationId }, "background AI resume enrichment skipped");
      }
    })();
  } catch (err) {
    logger.error({ err, applicationId }, "resume read failed");
    await prisma.application.update({ where: { id: applicationId }, data: { resumeReadStatus: "UNAVAILABLE" } }).catch(() => undefined);
    onDone();
  }
}

/** Synchronous full re-parse for an existing application's resume file. */
export async function reparseApplicationResumeSync(applicationId: string) {
  const app = await prisma.application.findUniqueOrThrow({ where: { id: applicationId } });
  if (!app.resumeFileId) {
    throw new Error("No resume file attached to this application.");
  }
  const file = await prisma.fileObject.findUniqueOrThrow({ where: { id: app.resumeFileId } });
  const extraction = await extractResumeDetailed(file.storageKey, file.mimeType);
  const extractionMeta = {
    pageCount: extraction.pageCount,
    extractionMethod: extraction.extractionMethod,
    extractionConfidence: extraction.extractionConfidence,
    status: extraction.status,
    error: extraction.error,
  };

  if (!extraction.text) {
    await prisma.application.update({
      where: { id: app.id },
      data: { resumeText: null, resumeReadStatus: "UNAVAILABLE", resumeSummary: { extractionMeta } as any },
    });
    return { extractionMeta, structured: null };
  }

  const structured = await parseStructuredResumeWithAi(extraction.text);
  await syncParsedResumeToProfileAndApplication({
    applicationId: app.id,
    rawText: extraction.text,
    structured,
    extractionMeta,
    overwriteExisting: true,
  });

  return { extractionMeta, structured, rawText: extraction.text };
}
