import { prisma, type Prisma } from "@verity/db";
import { logger } from "../utils/logger.js";
import { sendTrackedTemplate } from "./email.service.js";
import { internalEvent } from "./notification.service.js";

/** Number of major alerts after which an assessment is stopped and sent to HR review. */
export const MAX_PROCTORING_ALERTS = 5;

export type AlertSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface ProctoringAlertInput {
  eventType: string;
  description: string;
  severity: AlertSeverity;
  source: string;
}

export interface ProctoringAlertRecord extends ProctoringAlertInput {
  incidentNumber: number;
  at: string;
}

const SEVERITIES: AlertSeverity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

/** Validate and clamp an untrusted alert coming from the browser. */
export function sanitizeAlert(raw: unknown): ProctoringAlertInput | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const eventType = String(r.eventType ?? "").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 64);
  if (!eventType) return null;
  const sev = String(r.severity ?? "HIGH").toUpperCase() as AlertSeverity;
  return {
    eventType,
    description: String(r.description ?? eventType).slice(0, 500),
    severity: SEVERITIES.includes(sev) ? sev : "HIGH",
    source: String(r.source ?? "BROWSER").replace(/[^A-Z_]/gi, "").slice(0, 32) || "BROWSER",
  };
}

/** The candidate's running (unsubmitted) assessment attempt for this application, if any. */
async function activeAttempt(applicationId: string, attemptId?: string) {
  return prisma.assessmentAttempt.findFirst({
    where: {
      ...(attemptId ? { id: attemptId } : {}),
      submittedAt: null,
      invite: { applicationId, status: "IN_PROGRESS" },
    },
    orderBy: { startedAt: "desc" },
    select: { id: true, inviteId: true, invite: { select: { roundNumber: true } } },
  });
}

const ALERT_FILTER = { type: { startsWith: "alert:" } } as const;

/** Alerts recorded so far for one attempt (newest last). */
export async function listAttemptAlerts(attemptId: string): Promise<ProctoringAlertRecord[]> {
  const rows = await prisma.proctoringEvent.findMany({
    where: { attemptId, ...ALERT_FILTER },
    orderBy: { at: "asc" },
  });
  return rows.map((r, i) => {
    const d = (r.detail ?? {}) as Record<string, unknown>;
    return {
      incidentNumber: i + 1,
      eventType: r.type.slice("alert:".length),
      description: String(d.description ?? ""),
      severity: (String(d.severity ?? "HIGH") as AlertSeverity) || "HIGH",
      source: String(d.source ?? "BROWSER"),
      at: r.at.toISOString(),
    };
  });
}

/**
 * Persist one proctoring alert against the candidate's live attempt. When the attempt reaches
 * MAX_PROCTORING_ALERTS the assessment is stopped server-side and the application goes ON_HOLD
 * for HR review (never auto-rejected).
 */
export async function recordAlert(params: {
  applicationId: string;
  attemptId?: string;
  alert: ProctoringAlertInput;
}): Promise<{ recorded: boolean; alertCount: number; terminated: boolean; alerts: ProctoringAlertRecord[] }> {
  const attempt = await activeAttempt(params.applicationId, params.attemptId);
  if (!attempt) {
    // Round 2 workspace has no attempt row: keep alerts on the project record (locked to avoid lost updates).
    const r2Result = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`r2alert:${params.applicationId}`}))`;
      const project = await tx.technicalProjectAssessment.findUnique({ where: { applicationId: params.applicationId } });
      // Only a live task that is actually running can collect alerts.
      if (!project || project.status !== "IN_PROGRESS" || project.submittedAt) {
        return { recorded: false, alertCount: 0, terminated: false, alerts: [] as ProctoringAlertRecord[], projectId: null as string | null };
      }
      const meta = (project.submissionMeta ?? {}) as Record<string, unknown>;
      const prev = Array.isArray(meta.proctoringAlerts) ? (meta.proctoringAlerts as ProctoringAlertRecord[]) : [];
      if (prev.length >= MAX_PROCTORING_ALERTS) {
        return { recorded: false, alertCount: prev.length, terminated: true, alerts: prev, projectId: project.id };
      }
      const next = [...prev, { ...params.alert, incidentNumber: prev.length + 1, at: new Date().toISOString() }];
      const terminated = next.length >= MAX_PROCTORING_ALERTS;
      await tx.technicalProjectAssessment.update({
        where: { id: project.id },
        data: {
          ...(terminated ? { hrDecision: "ON_HOLD" } : {}),
          submissionMeta: { ...meta, proctoringAlerts: next } as unknown as Prisma.InputJsonValue,
        },
      });
      return { recorded: true, alertCount: next.length, terminated, alerts: next, projectId: project.id };
    });
    if (r2Result.terminated && r2Result.projectId) {
      await holdForProctoring(params.applicationId, r2Result.alerts);
    }
    return {
      recorded: r2Result.recorded,
      alertCount: r2Result.alertCount,
      terminated: r2Result.terminated,
      alerts: r2Result.alerts,
    };
  }

  const existing = await prisma.proctoringEvent.count({ where: { attemptId: attempt.id, ...ALERT_FILTER } });
  if (existing >= MAX_PROCTORING_ALERTS) {
    return { recorded: false, alertCount: existing, terminated: true, alerts: await listAttemptAlerts(attempt.id) };
  }

  await prisma.proctoringEvent.create({
    data: {
      attemptId: attempt.id,
      type: `alert:${params.alert.eventType}`,
      at: new Date(),
      detail: {
        description: params.alert.description,
        severity: params.alert.severity,
        source: params.alert.source,
      },
    },
  });

  const alerts = await listAttemptAlerts(attempt.id);
  const terminated = alerts.length >= MAX_PROCTORING_ALERTS;
  if (terminated) {
    await prisma.assessmentInvite.update({ where: { id: attempt.inviteId }, data: { hrReviewStatus: "ON_HOLD" } });
    await holdForProctoring(params.applicationId, alerts);
  }
  return { recorded: true, alertCount: alerts.length, terminated, alerts };
}

async function holdForProctoring(applicationId: string, alerts: ProctoringAlertRecord[]) {
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { user: true, job: true, tenant: true },
  });
  if (!app || app.stage === "ON_HOLD") return;

  const holdReason = `Assessment stopped after ${alerts.length} proctoring alerts: ${alerts
    .map((a) => a.description)
    .join(" | ")
    .slice(0, 900)}`;
  await prisma.application.update({ where: { id: app.id }, data: { stage: "ON_HOLD", holdReason } });
  await internalEvent(app.id, "on_hold", { reason: holdReason, proctoringAlerts: alerts.length }, app.userId);

  void sendTrackedTemplate({
    tenantId: app.tenantId,
    applicationId: app.id,
    to: app.user.email,
    template: "screening_on_hold",
    tenant: app.tenant,
    vars: { jobTitle: app.job.title, reason: "Your assessment was paused after repeated proctoring alerts and is now with the hiring team for review." },
    path: `/${app.tenant.slug}/applications/${app.id}`,
    dedupKey: `proctoring-hold-${app.id}`,
  }).catch((err) => logger.warn({ err, applicationId: app.id }, "Proctoring hold email failed"));
}

/** Staff view: every alert across all of an application's attempts and its Round 2 project. */
export async function alertsForApplication(applicationId: string) {
  const attempts = await prisma.assessmentAttempt.findMany({
    where: { invite: { applicationId } },
    orderBy: { startedAt: "asc" },
    select: { id: true, invite: { select: { roundNumber: true } } },
  });
  const rounds = await Promise.all(
    attempts.map(async (a) => ({ roundNumber: a.invite.roundNumber, attemptId: a.id, alerts: await listAttemptAlerts(a.id) })),
  );
  const project = await prisma.technicalProjectAssessment.findUnique({
    where: { applicationId },
    select: { submissionMeta: true },
  });
  const meta = (project?.submissionMeta ?? {}) as Record<string, unknown>;
  if (Array.isArray(meta.proctoringAlerts) && meta.proctoringAlerts.length) {
    rounds.push({ roundNumber: 2, attemptId: "", alerts: meta.proctoringAlerts as ProctoringAlertRecord[] });
  }
  const total = rounds.reduce((n, r) => n + r.alerts.length, 0);
  return { applicationId, total, rounds };
}
