export interface NormalizedBox {
  x: number; // normalized 0..1 (or consistent pixel unit)
  y: number;
  w: number;
  h: number;
  confidence: number;
  label?: string;
}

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
  headTurnStartMs: number | null;
  lastHeadTurnAlertAt: number;
}

export interface ClientProctorTickInput {
  faces: NormalizedBox[];
  persons: NormalizedBox[];
  phoneHits: NormalizedBox[];
  headTurned: boolean;
  labActive: boolean;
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
    headTurnStartMs: null,
    lastHeadTurnAlertAt: -Infinity,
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
  asymThreshold = 0.42,
): boolean {
  if (!keypoints || keypoints.length < 3) return false;
  const rightEye = keypoints[0];
  const leftEye = keypoints[1];
  const noseTip = keypoints[2];
  if (!rightEye || !leftEye || !noseTip) return false;
  const eyeSpan = Math.abs(leftEye.x - rightEye.x);
  if (eyeSpan <= 1e-4) return false;
  const eyeMidX = (leftEye.x + rightEye.x) / 2;
  const asym = Math.abs(noseTip.x - eyeMidX) / eyeSpan;
  return asym >= asymThreshold;
}

export const MULTI_PERSON_MIN_SCORE = 2.8;
export const MULTI_PERSON_ALERT_COOLDOWN_MS = 30_000;
export const MULTI_PERSON_CLEAR_RESET_MS = 10_000;

export const PHONE_MIN_SCORE = 2.0;
export const PHONE_ALERT_COOLDOWN_MS = 25_000;
export const PHONE_CLEAR_RESET_MS = 6_000;

export const ABSENCE_DURATION_MS = 5_000;
export const ABSENCE_REPEAT_MS = 10_000;

export const HEAD_TURN_DURATION_MS = 1_000;
export const HEAD_TURN_COOLDOWN_MS = 6_000;

/**
 * Pure frame-tick evaluator used by `useClientVisionProctor` and automated test suites.
 * Ensures:
 * - Fast phone detection (~1.2–2.2s) via leaky confidence accumulation (no fragile single-frame reset)
 * - Accurate multi-person detection with NMS overlap removal & 30s episode lockout (no duplicate strikes in 10s)
 * - 1-second sustained head-turn fallback when backend Face Landmarker lab is offline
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

  const dedupedFaces = filterNonOverlappingBoxes(input.faces, 0.70, 0.012, 0.45);
  const dedupedPersons = filterNonOverlappingBoxes(input.persons, 0.68, 0.025, 0.45);

  const faceCount = input.noFrameFallbackZero ? 0 : dedupedFaces.length;
  const personCount = input.noFrameFallbackZero ? 0 : dedupedPersons.length;
  const effectivePeople = Math.max(faceCount, personCount);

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

  // 2. Multiple Persons Detected (NMS deduped + episode lockout so same person cannot trigger 2 strikes in 10s)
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

  // 3. Phone Detection (leaky confidence accumulator for ~1.2–2.2s detection + 25s episode lockout)
  const validPhoneHits = input.phoneHits
    .filter((p) => p.confidence >= 0.48 && (p.w * p.h === 0 || p.w * p.h >= 0.002))
    .sort((a, b) => b.confidence - a.confidence);

  if (validPhoneHits.length > 0) {
    state.phoneClearSinceMs = null;
    const top = validPhoneHits[0]!;
    const increment = top.confidence >= 0.72 ? 1.4 : top.confidence >= 0.55 ? 1.0 : 0.6;
    state.phoneEvidence = Math.min(4.5, state.phoneEvidence + increment);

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
    state.phoneEvidence = Math.max(0, state.phoneEvidence - 0.35);
    if (state.phoneEpisodeActive) {
      if (state.phoneClearSinceMs === null) {
        state.phoneClearSinceMs = now;
      } else if (now - state.phoneClearSinceMs >= PHONE_CLEAR_RESET_MS) {
        state.phoneEpisodeActive = false;
        state.phoneClearSinceMs = null;
      }
    }
  }

  // 4. Local 1-second sustained head-turn fallback when backend Face Landmarker lab isn't active
  if (!input.labActive && input.headTurned && effectivePeople >= 1) {
    if (state.headTurnStartMs === null) {
      state.headTurnStartMs = now;
    } else if (
      now - state.headTurnStartMs >= HEAD_TURN_DURATION_MS &&
      now - state.lastHeadTurnAlertAt >= HEAD_TURN_COOLDOWN_MS
    ) {
      state.lastHeadTurnAlertAt = now;
      const msg = "Sustained head movement away from screen (1s+).";
      logs.push({ message: `WARN: ${msg}`, level: "warn" });
      signals.push({ eventType: "head_pose_deviation", description: msg, severity: "MEDIUM" });
    }
  } else {
    state.headTurnStartMs = null;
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
  GAZE: 5_000,
  HEAD: 5_000,
  BROWSER_FOCUS: 3_000,
  HARDWARE: 10_000,
  OTHER: 2_000,
};

/**
 * Prevents dual-source (client + backend) or single-episode alert storms.
 * Mutates `lastAtByCategory` when returning `true`.
 */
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
