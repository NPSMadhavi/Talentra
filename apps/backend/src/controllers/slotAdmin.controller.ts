import { prisma } from "@verity/db";
import { z } from "zod";
import { interviewRoundOptions, slotStarts, zonedDateTime } from "../services/slots.service.js";
import { isLegacyLiveTaskBooking, liveTaskPosition, pipelinesFor } from "../services/pipeline.service.js";
import { ah, HttpError, notFound, parse } from "../utils/errors.js";
import { tenantOf, userOf } from "../utils/request.js";
import { addMs, days, minutes } from "../utils/time.js";

// Slots are for live-interview rounds (position 2 onwards); round 1 is always the AI assessment.
const roundParam = z.coerce.number().int().min(2, "Slots are only for live-interview rounds").max(8);

async function staffDirectory(tenantId: string) {
  const staff = await prisma.admin.findMany({
    where: { tenantId, isActive: true },
    select: { userId: true, displayName: true, email: true, role: true, title: true },
    orderBy: { createdAt: "asc" },
  });
  return staff.map((s) => ({ userId: s.userId, name: s.displayName || s.email, email: s.email, role: s.role, title: s.title }));
}

/**
 * GET /admin/slots?round=2|3 — every offered time for the round (yesterday → 30 days), grouped by start,
 * with which recruiter offers it and who booked it (in booking order), plus candidates still waiting to book.
 */
export const listSlots = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const options = await interviewRoundOptions(tenant.id);
  const sequence = parse(roundParam, req.query.round ?? options[options.length - 1]?.round ?? 3);
  const option = options.find((o) => o.round === sequence);
  const now = new Date();
  const me = userOf(req).id;
  const [rows, staff, waiting, meUser] = await Promise.all([
    prisma.recruiterSlot.findMany({
      where: { tenantId: tenant.id, sequence, startsAt: { gte: addMs(now, -days(1)), lte: addMs(now, days(30)) } },
      orderBy: [{ startsAt: "asc" }, { bookedAt: "asc" }, { createdAt: "asc" }],
      include: {
        bookedRound: {
          select: {
            id: true,
            status: true,
            hrDecision: true,
            panelists: { select: { name: true, staffUserId: true } },
            application: {
              select: {
                id: true,
                reference: true,
                job: { select: { title: true } },
                user: { select: { email: true, displayName: true } },
                candidate: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
      },
    }),
    staffDirectory(tenant.id),
    prisma.interviewRound.findMany({
      where: { sequence, status: "AWAITING_BOOKING", application: { tenantId: tenant.id, stage: { notIn: ["REJECTED", "NOT_SELECTED", "WITHDRAWN"] } } },
      select: {
        id: true,
        bookByAt: true,
        createdAt: true,
        application: {
          select: {
            id: true,
            job: { select: { title: true } },
            user: { select: { email: true, displayName: true } },
            candidate: { select: { firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findUnique({ where: { id: me }, select: { timezone: true } }),
  ]);
  const nameOf = (a: { user: { email: string; displayName: string | null }; candidate: { firstName: string; lastName: string } | null }) =>
    [a.candidate?.firstName, a.candidate?.lastName].filter(Boolean).join(" ") || a.user.displayName || a.user.email;
  const staffName = new Map(staff.map((s) => [s.userId, s.name]));

  const groups = new Map<number, { startsAt: string; slots: unknown[]; capacity: number; booked: number }>();
  for (const r of rows) {
    const key = r.startsAt.getTime();
    const g = groups.get(key) ?? { startsAt: r.startsAt.toISOString(), slots: [], capacity: 0, booked: 0 };
    g.capacity += 1;
    if (r.bookedRound) g.booked += 1;
    g.slots.push({
      id: r.id,
      endsAt: r.endsAt.toISOString(),
      staffUserId: r.staffUserId,
      staffName: staffName.get(r.staffUserId) ?? "Former team member",
      booked: r.bookedRound
        ? {
            roundId: r.bookedRound.id,
            roundStatus: r.bookedRound.status,
            applicationId: r.bookedRound.application.id,
            reference: r.bookedRound.application.reference,
            candidateName: nameOf(r.bookedRound.application),
            email: r.bookedRound.application.user.email,
            jobTitle: r.bookedRound.application.job.title,
            bookedAt: r.bookedAt?.toISOString() ?? null,
            assignedInterviewer: r.bookedRound.panelists[0]?.name ?? null,
          }
        : null,
    });
    groups.set(key, g);
  }

  res.json({
    round: sequence,
    roundName: option?.name ?? `Round ${sequence}`,
    rounds: options,
    timezone: tenant.timezone,
    myTimezone: meUser?.timezone ?? null,
    defaultSlotMinutes: option?.durationMinutes ?? 45,
    staff,
    me,
    canManageOthers: req.staff?.role === "ADMIN",
    times: [...groups.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, g]) => g),
    waiting: waiting.map((w) => ({
      roundId: w.id,
      applicationId: w.application.id,
      candidateName: nameOf(w.application),
      email: w.application.user.email,
      jobTitle: w.application.job.title,
      waitingSince: w.createdAt.toISOString(),
      bookByAt: w.bookByAt?.toISOString() ?? null,
    })),
  });
});

const ianaZone = z.string().trim().min(1).max(64).refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: "Pick a valid IANA timezone" },
);

const createSlotsSchema = z
  .object({
    round: roundParam,
    staffUserIds: z.array(z.string().min(1).max(64)).min(1).max(50).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a start time"),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick an end time"),
    slotMinutes: z.coerce.number().int().min(15).max(240).optional(),
    gapMinutes: z.coerce.number().int().min(0).max(120).default(0),
    timeZone: ianaZone.optional(),
  })
  .refine((v) => v.endTime > v.startTime, { message: "End time must be after the start time", path: ["endTime"] });

/**
 * POST /admin/slots — a recruiter offers consecutive slots on one day (e.g. 10:00–13:00 in 45-minute slots).
 * Admins can add slots for several recruiters at once; others only for themselves.
 * Times that overlap the recruiter's existing slots are skipped.
 */
export const createSlots = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const me = userOf(req).id;
  const input = parse(createSlotsSchema, req.body);
  const isAdmin = req.staff?.role === "ADMIN";
  const staffIds = [...new Set(input.staffUserIds ?? [me])];
  if (!isAdmin && staffIds.some((id) => id !== me)) {
    throw new HttpError(403, "forbidden", "Only admins can add slots for other recruiters.");
  }
  const active = new Set((await staffDirectory(tenant.id)).map((s) => s.userId));
  const unknown = staffIds.filter((id) => !active.has(id));
  if (unknown.length) throw new HttpError(400, "unknown_staff", "Pick active team members only.");

  const slotMinutes =
    input.slotMinutes ?? (await interviewRoundOptions(tenant.id)).find((o) => o.round === input.round)?.durationMinutes ?? 45;
  const meUser = await prisma.user.findUnique({ where: { id: me }, select: { timezone: true } });
  const effectiveZone = input.timeZone ?? meUser?.timezone ?? tenant.timezone;
  const nowMs = Date.now();
  const from = zonedDateTime(input.date, input.startTime, effectiveZone);
  const to = zonedDateTime(input.date, input.endTime, effectiveZone);
  if (to.getTime() <= nowMs) throw new HttpError(400, "slot_in_past", "Pick an end time in the future.");
  if (from.getTime() > nowMs + days(60)) throw new HttpError(400, "slot_too_far", "Add slots up to 60 days ahead.");
  const allStarts = slotStarts(from, to, slotMinutes, input.gapMinutes);
  if (allStarts.length === 0) {
    throw new HttpError(400, "window_too_short", `The window is shorter than one ${slotMinutes}-minute slot.`);
  }
  const starts = allStarts.filter((s) => s.getTime() > nowMs);
  if (starts.length === 0) {
    throw new HttpError(400, "slot_in_past", "No upcoming slots left in that time window. Pick a later end time.");
  }

  let created = 0;
  let skipped = 0;
  for (const staffUserId of staffIds) {
    // Existing slots of this recruiter on that day (any round), to avoid double-booking them.
    const existing = await prisma.recruiterSlot.findMany({
      where: { staffUserId, startsAt: { lt: to }, endsAt: { gt: from } },
      select: { startsAt: true, endsAt: true },
    });
    const fresh = starts
      .map((s) => ({ startsAt: s, endsAt: addMs(s, minutes(slotMinutes)) }))
      .filter((s) => !existing.some((e) => s.startsAt < e.endsAt && e.startsAt < s.endsAt));
    skipped += starts.length - fresh.length;
    if (fresh.length) {
      const r = await prisma.recruiterSlot.createMany({
        data: fresh.map((s) => ({ tenantId: tenant.id, sequence: input.round, staffUserId, startsAt: s.startsAt, endsAt: s.endsAt, createdById: me })),
        skipDuplicates: true,
      });
      created += r.count;
      skipped += fresh.length - r.count;
    }
  }
  res.status(201).json({ ok: true, created, skipped, slotMinutes });
});

/** DELETE /admin/slots/:id — remove an unbooked slot (your own, or anyone's if you're an admin). */
export const deleteSlot = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const slot = await prisma.recruiterSlot.findFirst({ where: { id: req.params.id, tenantId: tenant.id } });
  if (!slot) throw notFound("slot");
  if (slot.staffUserId !== userOf(req).id && req.staff?.role !== "ADMIN") {
    throw new HttpError(403, "forbidden", "You can only remove your own slots.");
  }
  if (slot.bookedRoundId) {
    throw new HttpError(409, "slot_booked", "A candidate has booked this slot. Cancel or reschedule their interview first.");
  }
  const removed = await prisma.recruiterSlot.deleteMany({ where: { id: slot.id, bookedRoundId: null } });
  if (removed.count !== 1) throw new HttpError(409, "slot_booked", "A candidate just booked this slot.");
  res.status(204).end();
});

/**
 * GET /admin/slots/schedule — when each candidate takes or took each round:
 * Round 1 (AI assessment) and Round 2 (AI live task) times, and the final-round times they booked.
 */
export const listRoundSchedule = ah(async (req, res) => {
  const tenant = tenantOf(req);
  const since = addMs(new Date(), -days(14));
  const appSelect = {
    id: true,
    job: { select: { title: true } },
    user: { select: { email: true, displayName: true } },
    candidate: { select: { firstName: true, lastName: true } },
  } as const;
  const [r1, r2, r3, staff] = await Promise.all([
    prisma.assessmentInvite.findMany({
      where: { application: { tenantId: tenant.id }, OR: [{ dueAt: { gte: since } }, { attempt: { submittedAt: { gte: since } } }] },
      select: {
        id: true, status: true, scheduledSlotStart: true, dueAt: true, createdAt: true,
        attempt: { select: { startedAt: true, submittedAt: true } },
        application: { select: appSelect },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.technicalProjectAssessment.findMany({
      where: { tenantId: tenant.id, OR: [{ dueAt: { gte: since } }, { submittedAt: { gte: since } }, { dueAt: null }] },
      select: {
        id: true, status: true, startedAt: true, submittedAt: true, dueAt: true, durationMinutes: true, createdAt: true,
        application: { select: appSelect },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.interviewRound.findMany({
      where: {
        sequence: { gte: 2 },
        application: { tenantId: tenant.id },
        OR: [{ status: "AWAITING_BOOKING" }, { scheduledStart: { gte: since } }],
        status: { not: "CANCELLED" },
      },
      select: {
        id: true, sequence: true, roomName: true, title: true, status: true, scheduledStart: true, scheduledEnd: true, bookByAt: true,
        panelists: { select: { name: true, staffUserId: true } },
        recruiterSlot: { select: { staffUserId: true, bookedAt: true } },
        application: { select: appSelect },
      },
      orderBy: [{ scheduledStart: "asc" }],
      take: 200,
    }),
    staffDirectory(tenant.id),
  ]);
  const nameOf = (a: { user: { email: string; displayName: string | null }; candidate: { firstName: string; lastName: string } | null }) =>
    [a.candidate?.firstName, a.candidate?.lastName].filter(Boolean).join(" ") || a.user.displayName || a.user.email;
  const who = (a: Parameters<typeof nameOf>[0] & { id: string; job: { title: string } }) => ({
    applicationId: a.id, candidateName: nameOf(a), email: a.user.email, jobTitle: a.job.title,
  });
  const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
  const staffName = new Map(staff.map((s) => [s.userId, s.name]));
  const interviews = r3.filter((r) => !isLegacyLiveTaskBooking(r));
  const options = await interviewRoundOptions(tenant.id);
  const positions = [...new Set([...options.map((o) => o.round), ...interviews.map((r) => r.sequence)])].sort((a, b) => a - b);
  // The live task's position is usually 2; show it where most of this company's pipelines put it.
  const taskPositions = (
    await pipelinesFor(
      await prisma.application.findMany({
        where: { id: { in: r2.map((p) => p.application.id) } },
        select: { id: true, jobId: true, pipeline: true },
      }),
    )
  );
  const taskPos = (appId: string) => liveTaskPosition(taskPositions.get(appId) ?? []) ?? 2;
  const commonTaskPos = r2.length ? taskPos(r2[0]!.application.id) : 2;
  res.json({
    timezone: tenant.timezone,
    myTimezone: (await prisma.user.findUnique({ where: { id: userOf(req).id }, select: { timezone: true } }))?.timezone ?? null,
    rounds: [
      {
        round: 1,
        name: "First Round · AI assessment",
        booking: "Instant (no slot)",
        items: r1.map((i) => ({
          id: i.id, ...who(i.application), status: i.status,
          startsAt: iso(i.attempt?.startedAt ?? i.scheduledSlotStart), endsAt: iso(i.attempt?.submittedAt), dueAt: iso(i.dueAt), interviewer: null,
        })),
      },
      {
        round: commonTaskPos,
        name: "AI live task",
        booking: "Candidate starts any time before the due date (no slot)",
        items: r2.map((p) => ({
          id: p.id, ...who(p.application), status: p.status, round: taskPos(p.application.id),
          startsAt: iso(p.startedAt), endsAt: iso(p.submittedAt), dueAt: iso(p.dueAt), interviewer: null,
        })),
      },
      ...positions.map((pos) => ({
        round: pos,
        name: `${options.find((o) => o.round === pos)?.name ?? `Round ${pos}`} · Live interview`,
        booking: "Booked from recruiter slots",
        items: interviews
          .filter((r) => r.sequence === pos)
          .map((r) => ({
            id: r.id, ...who(r.application), status: r.status, title: r.title,
            startsAt: iso(r.scheduledStart), endsAt: iso(r.scheduledEnd), dueAt: iso(r.bookByAt),
            interviewer: r.panelists[0]?.name ?? null,
          })),
      })),
    ],
  });
});
