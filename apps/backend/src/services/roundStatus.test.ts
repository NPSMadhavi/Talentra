import assert from "node:assert/strict";
import { test } from "node:test";
import { deriveRoundStatuses, outcomeOf, type RoundFacts } from "./roundStatus.service.js";
import { parseTimeId, slotStarts, timeId, zonedDateTime } from "./slots.service.js";

const base: RoundFacts = { stage: "ASSESSMENT", holdReason: null, r1: null, r2: null, r3: null };
const r1 = (decision: string | null): RoundFacts["r1"] => ({ exists: true, decision, decidedAt: null, score: 72, submittedAt: null });
const r2 = (projectStatus: string | null, decision: string | null = null): RoundFacts["r2"] => ({
  exists: true,
  projectStatus,
  decision,
  decidedAt: null,
  score: null,
  scheduledStart: null,
});
const r3 = (decision: string | null): RoundFacts["r3"] => ({ exists: true, status: "SCHEDULED", decision, decidedAt: null, score: null, scheduledStart: null });

const statuses = (f: RoundFacts) => deriveRoundStatuses(f).rounds.map((r) => r.status);

test("outcomeOf maps stored words to the four statuses", () => {
  assert.equal(outcomeOf("APPROVED"), "SELECTED");
  assert.equal(outcomeOf("HIRED"), "SELECTED");
  assert.equal(outcomeOf("PASSED"), "SELECTED");
  assert.equal(outcomeOf("REJECTED"), "REJECTED");
  assert.equal(outcomeOf("ON_HOLD"), "ON_HOLD");
  assert.equal(outcomeOf("PENDING"), null);
  assert.equal(outcomeOf(null), null);
});

test("a new candidate is in the First Round, all pending", () => {
  const o = deriveRoundStatuses(base);
  assert.equal(o.currentRound, 1);
  assert.deepEqual(statuses(base), ["PENDING", "PENDING", "PENDING"]);
  assert.equal(o.rounds[0]!.started, false);
  assert.equal(o.completed, false);
});

test("selecting round 1 moves the candidate to round 2", () => {
  const f = { ...base, stage: "INTERVIEW", r1: r1("APPROVED"), r2: r2("INVITED") };
  const o = deriveRoundStatuses(f);
  assert.equal(o.currentRound, 2);
  assert.deepEqual(statuses(f), ["SELECTED", "PENDING", "PENDING"]);
});

test("a later round existing implies earlier rounds were cleared (older data)", () => {
  const f = { ...base, stage: "INTERVIEW", r1: r1(null), r3: r3(null) };
  assert.deepEqual(statuses(f), ["SELECTED", "SELECTED", "PENDING"]);
  assert.equal(deriveRoundStatuses(f).currentRound, 3);
});

test("rejection at the current round shows on that round and closes", () => {
  const f = { ...base, stage: "REJECTED", r1: r1("APPROVED"), r2: r2("SUBMITTED") };
  const o = deriveRoundStatuses(f);
  assert.deepEqual(statuses(f), ["SELECTED", "REJECTED", "PENDING"]);
  assert.equal(o.currentRound, 2);
  assert.equal(o.currentStatus, "REJECTED");
  assert.equal(o.closed, true);
});

test("an application on hold shows On Hold on the started current round only", () => {
  const f = { ...base, stage: "ON_HOLD", r1: r1(null) };
  assert.deepEqual(statuses(f), ["ON_HOLD", "PENDING", "PENDING"]);
  const notStarted = { ...base, stage: "ON_HOLD" };
  assert.deepEqual(statuses(notStarted), ["PENDING", "PENDING", "PENDING"]);
});

test("final round selected / offer stage completes all rounds", () => {
  const f = { ...base, stage: "OFFER", r1: r1("APPROVED"), r2: r2("PASSED"), r3: r3(null) };
  const o = deriveRoundStatuses(f);
  assert.deepEqual(statuses(f), ["SELECTED", "SELECTED", "SELECTED"]);
  assert.equal(o.completed, true);
  assert.equal(o.currentRound, 3);
});

test("explicit decisions win over the project status", () => {
  const f = { ...base, stage: "INTERVIEW", r1: r1("APPROVED"), r2: r2("PASSED", "ON_HOLD") };
  assert.deepEqual(statuses(f), ["SELECTED", "ON_HOLD", "PENDING"]);
});

test("slotStarts makes whole consecutive slots with breaks", () => {
  const from = new Date("2027-01-04T04:30:00Z");
  const to = new Date("2027-01-04T07:30:00Z"); // 3 hours
  assert.deepEqual(
    slotStarts(from, to, 45, 15).map((d) => d.toISOString()),
    ["2027-01-04T04:30:00.000Z", "2027-01-04T05:30:00.000Z", "2027-01-04T06:30:00.000Z"],
  );
  assert.equal(slotStarts(from, to, 90).length, 2);
  assert.equal(slotStarts(from, new Date(from.getTime() + 30 * 60_000), 45).length, 0);
});

test("timeId round-trips and rejects junk", () => {
  const d = new Date("2027-01-04T05:30:00Z");
  assert.equal(parseTimeId(timeId(d))?.toISOString(), d.toISOString());
  assert.equal(parseTimeId("t_abc"), null);
  assert.equal(parseTimeId("cl_123"), null);
});

test("zonedDateTime reads a wall-clock time in the company time zone", () => {
  assert.equal(zonedDateTime("2027-01-04", "10:00", "Asia/Kolkata").toISOString(), "2027-01-04T04:30:00.000Z");
  assert.equal(zonedDateTime("2027-07-04", "10:00", "America/New_York").toISOString(), "2027-07-04T14:00:00.000Z");
});
