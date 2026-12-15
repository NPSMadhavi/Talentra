/**
 * Upper-Body Visibility and Framing Monitoring Service.
 * Derives upper-body bounding box, 25% frame-height compliance, and framing guidance
 * from Remote GPU `rfdetr-small` person detections (plus optional face geometry),
 * avoiding the 4.46 MB / 14.8s raw-mask payload of `/api/v1/proctoring/infer/pose`.
 *
 * Licensing: Apache 2.0
 */

import type { Image } from "canvas";
import { logger } from "../../utils/logger.js";
import type { BodyVisibilityTelemetry } from "@verity/shared";
import { runObjectDetection } from "./object-detection.service.js";
import { checkRemoteProctoringHealth, isRemoteGpuConfigured } from "./remote-gpu.service.js";

export const POSE_KEYPOINTS = {
  NOSE: 0,
  LEFT_EYE_INNER: 1,
  LEFT_EYE: 2,
  LEFT_EYE_OUTER: 3,
  RIGHT_EYE_INNER: 4,
  RIGHT_EYE: 5,
  RIGHT_EYE_OUTER: 6,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  MOUTH_LEFT: 9,
  MOUTH_RIGHT: 10,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_PINKY: 17,
  RIGHT_PINKY: 18,
  LEFT_INDEX: 19,
  RIGHT_INDEX: 20,
  LEFT_THUMB: 21,
  RIGHT_THUMB: 22,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
};

export interface RawPoseLandmark {
  x: number; // Normalized 0..1
  y: number; // Normalized 0..1
  z: number;
  visibility: number; // 0..1
  presence: number; // 0..1
}

export interface UpperBodyPoseResult {
  bodyDetected: boolean;
  confidence: number;
  landmarks: RawPoseLandmark[];
  telemetry: BodyVisibilityTelemetry;
  upperBodyBbox: [number, number, number, number]; // [x, y, w, h] normalized 0..1
  inferenceMs: number;
}

let isInitialized = false;
let activeProvider: "cuda" | "dml" | "cpu" = "cpu";

export async function initBodyPosePipeline(
  _preferredProvider: "cuda" | "dml" | "cpu" = "cuda",
  _deviceId = 0,
): Promise<boolean> {
  if (!isRemoteGpuConfigured()) {
    logger.warn("AI_BASE_URL not configured; upper-body framing pipeline uninitialized");
    isInitialized = false;
    return false;
  }
  const health = await checkRemoteProctoringHealth();
  if (health.authError || health.httpStatus === 401) {
    logger.error({ error: health.error }, "Upper-body RF-DETR initialization blocked by HTTP 401 authentication failure");
    isInitialized = false;
    return false;
  }
  const ready = Boolean(health.ok && (health.models["rfdetr-small"]?.available || health.models["rfdetr-nano"]?.available));
  activeProvider = health.cudaAvailable ? "cuda" : "cpu";
  isInitialized = ready;
  if (ready) {
    logger.info({ provider: activeProvider }, "Upper-body framing pipeline initialized via Remote GPU RF-DETR");
  }
  return ready;
}

export function isBodyPoseReady(): boolean {
  return isInitialized;
}

export function getBodyPoseProvider(): "cuda" | "dml" | "cpu" {
  return activeProvider;
}

/**
 * Computes upper-body visibility & 25% frame-height compliance from RF-DETR person boxes and optional face box.
 */
export function evaluateUpperBodyFromPersonBoxes(
  personBoxes: Array<{ bbox: [number, number, number, number]; confidence: number }>,
  minBodyFrameHeightPercent = 25,
  requireShoulders = false,
  requireTorso = false,
  facePresent = true,
): UpperBodyPoseResult {
  const tStart = performance.now();
  // Select primary (largest) person box
  let primary: { bbox: [number, number, number, number]; confidence: number } | null = null;
  let bestScore = -1;
  for (const pb of personBoxes) {
    const area = pb.bbox[2] * pb.bbox[3];
    const cx = pb.bbox[0] + pb.bbox[2] / 2;
    const cy = pb.bbox[1] + pb.bbox[3] / 2;
    const centerPenalty = Math.hypot(cx - 0.5, cy - 0.5) * 0.4;
    const score = area * 2 + pb.confidence * 0.5 - centerPenalty;
    if (score > bestScore) {
      bestScore = score;
      primary = pb;
    }
  }

  const bodyDetected = Boolean(primary && primary.confidence >= 0.32);
  const confidence = primary?.confidence ?? 0;
  const upperBodyBbox: [number, number, number, number] = primary ? primary.bbox : [0, 0, 0, 0];
  const [bx, by, bw, bh] = upperBodyBbox;

  const bodyFrameHeightPercentage = Number((bh * 100).toFixed(1));
  const headVisible = bodyDetected && (facePresent || by < 0.55);
  const leftShoulderVisible = bodyDetected && bw >= 0.14 && bx < 0.85;
  const rightShoulderVisible = bodyDetected && bw >= 0.14 && bx + bw > 0.15;
  const bothShouldersVisible = leftShoulderVisible && rightShoulderVisible;
  const upperTorsoVisible = bodyDetected && bothShouldersVisible && bh >= 0.22;

  const centerX = bx + bw / 2;
  const centerY = by + bh / 2;

  let bodyPosition: BodyVisibilityTelemetry["bodyPosition"] = "CENTER";
  if (!bodyDetected || bh < 0.10) {
    bodyPosition = "OUT_OF_FRAME";
  } else if (centerX < 0.28) {
    bodyPosition = "LEFT";
  } else if (centerX > 0.72) {
    bodyPosition = "RIGHT";
  } else if (centerY < 0.18) {
    bodyPosition = "TOO_HIGH";
  } else if (centerY > 0.82) {
    bodyPosition = "TOO_LOW";
  }

  let framingStatus: BodyVisibilityTelemetry["framingStatus"] = "OPTIMAL";
  let framingGuidance = "Candidate upper-body framing is optimal.";

  if (!bodyDetected || (!headVisible && !bothShouldersVisible)) {
    framingStatus = "OUT_OF_FRAME";
    framingGuidance = "Candidate not detected. Please position yourself in front of the camera.";
  } else if (bodyFrameHeightPercentage < minBodyFrameHeightPercent) {
    framingStatus = "TOO_FAR";
    framingGuidance = `Please move closer to the camera. Upper body occupies ${bodyFrameHeightPercentage}% (minimum required: ${minBodyFrameHeightPercent}%).`;
  } else if (bodyFrameHeightPercentage > 95 && bw > 0.92) {
    framingStatus = "TOO_CLOSE";
    framingGuidance = "Please move slightly back so your shoulders and chest are in view.";
  } else if ((requireShoulders && !bothShouldersVisible) || (requireTorso && !upperTorsoVisible)) {
    framingStatus = "LEANING_OR_OCCLUDED";
    framingGuidance = "Upper torso or shoulders partially obstructed. Please sit upright and center yourself.";
  }

  const meetsMinHeightThreshold = bodyFrameHeightPercentage >= minBodyFrameHeightPercent;
  const telemetry: BodyVisibilityTelemetry = {
    bodyDetected,
    bodyConfidence: Number(confidence.toFixed(2)),
    headVisible,
    leftShoulderVisible,
    rightShoulderVisible,
    bothShouldersVisible,
    upperTorsoVisible,
    leftElbowVisible: upperTorsoVisible,
    rightElbowVisible: upperTorsoVisible,
    bodyFrameHeightPercentage,
    meetsMinHeightThreshold,
    bodyPosition,
    framingStatus,
    framingGuidance,
    keypoints: {
      nose: [centerX, by + bh * 0.22],
      leftShoulder: [bx + bw * 0.25, by + bh * 0.45],
      rightShoulder: [bx + bw * 0.75, by + bh * 0.45],
      leftElbow: [bx + bw * 0.18, by + bh * 0.72],
      rightElbow: [bx + bw * 0.82, by + bh * 0.72],
      midHip: [centerX, Math.min(1, by + bh)],
    },
  };

  return {
    bodyDetected,
    confidence: Number(confidence.toFixed(2)),
    landmarks: [],
    telemetry,
    upperBodyBbox,
    inferenceMs: Number((performance.now() - tStart).toFixed(2)),
  };
}

/**
 * Runs upper-body visibility & framing evaluation via Remote GPU RF-DETR person detection.
 */
export async function detectUpperBodyPose(
  imageOrBuffer: Buffer | Image,
  minBodyFrameHeightPercent = 25,
  requireShoulders = false,
  requireTorso = false,
): Promise<UpperBodyPoseResult | null> {
  if (!isBodyPoseReady()) {
    const ok = await initBodyPosePipeline("cuda", 0);
    if (!ok) return null;
  }

  const tStart = performance.now();
  const objRes = await runObjectDetection(imageOrBuffer, 0.35, "body-pose-eval");
  if (!objRes) return null;

  const result = evaluateUpperBodyFromPersonBoxes(
    objRes.personBoxes,
    minBodyFrameHeightPercent,
    requireShoulders,
    requireTorso,
    objRes.personBoxes.length > 0,
  );
  result.inferenceMs = Number((performance.now() - tStart).toFixed(2));
  return result;
}

/**
 * Helper to compute upper-body visibility metrics from synthetic landmarks (for automated unit testing)
 */
export function evaluateSyntheticBodyPose(
  landmarks: RawPoseLandmark[],
  confidence = 0.95,
  minBodyFrameHeightPercent = 25
): BodyVisibilityTelemetry {
  const K = POSE_KEYPOINTS;
  const nose = landmarks[K.NOSE] || { x: 0.5, y: 0.2, z: 0, visibility: 0.9, presence: 0.9 };
  const leftShoulder = landmarks[K.LEFT_SHOULDER] || { x: 0.35, y: 0.35, z: 0, visibility: 0.9, presence: 0.9 };
  const rightShoulder = landmarks[K.RIGHT_SHOULDER] || { x: 0.65, y: 0.35, z: 0, visibility: 0.9, presence: 0.9 };
  const leftElbow = landmarks[K.LEFT_ELBOW] || { x: 0.28, y: 0.55, z: 0, visibility: 0.85, presence: 0.85 };
  const rightElbow = landmarks[K.RIGHT_ELBOW] || { x: 0.72, y: 0.55, z: 0, visibility: 0.85, presence: 0.85 };
  const leftHip = landmarks[K.LEFT_HIP] || { x: 0.38, y: 0.75, z: 0, visibility: 0.8, presence: 0.8 };
  const rightHip = landmarks[K.RIGHT_HIP] || { x: 0.62, y: 0.75, z: 0, visibility: 0.8, presence: 0.8 };

  const headVisible = nose.visibility >= 0.45;
  const leftShoulderVisible = leftShoulder.visibility >= 0.48;
  const rightShoulderVisible = rightShoulder.visibility >= 0.48;
  const bothShouldersVisible = leftShoulderVisible && rightShoulderVisible;
  const hipsVisible = leftHip.visibility >= 0.35 || rightHip.visibility >= 0.35;
  const upperTorsoVisible = bothShouldersVisible && hipsVisible;

  const minY = Math.min(nose.y, leftShoulder.y, rightShoulder.y);
  const maxY = Math.max(leftHip.y, rightHip.y);
  const bboxH = Math.max(0, maxY - minY);
  const bodyFrameHeightPercentage = Number((bboxH * 100).toFixed(1));

  let framingStatus: BodyVisibilityTelemetry["framingStatus"] = "OPTIMAL";
  if (bodyFrameHeightPercentage < minBodyFrameHeightPercent) {
    framingStatus = "TOO_FAR";
  } else if (!bothShouldersVisible || !upperTorsoVisible) {
    framingStatus = "LEANING_OR_OCCLUDED";
  }

  return {
    bodyDetected: confidence >= 0.45,
    bodyConfidence: confidence,
    headVisible,
    leftShoulderVisible,
    rightShoulderVisible,
    bothShouldersVisible,
    upperTorsoVisible,
    leftElbowVisible: leftElbow.visibility >= 0.45,
    rightElbowVisible: rightElbow.visibility >= 0.45,
    bodyFrameHeightPercentage,
    meetsMinHeightThreshold: bodyFrameHeightPercentage >= minBodyFrameHeightPercent,
    bodyPosition: "CENTER",
    framingStatus,
    framingGuidance: framingStatus === "OPTIMAL" ? "Optimal" : "Adjust framing",
  };
}

