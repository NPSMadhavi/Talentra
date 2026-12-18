/**
 * Dedicated Second-Person Detection & Candidate Region Association Service.
 * Combines YOLOX 'person' bounding boxes with YuNet face detections across frames:
 * - Associates the primary candidate with the largest / face-matched person bounding box.
 * - Tracks additional person regions across frames using IoU & center-proximity matching.
 * - Prevents double-counting the candidate as multiple people.
 * - Requires short temporal confirmation before raising 'secondary_person_detected',
 *   and applies hysteresis before resolving the incident.
 */

import type { PersonTrackData, SecondaryPersonTelemetry } from "@verity/proctoring-contracts";
import { computeIoU } from "./object-detection.service.js";

interface PersonTrackerState {
  tracks: Map<string, PersonTrackData>;
  primaryTrackId: string | null;
  secondaryDetectedStartMs: number | null;
  secondaryClearedStartMs: number | null;
  confirmed: boolean;
  seq: number;
}

const attemptStates = new Map<string, PersonTrackerState>();

const CONFIRMATION_MS = 2000; // Require ~2s sustained presence to prevent single-frame false positives
const FACE_CONFIRMATION_MS = 800; // Faster confirmation only when >1 distinct face is detected
const RESOLUTION_GRACE_MS = 2200; // Hysteresis before resolving
const TRACK_STALE_MS = 1800;
const MIN_PERSON_CONFIDENCE = 0.55;
const MIN_PERSON_AREA = 0.02; // Ignore tiny background artifacts (< 2% of frame)
const MIN_SECONDARY_CONFIDENCE_NO_FACE = 0.65;

export function clearPersonTracking(attemptId: string): void {
  attemptStates.delete(attemptId);
}

function getOrCreateState(attemptId: string): PersonTrackerState {
  let st = attemptStates.get(attemptId);
  if (!st) {
    st = {
      tracks: new Map(),
      primaryTrackId: null,
      secondaryDetectedStartMs: null,
      secondaryClearedStartMs: null,
      confirmed: false,
      seq: 0,
    };
    attemptStates.set(attemptId, st);
  }
  return st;
}

function boxCenter(b: [number, number, number, number]): [number, number] {
  return [b[0] + b[2] / 2, b[1] + b[3] / 2];
}

function pointInsideBox(pt: [number, number], box: [number, number, number, number]): boolean {
  return pt[0] >= box[0] && pt[0] <= box[0] + box[2] && pt[1] >= box[1] && pt[1] <= box[1] + box[3];
}

function computeContainment(
  a: [number, number, number, number],
  b: [number, number, number, number],
): number {
  const x1 = Math.max(a[0], b[0]);
  const y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[0] + a[2], b[0] + b[2]);
  const y2 = Math.min(a[1] + a[3], b[1] + b[3]);
  const interArea = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const minArea = Math.min(a[2] * a[3], b[2] * b[3]);
  return minArea > 0 ? interArea / minArea : 0;
}

export function evaluateSecondaryPerson(params: {
  attemptId: string;
  personBoxes: Array<{ bbox: [number, number, number, number]; confidence: number }>;
  faceBoxesNormalized: Array<[number, number, number, number]>;
  faceCount: number;
  now?: number;
}): SecondaryPersonTelemetry {
  const now = params.now ?? Date.now();
  const state = getOrCreateState(params.attemptId);

  // Prune stale tracks
  for (const [id, tr] of state.tracks.entries()) {
    if (now - tr.lastSeenAt > TRACK_STALE_MS) {
      state.tracks.delete(id);
    }
  }

  // Filter tiny/low-confidence boxes and deduplicate overlapping/nested boxes of the candidate
  // (e.g., RF-DETR emitting both upper-body and head/shoulder boxes for the same person).
  const dedupedBoxes: Array<{ bbox: [number, number, number, number]; confidence: number }> = [];
  for (const pb of [...params.personBoxes].sort((a, b) => b.confidence - a.confidence)) {
    const area = pb.bbox[2] * pb.bbox[3];
    if (pb.confidence < MIN_PERSON_CONFIDENCE || area < MIN_PERSON_AREA) continue;
    const overlapsExisting = dedupedBoxes.some(
      (ex) => computeIoU(pb.bbox, ex.bbox) > 0.35 || computeContainment(pb.bbox, ex.bbox) > 0.60,
    );
    if (!overlapsExisting) dedupedBoxes.push(pb);
  }

  const matchedIds = new Set<string>();
  const activeTracks: PersonTrackData[] = [];

  for (const pb of dedupedBoxes) {
    let best: PersonTrackData | null = null;
    let bestScore = 0;

    for (const tr of state.tracks.values()) {
      if (matchedIds.has(tr.trackId)) continue;
      const iou = computeIoU(pb.bbox, tr.bbox);
      const [cx1, cy1] = boxCenter(pb.bbox);
      const [cx2, cy2] = boxCenter(tr.bbox);
      const dist = Math.hypot(cx1 - cx2, cy1 - cy2);
      if (iou >= 0.25 || dist <= 0.22) {
        const s = iou + (1 - dist) * 0.5;
        if (s > bestScore) {
          bestScore = s;
          best = tr;
        }
      }
    }

    const faceMatched = params.faceBoxesNormalized.some((fb) => pointInsideBox(boxCenter(fb), pb.bbox));

    if (best) {
      matchedIds.add(best.trackId);
      best.bbox = pb.bbox;
      best.confidence = pb.confidence;
      best.faceMatched = faceMatched;
      best.lastSeenAt = now;
      best.consecutiveFrames += 1;
      activeTracks.push(best);
    } else {
      const trackId = `person-${++state.seq}`;
      const tr: PersonTrackData = {
        trackId,
        bbox: pb.bbox,
        confidence: pb.confidence,
        isPrimaryCandidate: false,
        faceMatched,
        firstSeenAt: now,
        lastSeenAt: now,
        consecutiveFrames: 1,
      };
      state.tracks.set(trackId, tr);
      matchedIds.add(trackId);
      activeTracks.push(tr);
    }
  }

  // Assign primary candidate track: prefer face-matched & largest area near center
  if (activeTracks.length > 0) {
    let primary = activeTracks[0]!;
    let bestPrimaryScore = -1;
    for (const tr of activeTracks) {
      const area = tr.bbox[2] * tr.bbox[3];
      const [cx, cy] = boxCenter(tr.bbox);
      const centerDist = Math.hypot(cx - 0.5, cy - 0.5);
      const score = (tr.faceMatched ? 1.5 : 0) + area * 2.0 - centerDist * 0.5 + (tr.trackId === state.primaryTrackId ? 0.3 : 0);
      if (score > bestPrimaryScore) {
        bestPrimaryScore = score;
        primary = tr;
      }
    }
    for (const tr of activeTracks) {
      tr.isPrimaryCandidate = tr.trackId === primary.trackId;
    }
    state.primaryTrackId = primary.trackId;
  }

  const confirmedSecondaryTracks = activeTracks.filter(
    (t) =>
      !t.isPrimaryCandidate &&
      t.consecutiveFrames >= 3 &&
      (t.faceMatched || t.confidence >= MIN_SECONDARY_CONFIDENCE_NO_FACE),
  );
  const effectivePersonCount = Math.max(
    params.faceCount,
    activeTracks.length > 0 ? 1 + confirmedSecondaryTracks.length : 0,
  );
  const rawAdditional =
    params.faceCount > 1 ||
    activeTracks.some(
      (t) => !t.isPrimaryCandidate && (t.faceMatched || t.confidence >= MIN_SECONDARY_CONFIDENCE_NO_FACE),
    );

  if (rawAdditional) {
    state.secondaryClearedStartMs = null;
    if (!state.secondaryDetectedStartMs) {
      state.secondaryDetectedStartMs = now;
    }
    const elapsed = now - state.secondaryDetectedStartMs;
    if (
      (params.faceCount > 1 && elapsed >= FACE_CONFIRMATION_MS) ||
      (confirmedSecondaryTracks.length > 0 && elapsed >= CONFIRMATION_MS)
    ) {
      state.confirmed = true;
    }
  } else {
    if (state.confirmed) {
      if (!state.secondaryClearedStartMs) {
        state.secondaryClearedStartMs = now;
      }
      if (now - state.secondaryClearedStartMs >= RESOLUTION_GRACE_MS) {
        state.confirmed = false;
        state.secondaryDetectedStartMs = null;
        state.secondaryClearedStartMs = null;
      }
    } else {
      state.secondaryDetectedStartMs = null;
    }
  }

  const sustainedDurationMs = state.secondaryDetectedStartMs ? now - state.secondaryDetectedStartMs : 0;

  return {
    personCount: effectivePersonCount,
    faceCount: params.faceCount,
    additionalPersonDetected: rawAdditional,
    confirmed: state.confirmed,
    primaryPersonTrackId: state.primaryTrackId,
    tracks: activeTracks,
    sustainedDurationMs,
  };
}

