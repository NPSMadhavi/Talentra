export interface NormalizedBox {
  x: number;
  y: number;
  w: number;
  h: number;
  confidence: number;
  label?: string;
}

export interface GazeCalibrationProfile {
  hOffset: number;
  vOffset: number;
  neutralYaw: number;
  neutralPitch: number;
  leftThresh: number;
  rightThresh: number;
  upThresh: number;
  downThresh: number;
  calibratedAt?: string;
}

export const DEFAULT_GAZE_CALIBRATION: GazeCalibrationProfile = {
  hOffset: 0,
  vOffset: 0,
  neutralYaw: 0,
  neutralPitch: 0,
  leftThresh: 0.30,
  rightThresh: 0.70,
  upThresh: 0.24,
  downThresh: 0.76,
};

export interface ProctorViolationSignal {
  eventType: string;
  description: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}

export interface ClientProctorState {
  absenceStartMs: number | null;
  lastAbsenceAlertAt: number;
  multiPersonEvidence: number;
  multiPersonEpisodeActive: boolean;
  multiPersonClearSinceMs: number | null;
  lastMultiPersonAlertAt: number;
  phoneEvidence: number;
  phoneEpisodeActive: boolean;
  phoneClearSinceMs: number | null;
  lastPhoneAlertAt: number;
  gazeDeviatedSinceMs: number | null;
  lastGazeAlertAt: number;
  headDeviatedSinceMs: number | null;
  lastHeadAlertAt: number;
  smoothYaw: number | null;
  smoothPitch: number | null;
  smoothH: number | null;
  smoothV: number | null;
}

export interface ClientProctorTickInput {
  faces: NormalizedBox[];
  persons: NormalizedBox[];
  phoneHits: NormalizedBox[];
  gazeZone?: "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN" | "OFF_SCREEN";
  headOrientation?: "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN";
  headYawDeg?: number;
  headPitchDeg?: number;
  eyeClosed?: boolean;
  noFrameFallbackZero?: boolean;
}

export function createInitialClientProctorState(): ClientProctorState {
  return {
    absenceStartMs: null,
    lastAbsenceAlertAt: -Infinity,
    multiPersonEvidence: 0,
    multiPersonEpisodeActive: false,
    multiPersonClearSinceMs: null,
    lastMultiPersonAlertAt: -Infinity,
    phoneEvidence: 0,
    phoneEpisodeActive: false,
    phoneClearSinceMs: null,
    lastPhoneAlertAt: -Infinity,
    gazeDeviatedSinceMs: null,
    lastGazeAlertAt: -Infinity,
    headDeviatedSinceMs: null,
    lastHeadAlertAt: -Infinity,
    smoothYaw: null,
    smoothPitch: null,
    smoothH: null,
    smoothV: null,
  };
}

const PHONE_LABEL_SET = new Set([
  "cell phone",
  "mobile phone",
  "phone",
  "smartphone",
  "telephone",
]);

export function isPhoneLabel(rawLabel: string): boolean {
  const norm = String(rawLabel || "").trim().toLowerCase();
  if (!norm) return false;
  if (PHONE_LABEL_SET.has(norm)) return true;
  return norm.includes("phone") && !norm.includes("headphone") && !norm.includes("earphone") && !norm.includes("microphone");
}

export function computeBoxIoU(a: NormalizedBox, b: NormalizedBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;
  const areaA = Math.max(0, a.w * a.h);
  const areaB = Math.max(0, b.w * b.h);
  const union = areaA + areaB - interArea;
  return union > 0 ? interArea / union : 0;
}

export function filterNonOverlappingBoxes(
  boxes: NormalizedBox[],
  minConfidence: number,
  minArea = 0,
  iouThreshold = 0.45,
): NormalizedBox[] {
  const valid = boxes
    .filter((b) => b.confidence >= minConfidence && b.w * b.h >= minArea)
    .sort((a, b) => b.confidence - a.confidence);
  const kept: NormalizedBox[] = [];
  for (const box of valid) {
    const overlaps = kept.some((k) => computeBoxIoU(k, box) >= iouThreshold);
    if (!overlaps) kept.push(box);
  }
  return kept;
}

export function detectHeadTurnFromKeypoints(
  keypoints: Array<{ x: number; y: number }> | undefined,
  asymThreshold = 0.40,
): { turned: boolean; direction: "CENTER" | "LEFT" | "RIGHT" } {
  if (!keypoints || keypoints.length < 3) return { turned: false, direction: "CENTER" };
  const rightEye = keypoints[0];
  const leftEye = keypoints[1];
  const noseTip = keypoints[2];
  if (!rightEye || !leftEye || !noseTip) return { turned: false, direction: "CENTER" };
  const eyeSpan = Math.abs(leftEye.x - rightEye.x);
  if (eyeSpan <= 1e-4) return { turned: false, direction: "CENTER" };
  const eyeMidX = (leftEye.x + rightEye.x) / 2;
  const asym = (noseTip.x - eyeMidX) / eyeSpan;
  if (Math.abs(asym) < asymThreshold) return { turned: false, direction: "CENTER" };
  return { turned: true, direction: asym > 0 ? "RIGHT" : "LEFT" };
}

export interface LandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

function dist2(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Computes Eye Aspect Ratio, 3D Head Pose (yaw/pitch), and calibrated Iris Gaze Zone
 * from MediaPipe FaceLandmarker's 478 normalized landmarks.
 */
export function extractGazeAndHeadFromLandmarks(
  landmarks: LandmarkPoint[],
  calibration: GazeCalibrationProfile = DEFAULT_GAZE_CALIBRATION,
  headThresholdDeg = 28,
): {
  ear: number;
  eyeClosed: boolean;
  yaw: number;
  pitch: number;
  hRatio: number;
  vRatio: number;
  gazeZone: "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN";
  headOrientation: "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN";
  bbox: NormalizedBox;
} | null {
  if (!landmarks || landmarks.length < 478) return null;

  const lOuter = landmarks[33]!;
  const lInner = landmarks[133]!;
  const rInner = landmarks[362]!;
  const rOuter = landmarks[263]!;
  const nose = landmarks[1]!;
  const chin = landmarks[152]!;
  const forehead = landmarks[10]!;
  const lCheek = landmarks[234]!;
  const rCheek = landmarks[454]!;

  // Eye Aspect Ratio (blink detection)
  const lH = dist2(lOuter, lInner);
  const lV = (dist2(landmarks[160]!, landmarks[144]!) + dist2(landmarks[158]!, landmarks[153]!)) / 2;
  const rH = dist2(rInner, rOuter);
  const rV = (dist2(landmarks[385]!, landmarks[380]!) + dist2(landmarks[387]!, landmarks[373]!)) / 2;
  const ear = ((lH > 0 ? lV / lH : 0.3) + (rH > 0 ? rV / rH : 0.3)) / 2;
  const eyeClosed = ear < 0.16;

  // Head Yaw & Pitch (aligned signs with iris displacement)
  const distNoseLeft = Math.abs(nose.x - lOuter.x);
  const distNoseRight = Math.abs(rOuter.x - nose.x);
  const eyeSpan = distNoseLeft + distNoseRight;
  const yawRatio = eyeSpan > 0 ? (distNoseLeft - distNoseRight) / eyeSpan : 0;
  const yaw = Math.max(-90, Math.min(90, yawRatio * 105.0)) - (calibration.neutralYaw ?? 0);

  const eyeYMid = (lOuter.y + rOuter.y) / 2;
  const distNoseEye = nose.y - eyeYMid;
  const distNoseChin = Math.max(1e-4, chin.y - nose.y);
  const totalVert = Math.max(1e-4, distNoseEye + distNoseChin);
  const pitchBounded = distNoseEye / totalVert;
  const pitch = Math.max(-55, Math.min(55, (pitchBounded - 0.37) * 115.0)) - (calibration.neutralPitch ?? 0);

  // Roll-compensated iris ratios
  const rollRad = Math.atan2(rOuter.y - lOuter.y, rOuter.x - lOuter.x);
  const cosR = Math.cos(-rollRad);
  const sinR = Math.sin(-rollRad);

  const avgPt = (ids: number[]): LandmarkPoint => {
    let sx = 0;
    let sy = 0;
    for (const id of ids) {
      sx += landmarks[id]!.x;
      sy += landmarks[id]!.y;
    }
    return { x: sx / ids.length, y: sy / ids.length };
  };

  const lIris = avgPt([468, 469, 470, 471, 472]);
  const rIris = avgPt([473, 474, 475, 476, 477]);

  const lMidX = (lInner.x + lOuter.x) / 2;
  const lMidY = (lInner.y + lOuter.y) / 2;
  const lRotX = (lIris.x - lMidX) * cosR - (lIris.y - lMidY) * sinR;
  const lRotY = (lIris.x - lMidX) * sinR + (lIris.y - lMidY) * cosR;
  const hLeft = lH > 0 ? 0.5 + lRotX / lH : 0.5;
  const vLeft = lH > 0 ? 0.5 + lRotY / (lH * 0.35) : 0.5;

  const rMidX = (rInner.x + rOuter.x) / 2;
  const rMidY = (rInner.y + rOuter.y) / 2;
  const rRotX = (rIris.x - rMidX) * cosR - (rIris.y - rMidY) * sinR;
  const rRotY = (rIris.x - rMidX) * sinR + (rIris.y - rMidY) * cosR;
  const hRight = rH > 0 ? 0.5 + rRotX / rH : 0.5;
  const vRight = rH > 0 ? 0.5 + rRotY / (rH * 0.35) : 0.5;

  const irisH = (hLeft + hRight) / 2;
  const irisV = (vLeft + vRight) / 2;

  const hRatio = Math.max(0, Math.min(1, irisH + 0.14 * (yaw / 45) - (calibration.hOffset ?? 0)));
  const vRatio = Math.max(0, Math.min(1, irisV + 0.14 * (pitch / 45) - (calibration.vOffset ?? 0)));

  let headOrientation: "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN" = "CENTER";
  if (yaw > headThresholdDeg) headOrientation = "RIGHT";
  else if (yaw < -headThresholdDeg) headOrientation = "LEFT";
  else if (pitch > headThresholdDeg * 0.9) headOrientation = "DOWN";
  else if (pitch < -headThresholdDeg * 0.9) headOrientation = "UP";

  let gazeZone: "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN" = "CENTER";
  if (!eyeClosed) {
    if (hRatio < calibration.leftThresh) gazeZone = "LEFT";
    else if (hRatio > calibration.rightThresh) gazeZone = "RIGHT";
    else if (vRatio < calibration.upThresh) gazeZone = "UP";
    else if (vRatio > calibration.downThresh) gazeZone = "DOWN";
  }

  const minX = Math.min(lCheek.x, rCheek.x, lOuter.x);
  const maxX = Math.max(lCheek.x, rCheek.x, rOuter.x);
  const minY = Math.min(forehead.y, lOuter.y, rOuter.y);
  const maxY = Math.max(chin.y, lOuter.y, rOuter.y);

  return {
    ear,
    eyeClosed,
    yaw: Number(yaw.toFixed(1)),
    pitch: Number(pitch.toFixed(1)),
    hRatio: Number(hRatio.toFixed(3)),
    vRatio: Number(vRatio.toFixed(3)),
    gazeZone,
    headOrientation,
    bbox: {
      x: minX,
      y: minY,
      w: Math.max(0.01, maxX - minX),
      h: Math.max(0.01, maxY - minY),
      confidence: 0.95,
    },
  };
}

export interface LocalCalibrationSample {
  target: "CENTER" | "TOP" | "RIGHT" | "BOTTOM" | "LEFT";
  hRatio: number;
  vRatio: number;
  yaw: number;
  pitch: number;
}

export function computeLocalCalibration(samples: LocalCalibrationSample[]): GazeCalibrationProfile {
  const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  const byTarget = (t: LocalCalibrationSample["target"]) => {
    const g = samples.filter((s) => s.target === t);
    if (!g.length) return null;
    return {
      h: avg(g.map((x) => x.hRatio)) ?? 0.5,
      v: avg(g.map((x) => x.vRatio)) ?? 0.5,
      yaw: avg(g.map((x) => x.yaw)) ?? 0,
      pitch: avg(g.map((x) => x.pitch)) ?? 0,
    };
  };

  const center = byTarget("CENTER");
  if (!center) return { ...DEFAULT_GAZE_CALIBRATION, calibratedAt: new Date().toISOString() };

  const left = byTarget("LEFT");
  const right = byTarget("RIGHT");
  const top = byTarget("TOP");
  const bottom = byTarget("BOTTOM");

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const leftDelta = left ? Math.abs(center.h - left.h) : 0.14;
  const rightDelta = right ? Math.abs(right.h - center.h) : 0.14;
  const upDelta = top ? Math.abs(center.v - top.v) : 0.18;
  const downDelta = bottom ? Math.abs(bottom.v - center.v) : 0.18;

  return {
    hOffset: Number((center.h - 0.5).toFixed(3)),
    vOffset: Number((center.v - 0.5).toFixed(3)),
    neutralYaw: Number(center.yaw.toFixed(1)),
    neutralPitch: Number(center.pitch.toFixed(1)),
    leftThresh: Number(clamp(0.5 - Math.max(0.12, leftDelta * 1.10), 0.22, 0.36).toFixed(3)),
    rightThresh: Number(clamp(0.5 + Math.max(0.12, rightDelta * 1.10), 0.64, 0.78).toFixed(3)),
    upThresh: Number(clamp(0.5 - Math.max(0.14, upDelta * 1.10), 0.18, 0.34).toFixed(3)),
    downThresh: Number(clamp(0.5 + Math.max(0.14, downDelta * 1.10), 0.66, 0.82).toFixed(3)),
    calibratedAt: new Date().toISOString(),
  };
}

export const MULTI_PERSON_MIN_SCORE = 5.0;
export const MULTI_PERSON_ALERT_COOLDOWN_MS = 30_000;
export const MULTI_PERSON_CLEAR_RESET_MS = 10_000;

export const PHONE_MIN_SCORE = 1.4;
export const PHONE_ALERT_COOLDOWN_MS = 25_000;
export const PHONE_CLEAR_RESET_MS = 6_000;

export const ABSENCE_DURATION_MS = 5_000;
export const ABSENCE_REPEAT_MS = 10_000;

export const GAZE_DURATION_MS = 2_000;
export const GAZE_ALERT_COOLDOWN_MS = 8_000;

export const HEAD_TURN_DURATION_MS = 2_000;
export const HEAD_TURN_COOLDOWN_MS = 8_000;

/**
 * Unified pure frame-tick evaluator for the rewritten Client Vision AI Engine:
 * - Eye Gaze Deviation: 1s sustained outside calibrated screen bounds
 * - Head Movement: 1s sustained head turn/tilt
 * - Phone Detection: fast (~1.0s–1.8s) leaky confidence accumulator + 25s episode lockout
 * - Dual Person Detection: NMS-deduped faces/persons + 30s episode lockout (never 2 strikes in 10s)
 * - Face Absence: 5s sustained absence
 */
export function evaluateClientProctorTick(
  state: ClientProctorState,
  input: ClientProctorTickInput,
  now: number,
): {
  faceCount: number;
  personCount: number;
  noPersonAlert: string | null;
  signals: ProctorViolationSignal[];
  logs: Array<{ message: string; level: "info" | "warn" | "error" }>;
} {
  const signals: ProctorViolationSignal[] = [];
  const logs: Array<{ message: string; level: "info" | "warn" | "error" }> = [];

  const dedupedFaces = filterNonOverlappingBoxes(input.faces, 0.55, 0.012, 0.45);
  const dedupedPersons = filterNonOverlappingBoxes(input.persons, 0.72, 0.05, 0.40);

  const faceCount = input.noFrameFallbackZero ? 0 : dedupedFaces.length;
  const personCount = input.noFrameFallbackZero ? 0 : dedupedPersons.length;
  // Require strong evidence for >1 person (avoid counting 1 face + 1 background phantom person box)
  const effectivePeople =
    faceCount > 1
      ? faceCount
      : personCount > 1
        ? personCount
        : Math.max(faceCount, personCount);

  // 1. Face Absence (5s sustained)
  let noPersonAlert: string | null = null;
  if (effectivePeople === 0) {
    if (state.absenceStartMs === null) {
      state.absenceStartMs = now;
      logs.push({ message: "No person detected in camera frame.", level: "warn" });
    }
    const elapsedMs = now - state.absenceStartMs;
    const elapsedSec = Math.floor(elapsedMs / 1000);
    noPersonAlert = `No person visible in camera frame (${elapsedSec}s). Return to frame immediately.`;
    if (elapsedMs >= ABSENCE_DURATION_MS && now - state.lastAbsenceAlertAt >= ABSENCE_REPEAT_MS) {
      state.lastAbsenceAlertAt = now;
      const msg = `No person visible in camera frame for ${elapsedSec}s.`;
      logs.push({ message: `ALERT: ${msg}`, level: "error" });
      signals.push({ eventType: "face_absence", description: msg, severity: "CRITICAL" });
    }
  } else {
    if (state.absenceStartMs !== null) {
      logs.push({ message: "Candidate returned to camera frame.", level: "info" });
    }
    state.absenceStartMs = null;
  }

  // 2. Multiple Persons Detected (NMS deduped + episode lockout)
  if (effectivePeople > 1) {
    state.multiPersonClearSinceMs = null;
    state.multiPersonEvidence = Math.min(5, state.multiPersonEvidence + 1);
    if (
      !state.multiPersonEpisodeActive &&
      state.multiPersonEvidence >= MULTI_PERSON_MIN_SCORE &&
      now - state.lastMultiPersonAlertAt >= MULTI_PERSON_ALERT_COOLDOWN_MS
    ) {
      state.lastMultiPersonAlertAt = now;
      state.multiPersonEpisodeActive = true;
      state.multiPersonEvidence = 0;
      const msg = `Multiple people detected in camera frame (${effectivePeople} people).`;
      logs.push({ message: `ALERT: ${msg}`, level: "error" });
      signals.push({ eventType: "secondary_person_detected", description: msg, severity: "CRITICAL" });
    }
  } else {
    state.multiPersonEvidence = Math.max(0, state.multiPersonEvidence - 0.5);
    if (state.multiPersonEpisodeActive) {
      if (state.multiPersonClearSinceMs === null) {
        state.multiPersonClearSinceMs = now;
      } else if (now - state.multiPersonClearSinceMs >= MULTI_PERSON_CLEAR_RESET_MS) {
        state.multiPersonEpisodeActive = false;
        state.multiPersonClearSinceMs = null;
      }
    }
  }

  // 3. Phone Detection (fast ~1.0–1.5s leaky accumulator + 25s episode lockout)
  const validPhoneHits = input.phoneHits
    .filter((p) => p.confidence >= 0.28 && (p.w * p.h === 0 || p.w * p.h >= 0.0010))
    .sort((a, b) => b.confidence - a.confidence);

  if (validPhoneHits.length > 0) {
    state.phoneClearSinceMs = null;
    const top = validPhoneHits[0]!;
    const increment = top.confidence >= 0.55 ? 1.1 : top.confidence >= 0.38 ? 0.9 : 0.65;
    state.phoneEvidence = Math.min(4.0, state.phoneEvidence + increment);

    if (
      !state.phoneEpisodeActive &&
      state.phoneEvidence >= PHONE_MIN_SCORE &&
      now - state.lastPhoneAlertAt >= PHONE_ALERT_COOLDOWN_MS
    ) {
      state.lastPhoneAlertAt = now;
      state.phoneEpisodeActive = true;
      state.phoneEvidence = 0;
      const msg = `Mobile phone detected (${Math.round(top.confidence * 100)}% confidence).`;
      logs.push({ message: `ALERT: ${msg}`, level: "error" });
      signals.push({ eventType: "phone_detected", description: msg, severity: "CRITICAL" });
    }
  } else {
    state.phoneEvidence = Math.max(0, state.phoneEvidence - 0.3);
    if (state.phoneEpisodeActive) {
      if (state.phoneClearSinceMs === null) {
        state.phoneClearSinceMs = now;
      } else if (now - state.phoneClearSinceMs >= PHONE_CLEAR_RESET_MS) {
        state.phoneEpisodeActive = false;
        state.phoneClearSinceMs = null;
      }
    }
  }

  // 4. Eye Gaze Deviation (1s sustained)
  const gazeAway =
    effectivePeople >= 1 &&
    !input.eyeClosed &&
    input.gazeZone !== undefined &&
    input.gazeZone !== "CENTER" &&
    input.gazeZone !== "OFF_SCREEN";
  if (gazeAway) {
    if (state.gazeDeviatedSinceMs === null) {
      state.gazeDeviatedSinceMs = now;
    } else if (
      now - state.gazeDeviatedSinceMs >= GAZE_DURATION_MS &&
      now - state.lastGazeAlertAt >= GAZE_ALERT_COOLDOWN_MS
    ) {
      state.lastGazeAlertAt = now;
      const msg = `Eye gaze deviated (${input.gazeZone}) for >= 2s.`;
      logs.push({ message: `WARN: ${msg}`, level: "warn" });
      signals.push({ eventType: "gaze_deviation", description: msg, severity: "MEDIUM" });
    }
  } else {
    state.gazeDeviatedSinceMs = null;
  }

  // 5. Head Movement Deviation (2s sustained)
  const headAway =
    effectivePeople >= 1 &&
    input.headOrientation !== undefined &&
    input.headOrientation !== "CENTER";
  if (headAway) {
    if (state.headDeviatedSinceMs === null) {
      state.headDeviatedSinceMs = now;
    } else if (
      now - state.headDeviatedSinceMs >= HEAD_TURN_DURATION_MS &&
      now - state.lastHeadAlertAt >= HEAD_TURN_COOLDOWN_MS
    ) {
      state.lastHeadAlertAt = now;
      const degTxt =
        typeof input.headYawDeg === "number" ? ` (yaw ${input.headYawDeg}°, pitch ${input.headPitchDeg ?? 0}°)` : "";
      const msg = `Sustained head movement (${input.headOrientation})${degTxt} for >= 2s.`;
      logs.push({ message: `WARN: ${msg}`, level: "warn" });
      signals.push({ eventType: "head_pose_deviation", description: msg, severity: "MEDIUM" });
    }
  } else {
    state.headDeviatedSinceMs = null;
  }

  return { faceCount, personCount, noPersonAlert, signals, logs };
}

export type ViolationCategory =
  | "MULTI_PERSON"
  | "PHONE"
  | "OBJECT"
  | "ABSENCE"
  | "GAZE"
  | "HEAD"
  | "BROWSER_FOCUS"
  | "HARDWARE"
  | "OTHER";

export function classifyViolationCategory(eventType: string): ViolationCategory {
  const up = String(eventType || "").toUpperCase();
  if (up.includes("SECONDARY") || up.includes("MULTI_PERSON") || up.includes("MULTIPLE_FACE") || up.includes("MULTIPLE_PEOPLE")) {
    return "MULTI_PERSON";
  }
  if (up.includes("PHONE") || up.includes("CELL")) return "PHONE";
  if (up.includes("OBJECT") || up.includes("SUSPICIOUS")) return "OBJECT";
  if (up.includes("ABSEN") || up.includes("FACE_UNAVAILABLE")) return "ABSENCE";
  if (up.includes("GAZE")) return "GAZE";
  if (up.includes("HEAD")) return "HEAD";
  if (up.includes("TAB") || up.includes("FOCUS") || up.includes("WINDOW") || up.includes("FULLSCREEN") || up.includes("DEVTOOLS")) {
    return "BROWSER_FOCUS";
  }
  if (up.includes("DISPLAY") || up.includes("USB") || up.includes("PORT")) return "HARDWARE";
  return "OTHER";
}

export const CATEGORY_COOLDOWN_MS: Record<ViolationCategory, number> = {
  MULTI_PERSON: 25_000,
  PHONE: 25_000,
  OBJECT: 25_000,
  ABSENCE: 10_000,
  GAZE: 8_000,
  HEAD: 8_000,
  BROWSER_FOCUS: 3_000,
  HARDWARE: 10_000,
  OTHER: 2_000,
};

export function shouldAcceptViolation(
  lastAtByCategory: Record<string, number>,
  eventType: string,
  now: number,
): boolean {
  const category = classifyViolationCategory(eventType);
  const cooldown = CATEGORY_COOLDOWN_MS[category] ?? 2_000;
  const lastAt = lastAtByCategory[category];
  if (lastAt !== undefined && now - lastAt < cooldown) {
    return false;
  }
  lastAtByCategory[category] = now;
  return true;
}
