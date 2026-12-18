/**
 * High-Performance Object & Multi-Person Detection Service using Remote GPU `rfdetr-small`.
 * Runs on NVIDIA CUDA GPU via `AI_BASE_URL` (`/api/v1/proctoring/infer/rfdetr-small`).
 * Maintains cross-frame IoU object tracking for fast temporal confirmation and deduplication.
 *
 * Licensing: Apache 2.0 (Commercially Permissive)
 */

import type { Image } from "canvas";
import { logger } from "../../utils/logger.js";
import type { DetectedObjectTelemetry } from "@verity/shared";
import {
  DEFAULT_OBJECT_DETECTION_POLICY,
  type ObjectDetectionPolicy,
  type ObjectTrackData,
} from "@verity/proctoring-contracts";
import {
  checkRemoteProctoringHealth,
  detectRemoteObjectsRfDetr,
  ensureJpegBuffer,
  isRemoteGpuConfigured,
} from "./remote-gpu.service.js";

export interface DetectedObject {
  trackId?: string;
  label: string;
  cocoClassId: number;
  confidence: number;
  bbox: [number, number, number, number]; // [x, y, width, height] normalized to [0, 1]
  isProhibited: boolean;
  isPermitted: boolean;
  consecutiveFrames: number;
  confirmed: boolean;
}

export interface ObjectDetectionResult {
  objects: DetectedObject[];
  prohibitedTracks: ObjectTrackData[];
  hasPhone: boolean;
  confirmedPhone: boolean;
  hasProhibitedObject: boolean;
  confirmedProhibitedObject: boolean;
  additionalPersonDetected: boolean;
  personCount: number;
  personBoxes: Array<{ bbox: [number, number, number, number]; confidence: number }>;
  prohibitedLabels: string[];
  telemetry: DetectedObjectTelemetry[];
  inferenceMs: number;
}

export const COCO_CLASSES = [
  "person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "traffic light",
  "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat", "dog", "horse", "sheep", "cow",
  "elephant", "bear", "zebra", "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee",
  "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove", "skateboard", "surfboard",
  "tennis racket", "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple",
  "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch",
  "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse", "remote", "keyboard", "cell phone",
  "microwave", "oven", "toaster", "sink", "refrigerator", "book", "clock", "vase", "scissors", "teddy bear",
  "hair drier", "toothbrush",
];

let isInitialized = false;
let activeProvider: "cuda" | "dml" | "cpu" = "cpu";
let activeModelId: "rfdetr-small" | "rfdetr-nano" = "rfdetr-small";

// Cross-frame object tracker per attemptId
const attemptObjectTracks = new Map<string, Map<string, ObjectTrackData>>();
let trackSeq = 0;

export function clearObjectTracks(attemptId: string): void {
  attemptObjectTracks.delete(attemptId);
}

export async function initObjectDetectionPipeline(
  _preferredProvider: "cuda" | "dml" | "cpu" = "cuda",
  _deviceId = 0,
): Promise<boolean> {
  if (!isRemoteGpuConfigured()) {
    logger.warn("AI_BASE_URL not configured; remote RF-DETR object detection uninitialized");
    isInitialized = false;
    return false;
  }

  const health = await checkRemoteProctoringHealth();
  if (health.authError || health.httpStatus === 401) {
    logger.error({ error: health.error }, "Remote RF-DETR initialization blocked by HTTP 401 authentication failure");
    isInitialized = false;
    return false;
  }
  const smallAvail = Boolean(health.models["rfdetr-small"]?.available);
  const nanoAvail = Boolean(health.models["rfdetr-nano"]?.available);
  if (!health.ok || (!smallAvail && !nanoAvail)) {
    logger.warn({ health }, "Remote RF-DETR model unavailable on AI_BASE_URL");
    isInitialized = false;
    return false;
  }

  activeModelId = smallAvail ? "rfdetr-small" : "rfdetr-nano";
  activeProvider = health.cudaAvailable ? "cuda" : "cpu";
  isInitialized = true;
  logger.info({ modelId: activeModelId, provider: activeProvider }, "Object Detection pipeline initialized via Remote GPU");
  return true;
}

export function isObjectDetectionReady(): boolean {
  return isInitialized;
}

export function getObjectDetectionProvider(): "cuda" | "dml" | "cpu" {
  return activeProvider;
}

export function getActiveObjectModelId(): "rfdetr-small" | "rfdetr-nano" {
  return activeModelId;
}

export function computeIoU(
  a: [number, number, number, number],
  b: [number, number, number, number]
): number {
  const x1 = Math.max(a[0], b[0]);
  const y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[0] + a[2], b[0] + b[2]);
  const y2 = Math.min(a[1] + a[3], b[1] + b[3]);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const interArea = interW * interH;
  const unionArea = a[2] * a[3] + b[2] * b[3] - interArea;
  return unionArea > 0 ? interArea / unionArea : 0;
}

function centerDistance(
  a: [number, number, number, number],
  b: [number, number, number, number]
): number {
  const ax = a[0] + a[2] / 2;
  const ay = a[1] + a[3] / 2;
  const bx = b[0] + b[2] / 2;
  const by = b[1] + b[3] / 2;
  return Math.hypot(ax - bx, ay - by);
}

/** Class-aware Non-Maximum Suppression (preserves background people partially overlapping candidate) */
function applyNms(boxes: DetectedObject[], iouThreshold = 0.45): DetectedObject[] {
  boxes.sort((a, b) => b.confidence - a.confidence);
  const selected: DetectedObject[] = [];

  for (const box of boxes) {
    let keep = true;
    const effectiveIou = box.cocoClassId === 0 ? 0.68 : iouThreshold;
    for (const chosen of selected) {
      if (box.cocoClassId !== chosen.cocoClassId) continue;
      const iou = computeIoU(box.bbox, chosen.bbox);
      if (iou > effectiveIou) {
        keep = false;
        break;
      }
    }
    if (keep) selected.push(box);
  }

  return selected;
}

function updateTracks(
  attemptId: string,
  detections: DetectedObject[],
  policy: ObjectDetectionPolicy,
  now: number
): ObjectTrackData[] {
  let tracks = attemptObjectTracks.get(attemptId);
  if (!tracks) {
    tracks = new Map();
    attemptObjectTracks.set(attemptId, tracks);
  }

  // Prune stale tracks outside confirmation window
  for (const [id, t] of tracks.entries()) {
    if (now - t.lastSeenAt > policy.confirmationWindowMs) {
      tracks.delete(id);
    }
  }

  const matchedIds = new Set<string>();

  for (const det of detections) {
    if (!det.isProhibited) continue;

    let bestTrack: ObjectTrackData | null = null;
    let bestScore = 0;

    for (const track of tracks.values()) {
      if (matchedIds.has(track.trackId) || track.label !== det.label) continue;
      const iou = computeIoU(det.bbox, track.bbox);
      const dist = centerDistance(det.bbox, track.bbox);
      // Match by IoU or close center proximity (handles handheld phone motion)
      if (iou >= policy.iouTrackingThreshold || dist <= 0.25) {
        const score = iou + (1 - dist) * 0.5;
        if (score > bestScore) {
          bestScore = score;
          bestTrack = track;
        }
      }
    }

    if (bestTrack) {
      matchedIds.add(bestTrack.trackId);
      bestTrack.bbox = det.bbox;
      bestTrack.confidence = Number((bestTrack.confidence * 0.4 + det.confidence * 0.6).toFixed(2));
      bestTrack.lastSeenAt = now;
      bestTrack.consecutiveFrames += 1;
      bestTrack.confirmed =
        bestTrack.consecutiveFrames >= Math.min(2, policy.confirmationFramesRequired) ||
        (det.label === "cell phone" && det.confidence >= 0.78);
      det.trackId = bestTrack.trackId;
      det.consecutiveFrames = bestTrack.consecutiveFrames;
      det.confirmed = bestTrack.confirmed;
    } else {
      const trackId = `obj-${++trackSeq}`;
      const instantConfirm = det.label === "cell phone" && det.confidence >= 0.78;
      const newTrack: ObjectTrackData = {
        trackId,
        label: det.label,
        cocoClassId: det.cocoClassId,
        confidence: det.confidence,
        bbox: det.bbox,
        isProhibited: det.isProhibited,
        firstSeenAt: now,
        lastSeenAt: now,
        consecutiveFrames: 1,
        confirmed: policy.confirmationFramesRequired <= 1 || instantConfirm,
      };
      tracks.set(trackId, newTrack);
      matchedIds.add(trackId);
      det.trackId = trackId;
      det.consecutiveFrames = 1;
      det.confirmed = newTrack.confirmed;
    }
  }

  return Array.from(tracks.values()).filter((t) => t.isProhibited);
}

/**
 * Runs remote GPU RF-DETR (`rfdetr-small`) object detection on an image Buffer or Canvas/Image.
 */
export async function runObjectDetection(
  imageOrBuffer: Buffer | Image,
  policyOrThreshold: ObjectDetectionPolicy | number = DEFAULT_OBJECT_DETECTION_POLICY,
  attemptId = "default",
  _focusBox?: { x: number; y: number; width: number; height: number } | null
): Promise<ObjectDetectionResult | null> {
  if (!isObjectDetectionReady()) {
    const ok = await initObjectDetectionPipeline("cuda", 0);
    if (!ok) return null;
  }

  const policy: ObjectDetectionPolicy =
    typeof policyOrThreshold === "number"
      ? { ...DEFAULT_OBJECT_DETECTION_POLICY, defaultConfidenceThreshold: policyOrThreshold }
      : policyOrThreshold;

  const t0 = performance.now();
  const jpegBuf = await ensureJpegBuffer(imageOrBuffer);
  const prohibitedSet = new Set(policy.prohibitedClasses.map((s) => s.toLowerCase()));
  const permittedSet = new Set(policy.permittedClasses.map((s) => s.toLowerCase()));

  const rawRes = await detectRemoteObjectsRfDetr(jpegBuf, activeModelId, 0.42);
  const cellPhoneThresh = Math.max(0.50, policy.classConfidenceThresholds["cell phone"] ?? 0.50);

  const candidateBoxes: DetectedObject[] = [];
  for (const det of rawRes.detections) {
    const label = det.label.toLowerCase();
    const classThreshold =
      label === "cell phone"
        ? cellPhoneThresh
        : (policy.classConfidenceThresholds[label] ?? policy.defaultConfidenceThreshold);

    if (det.confidence < classThreshold) continue;

    const area = det.bbox[2] * det.bbox[3];
    if (label === "cell phone" ? area < 0.002 : area < 0.006) continue;

    const cocoIdx = COCO_CLASSES.indexOf(label);
    const cocoClassId = cocoIdx >= 0 ? cocoIdx : det.classId;
    const isPermitted = permittedSet.has(label) && !prohibitedSet.has(label);
    const isProhibited = prohibitedSet.has(label) && !isPermitted;

    candidateBoxes.push({
      label,
      cocoClassId,
      confidence: Number(det.confidence.toFixed(2)),
      bbox: [
        Number(det.bbox[0].toFixed(3)),
        Number(det.bbox[1].toFixed(3)),
        Number(det.bbox[2].toFixed(3)),
        Number(det.bbox[3].toFixed(3)),
      ],
      isProhibited,
      isPermitted,
      consecutiveFrames: 1,
      confirmed: false,
    });
  }

  const filteredObjects = applyNms(candidateBoxes, 0.45);
  const now = Date.now();
  const prohibitedTracks = updateTracks(attemptId, filteredObjects, policy, now);

  const hasPhone = filteredObjects.some((o) => o.label === "cell phone" && o.isProhibited);
  const confirmedPhone = filteredObjects.some((o) => o.label === "cell phone" && o.isProhibited && o.confirmed);
  const hasProhibitedObject = filteredObjects.some((o) => o.isProhibited);
  const confirmedProhibitedObject = filteredObjects.some((o) => o.isProhibited && o.confirmed);

  const personBoxes = filteredObjects
    .filter((o) => o.label === "person")
    .map((o) => ({ bbox: o.bbox, confidence: o.confidence }));
  const personCount = personBoxes.length;
  const additionalPersonDetected = personCount > 1;

  const prohibitedLabels = Array.from(
    new Set(filteredObjects.filter((o) => o.isProhibited && o.confirmed).map((o) => o.label))
  );

  const telemetry: DetectedObjectTelemetry[] = filteredObjects
    .filter((o) => !o.isPermitted || o.label === "person")
    .map((o) => ({
      label: o.label,
      confidence: o.confidence,
      bbox: o.bbox,
      durationMs: 0,
    }));

  const inferenceMs = Math.round(performance.now() - t0);

  return {
    objects: filteredObjects,
    prohibitedTracks,
    hasPhone,
    confirmedPhone,
    hasProhibitedObject,
    confirmedProhibitedObject,
    additionalPersonDetected,
    personCount,
    personBoxes,
    prohibitedLabels,
    telemetry,
    inferenceMs,
  };
}
