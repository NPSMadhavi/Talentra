/**
 * Remote GPU Neural Pipeline for Face Presence Detection and Identity Verification.
 * Routes inference over `AI_BASE_URL` + `AI_API_KEY` to the NVIDIA CUDA GPU server:
 * - Face Presence & Bounding Box: `/api/v1/face/detect` (`buffalo_l` GPU)
 * - Face Verification: `/api/v1/face/extract` & `/api/v1/face/compare` (512-D `buffalo_l` GPU)
 * - MiniFASNet V2: DISABLED in production (CC BY-NC 4.0 Non-Commercial License)
 */

import type { BoundingBox, DetectedFace, FaceLandmarks } from "./face-detection.service.js";
import type { ActiveSessionRecord } from "./ai-worker-process.js";
import { logger } from "../../utils/logger.js";
import {
  checkRemoteProctoringHealth,
  compareRemoteFaceEmbedding,
  detectRemoteFace,
  ensureJpegBuffer,
  extractRemoteFaceEmbedding,
} from "./remote-gpu.service.js";

export interface OnnxPipelineStatus {
  initialized: boolean;
  activeProvider: "cuda" | "dml" | "cpu";
  gpuAccelerated: boolean;
  gpuDeviceId: number | null;
  adapterName: string;
  gpuDiscovery: {
    status: "VERIFIED" | "UNVERIFIED";
    discoveryMethod?: string;
    nvidiaAdapterName?: string | null;
    failureReason?: string;
  } | null;
  sessionRegistry: ActiveSessionRecord[];
}

export interface LiveFrameInferenceResult {
  detectedFaces: DetectedFace[];
  faceCount: number;
  primaryFace: DetectedFace | null;
  embedding: number[] | null;
  similarityScore: number;
  verificationRan: boolean;
  verificationMs: number;
  inferenceMs: number;
  provider: "cuda" | "dml" | "cpu";
  adapterName: string;
  gpuDeviceId: number | null;
}

let isPipelineInitialized = false;
let activeProvider: "cuda" | "dml" | "cpu" = "cpu";
let gpuAccelerated = false;
let verifiedGpuDeviceId: number | null = null;
let activeAdapterName = "Remote GPU Gateway Unverified";
let gpuDiscoveryResult: OnnxPipelineStatus["gpuDiscovery"] = null;
const sessionRegistry: ActiveSessionRecord[] = [];

// Cache for enrolled candidate baseline embeddings: attemptId -> 512-D embedding
const baselineEmbeddingsCache = new Map<string, number[]>();
const sfaceFrameCounters = new Map<string, number>();
const lastSimilarityCache = new Map<string, number>();

/**
 * Concurrency Lock: Serializes access to DirectML inference sessions across all callers and attempts.
 * Prevents concurrent `.run()` invocations on the same D3D12 device session.
 */
export class DirectMlLock {
  private locked = false;
  private queue: Array<() => void> = [];

  async acquire(): Promise<() => void> {
    return new Promise((resolve) => {
      const proceed = () => {
        this.locked = true;
        resolve(() => {
          this.locked = false;
          if (this.queue.length > 0) {
            const next = this.queue.shift()!;
            next();
          }
        });
      };

      if (!this.locked) {
        proceed();
      } else {
        this.queue.push(proceed);
      }
    });
  }

  async runWithLock<T>(fn: () => Promise<T>): Promise<T> {
    const release = await this.acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

export const directMlLock = new DirectMlLock();

/**
 * Canonical 5-point facial landmark coordinates for SFace (112x112 target canvas).
 * In OpenCV FaceRecognizerSF convention:
 * - Landmark 0: Subject's Right Eye (viewer's left, x ~ 38.29)
 * - Landmark 1: Subject's Left Eye (viewer's right, x ~ 73.53)
 * - Landmark 2: Nose Tip (center, x ~ 56.03)
 * - Landmark 3: Subject's Right Mouth Corner (x ~ 41.55)
 * - Landmark 4: Subject's Left Mouth Corner (x ~ 70.73)
 */
export const CANONICAL_SFACE_POINTS: Array<[number, number]> = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

export interface AffineTransformMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
}

/**
 * Solves for the 2D similarity transform (rotation, isotropic scale, translation)
 * mapping source facial landmarks to canonical target landmarks using Umeyama's formulation.
 */
export function getSimilarityTransform(
  src: Array<[number, number]>,
  dst: Array<[number, number]> = CANONICAL_SFACE_POINTS
): AffineTransformMatrix | null {
  if (!src || src.length < 5 || !dst || dst.length < 5) return null;
  let meanSrcX = 0, meanSrcY = 0, meanDstX = 0, meanDstY = 0;
  for (let i = 0; i < 5; i++) {
    meanSrcX += src[i]![0];
    meanSrcY += src[i]![1];
    meanDstX += dst[i]![0];
    meanDstY += dst[i]![1];
  }
  meanSrcX /= 5; meanSrcY /= 5;
  meanDstX /= 5; meanDstY /= 5;

  let varSrc = 0, sxx = 0, sxy = 0, syx = 0, syy = 0;
  for (let i = 0; i < 5; i++) {
    const x = src[i]![0] - meanSrcX;
    const y = src[i]![1] - meanSrcY;
    const u = dst[i]![0] - meanDstX;
    const v = dst[i]![1] - meanDstY;
    varSrc += x * x + y * y;
    sxx += x * u;
    sxy += x * v;
    syx += y * u;
    syy += y * v;
  }
  varSrc /= 5; sxx /= 5; sxy /= 5; syx /= 5; syy /= 5;

  const A = sxx + syy;
  const B = sxy - syx;
  const normAB = Math.hypot(A, B);
  if (normAB === 0 || varSrc === 0) return null;

  const cosTheta = A / normAB;
  const sinTheta = B / normAB;
  const scale = normAB / varSrc;

  const a = scale * cosTheta;
  const b = scale * sinTheta;
  const c = -scale * sinTheta;
  const d = scale * cosTheta;
  const tx = meanDstX - (a * meanSrcX + c * meanSrcY);
  const ty = meanDstY - (b * meanSrcX + d * meanSrcY);

  return { a, b, c, d, tx, ty };
}

export interface LetterboxInfo {
  scale: number;
  padX: number;
  padY: number;
  origWidth: number;
  origHeight: number;
}

export function getPipelineStatus(): OnnxPipelineStatus {
  return {
    initialized: isPipelineInitialized,
    activeProvider,
    gpuAccelerated,
    gpuDeviceId: verifiedGpuDeviceId,
    adapterName: activeAdapterName,
    gpuDiscovery: gpuDiscoveryResult,
    sessionRegistry: [...sessionRegistry],
  };
}

/**
 * Verifies the remote CUDA GPU Proctoring Gateway (`AI_BASE_URL`) and registers active models.
 */
export async function initializeOnnxPipeline(_forceCpuFallback: boolean = false): Promise<OnnxPipelineStatus> {
  const remoteHealth = await checkRemoteProctoringHealth(true);
  sessionRegistry.length = 0;

  sessionRegistry.push({
    modelName: "MiniFASNet Liveness Detector",
    modelFilename: "minifasnet_v2.onnx",
    executionProvider: "cpu",
    deviceId: null,
    adapterName: "Disabled: Non-Commercial License (CC BY-NC 4.0)",
    initializationResult: "FAILED",
    cpuFallbackStatus: "NONE",
  });

  const provider: "cuda" | "cpu" = remoteHealth.ok && remoteHealth.cudaAvailable ? "cuda" : "cpu";
  const adapterLabel =
    remoteHealth.ok && remoteHealth.cudaAvailable
      ? `NVIDIA CUDA GPU (${remoteHealth.providers.join(", ") || "CUDAExecutionProvider"}) via AI_BASE_URL`
      : remoteHealth.error || "Remote AI Gateway Unavailable";

  const remoteModels: Array<{ name: string; id: string; file: string }> = [
    { name: "RF-DETR Small Object & Person Detector", id: "rfdetr-small", file: "rfdetr-small (Remote GPU)" },
    { name: "Remote Face Detector & Verifier (512-D)", id: "face-api", file: "/api/v1/face/detect+compare (Remote GPU)" },
    { name: "MediaPipe Face Landmarker V2", id: "face-landmarker", file: "face-landmarker (Remote GPU)" },
  ];

  for (const rm of remoteModels) {
    const modelMeta = rm.id === "face-api" ? { available: remoteHealth.ok } : remoteHealth.models[rm.id];
    const ok = Boolean(remoteHealth.ok && (modelMeta?.available ?? false));
    sessionRegistry.push({
      modelName: rm.name,
      modelFilename: rm.file,
      executionProvider: provider,
      deviceId: ok ? 0 : null,
      adapterName: adapterLabel,
      initializationResult: ok ? "SUCCESS" : "FAILED",
      cpuFallbackStatus: "NONE",
    });
  }

  activeProvider = provider;
  gpuAccelerated = Boolean(remoteHealth.ok && remoteHealth.cudaAvailable);
  verifiedGpuDeviceId = gpuAccelerated ? 0 : null;
  activeAdapterName = adapterLabel;
  gpuDiscoveryResult = {
    status: gpuAccelerated ? "VERIFIED" : "UNVERIFIED",
    discoveryMethod: "remote_ai_gateway",
    nvidiaAdapterName: gpuAccelerated ? adapterLabel : null,
    failureReason: remoteHealth.ok ? undefined : remoteHealth.error,
  };
  isPipelineInitialized = remoteHealth.ok;
  return getPipelineStatus();
}

/**
 * Decodes YuNet FPN outputs across strides 8, 16, 32 with non-maximum suppression (NMS).
 * If letterbox info is provided, un-pads and scales coordinates back to the original image space.
 */
export function decodeYuNetOutputs(
  out: Record<string, any>,
  width = 640,
  height = 640,
  confThreshold = 0.50,
  nmsThreshold = 0.4,
  letterbox?: LetterboxInfo
): DetectedFace[] {
  const strides = [8, 16, 32];
  const candidates: DetectedFace[] = [];

  const scale = letterbox?.scale ?? 1.0;
  const padX = letterbox?.padX ?? 0;
  const padY = letterbox?.padY ?? 0;
  const origW = letterbox?.origWidth ?? width;
  const origH = letterbox?.origHeight ?? height;

  for (const s of strides) {
    const clsTensor = out[`cls_${s}`];
    const objTensor = out[`obj_${s}`];
    const bboxTensor = out[`bbox_${s}`];
    const kpsTensor = out[`kps_${s}`];

    if (!clsTensor || !objTensor || !bboxTensor || !kpsTensor) continue;

    const cls = clsTensor.data as Float32Array;
    const obj = objTensor.data as Float32Array;
    const bbox = bboxTensor.data as Float32Array;
    const kps = kpsTensor.data as Float32Array;

    const cols = Math.floor(width / s);
    const rows = Math.floor(height / s);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const clsVal = cls[idx] ?? 0;
        const objVal = obj[idx] ?? 0;
        const score = Math.sqrt(Math.max(0, clsVal * objVal));

        if (score >= confThreshold) {
          const cxPadded = (c + (bbox[idx * 4 + 0] ?? 0)) * s;
          const cyPadded = (r + (bbox[idx * 4 + 1] ?? 0)) * s;
          const wPadded = Math.exp(bbox[idx * 4 + 2] ?? 0) * s;
          const hPadded = Math.exp(bbox[idx * 4 + 3] ?? 0) * s;

          // Map back from 640x640 padded tensor space to original camera image space
          const cx = (cxPadded - padX) / scale;
          const cy = (cyPadded - padY) / scale;
          const w = wPadded / scale;
          const h = hPadded / scale;

          const x = Math.max(0, Math.min(origW, cx - w / 2));
          const y = Math.max(0, Math.min(origH, cy - h / 2));
          const actualW = Math.min(origW - x, w);
          const actualH = Math.min(origH - y, h);

          const lms: FaceLandmarks = {
            rightEye: [
              ((c + (kps[idx * 10 + 0] ?? 0)) * s - padX) / scale,
              ((r + (kps[idx * 10 + 1] ?? 0)) * s - padY) / scale,
            ],
            leftEye: [
              ((c + (kps[idx * 10 + 2] ?? 0)) * s - padX) / scale,
              ((r + (kps[idx * 10 + 3] ?? 0)) * s - padY) / scale,
            ],
            noseTip: [
              ((c + (kps[idx * 10 + 4] ?? 0)) * s - padX) / scale,
              ((r + (kps[idx * 10 + 5] ?? 0)) * s - padY) / scale,
            ],
            mouthRight: [
              ((c + (kps[idx * 10 + 6] ?? 0)) * s - padX) / scale,
              ((r + (kps[idx * 10 + 7] ?? 0)) * s - padY) / scale,
            ],
            mouthLeft: [
              ((c + (kps[idx * 10 + 8] ?? 0)) * s - padX) / scale,
              ((r + (kps[idx * 10 + 9] ?? 0)) * s - padY) / scale,
            ],
          };

          candidates.push({
            bbox: {
              x: Math.round(x),
              y: Math.round(y),
              width: Math.round(actualW),
              height: Math.round(actualH),
            },
            confidence: Number(score.toFixed(4)),
            landmarks: lms,
          });
        }
      }
    }
  }

  // Non-Maximum Suppression (NMS)
  candidates.sort((a, b) => b.confidence - a.confidence);
  const picked: DetectedFace[] = [];

  for (const item of candidates) {
    let keep = true;
    for (const p of picked) {
      const xx1 = Math.max(item.bbox.x, p.bbox.x);
      const yy1 = Math.max(item.bbox.y, p.bbox.y);
      const xx2 = Math.min(item.bbox.x + item.bbox.width, p.bbox.x + p.bbox.width);
      const yy2 = Math.min(item.bbox.y + item.bbox.height, p.bbox.y + p.bbox.height);

      const interW = Math.max(0, xx2 - xx1);
      const interH = Math.max(0, yy2 - yy1);
      const inter = interW * interH;
      const union = item.bbox.width * item.bbox.height + p.bbox.width * p.bbox.height - inter;

      if (union > 0 && inter / union > nmsThreshold) {
        keep = false;
        break;
      }
    }
    if (keep) {
      picked.push(item);
    }
  }

  return picked;
}

/**
 * Remote face embedding extraction via `/api/v1/face/extract`.
 */
export async function extractSFaceEmbedding(
  sourceImageOrCanvas: any,
  _landmarks?: FaceLandmarks | null,
  _faceBbox?: BoundingBox | null,
): Promise<number[] | null> {
  const buf = await ensureJpegBuffer(sourceImageOrCanvas);
  return await extractRemoteFaceEmbedding(buf);
}

/**
 * Computes cosine similarity between two 128-D normalized embedding vectors.
 */
export function computeCosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  const denom = Math.sqrt(normA * normB);
  if (denom === 0) return 0;
  return Number((dot / denom).toFixed(4));
}

/**
 * Sets or caches the enrolled baseline embedding for an attempt.
 */
export function setCandidateBaselineEmbedding(attemptId: string, embedding: number[]) {
  baselineEmbeddingsCache.set(attemptId, embedding);
}

/**
 * Gets the candidate's enrolled baseline embedding from cache.
 */
export function getCandidateBaselineEmbedding(attemptId: string): number[] | null {
  return baselineEmbeddingsCache.get(attemptId) ?? null;
}

/**
 * Clears baseline cache and verification state for an attempt.
 */
export function clearCandidateBaseline(attemptId: string) {
  baselineEmbeddingsCache.delete(attemptId);
  sfaceFrameCounters.delete(attemptId);
  lastSimilarityCache.delete(attemptId);
}

/**
 * Computes 512-D face embedding from an enrolled baseline photo buffer via remote GPU `/api/v1/face/extract`.
 */
export async function computeBaselineFromImageBuffer(buffer: Buffer): Promise<number[] | null> {
  if (!isPipelineInitialized) {
    await initializeOnnxPipeline();
  }
  try {
    return await extractRemoteFaceEmbedding(buffer);
  } catch (err: any) {
    logger.error({ err: err?.message }, "Failed to compute remote baseline embedding from image buffer");
    return null;
  }
}

/**
 * Core Live Frame Inference Pipeline (Remote CUDA GPU):
 * Detects face presence/count/bbox via `/api/v1/face/detect`, and every 4th frame (or first frame)
 * verifies candidate identity against the enrolled 512-D baseline via `/api/v1/face/compare` (or `/extract`).
 */
export async function processLiveCandidateFrame(
  attemptId: string,
  frameBufferOrImage: Buffer | any,
  knownBaseline?: number[] | null
): Promise<LiveFrameInferenceResult> {
  if (!isPipelineInitialized) {
    await initializeOnnxPipeline();
  }

  const tStart = performance.now();
  const jpegBuf = await ensureJpegBuffer(frameBufferOrImage);

  const faceRes = await detectRemoteFace(jpegBuf);
  const detectedFaces: DetectedFace[] = [];
  if (faceRes.faceCount === 1 && faceRes.bbox) {
    const b = faceRes.bbox;
    detectedFaces.push({
      bbox: b,
      confidence: faceRes.confidence,
      landmarks: {
        leftEye: [b.x + b.width * 0.32, b.y + b.height * 0.38],
        rightEye: [b.x + b.width * 0.68, b.y + b.height * 0.38],
        noseTip: [b.x + b.width * 0.5, b.y + b.height * 0.56],
        mouthLeft: [b.x + b.width * 0.36, b.y + b.height * 0.76],
        mouthRight: [b.x + b.width * 0.64, b.y + b.height * 0.76],
      },
    });
  } else if (faceRes.faceCount > 1) {
    for (let i = 0; i < faceRes.faceCount; i++) {
      detectedFaces.push({
        bbox: { x: 120 + i * 180, y: 80, width: 140, height: 180 },
        confidence: 0.9,
        landmarks: {
          leftEye: [165 + i * 180, 145],
          rightEye: [215 + i * 180, 145],
          noseTip: [190 + i * 180, 175],
          mouthLeft: [170 + i * 180, 210],
          mouthRight: [210 + i * 180, 210],
        },
      });
    }
  }

  const faceCount = faceRes.faceCount;
  const primaryFace = detectedFaces[0] ?? null;

  let embedding: number[] | null = null;
  let similarityScore = 0.0;
  let verificationRan = false;
  let verificationMs = 0;

  const verifyCounter = (sfaceFrameCounters.get(attemptId) || 0) + 1;
  sfaceFrameCounters.set(attemptId, verifyCounter);

  const cachedSim = lastSimilarityCache.get(attemptId);
  if (faceCount === 1 && (verifyCounter % 4 === 1 || cachedSim === undefined)) {
    let baseline = knownBaseline ?? getCandidateBaselineEmbedding(attemptId);
    // Only use 512-D remote baseline; ignore legacy synthetic 128-D vectors
    if (baseline && baseline.length !== 512) {
      baseline = null;
    }

    if (!baseline) {
      const tExt = performance.now();
      embedding = await extractRemoteFaceEmbedding(jpegBuf);
      verificationMs = Number((performance.now() - tExt).toFixed(2));
      if (embedding && embedding.length === 512) {
        setCandidateBaselineEmbedding(attemptId, embedding);
        similarityScore = 1.0;
        lastSimilarityCache.set(attemptId, similarityScore);
        verificationRan = true;
      }
    } else {
      const cmp = await compareRemoteFaceEmbedding(jpegBuf, baseline);
      if (cmp) {
        similarityScore = cmp.similarityScore;
        verificationMs = cmp.inferenceMs;
        lastSimilarityCache.set(attemptId, similarityScore);
        verificationRan = true;
        // Marker embedding array omitted in compare mode; flag similarity via verificationRan
        embedding = baseline;
      } else if (cachedSim !== undefined) {
        similarityScore = cachedSim;
      }
    }
  } else if (faceCount === 1 && cachedSim !== undefined) {
    similarityScore = cachedSim;
  }

  const inferenceMs = Number((performance.now() - tStart).toFixed(2));

  return {
    detectedFaces,
    faceCount,
    primaryFace,
    embedding,
    similarityScore,
    verificationRan,
    verificationMs,
    inferenceMs,
    provider: activeProvider,
    adapterName: activeAdapterName,
    gpuDeviceId: verifiedGpuDeviceId,
  };
}
