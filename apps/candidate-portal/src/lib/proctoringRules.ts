/**
 * Pure (framework-free) rules for the in-browser proctoring engine.
 *
 * Models (loaded by useClientVisionProctor):
 *  - MediaPipe FaceLandmarker (478 landmarks incl. 10 iris points) → face count, head pose, iris gaze.
 *  - MediaPipe ObjectDetector (EfficientDet-Lite2, COCO) → "cell phone" and "person" boxes.
 *  - Optional backend RF-DETR detections fused in for phones.
 *
 * Core requirements this file encodes:
 *  - Gaze: candidates naturally read across the whole screen. Only a gaze that leaves the
 *    calibrated screen area (plus a tolerance margin) for a sustained period is a deviation.
 *    Gaze direction = head angle + eye-in-head angle, so reading with small head/eye movements
 *    stays inside the screen bounds.
 *  - Head: only a large, sustained turn/tilt away from the calibrated neutral pose counts.
 *  - Phone: quick (well under a second at the default tick) but only on consistent, phone-shaped
 *    "cell phone" detections; nothing else is ever reported as a phone.
 */

export interface NormalizedBox {
  x: number;
  y: number;
  w: number;
  h: number;
  confidence: number;
  label?: string;
}

/**
 * Calibrated gaze geometry, in "gaze degrees" (head angle + eye-in-head angle).
 * The calibration dots sit at the screen centre and the four screen edges, so the
 * measured values at those dots are the screen bounds.
 */
export interface GazeCalibrationProfile {
  version: 2;
  centerX: number;
  centerY: number;
  /** Gaze X at the screen's left / right edge dots and Y at the top / bottom edge dots. */
  leftX: number;
  rightX: number;
  topY: number;
  bottomY: number;
  neutralYaw: number;
  neutralPitch: number;
  calibratedAt?: string;
}

/** Uncalibrated fallback: the centre is learned from the first seconds of the exam. */
export const DEFAULT_GAZE_CALIBRATION: GazeCalibrationProfile = {
  version: 2,
  centerX: 0,
  centerY: 0,
  leftX: -22,
  rightX: 22,
  topY: -15,
  bottomY: 20,
  neutralYaw: 0,
  neutralPitch: 0,
};

export function isGazeCalibrationProfile(value: unknown): value is GazeCalibrationProfile {
  const v = value as Partial<GazeCalibrationProfile> | null;
  return Boolean(
    v &&
      v.version === 2 &&
      [v.centerX, v.centerY, v.leftX, v.rightX, v.topY, v.bottomY].every((n) => typeof n === "number" && Number.isFinite(n)),
  );
}

export interface ProctorViolationSignal {
  eventType: string;
  description: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}

export type GazeZone = "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN";

export interface ClientProctorState {
  absenceStartMs: number | null;
  lastAbsenceAlertAt: number;
  multiPersonEvidence: number;
  multiPersonEpisodeActive: boolean;
  multiPersonClearSinceMs: number | null;
  lastMultiPersonAlertAt: number;
  /** Phone candidates followed across frames (a real phone stays in one place; noise jumps around). */
  phoneTracks: PhoneTrack[];
  phoneEpisodeActive: boolean;
  phoneClearSinceMs: number | null;
  lastPhoneAlertAt: number;
  gazeDeviatedSinceMs: number | null;
  gazeOnScreenSinceMs: number | null;
  lastGazeAlertAt: number;
  headDeviatedSinceMs: number | null;
  headCenteredSinceMs: number | null;
  lastHeadAlertAt: number;
}

export interface ClientProctorTickInput {
  faces: NormalizedBox[];
  persons: NormalizedBox[];
  phoneHits: NormalizedBox[];
  /** CENTER = looking at the screen; any other value = off-screen in that direction. */
  gazeZone?: GazeZone | "OFF_SCREEN";
  headOrientation?: GazeZone;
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
    phoneTracks: [],
    phoneEpisodeActive: false,
    phoneClearSinceMs: null,
    lastPhoneAlertAt: -Infinity,
    gazeDeviatedSinceMs: null,
    gazeOnScreenSinceMs: null,
    lastGazeAlertAt: -Infinity,
    headDeviatedSinceMs: null,
    headCenteredSinceMs: null,
    lastHeadAlertAt: -Infinity,
  };
}

// ---------------------------------------------------------------------------------------------
// Phones
// ---------------------------------------------------------------------------------------------

/** COCO only has "cell phone"; other detectors may say "mobile phone" / "smartphone". */
const PHONE_LABEL_SET = new Set(["cell phone", "cellphone", "mobile phone", "phone", "smartphone", "mobile"]);

export function isPhoneLabel(rawLabel: string): boolean {
  const norm = String(rawLabel || "").trim().toLowerCase().replace(/[_-]+/g, " ");
  return PHONE_LABEL_SET.has(norm);
}

/** A box that could physically be a phone in a webcam frame (not a sliver, not the whole frame). */
export function isPlausiblePhoneBox(b: NormalizedBox): boolean {
  if (b.w <= 0 || b.h <= 0) return true; // detector gave no box: rely on the score alone
  const area = b.w * b.h;
  if (area < 0.0012 || area > 0.3) return false;
  const aspect = Math.max(b.w, b.h) / Math.max(1e-6, Math.min(b.w, b.h));
  return aspect <= 3.4;
}

/** A detection below this is ignored outright (COCO "cell phone" misfires on hands, remotes and dark shapes at 0.3–0.45). */
export const PHONE_MIN_CONFIDENCE = 0.45;
/** One frame this confident is enough on its own. */
export const PHONE_INSTANT_CONFIDENCE = 0.9;
/** Two sightings of the same object with this mean score confirm a phone (~0.35–0.7 s). */
export const PHONE_PAIR_MEAN = 0.62;
/** Three sightings of the same object with this mean score confirm a phone (~0.7–1.1 s). */
export const PHONE_TRIPLE_MEAN = 0.52;
/** Sightings older than this no longer count. */
export const PHONE_TRACK_WINDOW_MS = 2_500;

export interface PhoneTrack {
  box: NormalizedBox;
  hits: Array<{ t: number; score: number }>;
  lastSeen: number;
}

/** True when the box sits on the inner part of a face (glasses, nostrils, a beard are not phones). */
export function phoneBoxOnFace(p: NormalizedBox, faces: NormalizedBox[]): boolean {
  if (p.w <= 0 || p.h <= 0) return false;
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  return faces.some((f) => {
    if (f.w <= 0 || f.h <= 0) return false;
    const inner = { x: f.x + f.w * 0.2, y: f.y + f.h * 0.2, w: f.w * 0.6, h: f.h * 0.6 };
    const centreInside = cx >= inner.x && cx <= inner.x + inner.w && cy >= inner.y && cy <= inner.y + inner.h;
    return centreInside || computeBoxIoU(p, f) > 0.45;
  });
}

function sameObject(a: NormalizedBox, b: NormalizedBox): boolean {
  if (a.w <= 0 || b.w <= 0) return true; // no geometry: treat score-only hits as one object
  if (computeBoxIoU(a, b) >= 0.15) return true;
  const dx = a.x + a.w / 2 - (b.x + b.w / 2);
  const dy = a.y + a.h / 2 - (b.y + b.h / 2);
  return Math.hypot(dx, dy) <= Math.max(a.w, a.h, b.w, b.h) * 0.6 + 0.04;
}

/** Feed one frame's phone candidates into the tracks; returns the best confirmed track, if any. */
export function updatePhoneTracks(tracks: PhoneTrack[], hits: NormalizedBox[], now: number): { confirmed: PhoneTrack | null; tracks: PhoneTrack[] } {
  const live = tracks
    .map((t) => ({ ...t, hits: t.hits.filter((h) => now - h.t <= PHONE_TRACK_WINDOW_MS) }))
    .filter((t) => t.hits.length > 0 && now - t.lastSeen <= PHONE_TRACK_WINDOW_MS);
  const used = new Set<PhoneTrack>();
  for (const hit of [...hits].sort((a, b) => b.confidence - a.confidence)) {
    const match = live.find((t) => !used.has(t) && sameObject(t.box, hit));
    if (match) {
      used.add(match);
      match.hits.push({ t: now, score: hit.confidence });
      match.lastSeen = now;
      if (hit.w > 0 && match.box.w > 0) {
        const k = 0.5;
        match.box = {
          x: match.box.x + (hit.x - match.box.x) * k,
          y: match.box.y + (hit.y - match.box.y) * k,
          w: match.box.w + (hit.w - match.box.w) * k,
          h: match.box.h + (hit.h - match.box.h) * k,
          confidence: hit.confidence,
          label: hit.label,
        };
      }
    } else if (live.length < 6) {
      const t: PhoneTrack = { box: { ...hit }, hits: [{ t: now, score: hit.confidence }], lastSeen: now };
      live.push(t);
      used.add(t);
    }
  }
  let confirmed: PhoneTrack | null = null;
  for (const t of live) {
    const scores = t.hits.map((h) => h.score);
    const max = Math.max(...scores);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const ok =
      (t.lastSeen === now && max >= PHONE_INSTANT_CONFIDENCE) ||
      (scores.length >= 2 && mean >= PHONE_PAIR_MEAN) ||
      (scores.length >= 3 && mean >= PHONE_TRIPLE_MEAN);
    if (ok && t.lastSeen === now && (!confirmed || max > Math.max(...confirmed.hits.map((h) => h.score)))) confirmed = t;
  }
  return { confirmed, tracks: live };
}

export const PHONE_ALERT_COOLDOWN_MS = 20_000;
export const PHONE_CLEAR_RESET_MS = 5_000;

// ---------------------------------------------------------------------------------------------
// Boxes
// ---------------------------------------------------------------------------------------------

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
  asymThreshold = 0.4,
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

// ---------------------------------------------------------------------------------------------
// Face landmarks → head pose + gaze
// ---------------------------------------------------------------------------------------------

export interface LandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

function dist2(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Eye-in-head rotation per unit of iris offset (offset normalised by eye width). */
const EYE_H_DEG_PER_UNIT = 140;
const EYE_V_DEG_PER_UNIT = 100;
/** Head yaw scale: nose/eye-corner asymmetry ratio → approximate degrees. */
const YAW_DEG_PER_UNIT = 75;
const PITCH_DEG_PER_UNIT = 115;

export interface FaceGazeMetrics {
  ear: number;
  eyeClosed: boolean;
  /** Raw head yaw/pitch in approximate degrees (positive yaw = nose towards image right, positive pitch = down). */
  yaw: number;
  pitch: number;
  /** Iris position inside the eye, 0.5 = centred. */
  hRatio: number;
  vRatio: number;
  /** Combined gaze direction (head + eyes) in approximate degrees. */
  gazeX: number;
  gazeY: number;
  /** Classification against the given calibration (no smoothing / no timing). */
  gazeZone: GazeZone;
  headOrientation: GazeZone;
  bbox: NormalizedBox;
}

/**
 * Head pose, iris gaze and eye openness from MediaPipe FaceLandmarker's 478 normalised landmarks.
 * Pass a calibration to also get an instantaneous on/off-screen classification.
 */
export function extractGazeAndHeadFromLandmarks(
  landmarks: LandmarkPoint[],
  calibration: GazeCalibrationProfile = DEFAULT_GAZE_CALIBRATION,
): FaceGazeMetrics | null {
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
  const eyeClosed = ear < 0.15;

  // Head yaw: nose position between the outer eye corners.
  const distNoseLeft = Math.abs(nose.x - lOuter.x);
  const distNoseRight = Math.abs(rOuter.x - nose.x);
  const eyeSpan = distNoseLeft + distNoseRight;
  const yawRatio = eyeSpan > 0 ? (distNoseLeft - distNoseRight) / eyeSpan : 0;
  const yaw = Math.max(-80, Math.min(80, yawRatio * YAW_DEG_PER_UNIT));

  // Head pitch: nose height between the eye line and the chin.
  const eyeYMid = (lOuter.y + rOuter.y) / 2;
  const distNoseEye = nose.y - eyeYMid;
  const distNoseChin = Math.max(1e-4, chin.y - nose.y);
  const totalVert = Math.max(1e-4, distNoseEye + distNoseChin);
  const pitch = Math.max(-60, Math.min(60, (distNoseEye / totalVert - 0.37) * PITCH_DEG_PER_UNIT));

  // Roll-compensated iris offsets, normalised by eye width.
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
  const irisOffset = (iris: LandmarkPoint, a: LandmarkPoint, b: LandmarkPoint, width: number) => {
    if (width <= 0) return { h: 0, v: 0 };
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const rx = (iris.x - mx) * cosR - (iris.y - my) * sinR;
    const ry = (iris.x - mx) * sinR + (iris.y - my) * cosR;
    return { h: rx / width, v: ry / width };
  };
  const lOff = irisOffset(avgPt([468, 469, 470, 471, 472]), lInner, lOuter, lH);
  const rOff = irisOffset(avgPt([473, 474, 475, 476, 477]), rInner, rOuter, rH);
  const eyeH = (lOff.h + rOff.h) / 2;
  const eyeV = (lOff.v + rOff.v) / 2;

  const gazeX = yaw + EYE_H_DEG_PER_UNIT * eyeH;
  const gazeY = pitch + EYE_V_DEG_PER_UNIT * eyeV;

  const minX = Math.min(lCheek.x, rCheek.x, lOuter.x);
  const maxX = Math.max(lCheek.x, rCheek.x, rOuter.x);
  const minY = Math.min(forehead.y, lOuter.y, rOuter.y);
  const maxY = Math.max(chin.y, lOuter.y, rOuter.y);

  return {
    ear,
    eyeClosed,
    yaw: Number(yaw.toFixed(1)),
    pitch: Number(pitch.toFixed(1)),
    hRatio: Number((0.5 + eyeH).toFixed(3)),
    vRatio: Number((0.5 + eyeV).toFixed(3)),
    gazeX: Number(gazeX.toFixed(1)),
    gazeY: Number(gazeY.toFixed(1)),
    gazeZone: eyeClosed ? "CENTER" : classifyGaze(gazeX, gazeY, calibration),
    headOrientation: classifyHead(yaw, pitch, calibration),
    bbox: {
      x: minX,
      y: minY,
      w: Math.max(0.01, maxX - minX),
      h: Math.max(0.01, maxY - minY),
      confidence: 0.95,
    },
  };
}

/** Tolerance outside the screen edge before a gaze counts as off-screen. */
const GAZE_MARGIN_MIN_DEG = 7;
const GAZE_MARGIN_FRACTION = 0.35;
/** Looking at the lower part of the screen / keyboard edge is common: allow a wider band below. */
const GAZE_DOWN_MARGIN_MIN_DEG = 10;
const GAZE_DOWN_MARGIN_FRACTION = 0.5;

/** Screen bounds (gaze degrees) including the tolerance margin. */
export function gazeBounds(cal: GazeCalibrationProfile) {
  const xLo = Math.min(cal.leftX, cal.rightX, cal.centerX);
  const xHi = Math.max(cal.leftX, cal.rightX, cal.centerX);
  const yLo = Math.min(cal.topY, cal.bottomY, cal.centerY);
  const yHi = Math.max(cal.topY, cal.bottomY, cal.centerY);
  const halfLeft = Math.max(6, cal.centerX - xLo);
  const halfRight = Math.max(6, xHi - cal.centerX);
  const halfUp = Math.max(5, cal.centerY - yLo);
  const halfDown = Math.max(6, yHi - cal.centerY);
  return {
    minX: cal.centerX - halfLeft - Math.max(GAZE_MARGIN_MIN_DEG, halfLeft * GAZE_MARGIN_FRACTION),
    maxX: cal.centerX + halfRight + Math.max(GAZE_MARGIN_MIN_DEG, halfRight * GAZE_MARGIN_FRACTION),
    minY: cal.centerY - halfUp - Math.max(GAZE_MARGIN_MIN_DEG, halfUp * GAZE_MARGIN_FRACTION),
    maxY: cal.centerY + halfDown + Math.max(GAZE_DOWN_MARGIN_MIN_DEG, halfDown * GAZE_DOWN_MARGIN_FRACTION),
  };
}

/**
 * On-screen → CENTER; otherwise the direction the gaze left the screen (from the candidate's
 * point of view: positive X is the camera image's right, i.e. the candidate's left).
 */
export function classifyGaze(gazeX: number, gazeY: number, cal: GazeCalibrationProfile): GazeZone {
  const b = gazeBounds(cal);
  const overX = gazeX > b.maxX ? gazeX - b.maxX : gazeX < b.minX ? b.minX - gazeX : 0;
  const overY = gazeY > b.maxY ? gazeY - b.maxY : gazeY < b.minY ? b.minY - gazeY : 0;
  if (overX === 0 && overY === 0) return "CENTER";
  if (overX >= overY) return gazeX > b.maxX ? "LEFT" : "RIGHT";
  return gazeY > b.maxY ? "DOWN" : "UP";
}

/** Head turned/tilted well away from the calibrated neutral pose. */
export const HEAD_YAW_LIMIT_DEG = 32;
export const HEAD_PITCH_DOWN_LIMIT_DEG = 28;
export const HEAD_PITCH_UP_LIMIT_DEG = 22;

export function classifyHead(yaw: number, pitch: number, cal: GazeCalibrationProfile): GazeZone {
  const y = yaw - (cal.neutralYaw ?? 0);
  const p = pitch - (cal.neutralPitch ?? 0);
  if (y > HEAD_YAW_LIMIT_DEG) return "LEFT";
  if (y < -HEAD_YAW_LIMIT_DEG) return "RIGHT";
  if (p > HEAD_PITCH_DOWN_LIMIT_DEG) return "DOWN";
  if (p < -HEAD_PITCH_UP_LIMIT_DEG) return "UP";
  return "CENTER";
}

/**
 * Smooths per-frame face metrics and classifies them. Without a calibration profile it learns the
 * candidate's neutral (screen-centre) pose from the first ~3 seconds of open-eyed frames.
 */
export class GazeTracker {
  private cal: GazeCalibrationProfile;
  private readonly calibrated: boolean;
  private warmup: Array<{ gx: number; gy: number; yaw: number; pitch: number }> = [];
  private sx: number | null = null;
  private sy: number | null = null;
  private syaw: number | null = null;
  private spitch: number | null = null;

  constructor(calibration: GazeCalibrationProfile | null, private readonly alpha = 0.35, private readonly warmupFrames = 8) {
    this.calibrated = Boolean(calibration && isGazeCalibrationProfile(calibration));
    this.cal = this.calibrated ? calibration! : { ...DEFAULT_GAZE_CALIBRATION };
  }

  get ready(): boolean {
    return this.calibrated || this.warmup.length >= this.warmupFrames;
  }

  update(m: Pick<FaceGazeMetrics, "gazeX" | "gazeY" | "yaw" | "pitch" | "eyeClosed">): {
    gazeZone: GazeZone;
    headOrientation: GazeZone;
    gazeX: number;
    gazeY: number;
    yaw: number;
    pitch: number;
  } {
    const ema = (prev: number | null, v: number) => (prev === null ? v : prev + this.alpha * (v - prev));
    // Head pose is valid with closed eyes; iris gaze is not (hold the last gaze value).
    this.syaw = ema(this.syaw, m.yaw);
    this.spitch = ema(this.spitch, m.pitch);
    if (!m.eyeClosed) {
      this.sx = ema(this.sx, m.gazeX);
      this.sy = ema(this.sy, m.gazeY);
    }

    if (!this.calibrated && this.warmup.length < this.warmupFrames) {
      if (!m.eyeClosed) this.warmup.push({ gx: m.gazeX, gy: m.gazeY, yaw: m.yaw, pitch: m.pitch });
      if (this.warmup.length === this.warmupFrames) {
        const med = (arr: number[]) => {
          const s = [...arr].sort((a, b) => a - b);
          return s[Math.floor(s.length / 2)]!;
        };
        const cx = med(this.warmup.map((w) => w.gx));
        const cy = med(this.warmup.map((w) => w.gy));
        const d = DEFAULT_GAZE_CALIBRATION;
        this.cal = {
          ...d,
          centerX: cx,
          centerY: cy,
          leftX: cx + d.leftX,
          rightX: cx + d.rightX,
          topY: cy + d.topY,
          bottomY: cy + d.bottomY,
          neutralYaw: med(this.warmup.map((w) => w.yaw)),
          neutralPitch: med(this.warmup.map((w) => w.pitch)),
        };
      }
    }

    const gx = this.sx ?? m.gazeX;
    const gy = this.sy ?? m.gazeY;
    const yaw = this.syaw ?? m.yaw;
    const pitch = this.spitch ?? m.pitch;
    if (!this.ready) return { gazeZone: "CENTER", headOrientation: "CENTER", gazeX: gx, gazeY: gy, yaw, pitch };
    return {
      gazeZone: classifyGaze(gx, gy, this.cal),
      headOrientation: classifyHead(yaw, pitch, this.cal),
      gazeX: Number(gx.toFixed(1)),
      gazeY: Number(gy.toFixed(1)),
      yaw: Number((yaw - this.cal.neutralYaw).toFixed(1)),
      pitch: Number((pitch - this.cal.neutralPitch).toFixed(1)),
    };
  }
}

export interface LocalCalibrationSample {
  target: "CENTER" | "TOP" | "RIGHT" | "BOTTOM" | "LEFT";
  gazeX: number;
  gazeY: number;
  yaw: number;
  pitch: number;
}

/** Build the screen-bounds profile from the 5-dot look check (centre + four screen edges). */
export function computeLocalCalibration(samples: LocalCalibrationSample[]): GazeCalibrationProfile {
  const median = (arr: number[]) => {
    const s = [...arr].sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)]! : null;
  };
  const byTarget = (t: LocalCalibrationSample["target"]) => {
    const g = samples.filter((s) => s.target === t);
    if (!g.length) return null;
    return {
      x: median(g.map((v) => v.gazeX))!,
      y: median(g.map((v) => v.gazeY))!,
      yaw: median(g.map((v) => v.yaw))!,
      pitch: median(g.map((v) => v.pitch))!,
    };
  };

  const center = byTarget("CENTER");
  if (!center) return { ...DEFAULT_GAZE_CALIBRATION, calibratedAt: new Date().toISOString() };
  const d = DEFAULT_GAZE_CALIBRATION;
  const clampSpan = (edge: number | undefined, c: number, fallback: number) => {
    if (edge === undefined) return c + fallback;
    const span = edge - c;
    const sign = span === 0 ? Math.sign(fallback) : Math.sign(span);
    // A sloppy look check must not shrink the screen to nothing or blow it up.
    return c + sign * Math.min(45, Math.max(8, Math.abs(span)));
  };
  const left = byTarget("LEFT");
  const right = byTarget("RIGHT");
  const top = byTarget("TOP");
  const bottom = byTarget("BOTTOM");

  return {
    version: 2,
    centerX: Number(center.x.toFixed(1)),
    centerY: Number(center.y.toFixed(1)),
    leftX: Number(clampSpan(left?.x, center.x, d.leftX).toFixed(1)),
    rightX: Number(clampSpan(right?.x, center.x, d.rightX).toFixed(1)),
    topY: Number(clampSpan(top?.y, center.y, d.topY).toFixed(1)),
    bottomY: Number(clampSpan(bottom?.y, center.y, d.bottomY).toFixed(1)),
    neutralYaw: Number(center.yaw.toFixed(1)),
    neutralPitch: Number(center.pitch.toFixed(1)),
    calibratedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------------------------
// Per-tick evaluation
// ---------------------------------------------------------------------------------------------

export const MULTI_PERSON_MIN_SCORE = 4.0;
export const MULTI_PERSON_ALERT_COOLDOWN_MS = 30_000;
export const MULTI_PERSON_CLEAR_RESET_MS = 10_000;

export const ABSENCE_DURATION_MS = 5_000;
export const ABSENCE_REPEAT_MS = 10_000;

/** Gaze must stay off the screen this long; brief glances never count. */
export const GAZE_DURATION_MS = 3_000;
export const GAZE_ALERT_COOLDOWN_MS = 10_000;
/** Back on screen this long ends an off-screen episode (noise shorter than this is ignored). */
export const GAZE_RETURN_RESET_MS = 700;

export const HEAD_TURN_DURATION_MS = 3_000;
export const HEAD_TURN_COOLDOWN_MS = 10_000;
export const HEAD_RETURN_RESET_MS = 700;

const GAZE_WORDS: Record<GazeZone, string> = {
  CENTER: "at the screen",
  LEFT: "to the left of the screen",
  RIGHT: "to the right of the screen",
  UP: "above the screen",
  DOWN: "below the screen",
};

/**
 * One frame of the client engine:
 * - Gaze: off the calibrated screen area for >= 3s (short returns under 0.7s do not reset it).
 * - Head: turned/tilted well past the neutral pose for >= 3s.
 * - Phone: phone-shaped "cell phone" detections off the face, tracked by position: confirmed by
 *   2 sightings of the same object (mean ≥ 0.62), 3 sightings (mean ≥ 0.52) or one ≥ 0.9 frame;
 *   one alert per episode.
 * - Multiple people: NMS-deduped faces/persons, one alert per episode.
 * - Face absence: 5s sustained.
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
  const dedupedPersons = filterNonOverlappingBoxes(input.persons, 0.72, 0.05, 0.4);

  const faceCount = input.noFrameFallbackZero ? 0 : dedupedFaces.length;
  const personCount = input.noFrameFallbackZero ? 0 : dedupedPersons.length;
  const effectivePeople =
    faceCount > 1 ? faceCount : personCount > 1 ? personCount : Math.max(faceCount, personCount);

  // 1. Face absence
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
    if (state.absenceStartMs !== null) logs.push({ message: "Candidate returned to camera frame.", level: "info" });
    state.absenceStartMs = null;
  }

  // 2. Multiple people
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
      const msg = `More than one person visible in camera view (${effectivePeople} detected).`;
      logs.push({ message: `ALERT: ${msg}`, level: "error" });
      signals.push({ eventType: "secondary_person_detected", description: msg, severity: "CRITICAL" });
    }
  } else {
    state.multiPersonEvidence = Math.max(0, state.multiPersonEvidence - 0.5);
    if (state.multiPersonEpisodeActive) {
      if (state.multiPersonClearSinceMs === null) state.multiPersonClearSinceMs = now;
      else if (now - state.multiPersonClearSinceMs >= MULTI_PERSON_CLEAR_RESET_MS) {
        state.multiPersonEpisodeActive = false;
        state.multiPersonClearSinceMs = null;
      }
    }
  }

  // 3. Phone: phone-shaped "cell phone" boxes, not on the face, seen in the same place across frames.
  const phones = input.phoneHits.filter(
    (p) =>
      (p.label === undefined || isPhoneLabel(p.label)) &&
      p.confidence >= PHONE_MIN_CONFIDENCE &&
      isPlausiblePhoneBox(p) &&
      !phoneBoxOnFace(p, dedupedFaces),
  );
  const tracked = updatePhoneTracks(state.phoneTracks, phones, now);
  state.phoneTracks = tracked.tracks;
  const confirmedPhone = tracked.confirmed;

  if (phones.length) {
    state.phoneClearSinceMs = null;
    if (confirmedPhone && !state.phoneEpisodeActive && now - state.lastPhoneAlertAt >= PHONE_ALERT_COOLDOWN_MS) {
      state.lastPhoneAlertAt = now;
      state.phoneEpisodeActive = true;
      const peak = Math.max(...confirmedPhone.hits.map((h) => h.score));
      const msg = `Mobile phone detected in camera view (${Math.round(peak * 100)}% confidence, seen in ${confirmedPhone.hits.length} frame${confirmedPhone.hits.length === 1 ? "" : "s"}).`;
      logs.push({ message: `ALERT: ${msg}`, level: "error" });
      signals.push({ eventType: "phone_detected", description: msg, severity: "CRITICAL" });
    }
  } else if (state.phoneEpisodeActive) {
    if (state.phoneClearSinceMs === null) state.phoneClearSinceMs = now;
    else if (now - state.phoneClearSinceMs >= PHONE_CLEAR_RESET_MS) {
      state.phoneEpisodeActive = false;
      state.phoneClearSinceMs = null;
    }
  }

  // 4. Gaze off the screen
  const gazeOff =
    effectivePeople === 1 &&
    !input.eyeClosed &&
    input.gazeZone !== undefined &&
    input.gazeZone !== "CENTER";
  if (gazeOff) {
    state.gazeOnScreenSinceMs = null;
    if (state.gazeDeviatedSinceMs === null) state.gazeDeviatedSinceMs = now;
    else if (now - state.gazeDeviatedSinceMs >= GAZE_DURATION_MS && now - state.lastGazeAlertAt >= GAZE_ALERT_COOLDOWN_MS) {
      state.lastGazeAlertAt = now;
      state.gazeDeviatedSinceMs = null;
      const where = input.gazeZone === "OFF_SCREEN" ? "away from the screen" : GAZE_WORDS[input.gazeZone as GazeZone];
      const msg = `Looking ${where} for over ${Math.round(GAZE_DURATION_MS / 1000)}s.`;
      logs.push({ message: `WARN: ${msg}`, level: "warn" });
      signals.push({ eventType: "gaze_deviation", description: msg, severity: "MEDIUM" });
    }
  } else if (state.gazeDeviatedSinceMs !== null) {
    if (state.gazeOnScreenSinceMs === null) state.gazeOnScreenSinceMs = now;
    if (now - state.gazeOnScreenSinceMs >= GAZE_RETURN_RESET_MS) {
      state.gazeDeviatedSinceMs = null;
      state.gazeOnScreenSinceMs = null;
    }
  }

  // 5. Head turned away
  const headAway = effectivePeople === 1 && input.headOrientation !== undefined && input.headOrientation !== "CENTER";
  if (headAway) {
    state.headCenteredSinceMs = null;
    if (state.headDeviatedSinceMs === null) state.headDeviatedSinceMs = now;
    else if (now - state.headDeviatedSinceMs >= HEAD_TURN_DURATION_MS && now - state.lastHeadAlertAt >= HEAD_TURN_COOLDOWN_MS) {
      state.lastHeadAlertAt = now;
      state.headDeviatedSinceMs = null;
      const degTxt =
        typeof input.headYawDeg === "number" ? ` (yaw ${input.headYawDeg}°, pitch ${input.headPitchDeg ?? 0}°)` : "";
      const msg = `Head turned ${String(input.headOrientation).toLowerCase()}, away from the screen${degTxt}, for over ${Math.round(HEAD_TURN_DURATION_MS / 1000)}s.`;
      logs.push({ message: `WARN: ${msg}`, level: "warn" });
      signals.push({ eventType: "head_pose_deviation", description: msg, severity: "MEDIUM" });
    }
  } else if (state.headDeviatedSinceMs !== null) {
    if (state.headCenteredSinceMs === null) state.headCenteredSinceMs = now;
    if (now - state.headCenteredSinceMs >= HEAD_RETURN_RESET_MS) {
      state.headDeviatedSinceMs = null;
      state.headCenteredSinceMs = null;
    }
  }

  return { faceCount, personCount, noPersonAlert, signals, logs };
}

// ---------------------------------------------------------------------------------------------
// Alert categories (shared by the runner's recorder)
// ---------------------------------------------------------------------------------------------

export type ViolationCategory =
  | "MULTI_PERSON"
  | "PHONE"
  | "OBJECT"
  | "ABSENCE"
  | "GAZE"
  | "HEAD"
  | "FULLSCREEN"
  | "BROWSER_FOCUS"
  | "HARDWARE"
  | "DEVICE"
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
  if (up.includes("FULLSCREEN")) return "FULLSCREEN";
  if (up.includes("TAB") || up.includes("FOCUS") || up.includes("WINDOW") || up.includes("BLUR") || up.includes("DEVTOOLS")) {
    return "BROWSER_FOCUS";
  }
  if (up.includes("DISPLAY") || up.includes("USB") || up.includes("PORT") || up.includes("STORAGE")) return "HARDWARE";
  if (up.includes("CAMERA") || up.includes("MICROPHONE") || up.includes("SCREEN_CAPTURE")) return "DEVICE";
  return "OTHER";
}

export const CATEGORY_COOLDOWN_MS: Record<ViolationCategory, number> = {
  MULTI_PERSON: 25_000,
  PHONE: 20_000,
  OBJECT: 25_000,
  ABSENCE: 10_000,
  GAZE: 10_000,
  HEAD: 10_000,
  FULLSCREEN: 3_000,
  BROWSER_FOCUS: 3_000,
  HARDWARE: 10_000,
  DEVICE: 5_000,
  OTHER: 2_000,
};

export function shouldAcceptViolation(lastAtByCategory: Record<string, number>, eventType: string, now: number): boolean {
  const category = classifyViolationCategory(eventType);
  const cooldown = CATEGORY_COOLDOWN_MS[category] ?? 2_000;
  const lastAt = lastAtByCategory[category];
  if (lastAt !== undefined && now - lastAt < cooldown) return false;
  lastAtByCategory[category] = now;
  return true;
}
