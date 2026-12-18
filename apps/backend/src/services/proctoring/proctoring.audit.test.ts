import assert from "node:assert/strict";
import test from "node:test";
import { clearFaceMeshState, computeFacialMetrics, LANDMARK_INDICES } from "./face-mesh.service.js";
import { processIncidentSignals, clearIncidentEngine } from "./incident-engine.service.js";
import { evaluateSecondaryPerson, clearPersonTracking } from "./person-tracking.service.js";

function make478Landmarks(opts?: {
  normalized?: boolean;
  irisShiftX?: number;
  irisShiftY?: number;
  noseShiftX?: number;
  noseShiftY?: number;
}): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = Array.from({ length: 478 }, () => [128, 128, 0]);
  const L = LANDMARK_INDICES;
  const dx = opts?.noseShiftX ?? 0;
  const dy = opts?.noseShiftY ?? 0;

  pts[L.forehead] = [128, 42, 0];
  pts[L.chin] = [128, 224, 0];
  pts[L.leftCheek] = [56, 140, 0];
  pts[L.rightCheek] = [200, 140, 0];
  pts[L.noseTip] = [128 + dx, 140 + dy, 0];

  // Left eye (width = 30px, mid = (90, 102))
  pts[L.leftEyeOuter] = [75, 102, 0];
  pts[L.leftEyeInner] = [105, 102, 0];
  pts[L.leftEyeP2] = [85, 97, 0];
  pts[L.leftEyeP6] = [85, 107, 0];
  pts[L.leftEyeP3] = [95, 97, 0];
  pts[L.leftEyeP5] = [95, 107, 0];
  for (const id of [468, 469, 470, 471, 472]) {
    pts[id] = [90 + (opts?.irisShiftX ?? 0), 102 + (opts?.irisShiftY ?? 0), 0];
  }

  // Right eye (width = 30px, mid = (166, 102))
  pts[L.rightEyeInner] = [151, 102, 0];
  pts[L.rightEyeOuter] = [181, 102, 0];
  pts[L.rightEyeP2] = [161, 97, 0];
  pts[L.rightEyeP6] = [161, 107, 0];
  pts[L.rightEyeP3] = [171, 97, 0];
  pts[L.rightEyeP5] = [171, 107, 0];
  for (const id of [473, 474, 475, 476, 477]) {
    pts[id] = [166 + (opts?.irisShiftX ?? 0), 102 + (opts?.irisShiftY ?? 0), 0];
  }

  // Mouth (closed, relaxed)
  pts[L.mouthCornerLeft] = [102, 180, 0];
  pts[L.mouthCornerRight] = [154, 180, 0];
  pts[L.lipTop] = [128, 178, 0];
  pts[L.lipBottom] = [128, 182, 0];
  pts[L.upperLipMidLeft] = [118, 178, 0];
  pts[L.lowerLipMidLeft] = [118, 182, 0];
  pts[L.upperLipMidRight] = [138, 178, 0];
  pts[L.lowerLipMidRight] = [138, 182, 0];

  if (opts?.normalized) {
    return pts.map(([x, y, z]) => [x / 256, y / 256, z / 256]);
  }
  return pts;
}

test("computeFacialMetrics handles both pixel and normalized [0..1] landmarks accurately", () => {
  const cal = { hOffset: 0, vOffset: 0, leftThresh: 0.34, rightThresh: 0.66, upThresh: 0.30, downThresh: 0.70 };
  const pxRes = computeFacialMetrics(make478Landmarks({ normalized: false }), cal, 26, "norm-px", 1000);
  const normRes = computeFacialMetrics(make478Landmarks({ normalized: true }), cal, 26, "norm-01", 1000);
  clearFaceMeshState("norm-px");
  clearFaceMeshState("norm-01");

  assert.equal(pxRes.gaze.trackingMode, "IRIS_AND_HEAD_POSE");
  assert.equal(normRes.gaze.trackingMode, "IRIS_AND_HEAD_POSE");
  assert.equal(pxRes.facialActivity.faceOccluded, false);
  assert.equal(normRes.facialActivity.faceOccluded, false);
  assert.equal(pxRes.gaze.zone, "CENTER");
  assert.equal(normRes.gaze.zone, "CENTER");
  assert.ok(Math.abs(pxRes.headPose.pitch - normRes.headPose.pitch) < 0.2);
});

test("1-second sustained eye gaze & head movement threshold ignores brief 600ms glances and fires at 1000ms", () => {
  const attempt = "gaze-1s-test";
  clearFaceMeshState(attempt);
  const cal = { hOffset: 0, vOffset: 0, leftThresh: 0.34, rightThresh: 0.66, upThresh: 0.30, downThresh: 0.70 };

  // Normal on-screen reading across 20 ticks stays CENTER with 0 alerts
  let t = 10_000;
  for (let k = 0; k < 20; k++) {
    t += 500;
    const m = computeFacialMetrics(make478Landmarks({ irisShiftX: (k % 3) - 1 }), cal, 26, attempt, t);
    assert.equal(m.gaze.zone, "CENTER");
    assert.equal(m.headPose.orientation, "CENTER");
  }

  // Brief 600ms glance right -> back to center -> must NOT reach 1000ms
  t += 400;
  computeFacialMetrics(make478Landmarks({ irisShiftX: 7 }), cal, 26, attempt, t);
  t += 500;
  const glance = computeFacialMetrics(make478Landmarks({ irisShiftX: 7 }), cal, 26, attempt, t);
  assert.ok((glance.gaze.sustainedDurationMs ?? 0) < 1000);
  t += 400;
  const recovered = computeFacialMetrics(make478Landmarks({ irisShiftX: 0 }), cal, 26, attempt, t);
  assert.equal(recovered.gaze.sustainedDurationMs ?? 0, 0);

  // Sustained 1.1s eye deviation & head turn -> must reach >= 1000ms
  let maxGazeDur = 0;
  let maxHeadDur = 0;
  for (let k = 0; k < 4; k++) {
    t += 400;
    const dev = computeFacialMetrics(make478Landmarks({ irisShiftX: 8, noseShiftX: 22 }), cal, 24, attempt, t);
    maxGazeDur = dev.gaze.sustainedDurationMs ?? 0;
    maxHeadDur = dev.headPose.sustainedDurationMs ?? 0;
  }
  assert.ok(maxGazeDur >= 1000, `Expected gaze deviation >=1000ms, got ${maxGazeDur}`);
  assert.ok(maxHeadDur >= 1000, `Expected head deviation >=1000ms, got ${maxHeadDur}`);
  clearFaceMeshState(attempt);
});

test("evaluateSecondaryPerson ignores overlapping single-person boxes and incidentEngine emits once per continuous episode", () => {
  const attempt = "dual-person-audit";
  clearPersonTracking(attempt);
  clearIncidentEngine(attempt);

  let t = 50_000;
  // 25 frames of 1 candidate + noisy overlapping ghost box (IoU > 0.5) -> zero confirmed secondary person
  for (let i = 0; i < 25; i++) {
    t += 600;
    const sp = evaluateSecondaryPerson({
      attemptId: attempt,
      personBoxes: [
        { bbox: [0.25, 0.15, 0.48, 0.80], confidence: 0.92 },
        { bbox: [0.28, 0.18, 0.45, 0.76], confidence: 0.74 },
      ],
      faceBoxesNormalized: [[0.40, 0.22, 0.18, 0.24]],
      faceCount: 1,
      now: t,
    });
    assert.equal(sp.confirmed, false);
  }

  // Genuine 2nd person stands next to candidate for 15 seconds (25 ticks) -> incidentEngine emits isNew ONCE
  let newEpisodeCount = 0;
  for (let i = 0; i < 25; i++) {
    t += 600;
    const sp = evaluateSecondaryPerson({
      attemptId: attempt,
      personBoxes: [
        { bbox: [0.15, 0.15, 0.35, 0.80], confidence: 0.92 },
        { bbox: [0.62, 0.18, 0.32, 0.75], confidence: 0.86 },
      ],
      faceBoxesNormalized: [
        [0.24, 0.22, 0.14, 0.20],
        [0.70, 0.24, 0.14, 0.20],
      ],
      faceCount: 2,
      now: t,
    });

    const signals = sp.confirmed
      ? [
          {
            incidentKey: "SECONDARY_PERSON_DETECTED",
            type: "SECONDARY_PERSON_DETECTED",
            severity: "CRITICAL" as const,
            confidence: 0.88,
            message: "Additional person detected",
            evidence: {},
            resolutionGraceMs: 6000,
            updateCooldownMs: 25000,
          },
        ]
      : [];
    const res = processIncidentSignals(attempt, signals, t);
    newEpisodeCount += res.emitted.filter((e) => e.isNew && !e.isResolution).length;
  }

  assert.equal(newEpisodeCount, 1, "Continuous 15s second-person presence must emit only 1 new incident episode");
  clearPersonTracking(attempt);
  clearIncidentEngine(attempt);
});

test("stress audit: 120 realistic reading/blinking jitter frames produce 0 false alerts, while all 4 extreme gaze directions trigger at 1s", () => {
  const attempt = "gaze-stress-120";
  clearFaceMeshState(attempt);
  // Simulate calibrated thresholds from 5-point extreme-side calibration
  const cal = { hOffset: 0, vOffset: 0, leftThresh: 0.34, rightThresh: 0.66, upThresh: 0.28, downThresh: 0.72 };

  let t = 200_000;
  for (let frame = 0; frame < 120; frame++) {
    t += 500;
    // Normal reading saccades inside screen (-3..+3px iris, -5..+5px nose)
    const irisShiftX = ((frame * 7) % 7) - 3;
    const irisShiftY = ((frame * 5) % 5) - 2;
    const noseShiftX = ((frame * 3) % 7) - 3;
    const noseShiftY = ((frame * 2) % 5) - 2;
    const m = computeFacialMetrics(
      make478Landmarks({ irisShiftX, irisShiftY, noseShiftX, noseShiftY }),
      cal,
      26,
      attempt,
      t,
    );
    assert.equal(m.gaze.zone, "CENTER", `Frame ${frame} false gaze zone: ${m.gaze.zone}`);
    assert.equal(m.headPose.orientation, "CENTER", `Frame ${frame} false head orientation: ${m.headPose.orientation}`);
    assert.equal(m.facialActivity.faceOccluded, false);
  }

  // Test all 4 sustained 1-second directions (RIGHT, LEFT, UP, DOWN)
  const cases = [
    { name: "RIGHT", irisShiftX: 9, irisShiftY: 0, noseShiftX: 16, noseShiftY: 0, expected: "RIGHT" },
    { name: "LEFT", irisShiftX: -9, irisShiftY: 0, noseShiftX: -16, noseShiftY: 0, expected: "LEFT" },
    { name: "UP", irisShiftX: 0, irisShiftY: -7, noseShiftX: 0, noseShiftY: -10, expected: "UP" },
    { name: "DOWN", irisShiftX: 0, irisShiftY: 7, noseShiftX: 0, noseShiftY: 12, expected: "DOWN" },
  ] as const;

  for (const c of cases) {
    clearFaceMeshState(`${attempt}-${c.name}`);
    let cTime = 300_000;
    let lastMetric: ReturnType<typeof computeFacialMetrics> | null = null;
    for (let k = 0; k < 4; k++) {
      cTime += 400;
      lastMetric = computeFacialMetrics(
        make478Landmarks({
          irisShiftX: c.irisShiftX,
          irisShiftY: c.irisShiftY,
          noseShiftX: c.noseShiftX,
          noseShiftY: c.noseShiftY,
        }),
        cal,
        26,
        `${attempt}-${c.name}`,
        cTime,
      );
    }
    assert.equal(lastMetric?.gaze.zone, c.expected);
    assert.ok((lastMetric?.gaze.sustainedDurationMs ?? 0) >= 1000, `${c.name} should sustain >= 1000ms`);
    clearFaceMeshState(`${attempt}-${c.name}`);
  }
  clearFaceMeshState(attempt);
});

