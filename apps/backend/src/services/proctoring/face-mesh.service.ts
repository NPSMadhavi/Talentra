/**
 * MediaPipe Face Landmarker V2 Service for 478 3D Dense Facial Landmarks.
 * Executes inference remotely on NVIDIA CUDA GPU via `AI_BASE_URL` (`/api/v1/proctoring/infer/face-landmarker`).
 *
 * Licensing: Apache 2.0 (Commercially Permissive)
 */

import type { Image } from "canvas";
import { logger } from "../../utils/logger.js";
import type { GazeTelemetry, HeadPoseTelemetry, FacialActivityTelemetry, GazeZone, HeadPoseOrientation } from "@verity/shared";
import {
  checkRemoteProctoringHealth,
  inferRemoteFaceLandmarker,
  isRemoteGpuConfigured,
} from "./remote-gpu.service.js";

export interface FaceMeshResult {
  landmarks: Array<[number, number, number]>; // 478 points [x, y, z]
  score: number;
  gaze: GazeTelemetry & { trackingMode: "IRIS_AND_HEAD_POSE" | "HEAD_POSE_ONLY" };
  headPose: HeadPoseTelemetry;
  facialActivity: FacialActivityTelemetry;
  inferenceMs: number;
}

export interface CalibrationOffset {
  hOffset: number;
  vOffset: number;
  neutralYaw?: number;
  neutralPitch?: number;
  neutralRoll?: number;
  leftThresh?: number;
  rightThresh?: number;
  upThresh?: number;
  downThresh?: number;
}

export interface FaceRoiBox {
  x: number; // pixel coordinates in source image
  y: number;
  width: number;
  height: number;
}

export const LANDMARK_INDICES = {
  leftEyeOuter: 33,
  leftEyeInner: 133,
  leftEyeTop: 159,
  leftEyeBottom: 145,
  leftEyeP2: 160,
  leftEyeP6: 144,
  leftEyeP3: 158,
  leftEyeP5: 153,
  leftIrisCenter: 468,

  rightEyeInner: 362,
  rightEyeOuter: 263,
  rightEyeTop: 386,
  rightEyeBottom: 374,
  rightEyeP2: 385,
  rightEyeP6: 380,
  rightEyeP3: 387,
  rightEyeP5: 373,
  rightIrisCenter: 473,

  noseTip: 1,
  chin: 152,
  forehead: 10,
  leftCheek: 234,
  rightCheek: 454,

  mouthCornerLeft: 61,
  mouthCornerRight: 291,
  lipTop: 13,
  lipBottom: 14,
  upperLipMidLeft: 37,
  upperLipMidRight: 267,
  lowerLipMidLeft: 84,
  lowerLipMidRight: 314,
};

let isInitialized = false;
let activeProvider: "cuda" | "dml" | "cpu" = "cpu";

// Temporal EMA smoothing state per attemptId
interface SmoothingState {
  yaw: number;
  pitch: number;
  roll: number;
  hRatio: number;
  vRatio: number;
  gazeDeviatedSince: number | null;
  headDeviatedSince: number | null;
  lastUpdatedAt: number;
}
const smoothingStates = new Map<string, SmoothingState>();

export function clearFaceMeshState(attemptId: string): void {
  smoothingStates.delete(attemptId);
}

export async function initFaceMeshPipeline(
  _preferredProvider: "cuda" | "dml" | "cpu" = "cuda",
  _deviceId = 0,
): Promise<boolean> {
  if (!isRemoteGpuConfigured()) {
    logger.warn("AI_BASE_URL not configured; remote Face Landmarker uninitialized");
    isInitialized = false;
    return false;
  }

  const health = await checkRemoteProctoringHealth();
  if (health.authError || health.httpStatus === 401) {
    logger.error({ error: health.error }, "Remote Face Landmarker initialization blocked by HTTP 401 authentication failure");
    isInitialized = false;
    return false;
  }
  if (!health.ok || !health.models["face-landmarker"]?.available) {
    logger.warn({ health }, "Remote face-landmarker unavailable on AI_BASE_URL");
    isInitialized = false;
    return false;
  }

  activeProvider = health.cudaAvailable ? "cuda" : "cpu";
  isInitialized = true;
  logger.info({ provider: activeProvider }, "Face Mesh pipeline initialized via Remote GPU");
  return true;
}

export function isFaceMeshReady(): boolean {
  return isInitialized;
}

export function getFaceMeshProvider(): "cuda" | "dml" | "cpu" {
  return activeProvider;
}

function dist2D(p1: [number, number, number], p2: [number, number, number]): number {
  return Math.hypot(p1[0] - p2[0], p1[1] - p2[1]);
}

export function computeFacialMetrics(
  rawLandmarks: Array<[number, number, number]>,
  calibration: CalibrationOffset = { hOffset: 0, vOffset: 0 },
  headPoseThresholdDeg = 22,
  attemptId = "default",
  now = Date.now(),
): {
  gaze: GazeTelemetry & { trackingMode: "IRIS_AND_HEAD_POSE" | "HEAD_POSE_ONLY" };
  headPose: HeadPoseTelemetry;
  facialActivity: FacialActivityTelemetry;
} {
  const L = LANDMARK_INDICES;
  const sampleNose = rawLandmarks[L.noseTip]!;
  const sampleChin = rawLandmarks[L.chin]!;
  const isNormalized =
    Math.max(Math.abs(sampleNose[0]), Math.abs(sampleNose[1]), Math.abs(sampleChin[0]), Math.abs(sampleChin[1])) <= 2.5;
  const landmarks: Array<[number, number, number]> = isNormalized
    ? rawLandmarks.map(([x, y, z]) => [x * 256, y * 256, z * 256])
    : rawLandmarks;

  // 1. EYE ASPECT RATIO (EAR)
  const leftEyeH = dist2D(landmarks[L.leftEyeOuter]!, landmarks[L.leftEyeInner]!);
  const leftEyeV1 = dist2D(landmarks[L.leftEyeP2]!, landmarks[L.leftEyeP6]!);
  const leftEyeV2 = dist2D(landmarks[L.leftEyeP3]!, landmarks[L.leftEyeP5]!);
  const earLeft = leftEyeH > 0 ? (leftEyeV1 + leftEyeV2) / (2.0 * leftEyeH) : 0.3;

  const rightEyeH = dist2D(landmarks[L.rightEyeInner]!, landmarks[L.rightEyeOuter]!);
  const rightEyeV1 = dist2D(landmarks[L.rightEyeP2]!, landmarks[L.rightEyeP6]!);
  const rightEyeV2 = dist2D(landmarks[L.rightEyeP3]!, landmarks[L.rightEyeP5]!);
  const earRight = rightEyeH > 0 ? (rightEyeV1 + rightEyeV2) / (2.0 * rightEyeH) : 0.3;

  const ear = (earLeft + earRight) / 2.0;
  const eyeClosed = ear < 0.17;

  // 2. MOUTH ASPECT RATIO (MAR)
  const mouthWidth = dist2D(landmarks[L.mouthCornerLeft]!, landmarks[L.mouthCornerRight]!);
  const mouthV1 = dist2D(landmarks[L.lipTop]!, landmarks[L.lipBottom]!);
  const mouthV2 = dist2D(landmarks[L.upperLipMidLeft]!, landmarks[L.lowerLipMidLeft]!);
  const mouthV3 = dist2D(landmarks[L.upperLipMidRight]!, landmarks[L.lowerLipMidRight]!);
  const mar = mouthWidth > 0 ? (mouthV1 + mouthV2 + mouthV3) / (3.0 * mouthWidth) : 0.15;
  const speaking = mar > 0.42;

  // 3. HEAD POSE ESTIMATION (Yaw, Pitch, Roll using 3D landmarks)
  const nose = landmarks[L.noseTip]!;
  const chin = landmarks[L.chin]!;
  const forehead = landmarks[L.forehead]!;
  const leftEyeCorner = landmarks[L.leftEyeOuter]!;
  const rightEyeCorner = landmarks[L.rightEyeOuter]!;
  const leftCheek = landmarks[L.leftCheek]!;
  const rightCheek = landmarks[L.rightCheek]!;

  // Yaw: nose horizontal asymmetry relative to outer eye corners (+ when shifted toward +X / right side of frame, matching irisH)
  const distNoseLeft = Math.abs(nose[0] - leftEyeCorner[0]);
  const distNoseRight = Math.abs(rightEyeCorner[0] - nose[0]);
  const totalEyeSpan = distNoseLeft + distNoseRight;
  const yawRatio = totalEyeSpan > 0 ? (distNoseLeft - distNoseRight) / totalEyeSpan : 0;
  const rawYaw = Math.max(-90, Math.min(90, yawRatio * 105.0)) - (calibration.neutralYaw ?? 0);

  // Pitch: bounded ratio distNoseEye / (distNoseEye + distNoseChin) prevents hyperbolic blow-up
  const eyeYMid = (leftEyeCorner[1] + rightEyeCorner[1]) / 2.0;
  const distNoseEye = nose[1] - eyeYMid;
  const distNoseChin = Math.max(1, chin[1] - nose[1]);
  const totalVert = Math.max(1, distNoseEye + distNoseChin);
  const pitchBounded = distNoseEye / totalVert; // ~0.35..0.39 when centered
  const rawPitch = Math.max(-55, Math.min(55, (pitchBounded - 0.37) * 115.0)) - (calibration.neutralPitch ?? 0);

  // Roll from outer eye corners
  const dX = rightEyeCorner[0] - leftEyeCorner[0];
  const dY = rightEyeCorner[1] - leftEyeCorner[1];
  const rawRoll = (Math.atan2(dY, dX) * 180.0) / Math.PI - (calibration.neutralRoll ?? 0);

  // 4. EYE GAZE ESTIMATION (5-point iris contour centroid + head-roll rotation compensation + head pose fusion)
  const avgIrisPoint = (indices: number[], fallback: [number, number, number]): [number, number, number] => {
    const pts = indices.map((i) => landmarks[i]).filter((p): p is [number, number, number] => Boolean(p));
    if (pts.length === 0) return fallback;
    const sum = pts.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0]);
    return [sum[0] / pts.length, sum[1] / pts.length, sum[2] / pts.length];
  };

  const leftIris = avgIrisPoint([468, 469, 470, 471, 472], landmarks[L.leftIrisCenter]!);
  const leftEyeInnerPt = landmarks[L.leftEyeInner]!;
  const leftEyeOuterPt = landmarks[L.leftEyeOuter]!;

  const rollRad = (Math.atan2(dY, dX));
  const cosR = Math.cos(-rollRad);
  const sinR = Math.sin(-rollRad);

  const leftEyeWidth = dist2D(leftEyeInnerPt, leftEyeOuterPt);
  const leftEyeMidX = (leftEyeInnerPt[0] + leftEyeOuterPt[0]) / 2.0;
  const leftEyeMidY = (leftEyeInnerPt[1] + leftEyeOuterPt[1]) / 2.0;
  const lDx = leftIris[0] - leftEyeMidX;
  const lDy = leftIris[1] - leftEyeMidY;
  const lRotX = lDx * cosR - lDy * sinR;
  const lRotY = lDx * sinR + lDy * cosR;

  const hRatioLeft = leftEyeWidth > 0 ? 0.5 + lRotX / leftEyeWidth : 0.5;
  const vRatioLeft = leftEyeWidth > 0 ? 0.5 + lRotY / (leftEyeWidth * 0.5) : 0.5;

  const rightIris = avgIrisPoint([473, 474, 475, 476, 477], landmarks[L.rightIrisCenter]!);
  const rightEyeInnerPt = landmarks[L.rightEyeInner]!;
  const rightEyeOuterPt = landmarks[L.rightEyeOuter]!;

  const rightEyeWidth = dist2D(rightEyeOuterPt, rightEyeInnerPt);
  const rightEyeMidX = (rightEyeInnerPt[0] + rightEyeOuterPt[0]) / 2.0;
  const rightEyeMidY = (rightEyeInnerPt[1] + rightEyeOuterPt[1]) / 2.0;
  const rDx = rightIris[0] - rightEyeMidX;
  const rDy = rightIris[1] - rightEyeMidY;
  const rRotX = rDx * cosR - rDy * sinR;
  const rRotY = rDx * sinR + rDy * cosR;

  const hRatioRight = rightEyeWidth > 0 ? 0.5 + rRotX / rightEyeWidth : 0.5;
  const vRatioRight = rightEyeWidth > 0 ? 0.5 + rRotY / (rightEyeWidth * 0.5) : 0.5;

  // Fuse iris displacement with subtle head-pose contribution for higher accuracy
  const irisH = (hRatioLeft + hRatioRight) / 2.0;
  const irisV = (vRatioLeft + vRatioRight) / 2.0;
  let rawH = irisH + 0.14 * (rawYaw / 45.0) - calibration.hOffset;
  let rawV = irisV + 0.14 * (rawPitch / 45.0) - calibration.vOffset;
  rawH = Math.max(0, Math.min(1, rawH));
  rawV = Math.max(0, Math.min(1, rawV));

  // 5. TEMPORAL EMA SMOOTHING & NOISE FILTERING (only across stateful attempt sessions)
  let smoothYaw = rawYaw;
  let smoothPitch = rawPitch;
  let smoothRoll = rawRoll;
  let smoothH = rawH;
  let smoothV = rawV;
  let headSustainedDurationMs = 0;
  let gazeSustainedDurationMs = 0;

  let st: SmoothingState | undefined;
  if (attemptId !== "default") {
    st = smoothingStates.get(attemptId);
    const alpha = 0.65;
    if (!st || now - st.lastUpdatedAt > 4000) {
      st = {
        yaw: rawYaw,
        pitch: rawPitch,
        roll: rawRoll,
        hRatio: rawH,
        vRatio: rawV,
        gazeDeviatedSince: null,
        headDeviatedSince: null,
        lastUpdatedAt: now,
      };
      smoothingStates.set(attemptId, st);
    } else {
      st.yaw = st.yaw * (1 - alpha) + rawYaw * alpha;
      st.pitch = st.pitch * (1 - alpha) + rawPitch * alpha;
      st.roll = st.roll * (1 - alpha) + rawRoll * alpha;
      st.hRatio = st.hRatio * (1 - alpha) + rawH * alpha;
      st.vRatio = st.vRatio * (1 - alpha) + rawV * alpha;
      st.lastUpdatedAt = now;
    }
    smoothYaw = st.yaw;
    smoothPitch = st.pitch;
    smoothRoll = st.roll;
    smoothH = st.hRatio;
    smoothV = st.vRatio;
  }

  const yaw = Math.round(smoothYaw * 10) / 10;
  const pitch = Math.round(smoothPitch * 10) / 10;
  const roll = Math.round(smoothRoll * 10) / 10;
  const deviationDeg = Math.round(Math.hypot(yaw, pitch));

  let orientation: HeadPoseOrientation = "CENTER";
  if (Math.abs(yaw) > 55 || Math.abs(pitch) > 45) {
    orientation = "TURNED_AWAY";
  } else if (yaw > headPoseThresholdDeg) {
    orientation = "RIGHT";
  } else if (yaw < -headPoseThresholdDeg) {
    orientation = "LEFT";
  } else if (pitch > headPoseThresholdDeg) {
    orientation = "DOWN";
  } else if (pitch < -headPoseThresholdDeg) {
    orientation = "UP";
  }

  if (st) {
    if (orientation !== "CENTER") {
      if (!st.headDeviatedSince) st.headDeviatedSince = now;
    } else {
      st.headDeviatedSince = null;
    }
    headSustainedDurationMs = st.headDeviatedSince ? now - st.headDeviatedSince : 0;
  }

  const irisValid = !eyeClosed && leftEyeWidth > 2 && rightEyeWidth > 2;
  const trackingMode: "IRIS_AND_HEAD_POSE" | "HEAD_POSE_ONLY" = irisValid ? "IRIS_AND_HEAD_POSE" : "HEAD_POSE_ONLY";

  const leftThresh = calibration.leftThresh ?? 0.36;
  const rightThresh = calibration.rightThresh ?? 0.64;
  const upThresh = calibration.upThresh ?? 0.30;
  const downThresh = calibration.downThresh ?? 0.70;

  let zone: GazeZone = "CENTER";
  if (eyeClosed || Math.abs(yaw) > 65) {
    zone = "OFF_SCREEN_OR_UNCERTAIN";
  } else if (smoothH < leftThresh) {
    zone = "LEFT";
  } else if (smoothH > rightThresh) {
    zone = "RIGHT";
  } else if (smoothV < upThresh) {
    zone = "UP";
  } else if (smoothV > downThresh) {
    zone = "DOWN";
  }

  if (st) {
    if (zone !== "CENTER" && zone !== "OFF_SCREEN_OR_UNCERTAIN") {
      if (!st.gazeDeviatedSince) st.gazeDeviatedSince = now;
    } else {
      st.gazeDeviatedSince = null;
    }
    gazeSustainedDurationMs = st.gazeDeviatedSince ? now - st.gazeDeviatedSince : 0;
  }

  const faceSpanX = Math.abs(rightCheek[0] - leftCheek[0]);
  const faceSpanY = Math.abs(chin[1] - Math.min(eyeYMid, forehead[1]));
  const faceOccluded = faceSpanX < 15 || faceSpanY < 15 || ear < 0.05;

  return {
    gaze: {
      zone,
      horizontalRatio: Number(smoothH.toFixed(3)),
      verticalRatio: Number(smoothV.toFixed(3)),
      confidence: eyeClosed ? 0.35 : 0.92,
      sustainedDurationMs: gazeSustainedDurationMs,
      trackingMode,
    },
    headPose: {
      yaw,
      pitch,
      roll,
      orientation,
      deviationDeg,
      sustainedDurationMs: headSustainedDurationMs,
    },
    facialActivity: {
      ear: Number(ear.toFixed(3)),
      eyeClosed,
      prolongedClosureMs: 0,
      mar: Number(mar.toFixed(3)),
      speaking,
      faceOccluded,
      occlusionConfidence: faceOccluded ? 0.85 : 0.05,
    },
  };
}

/**
 * Runs 3D Face Landmarker inference on a cropped, padded square Face ROI via Remote GPU.
 */
export async function runFaceMeshInference(
  imageOrBuffer: Buffer | Image,
  calibration?: CalibrationOffset,
  headPoseThresholdDeg = 22,
  faceRoi?: FaceRoiBox | null,
  attemptId = "default",
): Promise<FaceMeshResult | null> {
  if (!isFaceMeshReady()) {
    const ok = await initFaceMeshPipeline("cuda", 0);
    if (!ok) return null;
  }

  const t0 = performance.now();
  const remoteRes = await inferRemoteFaceLandmarker(imageOrBuffer, faceRoi);
  if (!remoteRes) return null;

  const metrics = computeFacialMetrics(remoteRes.landmarks, calibration, headPoseThresholdDeg, attemptId, Date.now());
  const inferenceMs = Math.round(performance.now() - t0);

  return {
    landmarks: remoteRes.landmarks,
    score: remoteRes.score,
    gaze: metrics.gaze,
    headPose: metrics.headPose,
    facialActivity: metrics.facialActivity,
    inferenceMs,
  };
}
