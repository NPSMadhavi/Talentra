import assert from "node:assert/strict";
import test from "node:test";
import {
  createInitialClientProctorState,
  detectHeadTurnFromKeypoints,
  evaluateClientProctorTick,
  shouldAcceptViolation,
} from "./proctoringRules.js";

test("phone detection triggers fast (~1.2s–2.4s) even with single-frame flicker, ignoring non-phone objects", () => {
  const state = createInitialClientProctorState();
  let t = 10_000;

  // Scenario A: 10 ticks with noisy background -> zero phone alerts
  for (let i = 0; i < 10; i++) {
    t += 600;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [{ x: 0.35, y: 0.2, w: 0.25, h: 0.3, confidence: 0.92 }],
        persons: [{ x: 0.2, y: 0.1, w: 0.55, h: 0.85, confidence: 0.94 }],
        phoneHits: i === 3 ? [{ x: 0.1, y: 0.5, w: 0.1, h: 0.2, confidence: 0.50 }] : [], // 1-frame reflection
        headTurned: false,
        labActive: false,
      },
      t,
    );
    assert.equal(res.signals.length, 0);
  }

  // Scenario B: User holds phone with realistic shaky confidences [0.58, 0.61, miss, 0.57, 0.64]
  const scores = [0.58, 0.61, 0, 0.57, 0.64];
  let detectedAtMs: number | null = null;
  const holdStart = t + 600;
  for (const sc of scores) {
    t += 600;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [{ x: 0.35, y: 0.2, w: 0.25, h: 0.3, confidence: 0.92 }],
        persons: [{ x: 0.2, y: 0.1, w: 0.55, h: 0.85, confidence: 0.94 }],
        phoneHits: sc > 0 ? [{ x: 0.55, y: 0.45, w: 0.14, h: 0.22, confidence: sc }] : [],
        headTurned: false,
        labActive: false,
      },
      t,
    );
    if (res.signals.some((s) => s.eventType === "phone_detected")) {
      detectedAtMs = t - holdStart + 600;
    }
  }
  assert.ok(detectedAtMs !== null && detectedAtMs <= 3000, `Phone should detect in <=3s, got ${detectedAtMs}ms`);

  // Scenario C: Holding phone for another 15s -> must NOT fire a 2nd strike during the same episode
  let extraAlerts = 0;
  for (let i = 0; i < 25; i++) {
    t += 600;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [{ x: 0.35, y: 0.2, w: 0.25, h: 0.3, confidence: 0.92 }],
        persons: [{ x: 0.2, y: 0.1, w: 0.55, h: 0.85, confidence: 0.94 }],
        phoneHits: [{ x: 0.55, y: 0.45, w: 0.14, h: 0.22, confidence: 0.88 }],
        headTurned: false,
        labActive: false,
      },
      t,
    );
    extraAlerts += res.signals.filter((s) => s.eventType === "phone_detected").length;
  }
  assert.equal(extraAlerts, 0, "Same continuous phone episode must not double-trigger");
});

test("dual-person NMS eliminates single-person overlap ghosts and emits at most 1 strike per continuous episode", () => {
  const state = createInitialClientProctorState();
  let t = 20_000;

  // Scenario A: Single person with overlapping shoulder/chair person detection (IoU > 0.5) -> ZERO alerts
  for (let i = 0; i < 20; i++) {
    t += 600;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [{ x: 0.36, y: 0.20, w: 0.22, h: 0.28, confidence: 0.91 }],
        persons: [
          { x: 0.20, y: 0.12, w: 0.52, h: 0.85, confidence: 0.93 },
          { x: 0.24, y: 0.16, w: 0.48, h: 0.78, confidence: 0.78 },
        ],
        phoneHits: [],
        headTurned: false,
        labActive: false,
      },
      t,
    );
    assert.equal(res.personCount, 1);
    assert.equal(res.signals.length, 0);
  }

  // Scenario B: Genuine 2nd person remains in frame for 20 seconds (33 ticks) -> strictly 1 alert (NEVER 2 in 10s!)
  let multiAlerts = 0;
  for (let i = 0; i < 33; i++) {
    t += 600;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [
          { x: 0.18, y: 0.20, w: 0.18, h: 0.25, confidence: 0.93 },
          { x: 0.65, y: 0.22, w: 0.18, h: 0.25, confidence: 0.88 },
        ],
        persons: [
          { x: 0.10, y: 0.15, w: 0.35, h: 0.80, confidence: 0.94 },
          { x: 0.58, y: 0.18, w: 0.34, h: 0.78, confidence: 0.89 },
        ],
        phoneHits: [],
        headTurned: false,
        labActive: false,
      },
      t,
    );
    multiAlerts += res.signals.filter((s) => s.eventType === "secondary_person_detected").length;
  }
  assert.equal(multiAlerts, 1, `20s continuous 2nd person must trigger 1 alert, got ${multiAlerts}`);

  // Scenario C: 2nd person leaves for 12s & 30s passes, then returns -> 2nd alert fires
  for (let i = 0; i < 20; i++) {
    t += 600;
    evaluateClientProctorTick(
      state,
      {
        faces: [{ x: 0.35, y: 0.20, w: 0.22, h: 0.28, confidence: 0.93 }],
        persons: [{ x: 0.22, y: 0.12, w: 0.50, h: 0.85, confidence: 0.94 }],
        phoneHits: [],
        headTurned: false,
        labActive: false,
      },
      t,
    );
  }
  let secondEpisodeAlerts = 0;
  for (let i = 0; i < 5; i++) {
    t += 600;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [
          { x: 0.18, y: 0.20, w: 0.18, h: 0.25, confidence: 0.93 },
          { x: 0.65, y: 0.22, w: 0.18, h: 0.25, confidence: 0.88 },
        ],
        persons: [],
        phoneHits: [],
        headTurned: false,
        labActive: false,
      },
      t,
    );
    secondEpisodeAlerts += res.signals.filter((s) => s.eventType === "secondary_person_detected").length;
  }
  assert.equal(secondEpisodeAlerts, 1);
});

test("1-second head movement detection and cross-source category deduplication work accurately", () => {
  const state = createInitialClientProctorState();
  // Centered BlazeFace keypoints -> not turned
  assert.equal(
    detectHeadTurnFromKeypoints([
      { x: 0.40, y: 0.40 },
      { x: 0.60, y: 0.40 },
      { x: 0.51, y: 0.50 },
    ]),
    false,
  );
  // Strong right head turn -> turned
  assert.equal(
    detectHeadTurnFromKeypoints([
      { x: 0.40, y: 0.40 },
      { x: 0.54, y: 0.40 },
      { x: 0.54, y: 0.50 },
    ]),
    true,
  );

  // Brief 600ms turn does not trigger; 1.2s triggers once
  let t = 5000;
  const r1 = evaluateClientProctorTick(
    state,
    { faces: [{ x: 0.35, y: 0.2, w: 0.25, h: 0.3, confidence: 0.9 }], persons: [], phoneHits: [], headTurned: true, labActive: false },
    t,
  );
  assert.equal(r1.signals.length, 0);
  t += 1100;
  const r2 = evaluateClientProctorTick(
    state,
    { faces: [{ x: 0.35, y: 0.2, w: 0.25, h: 0.3, confidence: 0.9 }], persons: [], phoneHits: [], headTurned: true, labActive: false },
    t,
  );
  assert.equal(r2.signals.length, 1);
  assert.equal(r2.signals[0]?.eventType, "head_pose_deviation");

  // Cross-source cooldown prevents dual alerts in 10s span
  const cats: Record<string, number> = {};
  assert.equal(shouldAcceptViolation(cats, "secondary_person_detected", 100_000), true);
  assert.equal(shouldAcceptViolation(cats, "SECONDARY_PERSON_DETECTED", 102_000), false);
  assert.equal(shouldAcceptViolation(cats, "secondary_person_detected", 10_000 + 100_000), false);
  assert.equal(shouldAcceptViolation(cats, "secondary_person_detected", 126_000), true);
});

test("stress simulation: 500-tick mixed exam session produces exact episode counts with zero false positives", () => {
  const state = createInitialClientProctorState();
  const categoryGate: Record<string, number> = {};
  let acceptedPhones = 0;
  let acceptedMulti = 0;
  let falseAlerts = 0;

  let t = 1_000_000;
  for (let tick = 0; tick < 500; tick++) {
    t += 600; // 300 seconds total simulated exam time

    // Episode 1: Phone held ticks 60..85 (15s continuous)
    // Episode 2: Phone held ticks 200..210 (6s continuous, >25s & >6s clear after tick 85)
    const holdingPhone = (tick >= 60 && tick <= 85) || (tick >= 200 && tick <= 210);
    // Single noisy background hallucination at tick 15 & tick 350 -> must ignore!
    const singleFrameGlitch = tick === 15 || tick === 350;

    // Episode 1: Second person standing in frame ticks 300..325 (15s continuous -> MUST be 1 alert, not 2 in 10s!)
    const secondPersonPresent = tick >= 300 && tick <= 325;
    // Low-confidence chair artifact at ticks 120..150 (`confidence: 0.55 < 0.68`) -> must ignore!
    const noisyChair = tick >= 120 && tick <= 150;

    const faces = [
      { x: 0.35, y: 0.2, w: 0.22, h: 0.28, confidence: 0.92 },
      ...(secondPersonPresent ? [{ x: 0.68, y: 0.22, w: 0.18, h: 0.24, confidence: 0.87 }] : []),
    ];
    const persons = [
      { x: 0.2, y: 0.1, w: 0.5, h: 0.85, confidence: 0.94 },
      ...(secondPersonPresent ? [{ x: 0.62, y: 0.15, w: 0.32, h: 0.8, confidence: 0.85 }] : []),
      ...(noisyChair ? [{ x: 0.05, y: 0.3, w: 0.2, h: 0.5, confidence: 0.55 }] : []),
    ];
    const phoneHits = holdingPhone
      ? [{ x: 0.55, y: 0.5, w: 0.12, h: 0.2, confidence: tick % 4 === 0 ? 0.56 : 0.78 }]
      : singleFrameGlitch
        ? [{ x: 0.1, y: 0.6, w: 0.1, h: 0.18, confidence: 0.55 }]
        : [];

    const res = evaluateClientProctorTick(
      state,
      { faces, persons, phoneHits, headTurned: false, labActive: true },
      t,
    );

    for (const sig of res.signals) {
      if (!shouldAcceptViolation(categoryGate, sig.eventType, t)) continue;
      if (sig.eventType === "phone_detected") acceptedPhones++;
      else if (sig.eventType === "secondary_person_detected") acceptedMulti++;
      else falseAlerts++;
    }
  }

  assert.equal(acceptedPhones, 2, `Expected 2 phone episodes across 500 ticks, got ${acceptedPhones}`);
  assert.equal(acceptedMulti, 1, `Expected 1 multi-person episode across 500 ticks, got ${acceptedMulti}`);
  assert.equal(falseAlerts, 0, `Expected 0 false alerts, got ${falseAlerts}`);
});


