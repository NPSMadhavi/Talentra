import assert from "node:assert/strict";
import test from "node:test";
import {
  computeLocalCalibration,
  createInitialClientProctorState,
  detectHeadTurnFromKeypoints,
  evaluateClientProctorTick,
  extractGazeAndHeadFromLandmarks,
  shouldAcceptViolation,
  type LandmarkPoint,
} from "./proctoringRules.js";

function makeClient478(opts?: {
  irisShiftX?: number;
  irisShiftY?: number;
  noseShiftX?: number;
  noseShiftY?: number;
}): LandmarkPoint[] {
  const pts: LandmarkPoint[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const dx = opts?.noseShiftX ?? 0;
  const dy = opts?.noseShiftY ?? 0;

  pts[10] = { x: 0.5, y: 0.16 }; // forehead
  pts[152] = { x: 0.5, y: 0.88 }; // chin
  pts[234] = { x: 0.22, y: 0.55 }; // leftCheek
  pts[454] = { x: 0.78, y: 0.55 }; // rightCheek
  pts[1] = { x: 0.5 + dx, y: 0.55 + dy }; // nose

  // Left eye (width = 0.12, mid = (0.35, 0.40))
  pts[33] = { x: 0.29, y: 0.40 };
  pts[133] = { x: 0.41, y: 0.40 };
  pts[160] = { x: 0.33, y: 0.38 };
  pts[144] = { x: 0.33, y: 0.42 };
  pts[158] = { x: 0.37, y: 0.38 };
  pts[153] = { x: 0.37, y: 0.42 };
  for (const id of [468, 469, 470, 471, 472]) {
    pts[id] = { x: 0.35 + (opts?.irisShiftX ?? 0), y: 0.40 + (opts?.irisShiftY ?? 0) };
  }

  // Right eye (width = 0.12, mid = (0.65, 0.40))
  pts[362] = { x: 0.59, y: 0.40 };
  pts[263] = { x: 0.71, y: 0.40 };
  pts[385] = { x: 0.63, y: 0.38 };
  pts[380] = { x: 0.63, y: 0.42 };
  pts[387] = { x: 0.67, y: 0.38 };
  pts[373] = { x: 0.67, y: 0.42 };
  for (const id of [473, 474, 475, 476, 477]) {
    pts[id] = { x: 0.65 + (opts?.irisShiftX ?? 0), y: 0.40 + (opts?.irisShiftY ?? 0) };
  }

  return pts;
}

test("local 478-pt FaceLandmarker calibration and 1s gaze + head movement detection work end-to-end", () => {
  const cal = computeLocalCalibration([
    { target: "CENTER", hRatio: 0.50, vRatio: 0.50, yaw: 0, pitch: 0 },
    { target: "LEFT", hRatio: 0.32, vRatio: 0.50, yaw: -10, pitch: 0 },
    { target: "RIGHT", hRatio: 0.68, vRatio: 0.50, yaw: 10, pitch: 0 },
    { target: "TOP", hRatio: 0.50, vRatio: 0.28, yaw: 0, pitch: -8 },
    { target: "BOTTOM", hRatio: 0.50, vRatio: 0.72, yaw: 0, pitch: 8 },
  ]);

  const centered = extractGazeAndHeadFromLandmarks(makeClient478(), cal);
  assert.ok(centered);
  assert.equal(centered.gazeZone, "CENTER");
  assert.equal(centered.headOrientation, "CENTER");
  assert.equal(centered.eyeClosed, false);

  const lookedRight = extractGazeAndHeadFromLandmarks(makeClient478({ irisShiftX: 0.035, noseShiftX: 0.08 }), cal);
  assert.ok(lookedRight);
  assert.equal(lookedRight.gazeZone, "RIGHT");
  assert.equal(lookedRight.headOrientation, "RIGHT");

  const state = createInitialClientProctorState();
  let t = 50_000;
  // Brief 500ms glance -> NO alert
  const r1 = evaluateClientProctorTick(
    state,
    { faces: [lookedRight.bbox], persons: [], phoneHits: [], gazeZone: "RIGHT", headOrientation: "RIGHT" },
    t,
  );
  assert.equal(r1.signals.length, 0);

  // Sustained >= 1000ms -> BOTH gaze_deviation and head_pose_deviation fire cleanly
  t += 1100;
  const r2 = evaluateClientProctorTick(
    state,
    { faces: [lookedRight.bbox], persons: [], phoneHits: [], gazeZone: "RIGHT", headOrientation: "RIGHT" },
    t,
  );
  assert.ok(r2.signals.some((s) => s.eventType === "gaze_deviation"));
  assert.ok(r2.signals.some((s) => s.eventType === "head_pose_deviation"));
});

test("phone detection triggers fast (~1.0s–1.8s) even with single-frame flicker, ignoring non-phone objects", () => {
  const state = createInitialClientProctorState();
  let t = 10_000;

  for (let i = 0; i < 10; i++) {
    t += 500;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [{ x: 0.35, y: 0.2, w: 0.25, h: 0.3, confidence: 0.92 }],
        persons: [{ x: 0.2, y: 0.1, w: 0.55, h: 0.85, confidence: 0.94 }],
        phoneHits: i === 3 ? [{ x: 0.1, y: 0.5, w: 0.1, h: 0.2, confidence: 0.45 }] : [],
      },
      t,
    );
    assert.equal(res.signals.length, 0);
  }

  const scores = [0.55, 0.58, 0, 0.52, 0.64];
  let detectedAtMs: number | null = null;
  const holdStart = t + 500;
  for (const sc of scores) {
    t += 500;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [{ x: 0.35, y: 0.2, w: 0.25, h: 0.3, confidence: 0.92 }],
        persons: [{ x: 0.2, y: 0.1, w: 0.55, h: 0.85, confidence: 0.94 }],
        phoneHits: sc > 0 ? [{ x: 0.55, y: 0.45, w: 0.14, h: 0.22, confidence: sc }] : [],
      },
      t,
    );
    if (res.signals.some((s) => s.eventType === "phone_detected")) {
      detectedAtMs = t - holdStart + 500;
    }
  }
  assert.ok(detectedAtMs !== null && detectedAtMs <= 2000, `Phone should detect in <=2s, got ${detectedAtMs}ms`);

  let extraAlerts = 0;
  for (let i = 0; i < 25; i++) {
    t += 500;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [{ x: 0.35, y: 0.2, w: 0.25, h: 0.3, confidence: 0.92 }],
        persons: [{ x: 0.2, y: 0.1, w: 0.55, h: 0.85, confidence: 0.94 }],
        phoneHits: [{ x: 0.55, y: 0.45, w: 0.14, h: 0.22, confidence: 0.88 }],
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

  for (let i = 0; i < 20; i++) {
    t += 500;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [{ x: 0.36, y: 0.20, w: 0.22, h: 0.28, confidence: 0.91 }],
        persons: [
          { x: 0.20, y: 0.12, w: 0.52, h: 0.85, confidence: 0.93 },
          { x: 0.24, y: 0.16, w: 0.48, h: 0.78, confidence: 0.78 },
        ],
        phoneHits: [],
      },
      t,
    );
    assert.equal(res.personCount, 1);
    assert.equal(res.signals.length, 0);
  }

  let multiAlerts = 0;
  for (let i = 0; i < 36; i++) {
    t += 500;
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
      },
      t,
    );
    multiAlerts += res.signals.filter((s) => s.eventType === "secondary_person_detected").length;
  }
  assert.equal(multiAlerts, 1, `Continuous 2nd person must trigger 1 alert, got ${multiAlerts}`);

  // Keypoint helper sanity
  assert.equal(
    detectHeadTurnFromKeypoints([
      { x: 0.40, y: 0.40 },
      { x: 0.54, y: 0.40 },
      { x: 0.54, y: 0.50 },
    ]).turned,
    true,
  );
  const cats: Record<string, number> = {};
  assert.equal(shouldAcceptViolation(cats, "secondary_person_detected", 100_000), true);
  assert.equal(shouldAcceptViolation(cats, "SECONDARY_PERSON_DETECTED", 109_000), false);
});

test("stress simulation: 500-tick mixed exam session produces exact episode counts with zero false positives", () => {
  const state = createInitialClientProctorState();
  const categoryGate: Record<string, number> = {};
  let acceptedPhones = 0;
  let acceptedMulti = 0;
  let falseAlerts = 0;

  let t = 1_000_000;
  for (let tick = 0; tick < 500; tick++) {
    t += 500;

    const holdingPhone = (tick >= 60 && tick <= 85) || (tick >= 200 && tick <= 215);
    const singleFrameGlitch = tick === 15 || tick === 350;
    const secondPersonPresent = tick >= 300 && tick <= 330;
    const noisyChair = tick >= 120 && tick <= 150;

    const faces = [
      { x: 0.35, y: 0.2, w: 0.22, h: 0.28, confidence: 0.92 },
      ...(secondPersonPresent ? [{ x: 0.68, y: 0.22, w: 0.18, h: 0.24, confidence: 0.87 }] : []),
    ];
    const persons = [
      { x: 0.2, y: 0.1, w: 0.5, h: 0.85, confidence: 0.94 },
      ...(secondPersonPresent ? [{ x: 0.62, y: 0.15, w: 0.32, h: 0.8, confidence: 0.85 }] : []),
      ...(noisyChair ? [{ x: 0.05, y: 0.3, w: 0.2, h: 0.5, confidence: 0.50 }] : []),
    ];
    const phoneHits = holdingPhone
      ? [{ x: 0.55, y: 0.5, w: 0.12, h: 0.2, confidence: tick % 4 === 0 ? 0.45 : 0.72 }]
      : singleFrameGlitch
        ? [{ x: 0.1, y: 0.6, w: 0.1, h: 0.18, confidence: 0.48 }]
        : [];

    const res = evaluateClientProctorTick(
      state,
      { faces, persons, phoneHits, gazeZone: "CENTER", headOrientation: "CENTER" },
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
