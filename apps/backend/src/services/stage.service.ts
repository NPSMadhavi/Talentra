import { prisma, type ApplicationStage } from "@verity/db";
import type { PublicEventType } from "@verity/shared";
import { internalEvent, publishMilestone } from "./notification.service.js";

const ORDER: ApplicationStage[] = ["DRAFT", "SUBMITTED", "IN_REVIEW", "ASSESSMENT", "INTERVIEW", "OFFER", "ONBOARDING", "HIRED"];

const PUBLIC_FOR: Partial<Record<ApplicationStage, PublicEventType>> = {
  IN_REVIEW: "review_started",
  NOT_SELECTED: "application_closed",
  REJECTED: "application_closed",
  WITHDRAWN: "application_withdrawn",
  HIRED: "hired",
};

/** Move an application to a stage, recording an internal audit event and any public milestone. */
export async function changeStage(applicationId: string, to: ApplicationStage, actorUserId: string | null, note?: string) {
  const app = await prisma.application.findUniqueOrThrow({ where: { id: applicationId } });
  if (app.stage === to) return app;
  const closing = to === "NOT_SELECTED" || to === "REJECTED" || to === "WITHDRAWN";
  const updated = await prisma.application.update({
    where: { id: applicationId },
    data: { stage: to, closedAt: closing ? new Date() : null },
  });
  await internalEvent(applicationId, "stage_changed", { from: app.stage, to, note: note ?? null }, actorUserId);
  const publicType = PUBLIC_FOR[to];
  if (publicType) await publishMilestone({ applicationId, type: publicType, actorUserId });
  return updated;
}

const CLOSED_OR_HELD = new Set<ApplicationStage>(["ON_HOLD", "NOT_SELECTED", "REJECTED", "WITHDRAWN"]);

/** Advance only if the application is active and behind `to` (never reopens closed/held apps or moves backwards). */
export async function advanceTo(applicationId: string, to: ApplicationStage, actorUserId: string | null) {
  const app = await prisma.application.findUniqueOrThrow({ where: { id: applicationId } });
  if (CLOSED_OR_HELD.has(app.stage)) return app;
  const curIdx = ORDER.indexOf(app.stage);
  const targetIdx = ORDER.indexOf(to);
  if (curIdx >= 0 && targetIdx >= 0 && curIdx < targetIdx) return changeStage(applicationId, to, actorUserId);
  return app;
}
