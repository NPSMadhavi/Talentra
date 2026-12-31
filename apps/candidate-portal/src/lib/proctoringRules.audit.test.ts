import assert from "node:assert/strict";
import test from "node:test";
import {
  computeLocalCalibration,
  createInitialClientProctorState,
  detectHeadTurnFromKeypoints,
  evaluateClientProctorTick,
  extractGazeAndHeadFromLandmarks,
  GazeTracker,
  shouldAcceptViolation,
  type LandmarkPoint,
  type LocalCalibrationSample,
  type NormalizedBox,
} from "./proctoringRules.js";

/** Synthetic 478-point face. Eye width is 0.12; shifts are in normalised image units. */
function makeClient478(opts?: { irisShiftX?: number; irisShiftY?: number; noseShiftX?: number; noseShiftY?: number }): LandmarkPoint[] {
  const pts: LandmarkPoint[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const dx = opts?.noseShiftX ?? 0;
  const dy = opts?.noseShiftY ?? 0;
  pts[10] = { x: 0.5, y: 0.16 };
  pts[152] = { x: 0.5, y: 0.88 };
  pts[234] = { x: 0.22, y: 0.55 };
  pts[454] = { x: 0.78, y: 0.55 };
  pts[1] = { x: 0.5 + dx, y: 0.55 + dy };
  pts[33] = { x: 0.29, y: 0.4 };
  pts[133] = { x: 0.41, y: 0.4 };
  pts[160] = { x: 0.33, y: 0.38 };
  pts[144] = { x: 0.33, y: 0.42 };
  pts[158] = { x: 0.37, y: 0.38 };
  pts[153] = { x: 0.37, y: 0.42 };
  for (const id of [468, 469, 470, 471, 472]) pts[id] = { x: 0.35 + (opts?.irisShiftX ?? 0), y: 0.4 + (opts?.irisShiftY ?? 0) };
  pts[362] = { x: 0.59, y: 0.4 };
  pts[263] = { x: 0.71, y: 0.4 };
  pts[385] = { x: 0.63, y: 0.38 };
  pts[380] = { x: 0.63, y: 0.42 };
  pts[387] = { x: 0.67, y: 0.38 };
  pts[373] = { x: 0.67, y: 0.42 };
  for (const id of [473, 474, 475, 476, 477]) pts[id] = { x: 0.65 + (opts?.irisShiftX ?? 0), y: 0.4 + (opts?.irisShiftY ?? 0) };
  return pts;
}

/** Screen-edge poses for a typical laptop: mostly eyes, a little head. */
const EDGE = {
  CENTER: {},
  LEFT: { irisShiftX: 0.012, noseShiftX: 0.012 },
  RIGHT: { irisShiftX: -0.012, noseShiftX: -0.012 },
  TOP: { irisShiftY: -0.012, noseShiftY: -0.01 },
  BOTTOM: { irisShiftY: 0.012, noseShiftY: 0.012 },
} as const;

function calibrate() {
  const samples: LocalCalibrationSample[] = [];
  for (const target of ["CENTER", "TOP", "RIGHT", "BOTTOM", "LEFT"] as const) {
    for (let k = 0; k < 4; k++) {
      const m = extractGazeAndHeadFromLandmarks(makeClient478(EDGE[target]))!;
      samples.push({ target, gazeX: m.gazeX, gazeY: m.gazeY, yaw: m.yaw, pitch: m.pitch });
    }
  }
  return computeLocalCalibration(samples);
}

const FACE: NormalizedBox = { x: 0.3, y: 0.2, w: 0.4, h: 0.6, confidence: 0.95 };

/** Run a sequence of face poses through tracker + rules at the engine's tick and collect signals. */
function run(poses: Array<Parameters<typeof makeClient478>[0]>, tickMs = 350) {
  const cal = calibrate();
  const tracker = new GazeTracker(cal);
  const state = createInitialClientProctorState();
  const signals: string[] = [];
  let t = 1_000_000;
  for (const pose of poses) {
    t += tickMs;
    const m = extractGazeAndHeadFromLandmarks(makeClient478(pose), cal)!;
    const tr = tracker.update(m);
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [FACE],
        persons: [],
        phoneHits: [],
        gazeZone: tr.gazeZone,
        headOrientation: tr.headOrientation,
        headYawDeg: tr.yaw,
        headPitchDeg: tr.pitch,
        eyeClosed: m.eyeClosed,
      },
      t,
    );
    signals.push(...res.signals.map((s) => s.eventType));
  }
  return signals;
}

test("calibration maps the look-check dots to screen bounds; the screen edges stay on-screen", () => {
  const cal = calibrate();
  for (const target of Object.keys(EDGE) as Array<keyof typeof EDGE>) {
    const m = extractGazeAndHeadFromLandmarks(makeClient478(EDGE[target]), cal)!;
    assert.equal(m.gazeZone, "CENTER", `${target} edge must count as on-screen`);
    assert.equal(m.headOrientation, "CENTER");
  }
  const offRight = extractGazeAndHeadFromLandmarks(makeClient478({ irisShiftX: -0.022, noseShiftX: -0.05 }), cal)!;
  assert.equal(offRight.gazeZone, "RIGHT");
});

test("reading the questions for a minute (eyes + small head moves across the whole screen) raises nothing", () => {
  const poses: Array<Parameters<typeof makeClient478>[0]> = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < 180; i++) {
    // Line-by-line reading: sweep left→right, drift down, with jitter; occasionally glance to the edges.
    const line = (i % 30) / 30;
    poses.push({
      irisShiftX: 0.012 - 0.024 * line + rnd() * 0.002,
      irisShiftY: -0.01 + ((i % 90) / 90) * 0.02 + rnd() * 0.002,
      noseShiftX: rnd() * 0.01,
      noseShiftY: rnd() * 0.008,
    });
  }
  assert.deepEqual(run(poses), []);
});

test("brief glances away (under 1s) are ignored; a sustained off-screen gaze is flagged once", () => {
  const away = { irisShiftX: -0.024, noseShiftX: -0.05 };
  const glance = [...Array(5).fill({}), ...Array(2).fill(away), ...Array(10).fill({})]; // ~0.7s away (< 1s)
  assert.deepEqual(run(glance), []);

  const sustained = [...Array(5).fill({}), ...Array(12).fill(away), ...Array(5).fill({})]; // ~4.2s away (>= 1s)
  assert.deepEqual(run(sustained), ["gaze_deviation"]);
});

test("a short return to the screen does not restart an off-screen episode", () => {
  const away = { irisShiftX: -0.024, noseShiftX: -0.05 };
  const flicker = [...Array(5).fill(away), {}, ...Array(5).fill(away)]; // one on-screen frame in the middle
  assert.ok(run(flicker).includes("gaze_deviation"));
});

test("head: a small turn while reading is fine; a large sustained turn is flagged", () => {
  assert.deepEqual(run(Array(20).fill({ noseShiftX: 0.035 })), []); // ~12° turn
  const big = run(Array(14).fill({ noseShiftX: 0.14, irisShiftX: -0.01 })); // ~50° turn, eyes still roughly back
  assert.ok(big.includes("head_pose_deviation"));
});

test("phone: quick on a real phone, never on low scores, other objects, the face or jumping noise", () => {
  const face: NormalizedBox = { x: 0.35, y: 0.2, w: 0.25, h: 0.3, confidence: 0.92 };
  const phone = (c: number, label = "cell phone", x = 0.62, y = 0.55): NormalizedBox => ({ x, y, w: 0.1, h: 0.18, confidence: c, label });
  const tick = (state: ReturnType<typeof createInitialClientProctorState>, t: number, hits: NormalizedBox[]) =>
    evaluateClientProctorTick(state, { faces: [face], persons: [], phoneHits: hits }, t).signals.filter((s) => s.eventType === "phone_detected").length;

  // A steady 40% "phone" across repeated frames alerts once (meets the 0.35 triple-frame threshold).
  let s = createInitialClientProctorState();
  let t = 10_000;
  let n = 0;
  for (let i = 0; i < 60; i++) n += tick(s, (t += 350), [phone(0.4)]);
  assert.equal(n, 1);

  // Very low scores below PHONE_MIN_CONFIDENCE (0.30) never alert.
  s = createInitialClientProctorState();
  n = 0;
  for (let i = 0; i < 60; i++) n += tick(s, (t += 350), [phone(0.25)]);
  assert.equal(n, 0);

  // Single-frame glitches and non-phone labels never alert.
  s = createInitialClientProctorState();
  n = 0;
  for (let i = 0; i < 30; i++) {
    t += 350;
    n += tick(s, t, i % 9 === 0 ? [phone(0.6)] : i % 6 === 3 ? [phone(0.95, "remote"), phone(0.95, "mouse")] : []);
  }
  assert.equal(n, 0);

  // Moderate hits that jump around the frame (noise) are different objects: no alert.
  s = createInitialClientProctorState();
  n = 0;
  const spots = [[0.05, 0.6], [0.8, 0.1], [0.45, 0.75], [0.1, 0.05], [0.8, 0.7]];
  for (let i = 0; i < 5; i++) n += tick(s, (t += 350), [phone(0.58, "cell phone", spots[i]![0], spots[i]![1])]);
  assert.equal(n, 0);

  // A box on the middle of the face (glasses, nostrils) is never a phone.
  s = createInitialClientProctorState();
  n = 0;
  for (let i = 0; i < 10; i++) n += tick(s, (t += 350), [{ x: 0.42, y: 0.28, w: 0.1, h: 0.08, confidence: 0.8, label: "cell phone" }]);
  assert.equal(n, 0);

  // Implausible shapes (a whole-frame box, a thin sliver) are not phones.
  s = createInitialClientProctorState();
  n = 0;
  for (let i = 0; i < 6; i++) {
    t += 350;
    n += tick(s, t, [{ x: 0, y: 0, w: 0.9, h: 0.9, confidence: 0.8, label: "cell phone" }, { x: 0.1, y: 0.1, w: 0.01, h: 0.3, confidence: 0.8, label: "cell phone" }]);
  }
  assert.equal(n, 0);

  // A held phone (same place, typical 0.6–0.7 scores) alerts on the 2nd sighting.
  s = createInitialClientProctorState();
  assert.equal(tick(s, (t += 350), [phone(0.64)]), 0);
  assert.equal(tick(s, (t += 350), [phone(0.68, "cell phone", 0.63, 0.56)]), 1);
  // Same continuous episode → no second alert.
  let extra = 0;
  for (let i = 0; i < 40; i++) extra += tick(s, (t += 350), [phone(0.85)]);
  assert.equal(extra, 0);

  // A weaker but steady phone (seen only every other frame, as with zoomed crops) alerts by the 2nd sighting (0.55 >= PHONE_PAIR_MEAN 0.42).
  s = createInitialClientProctorState();
  n = 0;
  let firstAt = -1;
  for (let i = 0; i < 6; i++) {
    const got = tick(s, (t += 350), i % 2 === 0 ? [phone(0.55)] : []);
    if (got && firstAt < 0) firstAt = i;
    n += got;
  }
  assert.equal(n, 1);
  assert.equal(firstAt, 2);

  // One very confident frame → immediate.
  s = createInitialClientProctorState();
  assert.equal(tick(s, (t += 350), [phone(0.92)]), 1);
});

test("dual-person NMS eliminates single-person ghosts and emits one strike per episode", () => {
  const state = createInitialClientProctorState();
  let t = 20_000;
  for (let i = 0; i < 20; i++) {
    t += 500;
    const res = evaluateClientProctorTick(
      state,
      {
        faces: [{ x: 0.36, y: 0.2, w: 0.22, h: 0.28, confidence: 0.91 }],
        persons: [
          { x: 0.2, y: 0.12, w: 0.52, h: 0.85, confidence: 0.93 },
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
          { x: 0.18, y: 0.2, w: 0.18, h: 0.25, confidence: 0.93 },
          { x: 0.65, y: 0.22, w: 0.18, h: 0.25, confidence: 0.88 },
        ],
        persons: [],
        phoneHits: [],
      },
      t,
    );
    multiAlerts += res.signals.filter((s) => s.eventType === "secondary_person_detected").length;
  }
  assert.equal(multiAlerts, 1);
  assert.equal(detectHeadTurnFromKeypoints([{ x: 0.4, y: 0.4 }, { x: 0.54, y: 0.4 }, { x: 0.54, y: 0.5 }]).turned, true);
});

test("category gate: fullscreen exits are not swallowed by a recent tab/blur alert", () => {
  const cats: Record<string, number> = {};
  assert.equal(shouldAcceptViolation(cats, "window_blur", 100_000), true);
  assert.equal(shouldAcceptViolation(cats, "fullscreen_exit", 100_200), true);
  assert.equal(shouldAcceptViolation(cats, "tab_hidden", 101_000), false);
  assert.equal(shouldAcceptViolation(cats, "secondary_person_detected", 100_000), true);
  assert.equal(shouldAcceptViolation(cats, "SECONDARY_PERSON_DETECTED", 109_000), false);
});
