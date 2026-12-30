import { useEffect, useRef, useState } from "react";
import {
  createInitialClientProctorState,
  DEFAULT_GAZE_CALIBRATION,
  detectHeadTurnFromKeypoints,
  evaluateClientProctorTick,
  extractGazeAndHeadFromLandmarks,
  GazeTracker,
  isGazeCalibrationProfile,
  isPhoneLabel,
  type GazeCalibrationProfile,
  type NormalizedBox,
} from "@/lib/proctoringRules";

export interface ClientVisionLog {
  id: string;
  time: string;
  message: string;
  level: "info" | "warn" | "error";
}

export interface ClientVisionStatus {
  ready: boolean;
  engineStatus: "initializing" | "mediapipe_active" | "fallback_active" | "error";
  faceCount: number;
  personCount: number;
  gazeZone: string;
  headPoseStatus: string;
  detectedObjects: string[];
  noPersonAlert: string | null;
  logs: ClientVisionLog[];
}

const MEDIAPIPE_CDN_ESM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";
const MEDIAPIPE_WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const FACE_LANDMARKER_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const FACE_DETECTOR_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
/** EfficientDet-Lite2 (448px input) finds small phones far better than Lite0; Lite0 is the fallback. */
const OBJECT_DETECTOR_MODEL =
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float16/1/efficientdet_lite2.tflite";
const OBJECT_DETECTOR_FALLBACK_MODEL =
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite";
/** Frame analysis interval. */
const TICK_MS = 350;
/**
 * Object-detector passes, cycled per tick: the full frame (people + phones), then zoomed crops of
 * the lower-left and lower-right of the frame where hands and phones usually are. A 448 px model
 * sees a phone held low ~1.7× larger in a crop than in the downscaled full frame.
 */
const DETECTOR_PASSES: Array<null | { x: number; y: number; w: number; h: number }> = [
  null,
  { x: 0, y: 0.36, w: 0.6, h: 0.64 },
  null,
  { x: 0.4, y: 0.36, w: 0.6, h: 0.64 },
];
/** Person boxes from the last full-frame pass are reused on crop ticks for this long. */
const PERSON_HOLD_MS = 900;
/** Remote RF-DETR phone hits must be at least this confident to be fused into multi-frame tracking. */
const REMOTE_PHONE_MIN_CONFIDENCE = 0.38;

const CALIBRATION_STORAGE_KEY = "bh_gaze_calibration_active";

/** The look-check profile saved before the exam, or null (the engine then self-calibrates). */
export function loadActiveGazeCalibration(): GazeCalibrationProfile | null {
  try {
    const raw = localStorage.getItem(CALIBRATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isGazeCalibrationProfile(parsed)) return parsed;
    }
  } catch {}
  return null;
}

export function saveActiveGazeCalibration(profile: GazeCalibrationProfile): void {
  try {
    localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(profile));
  } catch {}
}

function nowStamp() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function useClientVisionProctor({
  enabled,
  stream,
  tenantSlug,
  onViolation,
}: {
  enabled: boolean;
  stream: MediaStream | null;
  tenantSlug?: string;
  onViolation: (
    eventType: string,
    description: string,
    severity?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
    source?: "VISION_AI",
  ) => void;
}) {
  const [status, setStatus] = useState<ClientVisionStatus>({
    ready: false,
    engineStatus: "initializing",
    faceCount: 1,
    personCount: 1,
    gazeZone: "CENTER",
    headPoseStatus: "NORMAL",
    detectedObjects: [],
    noPersonAlert: null,
    logs: [],
  });

  const onViolationRef = useRef(onViolation);
  onViolationRef.current = onViolation;

  useEffect(() => {
    if (!enabled || !stream) return;

    let cancelled = false;
    let timer: number | undefined;
    let faceLandmarker: any = null;
    let faceDetector: any = null;
    let objectDetector: any = null;
    let nativeFaceDetector: any = null;

    // Attach 1x1 hidden video to DOM so browsers never throttle or pause frame decoding
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;bottom:0;left:0;";
    video.srcObject = stream;
    document.body.appendChild(video);

    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 120;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    const tileCanvas = document.createElement("canvas");
    const tileCtx = tileCanvas.getContext("2d");
    let lastPersons: NormalizedBox[] = [];
    let lastPersonsAt = 0;

    const yoloCanvas = document.createElement("canvas");
    yoloCanvas.width = 640;
    yoloCanvas.height = 480;
    const yoloCtx = yoloCanvas.getContext("2d");

    const resolvedSlug =
      tenantSlug ||
      (typeof window !== "undefined" ? window.location.pathname.split("/").filter(Boolean)[0] : "") ||
      "talentra";

    let yoloInFlight = false;
    let lastYoloCallMs = 0;
    let lastYoloSuccessMs = 0;
    let yoloActive = false;
    let latestYoloDetections: Array<{ label: string; confidence: number; bbox?: number[] }> = [];
    let yoloErrorLogged = false;

    const logs: ClientVisionLog[] = [];
    const pushLog = (message: string, level: ClientVisionLog["level"] = "info") => {
      logs.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, time: nowStamp(), message, level });
      if (logs.length > 40) logs.length = 40;
    };

    const state = createInitialClientProctorState();
    const savedCalibration = loadActiveGazeCalibration();
    const calibration = savedCalibration ?? DEFAULT_GAZE_CALIBRATION;
    const gazeTracker = new GazeTracker(savedCalibration);
    let lastTimestamp = -1;
    let tickCount = 0;

    async function init() {
      pushLog("Starting MediaPipe Vision AI (FaceLandmarker + ObjectDetector)...", "info");
      setStatus((s) => ({ ...s, engineStatus: "initializing", logs: [...logs] }));

      await video.play().catch(() => undefined);

      let engineMode: "mediapipe_active" | "fallback_active" = "fallback_active";
      try {
        const mp: any = await import(/* @vite-ignore */ MEDIAPIPE_CDN_ESM);
        const { FaceLandmarker, FaceDetector, FilesetResolver, ObjectDetector } = mp;
        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);
        if (cancelled) return;

        const makeObjectDetector = async (modelAssetPath: string) => {
          const opts = (delegate: "GPU" | "CPU") => ({
            baseOptions: { modelAssetPath, delegate },
            runningMode: "VIDEO",
            // Only the classes the rules use: nothing else can ever be reported as a phone.
            categoryAllowlist: ["cell phone", "person"],
            scoreThreshold: 0.28,
            maxResults: 8,
          });
          return ObjectDetector.createFromOptions(vision, opts("GPU")).catch(() =>
            ObjectDetector.createFromOptions(vision, opts("CPU")),
          );
        };
        const [flRes, odRes] = await Promise.allSettled([
          FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: FACE_LANDMARKER_MODEL },
            runningMode: "VIDEO",
            numFaces: 3,
            minFaceDetectionConfidence: 0.58,
            minFacePresenceConfidence: 0.58,
            minTrackingConfidence: 0.58,
          }),
          makeObjectDetector(OBJECT_DETECTOR_MODEL).catch(() => makeObjectDetector(OBJECT_DETECTOR_FALLBACK_MODEL)),
        ]);

        if (cancelled) {
          if (flRes.status === "fulfilled") flRes.value.close();
          if (odRes.status === "fulfilled") odRes.value.close();
          return;
        }

        if (flRes.status === "fulfilled") {
          faceLandmarker = flRes.value;
        } else {
          faceDetector = await FaceDetector.createFromOptions(vision, {
            baseOptions: { modelAssetPath: FACE_DETECTOR_MODEL },
            runningMode: "VIDEO",
            minDetectionConfidence: 0.5,
          }).catch(() => null);
        }
        if (odRes.status === "fulfilled") {
          objectDetector = odRes.value;
        }

        if (faceLandmarker || faceDetector || objectDetector) {
          engineMode = "mediapipe_active";
          pushLog(
            `MediaPipe Vision AI loaded (${faceLandmarker ? "478-pt FaceLandmarker + " : faceDetector ? "BlazeFace + " : ""}${objectDetector ? "EfficientDet phone/person detector" : ""}).`,
            "info",
          );
        }
      } catch (err: any) {
        pushLog(
          `MediaPipe CDN unavailable (${err?.message || "network/CSP"}); activating browser fallback detector.`,
          "warn",
        );
        if ("FaceDetector" in window) {
          try {
            nativeFaceDetector = new (window as any).FaceDetector({ fastMode: true, maxDetectedFaces: 5 });
            pushLog("Chrome native ShapeDetection FaceDetector enabled.", "info");
          } catch {}
        }
      }

      if (cancelled) return;
      setStatus((s) => ({ ...s, ready: true, engineStatus: engineMode, logs: [...logs] }));

      let busy = false;
      timer = window.setInterval(async () => {
        if (cancelled || busy) return;
        busy = true;
        try {
          await runTick();
        } finally {
          busy = false;
        }
      }, TICK_MS);

      async function runTick() {
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;
        tickCount++;
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 480;
        const nowWall = Date.now();

        // Fuse installed remote GPU RF-DETR with local MediaPipe ObjectDetector for maximum phone recall.
        if (yoloCtx && !yoloInFlight && nowWall - lastYoloCallMs >= 1200) {
          yoloInFlight = true;
          lastYoloCallMs = nowWall;
          try {
            yoloCtx.drawImage(video, 0, 0, yoloCanvas.width, yoloCanvas.height);
            const imageBase64 = yoloCanvas.toDataURL("image/jpeg", 0.8);
            void fetch(`/api/t/${encodeURIComponent(resolvedSlug)}/proctoring/object-detect`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
              credentials: "include",
              body: JSON.stringify({ imageBase64 }),
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((res) => {
                if (cancelled) return;
                if (res?.ok && Array.isArray(res.detections)) {
                  if (!yoloActive || yoloErrorLogged) {
                    pushLog("RF-DETR object detection connected.", "info");
                    yoloErrorLogged = false;
                  }
                  yoloActive = true;
                  lastYoloSuccessMs = Date.now();
                  latestYoloDetections = res.detections;
                } else if (res?.fallback) {
                  yoloActive = false;
                  latestYoloDetections = [];
                  if (!yoloErrorLogged) {
                    yoloErrorLogged = true;
                  }
                }
              })
              .catch(() => {
                yoloActive = false;
              })
              .finally(() => {
                yoloInFlight = false;
              });
          } catch {
            yoloInFlight = false;
          }
        }

        const faces: NormalizedBox[] = [];
        const persons: NormalizedBox[] = [];
        const phoneHits: NormalizedBox[] = [];
        const labels: string[] = [];
        let gazeZone: "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN" = "CENTER";
        let headOrientation: "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN" = "CENTER";
        let headYawDeg = 0;
        let headPitchDeg = 0;
        let eyeClosed = false;
        let noFrameFallbackZero = false;

        const nowPerf = Math.floor(performance.now());
        const ts = nowPerf > lastTimestamp ? nowPerf : lastTimestamp + 1;
        lastTimestamp = ts;

        if (faceLandmarker) {
          try {
            const lmRes = faceLandmarker.detectForVideo(video, ts);
            const allFaces: Array<Array<{ x: number; y: number; z?: number }>> = lmRes?.faceLandmarks || [];
            for (let idx = 0; idx < allFaces.length; idx++) {
              const metrics = extractGazeAndHeadFromLandmarks(allFaces[idx]!, calibration);
              if (metrics) {
                // Require realistic face box size for secondary faces to prevent background phantom detections
                if (idx === 0 || (metrics.bbox.w >= 0.07 && metrics.bbox.h >= 0.08)) {
                  faces.push(metrics.bbox);
                }
                if (idx === 0) {
                  // Smoothed, calibrated on/off-screen decision (not raw per-frame iris jitter).
                  const tracked = gazeTracker.update(metrics);
                  gazeZone = tracked.gazeZone;
                  headOrientation = tracked.headOrientation;
                  headYawDeg = tracked.yaw;
                  headPitchDeg = tracked.pitch;
                  eyeClosed = metrics.eyeClosed;
                }
              }
            }
          } catch {}
        } else if (faceDetector) {
          try {
            const faceRes = faceDetector.detectForVideo(video, ts);
            const rawFaces = faceRes.detections || [];
            for (const rf of rawFaces) {
              const conf = Number(rf.categories?.[0]?.score ?? 0.8);
              const bb = rf.boundingBox;
              if (bb) {
                faces.push({
                  x: (bb.originX || 0) / vw,
                  y: (bb.originY || 0) / vh,
                  w: (bb.width || 0) / vw,
                  h: (bb.height || 0) / vh,
                  confidence: conf,
                });
              }
            }
            if (rawFaces.length === 1) {
              const ht = detectHeadTurnFromKeypoints(rawFaces[0]?.keypoints);
              if (ht.turned) headOrientation = ht.direction;
            }
          } catch {}
        } else if (nativeFaceDetector) {
          try {
            const rawFaces = await nativeFaceDetector.detect(video);
            for (const rf of rawFaces) {
              const bb = rf.boundingBox;
              faces.push(
                bb
                  ? {
                      x: (bb.x || 0) / vw,
                      y: (bb.y || 0) / vh,
                      w: (bb.width || 0) / vw,
                      h: (bb.height || 0) / vh,
                      confidence: 0.9,
                    }
                  : { x: 0.25, y: 0.15, w: 0.5, h: 0.6, confidence: 0.9 },
              );
            }
          } catch {}
        } else if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let lumSum = 0;
          for (let p = 0; p < data.length; p += 16) {
            lumSum += 0.299 * data[p]! + 0.587 * data[p + 1]! + 0.114 * data[p + 2]!;
          }
          const avgLum = lumSum / (data.length / 16);
          if (avgLum < 12) {
            noFrameFallbackZero = true;
          } else {
            faces.push({ x: 0.3, y: 0.2, w: 0.4, h: 0.5, confidence: 0.9 });
          }
        }

        // Local MediaPipe ObjectDetector: full frame or a zoomed lower crop (see DETECTOR_PASSES).
        if (objectDetector) {
          const pass = DETECTOR_PASSES[tickCount % DETECTOR_PASSES.length] ?? null;
          try {
            let source: HTMLVideoElement | HTMLCanvasElement = video;
            let ox = 0;
            let oy = 0;
            if (pass && tileCtx) {
              const sx = Math.round(pass.x * vw);
              const sy = Math.round(pass.y * vh);
              const sw = Math.round(pass.w * vw);
              const sh = Math.round(pass.h * vh);
              if (tileCanvas.width !== sw || tileCanvas.height !== sh) {
                tileCanvas.width = sw;
                tileCanvas.height = sh;
              }
              tileCtx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
              source = tileCanvas;
              ox = sx;
              oy = sy;
            }
            const objRes = objectDetector.detectForVideo(source, ts);
            for (const d of objRes.detections || []) {
              const cat = d.categories?.[0];
              if (!cat) continue;
              const label = String(cat.categoryName || "").toLowerCase();
              const score = Number(cat.score || 0);
              const bb = d.boundingBox;
              const box: NormalizedBox = bb
                ? {
                    x: ((bb.originX || 0) + ox) / vw,
                    y: ((bb.originY || 0) + oy) / vh,
                    w: (bb.width || 0) / vw,
                    h: (bb.height || 0) / vh,
                    confidence: score,
                    label,
                  }
                : { x: 0, y: 0, w: 0, h: 0, confidence: score, label };
              labels.push(`${label} (${Math.round(score * 100)}%)${pass ? " [zoom]" : ""}`);
              if (label === "person") {
                // A crop only shows part of a person; people are counted from full-frame passes.
                if (!pass) persons.push(box);
              } else if (isPhoneLabel(label)) phoneHits.push(box);
            }
            if (!pass) {
              lastPersons = persons.slice();
              lastPersonsAt = nowWall;
            } else if (nowWall - lastPersonsAt <= PERSON_HOLD_MS) {
              persons.push(...lastPersons);
            }
          } catch {}
        }

        if (yoloActive && nowWall - lastYoloSuccessMs <= 2500) {
          for (const d of latestYoloDetections) {
            const label = String(d.label || "").toLowerCase();
            const score = Number(d.confidence || 0);
            const bb = Array.isArray(d.bbox) && d.bbox.length >= 4 ? d.bbox : undefined;
            const box: NormalizedBox = bb
              ? { x: bb[0]!, y: bb[1]!, w: bb[2]!, h: bb[3]!, confidence: score, label }
              : { x: 0, y: 0, w: 0, h: 0, confidence: score, label };
            labels.push(`${label} (${Math.round(score * 100)}%)`);
            if (label === "person") persons.push(box);
            else if (isPhoneLabel(label) && score >= REMOTE_PHONE_MIN_CONFIDENCE) phoneHits.push(box);
          }
        }

        const evalRes = evaluateClientProctorTick(
          state,
          {
            faces,
            persons,
            phoneHits,
            gazeZone,
            headOrientation,
            headYawDeg,
            headPitchDeg,
            eyeClosed,
            noFrameFallbackZero,
          },
          nowWall,
        );

        for (const l of evalRes.logs) pushLog(l.message, l.level);
        for (const sig of evalRes.signals) {
          onViolationRef.current(sig.eventType, sig.description, sig.severity, "VISION_AI");
        }

        if (tickCount % 16 === 0 && evalRes.faceCount === 1 && phoneHits.length === 0) {
          pushLog(
            `Heartbeat OK · Faces: ${evalRes.faceCount} · Gaze: ${gazeZone} · Head: ${headOrientation}`,
            "info",
          );
        }

        setStatus({
          ready: true,
          engineStatus: engineMode,
          faceCount: evalRes.faceCount,
          personCount: evalRes.personCount,
          gazeZone,
          headPoseStatus: headOrientation === "CENTER" ? "NORMAL" : headOrientation,
          detectedObjects: labels,
          noPersonAlert: evalRes.noPersonAlert,
          logs: [...logs],
        });
      }
    }

    void init();

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearInterval(timer);
      faceLandmarker?.close();
      faceDetector?.close();
      objectDetector?.close();
      video.pause();
      video.srcObject = null;
      video.remove();
    };
  }, [enabled, stream, tenantSlug]);

  return status;
}
