import { prisma } from "@verity/db";
import { bookSlotSchema, rescheduleRequestSchema, type JoinTokenDto } from "@verity/shared";
import { type Request } from "express";
import { env } from "../config/env.js";
import { interviewDto } from "../serializers/candidate.serializer.js";
import { dispatchRound1IfWithinWindow } from "../services/automation.service.js";
import { interviewToken } from "../services/livekit.service.js";
import { emailRecruiters, internalEvent, publishMilestone } from "../services/notification.service.js";
import { ah, conflict, HttpError, notFound, parse } from "../utils/errors.js";
import { buildIcs } from "../utils/ics.js";
import { tenantOf, userOf } from "../utils/request.js";
import { addMs, formatInTimeZone, hours, minutes } from "../utils/time.js";

/** Candidates may change a booked time until this long before it starts. */
const CHANGE_CUTOFF = hours(12);
const LINK_OPEN_TTL_MS = 3 * 24 * 60 * 60 * 1000;

async function ownedRound(req: Request, id: string, markOpened = true) {
  const round = await prisma.interviewRound.findFirst({
    where: { id, application: { userId: userOf(req).id, tenantId: tenantOf(req).id } },
    include: { panelists: true, slots: true, application: { include: { job: true } } },
  });
  if (!round) throw notFound("interview");
  const now = new Date();
  const linkExpired =
    round.status !== "COMPLETED" &&
    round.status !== "CANCELLED" &&
    round.emailSentAt !== null &&
    round.candidateOpenedAt === null &&
    round.emailSentAt.getTime() + LINK_OPEN_TTL_MS <= now.getTime();
  if (linkExpired) throw new HttpError(410, "interview_link_expired");
  if (markOpened && round.candidateOpenedAt === null) {
    const openedAt = new Date();
    await prisma.interviewRound.updateMany({
      where: { id: round.id, candidateOpenedAt: null },
      data: { candidateOpenedAt: openedAt },
    });
    round.candidateOpenedAt = openedAt;
  }
  return round;
}

const total = (applicationId: string) => prisma.interviewRound.count({ where: { applicationId, status: { not: "CANCELLED" } } });

function icsFor(round: Awaited<ReturnType<typeof ownedRound>>, tenantName: string, tenantSlug: string) {
  return buildIcs({
    uid: `${round.id}@brutallyhired`,
    start: round.scheduledStart!,
    end: round.scheduledEnd!,
    title: `${round.title} — ${round.application.job.title}`,
    description: round.preparation ?? round.description ?? "",
    url: new URL(`/${tenantSlug}/applications/${round.applicationId}/interviews/${round.id}`, env.WEB_ORIGIN).toString(),
    organizer: tenantName,
  });
}

export const listInterviews = ah(async (req, res) => {
  const openedAt = new Date();
  const linkOpenedAfter = new Date(openedAt.getTime() - LINK_OPEN_TTL_MS);
  const application = await prisma.application.findFirst({
    where: { id: req.params.appId, userId: userOf(req).id, tenantId: tenantOf(req).id },
    select: { id: true },
  });
  if (application) {
    await prisma.interviewRound.updateMany({
      where: {
        applicationId: application.id,
        status: { notIn: ["COMPLETED", "CANCELLED"] },
        emailSentAt: { gt: linkOpenedAfter },
        candidateOpenedAt: null,
      },
      data: { candidateOpenedAt: openedAt },
    });
  }
  const rounds = await prisma.interviewRound.findMany({
    where: {
      applicationId: req.params.appId,
      status: { not: "CANCELLED" },
      application: { userId: userOf(req).id, tenantId: tenantOf(req).id },
    },
    include: { panelists: true, slots: true },
    orderBy: { sequence: "asc" },
  });
  res.json({ items: rounds.map((r) => interviewDto(r, rounds.length)) });
});

export const getInterview = ah(async (req, res) => {
  const round = await ownedRound(req, req.params.id!, true);
  res.json(interviewDto(round, await total(round.applicationId)));
});

export const bookSlot = ah(async (req, res) => {
  const round = await ownedRound(req, req.params.id!);
  const { slotId } = parse(bookSlotSchema, req.body);
  const now = new Date();
  const rescheduling = round.status === "SCHEDULED";
  if (round.status !== "AWAITING_BOOKING" && !rescheduling) throw conflict("interview_not_bookable");
  if (rescheduling && round.scheduledStart && round.scheduledStart.getTime() - now.getTime() < CHANGE_CUTOFF) {
    throw conflict("too_late_to_change");
  }
  const slot = round.slots.find((s) => s.id === slotId);
  if (!slot || slot.bookedAt || slot.startsAt < addMs(now, minutes(60))) throw conflict("slot_unavailable");

  await prisma.$transaction(async (tx) => {
    const taken = await tx.interviewSlot.updateMany({ where: { id: slot.id, bookedAt: null }, data: { bookedAt: now } });
    if (taken.count !== 1) throw conflict("slot_unavailable");
    if (rescheduling && round.scheduledStart) {
      await tx.interviewSlot.updateMany({ where: { roundId: round.id, startsAt: round.scheduledStart }, data: { bookedAt: null } });
    }
    await tx.interviewRound.update({
      where: { id: round.id },
      data: { status: "SCHEDULED", scheduledStart: slot.startsAt, scheduledEnd: addMs(slot.startsAt, minutes(round.durationMinutes)) },
    });
  });

  const updated = await ownedRound(req, round.id);
  const tenant = tenantOf(req);
  const slotEnd = addMs(slot.startsAt, minutes(round.durationMinutes));

  // Only the Round 1 slot is tied to an online assessment; later rounds are live interviews.
  if (round.sequence === 1) await ensureSlotAssessment(round, updated, slot.startsAt, slotEnd, tenant.id);
  // Round 2 is the live task: it opens for the booked slot only.
  if (round.sequence === 2) {
    await prisma.technicalProjectAssessment.updateMany({
      where: { applicationId: round.applicationId, status: "INVITED", submittedAt: null },
      data: { scheduledSlotStart: slot.startsAt, scheduledSlotEnd: slotEnd, dueAt: slotEnd },
    });
  }

  await publishMilestone({
    applicationId: round.applicationId,
    type: rescheduling ? "interview_rescheduled" : "interview_booked",
    data: { roundId: round.id, title: round.title, startsAt: updated.scheduledStart!.toISOString() },
    email: {
      vars: { roundTitle: round.title, startsAt: formatInTimeZone(updated.scheduledStart!, tenant.timezone) },
      attachments: [{ filename: "interview.ics", content: icsFor(updated, tenant.name, tenant.slug), contentType: "text/calendar" }],
    },
    path:
      round.sequence === 2
        ? `/${tenant.slug}/applications/${round.applicationId}/assessments/round-2?round=2`
        : `/${tenant.slug}/applications/${round.applicationId}/interviews/${round.id}`,
  });
  res.json(interviewDto(updated, await total(round.applicationId)));
});

export const requestReschedule = ah(async (req, res) => {
  const round = await ownedRound(req, req.params.id!);
  const { message } = parse(rescheduleRequestSchema, req.body);
  if (round.status === "COMPLETED" || round.status === "CANCELLED") throw conflict("interview_closed");
  await prisma.rescheduleRequest.create({ data: { roundId: round.id, message } });
  await internalEvent(round.applicationId, "reschedule_requested", { roundId: round.id }, userOf(req).id);
  const profile = await prisma.candidate.findUnique({
    where: { userId_tenantId: { userId: userOf(req).id, tenantId: tenantOf(req).id } },
  });
  await emailRecruiters(round.applicationId, "staff_reschedule_request", {
    candidateName: profile ? `${profile.firstName} ${profile.lastName}` : userOf(req).email,
    roundTitle: round.title,
    message,
  });
  res.status(202).json({ ok: true });
});

export const downloadCalendar = ah(async (req, res) => {
  const round = await ownedRound(req, req.params.id!);
  if (!round.scheduledStart) throw notFound("interview");
  const tenant = tenantOf(req);
  res.setHeader("content-type", "text/calendar; charset=utf-8");
  res.setHeader("content-disposition", 'attachment; filename="interview.ics"');
  res.send(icsFor(round, tenant.name, tenant.slug));
});

export const createJoinToken = ah(async (req, res) => {
  const round = await ownedRound(req, req.params.id!);
  if (round.status !== "SCHEDULED" || !round.scheduledStart || !round.scheduledEnd) throw conflict("interview_not_scheduled");
  const now = Date.now();
  const opens = round.scheduledStart.getTime() - minutes(env.INTERVIEW_JOIN_EARLY_MINUTES);
  const closes = round.scheduledEnd.getTime() + minutes(env.INTERVIEW_JOIN_LATE_MINUTES);
  if (now < opens) throw new HttpError(425, "join_not_open_yet");
  if (now > closes) throw conflict("join_window_closed");
  const user = userOf(req);
  const profile = await prisma.candidate.findUnique({
    where: { userId_tenantId: { userId: user.id, tenantId: tenantOf(req).id } },
  });
  const token: JoinTokenDto = await interviewToken({
    roomName: round.roomName,
    identity: `candidate:${user.id}`,
    name: profile ? `${profile.firstName} ${profile.lastName}` : (user.displayName ?? user.email),
    ttlSeconds: (closes - now) / 1000,
  });
  await internalEvent(round.applicationId, "interview_joined", { roundId: round.id }, user.id);
  res.json(token);
});

async function ensureSlotAssessment(
  round: Awaited<ReturnType<typeof ownedRound>>,
  updated: Awaited<ReturnType<typeof ownedRound>>,
  slotStart: Date,
  slotEnd: Date,
  tenantId: string,
) {
  const slot = { startsAt: slotStart };
  const tenant = { id: tenantId };
  const threeDaysDue = addMs(slotStart, 72 * 60 * 60_000);
  let invite = await prisma.assessmentInvite.findFirst({
    where: { applicationId: round.applicationId, roundNumber: round.sequence },
    orderBy: { createdAt: "desc" },
  });
  if (!invite) {
    const tmpl = await prisma.assessmentTemplate.create({
      data: {
        tenantId: tenant.id,
        title: round.title,
        description: round.description || "AI-evaluated assessment for your scheduled slot.",
        durationMinutes: round.durationMinutes,
        proctored: true,
        topics: [updated.application.job.title],
      },
    });
    invite = await prisma.assessmentInvite.create({
      data: {
        applicationId: round.applicationId,
        templateId: tmpl.id,
        roundNumber: round.sequence,
        scheduledSlotStart: slot.startsAt,
        scheduledSlotEnd: slotEnd,
        dueAt: threeDaysDue,
        status: "INVITED",
      },
    });
  } else {
    invite = await prisma.assessmentInvite.update({
      where: { id: invite.id },
      data: {
        scheduledSlotStart: slot.startsAt,
        scheduledSlotEnd: slotEnd,
        dueAt: threeDaysDue,
        emailSentAt: null,
      },
    });
  }
  void dispatchRound1IfWithinWindow(invite.id).catch(() => {});

}
