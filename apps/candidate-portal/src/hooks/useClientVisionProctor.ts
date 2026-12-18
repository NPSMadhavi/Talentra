import { useEffect, useRef, useState } from "react";
import {
  createInitialClientProctorState,
  detectHeadTurnFromKeypoints,
  evaluateClientProctorTick,
  isPhoneLabel,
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
  detectedObjects: string[];
  noPersonAlert: string | null;
  logs: ClientVisionLog[];
}

const MEDIAPIPE_CDN_ESM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";
const MEDIAPIPE_WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";

function nowStamp() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function useClientVisionProctor({
  enabled,
  stream,
  tenantSlug,
  labActive = false,
  onViolation,
}: {
  enabled: boolean;
  stream: MediaStream | null;
  tenantSlug?: string;
  labActive?: boolean;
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
    detectedObjects: [],
    noPersonAlert: null,
    logs: [],
  });

  const onViolationRef = useRef(onViolation);
  onViolationRef.current = onViolation;
  const labActiveRef = useRef(labActive);
  labActiveRef.current = labActive;

  useEffect(() => {
    if (!enabled || !stream) return;

    let cancelled = false;
    let timer: number | undefined;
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
    let lastTimestamp = -1;
    let tickCount = 0;

    async function init() {
      pushLog("Starting camera & Vision AI proctoring...", "info");
      setStatus((s) => ({ ...s, engineStatus: "initializing", logs: [...logs] }));

      await video.play().catch(() => undefined);

      let engineMode: "mediapipe_active" | "fallback_active" = "fallback_active";
      try {
        const mp: any = await import(/* @vite-ignore */ MEDIAPIPE_CDN_ESM);
        const { FaceDetector, FilesetResolver, ObjectDetector } = mp;
        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);
        if (cancelled) return;

        const [fd, od] = await Promise.all([
          FaceDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
            },
            runningMode: "VIDEO",
            minDetectionConfidence: 0.68,
          }),
          ObjectDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite",
            },
            runningMode: "VIDEO",
            scoreThreshold: 0.45,
            maxResults: 8,
          }),
        ]);

        if (cancelled) {
          fd.close();
          od.close();
          return;
        }
        faceDetector = fd;
        objectDetector = od;
        engineMode = "mediapipe_active";
        pushLog("MediaPipe Vision AI loaded (BlazeFace + EfficientDet-Lite0).", "info");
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

      timer = window.setInterval(async () => {
        if (cancelled) return;
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;
        tickCount++;
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 480;
        const nowWall = Date.now();

        // Remote Object Detection (via backend RF-DETR proxy every 900ms)
        if (yoloCtx && !yoloInFlight && nowWall - lastYoloCallMs >= 900) {
          yoloInFlight = true;
          lastYoloCallMs = nowWall;
          try {
            yoloCtx.drawImage(video, 0, 0, yoloCanvas.width, yoloCanvas.height);
            const imageBase64 = yoloCanvas.toDataURL("image/jpeg", 0.72);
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
                    pushLog(`Remote detector unavailable (${res.error || "offline"}); using local Vision AI.`, "warn");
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
        let headTurned = false;
        let noFrameFallbackZero = false;

        if (faceDetector && objectDetector) {
          const nowPerf = Math.floor(performance.now());
          const ts = nowPerf > lastTimestamp ? nowPerf : lastTimestamp + 1;
          lastTimestamp = ts;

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
          if (rawFaces.length === 1 && detectHeadTurnFromKeypoints(rawFaces[0]?.keypoints)) {
            headTurned = true;
          }

          // Fuse BOTH local MediaPipe ObjectDetector AND fresh remote RF-DETR detections for fast phone catch
          const objRes = objectDetector.detectForVideo(video, ts);
          for (const d of objRes.detections || []) {
            const cat = d.categories?.[0];
            if (!cat) continue;
            const label = String(cat.categoryName || "").toLowerCase();
            const score = Number(cat.score || 0);
            const bb = d.boundingBox;
            const box: NormalizedBox = bb
              ? {
                  x: (bb.originX || 0) / vw,
                  y: (bb.originY || 0) / vh,
                  w: (bb.width || 0) / vw,
                  h: (bb.height || 0) / vh,
                  confidence: score,
                  label,
                }
              : { x: 0, y: 0, w: 0, h: 0, confidence: score, label };
            labels.push(`${label} (${Math.round(score * 100)}%)`);
            if (label === "person") persons.push(box);
            else if (isPhoneLabel(label)) phoneHits.push(box);
          }

          if (yoloActive && nowWall - lastYoloSuccessMs <= 2200) {
            for (const d of latestYoloDetections) {
              const label = String(d.label || "").toLowerCase();
              const score = Number(d.confidence || 0);
              const bb = Array.isArray(d.bbox) && d.bbox.length >= 4 ? d.bbox : undefined;
              const box: NormalizedBox = bb
                ? { x: bb[0]!, y: bb[1]!, w: bb[2]!, h: bb[3]!, confidence: score, label }
                : { x: 0, y: 0, w: 0, h: 0, confidence: score, label };
              labels.push(`${label} (${Math.round(score * 100)}%)`);
              if (label === "person") persons.push(box);
              else if (isPhoneLabel(label)) phoneHits.push(box);
            }
          }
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
          if (yoloActive && nowWall - lastYoloSuccessMs <= 2200) {
            for (const d of latestYoloDetections) {
              const label = String(d.label || "").toLowerCase();
              const score = Number(d.confidence || 0);
              const bb = Array.isArray(d.bbox) && d.bbox.length >= 4 ? d.bbox : undefined;
              const box: NormalizedBox = bb
                ? { x: bb[0]!, y: bb[1]!, w: bb[2]!, h: bb[3]!, confidence: score, label }
                : { x: 0, y: 0, w: 0, h: 0, confidence: score, label };
              labels.push(`${label} (${Math.round(score * 100)}%)`);
              if (label === "person") persons.push(box);
              else if (isPhoneLabel(label)) phoneHits.push(box);
            }
          }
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
          if (yoloActive && nowWall - lastYoloSuccessMs <= 2200) {
            for (const d of latestYoloDetections) {
              const label = String(d.label || "").toLowerCase();
              const score = Number(d.confidence || 0);
              const bb = Array.isArray(d.bbox) && d.bbox.length >= 4 ? d.bbox : undefined;
              const box: NormalizedBox = bb
                ? { x: bb[0]!, y: bb[1]!, w: bb[2]!, h: bb[3]!, confidence: score, label }
                : { x: 0, y: 0, w: 0, h: 0, confidence: score, label };
              labels.push(`${label} (${Math.round(score * 100)}%)`);
              if (label === "person") persons.push(box);
              else if (isPhoneLabel(label)) phoneHits.push(box);
            }
          }
        }

        const evalRes = evaluateClientProctorTick(
          state,
          { faces, persons, phoneHits, headTurned, labActive: labActiveRef.current, noFrameFallbackZero },
          nowWall,
        );

        for (const l of evalRes.logs) pushLog(l.message, l.level);
        for (const sig of evalRes.signals) {
          onViolationRef.current(sig.eventType, sig.description, sig.severity, "VISION_AI");
        }

        if (tickCount % 15 === 0 && evalRes.faceCount === 1 && phoneHits.length === 0) {
          pushLog(`Heartbeat OK · Faces: ${evalRes.faceCount} · Objects: ${labels.slice(0, 3).join(", ") || "none"}`, "info");
        }

        setStatus({
          ready: true,
          engineStatus: engineMode,
          faceCount: evalRes.faceCount,
          personCount: evalRes.personCount,
          detectedObjects: labels,
          noPersonAlert: evalRes.noPersonAlert,
          logs: [...logs],
        });
      }, 600);
    }

    void init();

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearInterval(timer);
      faceDetector?.close();
      objectDetector?.close();
      video.pause();
      video.srcObject = null;
      video.remove();
    };
  }, [enabled, stream, tenantSlug]);

  return status;
}
