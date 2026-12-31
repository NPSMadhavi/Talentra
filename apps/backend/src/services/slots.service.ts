import { prisma, type Prisma } from "@verity/db";
import { HttpError } from "../utils/errors.js";
import { addMs, minutes } from "../utils/time.js";
import { safeZone, zonedTime } from "./round2Automation.service.js";
import { DEFAULT_PIPELINE, isLegacyLiveTaskBooking } from "./pipeline.service.js";

/**
 * Recruiter-offered slots for the live-interview rounds of the hiring pipeline (RecruiterSlot.sequence =
 * the round's position).
 * Each RecruiterSlot row is one recruiter free for one candidate at one time, so a time offered by
 * N recruiters takes N candidates. Bookings are first come, first served, and a candidate can never
 * hold two rounds at overlapping times.
 */
/** Live-interview rounds are booked from recruiter slots; AI rounds (assessment, live task) are not. */
export const usesRecruiterSlots = (round: { sequence: number; roomName?: string | null }): boolean =>
  round.sequence >= 2 && !isLegacyLiveTaskBooking(round);

/**
 * The interview rounds recruiters can offer slots for: every live-interview position in this company's
 * job pipelines (jobs without saved rounds use the default, whose final interview is round 3).
 */
export async function interviewRoundOptions(tenantId: string): Promise<{ round: number; name: string; durationMinutes: number }[]> {
  const [rows, jobsWithout] = await Promise.all([
    prisma.jobRound.findMany({
      where: { kind: "LIVE_INTERVIEW", job: { tenantId } },
      select: { position: true, name: true, durationMinutes: true },
      orderBy: [{ position: "asc" }],
    }),
    prisma.job.count({ where: { tenantId, rounds: { none: {} } } }),
  ]);
  const all = [...rows];
  if (jobsWithout > 0 || rows.length === 0) {
    const def = DEFAULT_PIPELINE.find((r) => r.kind === "LIVE_INTERVIEW")!;
    all.push({ position: def.position, name: def.name, durationMinutes: def.durationMinutes });
  }
  const byPos = new Map<number, { round: number; names: Set<string>; durationMinutes: number }>();
  for (const r of all) {
    const e = byPos.get(r.position) ?? { round: r.position, names: new Set<string>(), durationMinutes: r.durationMinutes };
    e.names.add(r.name);
    byPos.set(r.position, e);
  }
  return [...byPos.values()]
    .sort((a, b) => a.round - b.round)
    .map((e) => ({ round: e.round, name: [...e.names].slice(0, 2).join(" / ") + (e.names.size > 2 ? " …" : ""), durationMinutes: e.durationMinutes }));
}

/** A candidate can't book a time starting sooner than this. */
export const BOOKING_LEAD_MS = minutes(5);
const HORIZON_DAYS = 30;

export type UnavailableReason = "FULL" | "CLASH";
export interface SlotTime {
  id: string;
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  free: number;
  available: boolean;
  reason?: UnavailableReason;
}

export const timeId = (d: Date) => `t_${d.getTime()}`;
export function parseTimeId(id: string): Date | null {
  const m = /^t_(\d{10,15})$/.exec(id);
  return m ? new Date(Number(m[1])) : null;
}

const overlaps = (aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) => aStart < bEnd && bStart < aEnd;

type RoundLite = { id: string; sequence: number; durationMinutes: number; applicationId: string };

async function ownerOf(applicationId: string) {
  return prisma.application.findUniqueOrThrow({ where: { id: applicationId }, select: { tenantId: true, userId: true } });
}

/** The candidate's other booked rounds (any application in this company). */
async function otherBookings(db: Prisma.TransactionClient | typeof prisma, userId: string, tenantId: string, roundId: string) {
  const rows = await db.interviewRound.findMany({
    where: {
      id: { not: roundId },
      status: "SCHEDULED",
      scheduledStart: { not: null },
      application: { userId, tenantId },
    },
    select: { title: true, scheduledStart: true, scheduledEnd: true, durationMinutes: true },
  });
  return rows.map((r) => ({
    title: r.title,
    start: r.scheduledStart!,
    end: r.scheduledEnd ?? addMs(r.scheduledStart!, minutes(r.durationMinutes)),
  }));
}

/** Every time on offer for this round, with whether this candidate can take it and why not. */
export async function candidateTimes(round: RoundLite, now = new Date()): Promise<SlotTime[]> {
  const { tenantId, userId } = await ownerOf(round.applicationId);
  const rows = await prisma.recruiterSlot.findMany({
    where: {
      tenantId,
      sequence: round.sequence,
      startsAt: { gt: addMs(now, BOOKING_LEAD_MS), lt: addMs(now, minutes(60 * 24 * HORIZON_DAYS)) },
    },
    select: { id: true, staffUserId: true, startsAt: true, endsAt: true, bookedRoundId: true },
    orderBy: { startsAt: "asc" },
  });
  const staffIds = [...new Set(rows.map((r) => r.staffUserId))];
  const minStart = rows[0]?.startsAt ?? now;
  const maxEnd = rows.reduce((m, r) => (r.endsAt > m ? r.endsAt : m), now);
  const staffBusy =
    staffIds.length > 0 && rows.length > 0
      ? await prisma.recruiterSlot.findMany({
          where: {
            staffUserId: { in: staffIds },
            bookedRoundId: { not: null },
            startsAt: { lt: maxEnd },
            endsAt: { gt: minStart },
          },
          select: { id: true, staffUserId: true, startsAt: true, endsAt: true },
        })
      : [];
  const need = minutes(round.durationMinutes);
  const mine = await otherBookings(prisma, userId, tenantId, round.id);
  const byStart = new Map<number, { startsAt: Date; endsAt: Date; capacity: number; free: number }>();
  for (const r of rows) {
    if (r.endsAt.getTime() <= r.startsAt.getTime()) continue;
    const key = r.startsAt.getTime();
    const slotEnd = r.endsAt.getTime() - r.startsAt.getTime() < need ? r.endsAt : addMs(r.startsAt, need);
    const g = byStart.get(key) ?? { startsAt: r.startsAt, endsAt: slotEnd, capacity: 0, free: 0 };
    if (slotEnd.getTime() > g.endsAt.getTime()) g.endsAt = slotEnd;
    g.capacity += 1;
    const busyElsewhere =
      !r.bookedRoundId &&
      staffBusy.some((b) => b.staffUserId === r.staffUserId && b.id !== r.id && overlaps(r.startsAt, slotEnd, b.startsAt, b.endsAt));
    if (!r.bookedRoundId && !busyElsewhere) g.free += 1;
    byStart.set(key, g);
  }
  return [...byStart.values()].map((g) => {
    const endsAt = g.endsAt;
    const clash = mine.some((b) => overlaps(g.startsAt, endsAt, b.start, b.end));
    const reason: UnavailableReason | undefined = clash ? "CLASH" : g.free === 0 ? "FULL" : undefined;
    return { id: timeId(g.startsAt), startsAt: g.startsAt, endsAt, capacity: g.capacity, free: g.free, available: !reason, reason };
  });
}

/**
 * Books one free recruiter at `startsAt` for this round (first come, first served) and schedules the round.
 * Rescheduling releases the previous slot in the same transaction.
 */
export async function bookRecruiterTime(round: RoundLite, startsAt: Date, now = new Date()) {
  if (startsAt.getTime() < now.getTime() + BOOKING_LEAD_MS) {
    throw new HttpError(409, "slot_unavailable", "That time is too soon to book. Please pick a later time.");
  }
  const { tenantId, userId } = await ownerOf(round.applicationId);
  const endsAt = addMs(startsAt, minutes(round.durationMinutes));

  return prisma.$transaction(async (tx) => {
    // One booking at a time per candidate, so two tabs can't book overlapping rounds.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`book:${tenantId}:${userId}`}))`;
    const clash = (await otherBookings(tx, userId, tenantId, round.id)).find((b) => overlaps(startsAt, endsAt, b.start, b.end));
    if (clash) {
      throw new HttpError(409, "time_clash", `You already have “${clash.title}” booked at that time. Please pick a different time.`);
    }
    await tx.recruiterSlot.updateMany({ where: { bookedRoundId: round.id }, data: { bookedRoundId: null, bookedAt: null } });

    const offers = await tx.recruiterSlot.findMany({
      where: { tenantId, sequence: round.sequence, startsAt, bookedRoundId: null },
      orderBy: { createdAt: "asc" },
      include: { staff: { select: { displayName: true, email: true, admins: { where: { tenantId }, select: { displayName: true, title: true, role: true } } } } },
    });
    for (const offer of offers) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`slot:${offer.staffUserId}`}))`;
      const actualEnd = offer.endsAt.getTime() < endsAt.getTime() ? offer.endsAt : endsAt;
      // A recruiter can't run two booked sessions at once (e.g. a live task and an interview).
      const busy = await tx.recruiterSlot.count({
        where: { staffUserId: offer.staffUserId, id: { not: offer.id }, bookedRoundId: { not: null }, startsAt: { lt: actualEnd }, endsAt: { gt: startsAt } },
      });
      if (busy > 0) continue;
      // Conditional claim: if another candidate got this row first, try the next recruiter.
      const claimed = await tx.recruiterSlot.updateMany({ where: { id: offer.id, bookedRoundId: null }, data: { bookedRoundId: round.id, bookedAt: now } });
      if (claimed.count !== 1) continue;

      // Claim this seat for the candidate WITHOUT pre-assigning a specific recruiter.
      // Recruiters pick which interview to join in the Interviews tab at the time of the slot.
      await tx.interviewPanelist.deleteMany({ where: { roundId: round.id } });
      await tx.interviewRound.update({
        where: { id: round.id },
        data: { status: "SCHEDULED", scheduledStart: startsAt, scheduledEnd: actualEnd },
      });
      const admin = offer.staff.admins[0];
      return {
        startsAt,
        endsAt: actualEnd,
        staffUserId: offer.staffUserId,
        staffName: admin?.displayName || offer.staff.displayName || offer.staff.email,
      };
    }
    throw new HttpError(409, "slot_full", "That time was just taken by another candidate. Please pick another time.");
  });
}

/** Frees the recruiter slot held by a round (cancelled or reset). */
export async function releaseRoundSlot(roundId: string) {
  await prisma.recruiterSlot.updateMany({ where: { bookedRoundId: roundId }, data: { bookedRoundId: null, bookedAt: null } });
}

/** Calendar date + HH:mm in the company's zone → UTC instant. */
export function zonedDateTime(ymd: string, hhmm: string, timeZone: string | null | undefined): Date {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const [h, min] = hhmm.split(":").map(Number) as [number, number];
  return zonedTime(y, m - 1, d, h, min, safeZone(timeZone));
}

/** Consecutive slot starts between `from` and `to` (exclusive of a partial last slot). */
export function slotStarts(from: Date, to: Date, slotMinutes: number, gapMinutes = 0): Date[] {
  const out: Date[] = [];
  const step = minutes(slotMinutes + gapMinutes);
  for (let t = from.getTime(); t + minutes(slotMinutes) <= to.getTime(); t += step) out.push(new Date(t));
  return out;
}
