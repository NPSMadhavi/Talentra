import assert from "node:assert/strict";
import { test } from "node:test";
import { deriveRoundStatuses, outcomeOf, type RoundFacts } from "./roundStatus.service.js";
import { parseTimeId, slotStarts, timeId, zonedDateTime } from "./slots.service.js";

import { DEFAULT_PIPELINE, normalisePipeline } from "./pipeline.service.js";

type Fact = NonNullable<RoundFacts["rounds"][number]>;
type Legacy = { stage: string; holdReason: string | null; r1: Fact | null; r2: Fact | null; r3: Fact | null };
const base: Legacy = { stage: "ASSESSMENT", holdReason: null, r1: null, r2: null, r3: null };
const r1 = (decision: string | null): Fact => ({ exists: true, decision, decidedAt: null, score: 72, scheduledStart: null });
const r2 = (projectStatus: string | null, decision: string | null = null): Fact => ({
  exists: true,
  projectStatus,
  decision,
  decidedAt: null,
  score: null,
  scheduledStart: null,
});
const r3 = (decision: string | null): Fact => ({ exists: true, decision, decidedAt: null, score: null, scheduledStart: null });
/** The default three-round pipeline, as the tests were first written. */
const facts = (f: Legacy): RoundFacts => ({ stage: f.stage, holdReason: f.holdReason, pipeline: DEFAULT_PIPELINE, rounds: [f.r1, f.r2, f.r3] });

const statuses = (f: Legacy) => deriveRoundStatuses(facts(f)).rounds.map((r) => r.status);
const derive = (f: Legacy) => deriveRoundStatuses(facts(f));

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
  const o = derive(base);
  assert.equal(o.currentRound, 1);
  assert.deepEqual(statuses(base), ["PENDING", "PENDING", "PENDING"]);
  assert.equal(o.rounds[0]!.started, false);
  assert.equal(o.completed, false);
});

test("selecting round 1 moves the candidate to round 2", () => {
  const f = { ...base, stage: "INTERVIEW", r1: r1("APPROVED"), r2: r2("INVITED") };
  const o = derive(f);
  assert.equal(o.currentRound, 2);
  assert.deepEqual(statuses(f), ["SELECTED", "PENDING", "PENDING"]);
});

test("a later round existing implies earlier rounds were cleared (older data)", () => {
  const f = { ...base, stage: "INTERVIEW", r1: r1(null), r3: r3(null) };
  assert.deepEqual(statuses(f), ["SELECTED", "SELECTED", "PENDING"]);
  assert.equal(derive(f).currentRound, 3);
});

test("rejection at the current round shows on that round and closes", () => {
  const f = { ...base, stage: "REJECTED", r1: r1("APPROVED"), r2: r2("SUBMITTED") };
  const o = derive(f);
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
  const o = derive(f);
  assert.deepEqual(statuses(f), ["SELECTED", "SELECTED", "SELECTED"]);
  assert.equal(o.completed, true);
  assert.equal(o.currentRound, 3);
});

test("explicit decisions win over the project status", () => {
  const f = { ...base, stage: "INTERVIEW", r1: r1("APPROVED"), r2: r2("PASSED", "ON_HOLD") };
  assert.deepEqual(statuses(f), ["SELECTED", "ON_HOLD", "PENDING"]);
});

test("a four-round pipeline: an extra interview before the final round", () => {
  const pipeline = normalisePipeline([
    { kind: "AI_ASSESSMENT", name: "Assessment", durationMinutes: 60 },
    { kind: "AI_LIVE_TASK", name: "Live task", durationMinutes: 60 },
    { kind: "LIVE_INTERVIEW", name: "Technical interview", durationMinutes: 60 },
    { kind: "LIVE_INTERVIEW", name: "HR interview", durationMinutes: 30 },
  ]);
  const f: RoundFacts = { stage: "INTERVIEW", holdReason: null, pipeline, rounds: [r1("APPROVED"), r2("PASSED"), r3("SELECTED"), r3(null)] };
  const o = deriveRoundStatuses(f);
  assert.deepEqual(o.rounds.map((r) => r.status), ["SELECTED", "SELECTED", "SELECTED", "PENDING"]);
  assert.equal(o.currentRound, 4);
  assert.equal(o.rounds[3]!.isFinal, true);
  assert.equal(o.rounds[3]!.name, "HR interview");
  assert.equal(o.completed, false);
  const hired = deriveRoundStatuses({ ...f, rounds: [r1("APPROVED"), r2("PASSED"), r3("SELECTED"), r3("HIRED")] });
  assert.equal(hired.completed, true);
});

test("pipeline rules: first is the AI assessment, one live task, last is an interview", () => {
  const ok = { kind: "LIVE_INTERVIEW" as const, name: "Interview", durationMinutes: 45 };
  assert.throws(() => normalisePipeline([ok, ok]), /first round/);
  assert.throws(
    () => normalisePipeline([{ kind: "AI_ASSESSMENT", name: "A", durationMinutes: 60 }, { kind: "AI_LIVE_TASK", name: "T", durationMinutes: 60 }]),
    /final round/,
  );
  assert.throws(
    () =>
      normalisePipeline([
        { kind: "AI_ASSESSMENT", name: "A", durationMinutes: 60 },
        { kind: "AI_LIVE_TASK", name: "T", durationMinutes: 60 },
        { kind: "AI_LIVE_TASK", name: "T2", durationMinutes: 60 },
        ok,
      ]),
    /one AI live task/,
  );
  assert.equal(normalisePipeline([{ kind: "AI_ASSESSMENT", name: "A", durationMinutes: 60 }, ok]).length, 2);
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
