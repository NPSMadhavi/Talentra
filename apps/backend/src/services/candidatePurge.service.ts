/**
 * Hard delete of a candidate: every row, stored file and cached record linked to them in this
 * company is removed. Nothing is kept or archived. Staff accounts are never deleted (only the
 * candidate side of a person who is also staff).
 */
import fs from "node:fs/promises";
import path from "node:path";
import { prisma, type Prisma } from "@verity/db";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { storage } from "./storage.service.js";

export interface PurgeResult {
  applications: number;
  files: number;
  userDeleted: boolean;
}

/** Deletes everything that hangs off these applications, then the applications. Runs inside a transaction. */
async function deleteApplicationsTx(tx: Prisma.TransactionClient, appIds: string[]) {
  if (!appIds.length) return;
  const inApps = { applicationId: { in: appIds } };
  const rounds = await tx.interviewRound.findMany({ where: inApps, select: { id: true } });
  const roundIds = rounds.map((r) => r.id);
  // Free the recruiters' slots these candidates had booked (the slot itself stays for others).
  await tx.recruiterSlot.updateMany({ where: { bookedRoundId: { in: roundIds } }, data: { bookedRoundId: null, bookedAt: null } });
  await tx.emailLog.deleteMany({ where: inApps });
  await tx.notification.deleteMany({ where: inApps });
  await tx.proctoringChunk.deleteMany({ where: { attempt: { invite: inApps } } });
  await tx.proctoringEvent.deleteMany({ where: { attempt: { invite: inApps } } });
  await tx.assessmentAttempt.deleteMany({ where: { invite: inApps } });
  await tx.assessmentInvite.deleteMany({ where: inApps });
  await tx.technicalProjectAssessment.deleteMany({ where: inApps });
  await tx.rescheduleRequest.deleteMany({ where: { roundId: { in: roundIds } } });
  await tx.interviewSlot.deleteMany({ where: { roundId: { in: roundIds } } });
  await tx.interviewPanelist.deleteMany({ where: { roundId: { in: roundIds } } });
  await tx.interviewRound.deleteMany({ where: inApps });
  await tx.offer.deleteMany({ where: inApps });
  await tx.onboardingTask.deleteMany({ where: inApps });
  await tx.onboardingNegotiation.deleteMany({ where: inApps });
  await tx.employeePayroll.deleteMany({ where: inApps });
  await tx.joiningDetails.deleteMany({ where: inApps });
  await tx.applicationScore.deleteMany({ where: inApps });
  await tx.applicationAnswer.deleteMany({ where: inApps });
  await tx.eligibilityOverride.deleteMany({ where: inApps });
  await tx.applicationEvent.deleteMany({ where: inApps });
  await tx.application.deleteMany({ where: { id: { in: appIds } } });
}

/** Files linked to these applications / this person, so their bytes can be removed from storage too. */
async function filesOf(tenantId: string, userId: string, appIds: string[]) {
  const [apps, candidates, tasks, chunks, owned] = await Promise.all([
    prisma.application.findMany({ where: { id: { in: appIds } }, select: { resumeFileId: true } }),
    prisma.candidate.findMany({ where: { userId, tenantId }, select: { resumeFileId: true } }),
    prisma.onboardingTask.findMany({ where: { applicationId: { in: appIds } }, select: { fileId: true } }),
    prisma.proctoringChunk.findMany({ where: { attempt: { invite: { applicationId: { in: appIds } } } }, select: { fileId: true } }),
    prisma.fileObject.findMany({ where: { ownerUserId: userId, tenantId }, select: { id: true } }),
  ]);
  const ids = new Set<string>();
  for (const x of [...apps, ...candidates]) if (x.resumeFileId) ids.add(x.resumeFileId);
  for (const x of [...tasks, ...chunks]) if (x.fileId) ids.add(x.fileId);
  for (const x of owned) ids.add(x.id);
  if (!ids.size) return [];
  return prisma.fileObject.findMany({ where: { id: { in: [...ids] }, tenantId }, select: { id: true, storageKey: true } });
}

/**
 * Removes the candidate's entries from the JSON stores kept on disk for this company
 * (admin dashboard state, interview slot bookings, proctoring lab sessions).
 */
async function purgeJsonStores(tenantSlug: string, appIds: string[], candidateIds: string[], email: string | null) {
  const safe = tenantSlug.replace(/[^a-zA-Z0-9_-]/g, "_");
  const dir = env.STORAGE_DIR || "./storage";
  const files = [
    path.join(dir, `admin_state_${safe}.json`),
    path.join(dir, `interview_slots_${safe}.json`),
    path.resolve(process.cwd(), "storage", "tenants", tenantSlug, "interview-slots.json"),
    path.join(dir, "lab-sessions.json"),
  ];
  const ids = new Set([...appIds, ...candidateIds, ...candidateIds.map((c) => `cand_only_${c}`)]);
  const mail = (email ?? "").trim().toLowerCase();
  const KEY_FIELDS = ["id", "appId", "applicationId", "candidateId"];
  const MAIL_FIELDS = ["email", "candidateEmail", "bookedByEmail", "recipient"];
  const matches = (v: unknown): boolean => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return false;
    const o = v as Record<string, unknown>;
    if (KEY_FIELDS.some((k) => typeof o[k] === "string" && ids.has(o[k] as string))) return true;
    return Boolean(mail) && MAIL_FIELDS.some((k) => typeof o[k] === "string" && (o[k] as string).trim().toLowerCase() === mail);
  };
  /** Drops matching entries from arrays and maps, at any depth. A booked slot is freed rather than removed. */
  const clean = (v: unknown): { value: unknown; changed: boolean } => {
    if (Array.isArray(v)) {
      let changed = false;
      const out: unknown[] = [];
      for (const item of v) {
        if (matches(item)) {
          changed = true;
          continue;
        }
        const r = clean(item);
        changed ||= r.changed;
        out.push(r.value);
      }
      return { value: out, changed };
    }
    if (v && typeof v === "object") {
      let changed = false;
      const o: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v)) {
        if (ids.has(k) || (val && typeof val === "object" && !Array.isArray(val) && matches(val) && !("startsAt" in (val as object)))) {
          changed = true;
          continue;
        }
        const r = clean(val);
        changed ||= r.changed;
        o[k] = r.value;
      }
      return { value: o, changed };
    }
    return { value: v, changed: false };
  };
  for (const file of files) {
    try {
      const raw = await fs.readFile(file, "utf8");
      const r = clean(JSON.parse(raw));
      if (r.changed) await fs.writeFile(file, JSON.stringify(r.value, null, 2), "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") logger.warn({ err, file }, "Could not clean candidate data from a JSON store");
    }
  }
}

/**
 * Hard-deletes one candidate (a person) from this company: all their applications and everything
 * under them, their profile, files (rows and stored bytes), notifications, emails sent to them,
 * sign-in records and sessions, and the person's account unless they are also staff.
 */
export async function purgeCandidate(params: { tenantId: string; tenantSlug: string; userId: string }): Promise<PurgeResult> {
  const { tenantId, tenantSlug, userId } = params;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
  const email = user?.email?.trim().toLowerCase() ?? null;
  const candidates = await prisma.candidate.findMany({ where: { userId, tenantId }, select: { id: true } });
  const candidateIds = candidates.map((c) => c.id);
  const apps = await prisma.application.findMany({
    where: { tenantId, OR: [{ userId }, ...(candidateIds.length ? [{ candidateId: { in: candidateIds } }] : [])] },
    select: { id: true },
  });
  const appIds = apps.map((a) => a.id);
  const files = await filesOf(tenantId, userId, appIds);
  const isStaff = (await prisma.admin.count({ where: { userId } })) > 0;

  await prisma.$transaction(
    async (tx) => {
      await deleteApplicationsTx(tx, appIds);
      await tx.candidate.deleteMany({ where: { userId, tenantId } });
      await tx.notification.deleteMany({ where: { userId } });
      if (email) {
        await tx.emailLog.deleteMany({ where: { tenantId, recipient: { equals: email, mode: "insensitive" } } });
        await tx.employeePayroll.deleteMany({ where: { email: { equals: email, mode: "insensitive" } } });
      }
      await tx.employeePayroll.deleteMany({ where: { userId } });
      await tx.fileObject.deleteMany({ where: { id: { in: files.map((f) => f.id) } } });
      if (!isStaff) {
        await tx.session.deleteMany({ where: { userId } });
        await tx.passwordCredential.deleteMany({ where: { userId } });
        await tx.identity.deleteMany({ where: { userId } });
        if (email) {
          await tx.emailCode.deleteMany({ where: { email: { equals: email, mode: "insensitive" } } });
          await tx.linkIntent.deleteMany({ where: { email: { equals: email, mode: "insensitive" } } });
        }
        await tx.user.deleteMany({ where: { id: userId } });
      }
    },
    { timeout: 60_000 },
  );

  // Stored bytes (resumes, documents, proctoring recordings) go after the rows are gone.
  for (const f of files) {
    await storage.remove(f.storageKey).catch((err) => logger.warn({ err, fileId: f.id }, "Could not remove a stored file"));
  }
  await purgeJsonStores(tenantSlug, appIds, candidateIds, email);
  logger.info({ tenantId, applications: appIds.length, files: files.length, userDeleted: !isStaff }, "Candidate hard-deleted");
  return { applications: appIds.length, files: files.length, userDeleted: !isStaff };
}

/** Deletes a single application (and its files); the candidate stays. */
export async function purgeApplication(params: { tenantId: string; applicationId: string }) {
  const app = await prisma.application.findFirst({ where: { id: params.applicationId, tenantId: params.tenantId }, select: { id: true, userId: true, resumeFileId: true } });
  if (!app) return;
  const [tasks, chunks] = await Promise.all([
    prisma.onboardingTask.findMany({ where: { applicationId: app.id }, select: { fileId: true } }),
    prisma.proctoringChunk.findMany({ where: { attempt: { invite: { applicationId: app.id } } }, select: { fileId: true } }),
  ]);
  const candidateResume = await prisma.candidate.findMany({ where: { userId: app.userId, tenantId: params.tenantId }, select: { resumeFileId: true } });
  const keep = new Set(candidateResume.map((c) => c.resumeFileId).filter(Boolean));
  const fileIds = [app.resumeFileId, ...tasks.map((t) => t.fileId), ...chunks.map((c) => c.fileId)].filter((x): x is string => Boolean(x) && !keep.has(x));
  const files = fileIds.length ? await prisma.fileObject.findMany({ where: { id: { in: fileIds } }, select: { id: true, storageKey: true } }) : [];
  await prisma.$transaction(
    async (tx) => {
      await deleteApplicationsTx(tx, [app.id]);
      await tx.fileObject.deleteMany({ where: { id: { in: files.map((f) => f.id) } } });
    },
    { timeout: 60_000 },
  );
  for (const f of files) await storage.remove(f.storageKey).catch(() => undefined);
}
