/**
 * Remote GPU Proctoring Inference Client.
 * Routes all neural vision tasks to the Central AI Platform Gateway (`AI_BASE_URL` + `AI_API_KEY`)
 * running on NVIDIA CUDA GPU:
 * - Object & Multi-Person Detection: `rfdetr-small` (fallback `rfdetr-nano`) via `/api/v1/proctoring/infer/{model_id}`
 * - Face Presence & Bounding Box: `/api/v1/face/detect` (`buffalo_l` GPU)
 * - Face Identity Verification: `/api/v1/face/extract` & `/api/v1/face/compare` (512-D `buffalo_l` GPU)
 * - Gaze, Head Pose, EAR & MAR: `face-landmarker` via `/api/v1/proctoring/infer/face-landmarker`
 */

import { createCanvas, loadImage, type Canvas, type Image } from "canvas";
import dns from "node:dns/promises";
import https from "node:https";
import { logger } from "../../utils/logger.js";
import { buildAiGatewayHeaders, getAiGatewayConfig, maskApiKey } from "../ai.service.js";

const workingIpByHost = new Map<string, string>();

async function httpsRequestToIp(
  parsed: URL,
  ip: string,
  init: RequestInit & { timeoutMs?: number },
): Promise<Response> {
  const timeoutMs = init.timeoutMs ?? 15_000;
  const method = (init.method || "GET").toUpperCase();
  const rawHeaders = new Headers(init.headers);
  rawHeaders.set("Host", parsed.host);

  let bodyBuf: Buffer | undefined;
  if (init.body !== undefined && init.body !== null) {
    if (typeof init.body === "string") bodyBuf = Buffer.from(init.body, "utf-8");
    else if (Buffer.isBuffer(init.body)) bodyBuf = init.body;
    else if (init.body instanceof FormData) {
      const req = new Request(parsed.toString(), { method, headers: rawHeaders, body: init.body });
      rawHeaders.set("Content-Type", req.headers.get("content-type") || "");
      bodyBuf = Buffer.from(await req.arrayBuffer());
    } else if (init.body instanceof ArrayBuffer || ArrayBuffer.isView(init.body)) {
      bodyBuf = Buffer.from(init.body as any);
    }
    if (bodyBuf && !rawHeaders.has("Content-Length")) {
      rawHeaders.set("Content-Length", String(bodyBuf.length));
    }
  }

  const headerObj: Record<string, string> = {};
  rawHeaders.forEach((v, k) => {
    headerObj[k] = v;
  });

  return new Promise<Response>((resolve, reject) => {
    let settled = false;
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };
    const req = https.request(
      {
        host: ip,
        port: parsed.port ? Number(parsed.port) : 443,
        servername: parsed.hostname,
        path: `${parsed.pathname}${parsed.search}`,
        method,
        headers: headerObj,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
        res.on("end", () => {
          const outHeaders = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            if (typeof v === "string") outHeaders.set(k, v);
            else if (Array.isArray(v)) outHeaders.set(k, v.join(", "));
          }
          done(() =>
            resolve(
              new Response(Buffer.concat(chunks), {
                status: res.statusCode ?? 502,
                statusText: res.statusMessage ?? "",
                headers: outHeaders,
              }),
            ),
          );
        });
      },
    );
    req.on("error", (err) => done(() => reject(err)));
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`HTTPS request to ${ip} timed out after ${timeoutMs}ms`));
    });
    if (init.signal) {
      if (init.signal.aborted) {
        req.destroy(new Error("Request aborted"));
        return;
      }
      init.signal.addEventListener("abort", () => req.destroy(new Error("Request aborted")), { once: true });
    }
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

/**
 * Resilient fetch that falls back across all resolved IPv4 addresses when a Tailscale/CDN edge IP
 * fails with UND_ERR_CONNECT_TIMEOUT, caching the working IP for fast subsequent calls.
 */
export async function resilientFetch(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> {
  const parsed = new URL(url);
  if (parsed.protocol === "https:") {
    const cachedIp = workingIpByHost.get(parsed.hostname);
    if (cachedIp) {
      try {
        return await httpsRequestToIp(parsed, cachedIp, init);
      } catch {
        workingIpByHost.delete(parsed.hostname);
      }
    }
  }

  try {
    return await fetch(url, init);
  } catch (err: any) {
    if (parsed.protocol !== "https:") throw err;
    const records = await dns.lookup(parsed.hostname, { all: true, family: 4 }).catch(() => []);
    const ips = Array.from(new Set(records.map((r) => r.address)));
    if (ips.length === 0) throw err;

    // Race all resolved IPv4 addresses in parallel with a fresh per-attempt timeout
    const { signal: _ignoredSignal, ...restInit } = init;
    const perIpTimeout = Math.min(init.timeoutMs ?? 12_000, 12_000);
    return await Promise.any(
      ips.map(async (ip) => {
        const res = await httpsRequestToIp(parsed, ip, { ...restInit, timeoutMs: perIpTimeout });
        workingIpByHost.set(parsed.hostname, ip);
        logger.info({ hostname: parsed.hostname, ip }, "Pinned working IPv4 route for remote AI gateway");
        return res;
      }),
    ).catch((aggErr) => {
      throw aggErr?.errors?.[0] ?? err;
    });
  }
}

/** Standard COCO 2017 91-class ID map used by DETR / RF-DETR models. */
export const COCO_91_CLASSES: Record<number, string> = {
  1: "person",
  2: "bicycle",
  3: "car",
  4: "motorcycle",
  5: "airplane",
  6: "bus",
  7: "train",
  8: "truck",
  9: "boat",
  10: "traffic light",
  11: "fire hydrant",
  13: "stop sign",
  14: "parking meter",
  15: "bench",
  16: "bird",
  17: "cat",
  18: "dog",
  19: "horse",
  20: "sheep",
  21: "cow",
  22: "elephant",
  23: "bear",
  24: "zebra",
  25: "giraffe",
  27: "backpack",
  28: "umbrella",
  31: "handbag",
  32: "tie",
  33: "suitcase",
  34: "frisbee",
  35: "skis",
  36: "snowboard",
  37: "sports ball",
  38: "kite",
  39: "baseball bat",
  40: "baseball glove",
  41: "skateboard",
  42: "surfboard",
  43: "tennis racket",
  44: "bottle",
  46: "wine glass",
  47: "cup",
  48: "fork",
  49: "knife",
  50: "spoon",
  51: "bowl",
  52: "banana",
  53: "apple",
  54: "sandwich",
  55: "orange",
  56: "broccoli",
  57: "carrot",
  58: "hot dog",
  59: "pizza",
  60: "donut",
  61: "cake",
  62: "chair",
  63: "couch",
  64: "potted plant",
  65: "bed",
  67: "dining table",
  70: "toilet",
  72: "tv",
  73: "laptop",
  74: "mouse",
  75: "remote",
  76: "keyboard",
  77: "cell phone",
  78: "microwave",
  79: "oven",
  80: "toaster",
  81: "sink",
  82: "refrigerator",
  84: "book",
  85: "clock",
  86: "vase",
  87: "scissors",
  88: "teddy bear",
  89: "hair drier",
  90: "toothbrush",
};

export interface RemoteModelMetadata {
  id: string;
  available: boolean;
  size_bytes?: number;
  input_size?: number;
  layout?: string;
  input_note?: string;
}

export interface RemoteProctoringHealth {
  configured: boolean;
  ok: boolean;
  service: string;
  cudaAvailable: boolean;
  providers: string[];
  modelsTotal: number;
  modelsAvailable: number;
  models: Record<string, RemoteModelMetadata>;
  checkedAt: number;
  authError?: boolean;
  httpStatus?: number;
  error?: string;
}

export interface RemoteFaceDetectionResponse {
  faceCount: number;
  multiFace: boolean;
  bbox: { x: number; y: number; width: number; height: number } | null;
  confidence: number;
  inferenceMs: number;
  error?: string;
}

export interface RemoteRfDetrDetection {
  classId: number;
  label: string;
  confidence: number;
  bbox: [number, number, number, number]; // normalized [x, y, w, h]
}

export interface RemoteRfDetrResult {
  modelId: string;
  detections: RemoteRfDetrDetection[];
  gpuInferenceMs: number;
  httpMs: number;
  providers: string[];
  cudaAvailable: boolean;
}

export interface RemoteFaceLandmarkerResult {
  landmarks: Array<[number, number, number]>;
  score: number;
  gpuInferenceMs: number;
  httpMs: number;
}

let cachedHealth: RemoteProctoringHealth | null = null;
let inflightHealthPromise: Promise<RemoteProctoringHealth> | null = null;
const HEALTH_TTL_OK_MS = 30_000;
const HEALTH_TTL_ERR_MS = 2_000;

let reusableRoiCanvas: Canvas | null = null;
let reusableRoiCtx: any = null;

function getRoiCanvas(size = 256) {
  if (!reusableRoiCanvas || reusableRoiCanvas.width !== size) {
    reusableRoiCanvas = createCanvas(size, size);
    reusableRoiCtx = reusableRoiCanvas.getContext("2d");
  }
  return { canvas: reusableRoiCanvas, ctx: reusableRoiCtx };
}

export function isRemoteGpuConfigured(): boolean {
  const { baseUrl } = getAiGatewayConfig();
  return Boolean(baseUrl);
}

/**
 * Checks `/api/v1/proctoring/health` and `/api/v1/proctoring/models` on the remote GPU gateway.
 * Deduplicates concurrent calls and allows generous cold-connect timeout for Tailscale Funnel.
 */
export async function checkRemoteProctoringHealth(force = false): Promise<RemoteProctoringHealth> {
  const now = Date.now();
  if (cachedHealth) {
    const ttl = cachedHealth.ok ? HEALTH_TTL_OK_MS : HEALTH_TTL_ERR_MS;
    if (!force && now - cachedHealth.checkedAt < ttl) {
      return cachedHealth;
    }
    if (force && cachedHealth.ok && now - cachedHealth.checkedAt < HEALTH_TTL_OK_MS) {
      return cachedHealth;
    }
  }

  if (inflightHealthPromise) {
    return inflightHealthPromise;
  }

  const { baseUrl, apiKey } = getAiGatewayConfig();
  if (!baseUrl) {
    cachedHealth = {
      configured: false,
      ok: false,
      service: "AI_BASE_URL not configured",
      cudaAvailable: false,
      providers: [],
      modelsTotal: 0,
      modelsAvailable: 0,
      models: {},
      checkedAt: now,
      error: "AI_BASE_URL is not configured in .env",
    };
    return cachedHealth;
  }

  inflightHealthPromise = (async () => {
    const headers = buildAiGatewayHeaders();
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const [healthRes, modelsRes] = await Promise.all([
          resilientFetch(`${baseUrl}/api/v1/proctoring/health`, {
            headers,
            signal: AbortSignal.timeout(30_000),
            timeoutMs: 10_000,
          }),
          resilientFetch(`${baseUrl}/api/v1/proctoring/models`, {
            headers,
            signal: AbortSignal.timeout(30_000),
            timeoutMs: 10_000,
          }),
        ]);

      if (healthRes.status === 401 || modelsRes.status === 401) {
        const failedRes = healthRes.status === 401 ? healthRes : modelsRes;
        const failedEndpoint = healthRes.status === 401 ? "/api/v1/proctoring/health" : "/api/v1/proctoring/models";
        const detailBody = (await failedRes.json().catch(() => ({}))) as Record<string, unknown>;
        const detail = typeof detailBody?.detail === "string" ? detailBody.detail : "Invalid or missing API key";
        const keyPreview = maskApiKey(apiKey);
        const authMsg = `Remote GPU gateway authentication failed (HTTP 401 on ${baseUrl}${failedEndpoint}): ${detail}. Sent x-api-key=${keyPreview}.`;
        logger.error({ status: 401, url: `${baseUrl}${failedEndpoint}`, keyPreview, detail }, authMsg);
        cachedHealth = {
          configured: true,
          ok: false,
          service: "HRMS Proctoring GPU Inference",
          cudaAvailable: false,
          providers: [],
          modelsTotal: 0,
          modelsAvailable: 0,
          models: {},
          checkedAt: Date.now(),
          authError: true,
          httpStatus: 401,
          error: authMsg,
        };
        return cachedHealth;
      }

      if (!healthRes.ok) {
        const errTxt = await healthRes.text().catch(() => "");
        const err: any = new Error(`Proctoring health HTTP ${healthRes.status}${errTxt ? `: ${errTxt.slice(0, 160)}` : ""}`);
        err.httpStatus = healthRes.status;
        throw err;
      }

      if (!modelsRes.ok) {
        const errTxt = await modelsRes.text().catch(() => "");
        const err: any = new Error(`Proctoring models HTTP ${modelsRes.status}${errTxt ? `: ${errTxt.slice(0, 160)}` : ""}`);
        err.httpStatus = modelsRes.status;
        throw err;
      }

      const healthJson = (await healthRes.json()) as any;
      const modelsJson = (await modelsRes.json()) as any;
      const modelsMap: Record<string, RemoteModelMetadata> = {};
      for (const m of Array.isArray(modelsJson?.models) ? modelsJson.models : []) {
        if (m?.id) modelsMap[String(m.id)] = m;
      }

        cachedHealth = {
          configured: true,
          ok: healthJson?.status === "healthy",
          service: String(healthJson?.service || "HRMS Proctoring GPU Inference"),
          cudaAvailable: Boolean(healthJson?.cuda_available),
          providers: Array.isArray(healthJson?.providers) ? healthJson.providers : [],
          modelsTotal: Number(healthJson?.models_total ?? Object.keys(modelsMap).length),
          modelsAvailable: Number(healthJson?.models_available ?? Object.keys(modelsMap).length),
          models: modelsMap,
          checkedAt: Date.now(),
          httpStatus: 200,
        };
        break;
      } catch (err: any) {
        if (attempt < maxAttempts && err?.httpStatus !== 401) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        const causeDetail = err?.cause?.code || err?.cause?.message;
        const msg =
          err?.message === "fetch failed" && causeDetail
            ? `fetch failed (${causeDetail})`
            : err?.message || "Failed to reach remote GPU proctoring gateway";
        cachedHealth = {
          configured: true,
          ok: false,
          service: "HRMS Proctoring GPU Inference",
          cudaAvailable: false,
          providers: [],
          modelsTotal: 0,
          modelsAvailable: 0,
          models: {},
          checkedAt: Date.now(),
          authError: err?.httpStatus === 401,
          httpStatus: typeof err?.httpStatus === "number" ? err.httpStatus : undefined,
          error: msg,
        };
      }
    }
    inflightHealthPromise = null;

    return cachedHealth!;
  })();

  return inflightHealthPromise;
}

export function getCachedRemoteHealth(): RemoteProctoringHealth | null {
  return cachedHealth;
}

export async function ensureJpegBuffer(imageOrBuffer: Buffer | Image | Canvas): Promise<Buffer> {
  if (Buffer.isBuffer(imageOrBuffer)) return imageOrBuffer;
  if (typeof (imageOrBuffer as Canvas).toBuffer === "function") {
    return (imageOrBuffer as Canvas).toBuffer("image/jpeg", { quality: 0.88 });
  }
  const img = imageOrBuffer as Image;
  const w = img.width || 640;
  const h = img.height || 480;
  const c = createCanvas(w, h);
  c.getContext("2d").drawImage(img, 0, 0, w, h);
  return c.toBuffer("image/jpeg", { quality: 0.88 });
}

/**
 * Calls `/api/v1/proctoring/infer/{modelId}` on the remote GPU gateway.
 */
export async function inferRemoteOnnxModel(
  modelId: string,
  jpegBuffer: Buffer,
  includeRaw = true,
  timeoutMs = 20_000,
): Promise<{
  gpuInferenceMs: number;
  httpMs: number;
  providers: string[];
  cudaAvailable: boolean;
  outputs: Array<{ name: string; shape: number[]; dtype: string; values?: any }>;
}> {
  const { baseUrl } = getAiGatewayConfig();
  if (!baseUrl) {
    throw new Error("AI_BASE_URL is not configured");
  }

  const form = new FormData();
  form.append("file", new Blob([jpegBuffer], { type: "image/jpeg" }), "frame.jpg");
  form.append("include_raw", includeRaw ? "true" : "false");

  const t0 = performance.now();
  const res = await resilientFetch(`${baseUrl}/api/v1/proctoring/infer/${encodeURIComponent(modelId)}`, {
    method: "POST",
    headers: buildAiGatewayHeaders(),
    body: form,
    signal: AbortSignal.timeout(timeoutMs),
    timeoutMs,
  });
  const httpMs = Math.round(performance.now() - t0);

  if (res.status === 401) {
    const errTxt = await res.text().catch(() => "");
    logger.error({ modelId, status: 401, detail: errTxt.slice(0, 200) }, "Remote GPU inference authentication failed (HTTP 401)");
    throw new Error(`Remote infer ${modelId} unauthorized (HTTP 401): Invalid or missing AI_API_KEY`);
  }
  if (!res.ok) {
    const errTxt = await res.text().catch(() => "");
    throw new Error(`Remote infer ${modelId} failed (HTTP ${res.status}): ${errTxt.slice(0, 200)}`);
  }

  const json = (await res.json()) as any;
  return {
    gpuInferenceMs: Number(json?.inference_time_ms ?? 0),
    httpMs,
    providers: Array.isArray(json?.providers) ? json.providers : [],
    cudaAvailable: Boolean(json?.cuda_available),
    outputs: Array.isArray(json?.outputs) ? json.outputs : [],
  };
}

function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

/**
 * Runs RF-DETR (`rfdetr-small` or `rfdetr-nano`) on the remote CUDA GPU and decodes COCO-91 boxes.
 */
export async function detectRemoteObjectsRfDetr(
  jpegBuffer: Buffer,
  modelId: "rfdetr-small" | "rfdetr-nano" = "rfdetr-small",
  minScore = 0.28,
): Promise<RemoteRfDetrResult> {
  const raw = await inferRemoteOnnxModel(modelId, jpegBuffer, true, 15_000);
  const detsOut = raw.outputs.find((o) => o.name === "dets");
  const labelsOut = raw.outputs.find((o) => o.name === "labels");

  const dets: number[][] = detsOut?.values?.[0] || [];
  const logits: number[][] = labelsOut?.values?.[0] || [];
  const detections: RemoteRfDetrDetection[] = [];

  for (let i = 0; i < dets.length; i++) {
    const row = logits[i];
    const box = dets[i];
    if (!row || !box) continue;

    let bestClassId = -1;
    let bestProb = 0;
    for (let c = 0; c < row.length; c++) {
      const prob = sigmoid(row[c] ?? -20);
      if (prob > bestProb) {
        bestProb = prob;
        bestClassId = c;
      }
    }

    if (bestProb < minScore) continue;
    const label = COCO_91_CLASSES[bestClassId];
    if (!label) continue;

    const cx = box[0] ?? 0;
    const cy = box[1] ?? 0;
    const w = Math.max(0, Math.min(1, box[2] ?? 0));
    const h = Math.max(0, Math.min(1, box[3] ?? 0));
    const x = Math.max(0, Math.min(1, cx - w / 2));
    const y = Math.max(0, Math.min(1, cy - h / 2));
    const clampedW = Math.min(1 - x, w);
    const clampedH = Math.min(1 - y, h);

    if (clampedW <= 0 || clampedH <= 0) continue;

    detections.push({
      classId: bestClassId,
      label,
      confidence: Number(bestProb.toFixed(3)),
      bbox: [
        Number(x.toFixed(4)),
        Number(y.toFixed(4)),
        Number(clampedW.toFixed(4)),
        Number(clampedH.toFixed(4)),
      ],
    });
  }

  detections.sort((a, b) => b.confidence - a.confidence);
  return {
    modelId,
    detections,
    gpuInferenceMs: raw.gpuInferenceMs,
    httpMs: raw.httpMs,
    providers: raw.providers,
    cudaAvailable: raw.cudaAvailable,
  };
}

/**
 * Detects face presence and bounding box via `/api/v1/face/detect` (`buffalo_l` on GPU).
 * Handles 0-face (422), 1-face (200), and multi-face (400) cleanly.
 */
export async function detectRemoteFace(jpegBuffer: Buffer): Promise<RemoteFaceDetectionResponse> {
  const { baseUrl } = getAiGatewayConfig();
  if (!baseUrl) {
    throw new Error("AI_BASE_URL is not configured");
  }

  const form = new FormData();
  form.append("file", new Blob([jpegBuffer], { type: "image/jpeg" }), "frame.jpg");

  const t0 = performance.now();
  const res = await resilientFetch(`${baseUrl}/api/v1/face/detect`, {
    method: "POST",
    headers: buildAiGatewayHeaders(),
    body: form,
    signal: AbortSignal.timeout(18_000),
    timeoutMs: 18_000,
  });
  const inferenceMs = Math.round(performance.now() - t0);
  const body = (await res.json().catch(() => ({}))) as any;

  if (res.status === 401) {
    const msg = `Remote /api/v1/face/detect unauthorized (HTTP 401): ${body?.detail || "Invalid or missing AI_API_KEY"}`;
    logger.error({ status: 401 }, msg);
    return { faceCount: 0, multiFace: false, bbox: null, confidence: 0, inferenceMs, error: msg };
  }

  if (res.ok && body?.face_detected && Array.isArray(body?.bounding_box) && body.bounding_box.length >= 4) {
    const [x1, y1, x2, y2] = body.bounding_box as [number, number, number, number];
    const x = Math.max(0, Math.round(x1));
    const y = Math.max(0, Math.round(y1));
    const width = Math.max(1, Math.round(x2 - x1));
    const height = Math.max(1, Math.round(y2 - y1));
    return {
      faceCount: 1,
      multiFace: false,
      bbox: { x, y, width, height },
      confidence: Number((body.detection_score ?? 0.9).toFixed(4)),
      inferenceMs,
    };
  }

  const detail = String(body?.detail || "").toLowerCase();
  if (res.status === 422 || detail.includes("no face")) {
    return { faceCount: 0, multiFace: false, bbox: null, confidence: 0, inferenceMs };
  }

  if (res.status === 400 && (detail.includes("exactly one face") || detail.includes("multiple"))) {
    return { faceCount: 2, multiFace: true, bbox: null, confidence: 0.9, inferenceMs };
  }

  logger.warn({ status: res.status, body }, "Unexpected /api/v1/face/detect response");
  return {
    faceCount: 0,
    multiFace: false,
    bbox: null,
    confidence: 0,
    inferenceMs,
    error: body?.detail || `HTTP ${res.status}`,
  };
}

/**
 * Extracts a 512-D normalized face embedding via `/api/v1/face/extract` (`buffalo_l` on GPU).
 */
export async function extractRemoteFaceEmbedding(jpegBuffer: Buffer): Promise<number[] | null> {
  const { baseUrl } = getAiGatewayConfig();
  if (!baseUrl) return null;

  const form = new FormData();
  form.append("file", new Blob([jpegBuffer], { type: "image/jpeg" }), "baseline.jpg");

  try {
    const res = await resilientFetch(`${baseUrl}/api/v1/face/extract`, {
      method: "POST",
      headers: buildAiGatewayHeaders(),
      body: form,
      signal: AbortSignal.timeout(18_000),
      timeoutMs: 18_000,
    });
    if (res.status === 401) {
      logger.error({ status: 401 }, "Remote /api/v1/face/extract unauthorized (HTTP 401): Invalid or missing AI_API_KEY");
      return null;
    }
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      logger.warn({ status: res.status, errBody }, "Remote face embedding extraction failed");
      return null;
    }
    const json = (await res.json()) as any;
    if (Array.isArray(json?.embedding) && json.embedding.length > 0) {
      return json.embedding.map(Number);
    }
    return null;
  } catch (err: any) {
    logger.warn({ err: err?.message }, "Remote face embedding request failed");
    return null;
  }
}

/**
 * Compares live webcam image against a stored 512-D baseline embedding via `/api/v1/face/compare` (`buffalo_l` on GPU).
 */
export async function compareRemoteFaceEmbedding(
  jpegBuffer: Buffer,
  baselineEmbedding: number[],
): Promise<{ similarityScore: number; inferenceMs: number; model: string } | null> {
  const { baseUrl } = getAiGatewayConfig();
  if (!baseUrl || !baselineEmbedding || baselineEmbedding.length !== 512) return null;

  const form = new FormData();
  form.append("file", new Blob([jpegBuffer], { type: "image/jpeg" }), "live.jpg");
  form.append("embedding_json", JSON.stringify(baselineEmbedding));

  const t0 = performance.now();
  try {
    const res = await resilientFetch(`${baseUrl}/api/v1/face/compare`, {
      method: "POST",
      headers: buildAiGatewayHeaders(),
      body: form,
      signal: AbortSignal.timeout(18_000),
      timeoutMs: 18_000,
    });
    const inferenceMs = Math.round(performance.now() - t0);
    if (res.status === 401) {
      logger.error({ status: 401 }, "Remote /api/v1/face/compare unauthorized (HTTP 401): Invalid or missing AI_API_KEY");
      return null;
    }
    if (!res.ok) return null;
    const json = (await res.json()) as any;
    if (typeof json?.similarity_score === "number") {
      return {
        similarityScore: Number(json.similarity_score.toFixed(4)),
        inferenceMs,
        model: String(json.model || "buffalo_l"),
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Crops a 1.45x padded square Face ROI and runs `face-landmarker` on the remote CUDA GPU.
 */
export async function inferRemoteFaceLandmarker(
  imageOrBuffer: Buffer | Image,
  faceRoi?: { x: number; y: number; width: number; height: number } | null,
): Promise<RemoteFaceLandmarkerResult | null> {
  const img = Buffer.isBuffer(imageOrBuffer) ? await loadImage(imageOrBuffer) : imageOrBuffer;
  const imgW = img.width || 640;
  const imgH = img.height || 480;

  const { canvas, ctx } = getRoiCanvas(256);
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, 256, 256);

  if (faceRoi && faceRoi.width > 10 && faceRoi.height > 10) {
    const cx = faceRoi.x + faceRoi.width / 2;
    const cy = faceRoi.y + faceRoi.height / 2;
    const size = Math.max(faceRoi.width, faceRoi.height) * 1.45;
    const sx = Math.max(0, cx - size / 2);
    const sy = Math.max(0, cy - size / 2);
    const sw = Math.min(imgW - sx, size);
    const sh = Math.min(imgH - sy, size);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 256, 256);
  } else {
    ctx.drawImage(img, 0, 0, 256, 256);
  }

  const cropBuf = canvas.toBuffer("image/jpeg", { quality: 0.9 });
  const raw = await inferRemoteOnnxModel("face-landmarker", cropBuf, true, 12_000);
  const lmOut = raw.outputs.find((o) => o.name === "landmarks");
  const scOut = raw.outputs.find((o) => o.name === "score");

  const pts = lmOut?.values?.[0] as Array<[number, number, number]> | undefined;
  if (!pts || pts.length < 478) return null;

  const scoreVal = Number(scOut?.values?.[0]?.[0] ?? 0.95);
  return {
    landmarks: pts.slice(0, 478),
    score: Number(scoreVal.toFixed(2)),
    gpuInferenceMs: raw.gpuInferenceMs,
    httpMs: raw.httpMs,
  };
}
