/**
 * Integrity & Audio Activity Monitoring Service.
 * Evaluates:
 * 1. Camera Obstruction (blackout / blocked / covered lens) via image intensity variance
 * 2. Frozen Frame / Stale Camera Stream detection via cryptographic frame hashes
 * 3. Audio Energy & Voice Activity Detection (VAD) under explicit policy consent
 *
 * Privacy Notice: Raw audio is NOT transcribed, speech content is NOT logged,
 * and speaker identity is NOT inferred.
 */

import crypto from "node:crypto";
import { createCanvas, loadImage, type Image } from "canvas";
import type { AudioActivityTelemetry } from "@verity/shared";

export interface FrameIntegrityStatus {
  isObstructed: boolean;
  isFrozen: boolean;
  averageBrightness: number;
  variance: number;
  consecutiveFrozenCount: number;
  frameHash: string;
}

export interface AudioActivityResult {
  telemetry: AudioActivityTelemetry;
  speechDetected: boolean;
  rmsLevelDb: number;
}

// In-memory tracker for consecutive identical frames per attempt
const attemptFrameState = new Map<string, { lastHash: string; identicalCount: number }>();

const SAMPLE_W = 64;
const SAMPLE_H = 48;
let sampleCanvas: ReturnType<typeof createCanvas> | null = null;
let sampleCtx: any = null;

function getSampleCtx() {
  if (!sampleCanvas) {
    sampleCanvas = createCanvas(SAMPLE_W, SAMPLE_H);
    sampleCtx = sampleCanvas.getContext("2d");
  }
  return sampleCtx;
}

/**
 * Decodes JPEG/PNG buffers (or uses pre-decoded Image) into 64x48 RGB pixels for true luminance & variance,
 * preventing compressed JPEG entropy bytes from masking covered/black camera frames.
 */
export async function checkFrameIntegrity(
  attemptId: string,
  imageBuffer: Buffer,
  decodedImage?: Image | null,
): Promise<FrameIntegrityStatus> {
  // Compute MD5 hash of buffer to detect frozen camera feed
  const frameHash = crypto.createHash("md5").update(imageBuffer).digest("hex");

  let state = attemptFrameState.get(attemptId);
  if (!state) {
    state = { lastHash: frameHash, identicalCount: 1 };
    attemptFrameState.set(attemptId, state);
  } else if (state.lastHash === frameHash) {
    state.identicalCount++;
  } else {
    state.lastHash = frameHash;
    state.identicalCount = 1;
  }

  const isFrozen = state.identicalCount >= 6; // 6 consecutive identical frames (~3 seconds at 2 FPS)

  let mean = 128;
  let variance = 100;

  try {
    const img = decodedImage || (await loadImage(imageBuffer));
    const ctx = getSampleCtx();
    ctx.drawImage(img, 0, 0, SAMPLE_W, SAMPLE_H);
    const pixels = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data as Uint8ClampedArray;

    const totalPx = SAMPLE_W * SAMPLE_H;
    const lums = new Float32Array(totalPx);
    let sum = 0;
    for (let i = 0; i < totalPx; i++) {
      const px = i * 4;
      const lum = 0.299 * pixels[px]! + 0.587 * pixels[px + 1]! + 0.114 * pixels[px + 2]!;
      lums[i] = lum;
      sum += lum;
    }

    mean = totalPx > 0 ? sum / totalPx : 128;
    let sumSquares = 0;
    for (let i = 0; i < totalPx; i++) {
      const diff = lums[i]! - mean;
      sumSquares += diff * diff;
    }
    variance = totalPx > 0 ? sumSquares / totalPx : 100;
  } catch {
    // Fallback for non-image raw pixel buffers in unit tests
    let sum = 0;
    let count = 0;
    const step = 16;
    for (let i = 0; i < imageBuffer.length; i += step) {
      sum += imageBuffer[i]!;
      count++;
    }
    mean = count > 0 ? sum / count : 128;
    let sumSquares = 0;
    for (let i = 0; i < imageBuffer.length; i += step) {
      const diff = imageBuffer[i]! - mean;
      sumSquares += diff * diff;
    }
    variance = count > 0 ? sumSquares / count : 100;
  }

  // Covered / pitch-black lens or uniform solid color feed
  const isObstructed = (mean < 15 && variance < 20) || variance < 4.0;

  return {
    isObstructed,
    isFrozen,
    averageBrightness: Math.round(mean),
    variance: Math.round(variance),
    consecutiveFrozenCount: state.identicalCount,
    frameHash,
  };
}

/**
 * Clears frame tracking state when an attempt terminates or completes
 */
export function clearAttemptIntegrityState(attemptId: string) {
  attemptFrameState.delete(attemptId);
}

/**
 * Evaluates audio activity from an audio buffer or RMS level
 */
export function evaluateAudioActivity(
  audioBuffer: Buffer | null,
  policyEnabled = false,
  explicitConsent = false
): AudioActivityResult {
  if (!policyEnabled || !explicitConsent || !audioBuffer || audioBuffer.length === 0) {
    return {
      telemetry: {
        enabled: Boolean(policyEnabled && explicitConsent),
        active: false,
        rmsLevel: -100,
        speechDetected: false,
      },
      speechDetected: false,
      rmsLevelDb: -100,
    };
  }

  // Calculate RMS energy across PCM audio samples (assuming 16-bit LE PCM)
  let sumSquare = 0;
  const sampleCount = Math.floor(audioBuffer.length / 2);
  for (let i = 0; i < audioBuffer.length - 1; i += 2) {
    const sample = audioBuffer.readInt16LE(i) / 32768.0;
    sumSquare += sample * sample;
  }

  const rms = sampleCount > 0 ? Math.sqrt(sumSquare / sampleCount) : 0;
  const rmsDb = rms > 0.00001 ? Math.round(20 * Math.log10(rms)) : -100;

  // Speech threshold: typical conversational speech is -40 dB to -15 dB
  const speechDetected = rmsDb > -38;

  return {
    telemetry: {
      enabled: true,
      active: speechDetected,
      rmsLevel: rmsDb,
      speechDetected,
    },
    speechDetected,
    rmsLevelDb: rmsDb,
  };
}
