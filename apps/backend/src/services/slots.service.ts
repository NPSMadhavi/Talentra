import { prisma, type Prisma } from "@verity/db";
import { HttpError } from "../utils/errors.js";
import { addMs, minutes } from "../utils/time.js";
import { safeZone, zonedTime } from "./round2Automation.service.js";

/**
 * Recruiter-offered slots for the booked rounds (2 = live task, 3 = final interview).
 * Each RecruiterSlot row is one recruiter free for one candidate at one time, so a time offered by
 * N recruiters takes N candidates. Bookings are first come, first served, and a candidate can never
 * hold two rounds at overlapping times.
 */
// Recruiter slots are only for the final round (a live interview). Rounds 1 and 2 are run by the AI.
export const SLOT_ROUNDS = [3] as const;
export type SlotRound = (typeof SLOT_ROUNDS)[number];
// Only the final round is a live interview with a person; Rounds 1 and 2 are run by the AI.
export const usesRecruiterSlots = (sequence: number): sequence is SlotRound => sequence === 3;

export const ROUND_NAMES: Record<number, string> = { 1: "First Round", 2: "Second Round", 3: "Final Round" };

/** A candidate can't book a time starting sooner than this. */
export const BOOKING_LEAD_MS = minutes(60);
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
    select: { startsAt: true, endsAt: true, bookedRoundId: true },
    orderBy: { startsAt: "asc" },
  });
  const need = minutes(round.durationMinutes);
  const mine = await otherBookings(prisma, userId, tenantId, round.id);
  const byStart = new Map<number, { startsAt: Date; capacity: number; free: number }>();
  for (const r of rows) {
    if (r.endsAt.getTime() - r.startsAt.getTime() < need) continue; // too short for this round
    const key = r.startsAt.getTime();
    const g = byStart.get(key) ?? { startsAt: r.startsAt, capacity: 0, free: 0 };
    g.capacity += 1;
    if (!r.bookedRoundId) g.free += 1;
    byStart.set(key, g);
  }
  return [...byStart.values()].map((g) => {
    const endsAt = addMs(g.startsAt, need);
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
      where: { tenantId, sequence: round.sequence, startsAt, bookedRoundId: null, endsAt: { gte: endsAt } },
      orderBy: { createdAt: "asc" },
      include: { staff: { select: { displayName: true, email: true, admins: { where: { tenantId }, select: { displayName: true, title: true, role: true } } } } },
    });
    for (const offer of offers) {
      // A recruiter can't run two booked sessions at once (e.g. a live task and an interview).
      const busy = await tx.recruiterSlot.count({
        where: { staffUserId: offer.staffUserId, id: { not: offer.id }, bookedRoundId: { not: null }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
      });
      if (busy > 0) continue;
      // Conditional claim: if another candidate got this row first, try the next recruiter.
      const claimed = await tx.recruiterSlot.updateMany({ where: { id: offer.id, bookedRoundId: null }, data: { bookedRoundId: round.id, bookedAt: now } });
      if (claimed.count !== 1) continue;

      const staff = offer.staff.admins[0];
      const name = staff?.displayName || offer.staff.displayName || offer.staff.email;
      await tx.interviewPanelist.deleteMany({ where: { roundId: round.id } });
      await tx.interviewPanelist.create({
        data: { roundId: round.id, name, title: staff?.title || (staff?.role === "INTERVIEWER" ? "Interviewer" : "Recruiter"), staffUserId: offer.staffUserId },
      });
      await tx.interviewRound.update({
        where: { id: round.id },
        data: { status: "SCHEDULED", scheduledStart: startsAt, scheduledEnd: endsAt },
      });
      return { startsAt, endsAt, staffUserId: offer.staffUserId, staffName: name };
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
