import { useEffect, useRef, useState } from "react";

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

const PROHIBITED_LABELS = new Set(["cell phone", "mobile phone", "phone", "smartphone", "telephone"]);
const MEDIAPIPE_CDN_ESM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";
const MEDIAPIPE_WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";

function isProhibitedLabel(label: string): boolean {
  if (PROHIBITED_LABELS.has(label)) return true;
  return label.includes("phone") || label.includes("mobile");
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
    let yoloActive = false;
    let latestYoloDetections: Array<{ label: string; confidence: number }> = [];
    let yoloErrorLogged = false;

    const logs: ClientVisionLog[] = [];
    const pushLog = (message: string, level: ClientVisionLog["level"] = "info") => {
      logs.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, time: nowStamp(), message, level });
      if (logs.length > 40) logs.length = 40;
    };

    let absenceStartMs: number | null = null;
    let lastAbsenceReportMs = 0;
    let multiPersonStreak = 0;
    let lastMultiPersonMs = 0;
    let objectStreak = 0;
    let lastObjectMs = 0;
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
            minDetectionConfidence: 0.7,
          }),
          ObjectDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite",
            },
            runningMode: "VIDEO",
            scoreThreshold: 0.55,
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

        let faceCount = 1;
        let personCount = 1;
        const prohibitedHits: Array<{ label: string; score: number }> = [];
        const labels: string[] = [];

        // Remote YOLO Object Detection (via backend proxy)
        const nowWall = Date.now();
        if (yoloCtx && !yoloInFlight && nowWall - lastYoloCallMs >= 1100) {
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
                    pushLog("YOLO object detection server connected.", "info");
                    yoloErrorLogged = false;
                  }
                  yoloActive = true;
                  latestYoloDetections = res.detections;
                } else if (res?.fallback) {
                  yoloActive = false;
                  latestYoloDetections = [];
                  if (!yoloErrorLogged) {
                    yoloErrorLogged = true;
                    pushLog(`YOLO server fallback (${res.error || "unavailable"}); using local detector.`, "warn");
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

        if (faceDetector && objectDetector) {
          const nowPerf = Math.floor(performance.now());
          const ts = nowPerf > lastTimestamp ? nowPerf : lastTimestamp + 1;
          lastTimestamp = ts;

          const faceRes = faceDetector.detectForVideo(video, ts);
          const faces = faceRes.detections || [];
          faceCount = faces.length;
          personCount = 0;

          if (yoloActive) {
            for (const d of latestYoloDetections) {
              const label = String(d.label || "").toLowerCase();
              const score = Number(d.confidence || 0);
              labels.push(`${label} (${Math.round(score * 100)}%)`);
              if (label === "person" && score >= 0.68) {
                personCount++;
              } else if (isProhibitedLabel(label) && score >= 0.62) {
                prohibitedHits.push({ label, score });
              }
            }
          } else {
            const objRes = objectDetector.detectForVideo(video, ts);
            const detections = objRes.detections || [];
            for (const d of detections) {
              const cat = d.categories?.[0];
              if (!cat) continue;
              const label = String(cat.categoryName || "").toLowerCase();
              const score = Number(cat.score || 0);
              labels.push(`${label} (${Math.round(score * 100)}%)`);
              if (label === "person" && score >= 0.68) {
                personCount++;
              } else if (isProhibitedLabel(label) && score >= 0.62) {
                prohibitedHits.push({ label, score });
              }
            }
          }
        } else if (nativeFaceDetector) {
          try {
            const faces = await nativeFaceDetector.detect(video);
            faceCount = faces.length;
            personCount = faces.length;
          } catch {}
          if (yoloActive) {
            let yoloPersons = 0;
            for (const d of latestYoloDetections) {
              const label = String(d.label || "").toLowerCase();
              const score = Number(d.confidence || 0);
              labels.push(`${label} (${Math.round(score * 100)}%)`);
              if (label === "person" && score >= 0.68) {
                yoloPersons++;
              } else if (isProhibitedLabel(label) && score >= 0.62) {
                prohibitedHits.push({ label, score });
              }
            }
            faceCount = yoloPersons;
            personCount = yoloPersons;
          }
        } else if (ctx) {
          // Luminance fallback if camera is covered/black
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let lumSum = 0;
          for (let p = 0; p < data.length; p += 16) {
            lumSum += 0.299 * data[p]! + 0.587 * data[p + 1]! + 0.114 * data[p + 2]!;
          }
          const avgLum = lumSum / (data.length / 16);
          if (avgLum < 12) {
            faceCount = 0;
            personCount = 0;
          }
          if (yoloActive) {
            let yoloPersons = 0;
            for (const d of latestYoloDetections) {
              const label = String(d.label || "").toLowerCase();
              const score = Number(d.confidence || 0);
              labels.push(`${label} (${Math.round(score * 100)}%)`);
              if (label === "person" && score >= 0.68) {
                yoloPersons++;
              } else if (isProhibitedLabel(label) && score >= 0.62) {
                prohibitedHits.push({ label, score });
              }
            }
            faceCount = yoloPersons;
            personCount = yoloPersons;
          }
        }

        const now = Date.now();
        let noPersonAlert: string | null = null;

        // 1. No Person / Face Absence
        if (faceCount === 0 && personCount === 0) {
          if (!absenceStartMs) {
            absenceStartMs = now;
            pushLog("No person detected in camera frame.", "warn");
          }
          const elapsedSec = Math.floor((now - absenceStartMs) / 1000);
          noPersonAlert = `No person visible in camera frame (${elapsedSec}s). Return to frame immediately.`;
          if (now - absenceStartMs >= 5000 && now - lastAbsenceReportMs >= 5000) {
            lastAbsenceReportMs = now;
            const msg = `No person visible in camera frame for ${elapsedSec}s.`;
            pushLog(`ALERT: ${msg}`, "error");
            onViolationRef.current("face_absence", msg, "CRITICAL", "VISION_AI");
          }
        } else {
          if (absenceStartMs !== null) {
            pushLog("Candidate returned to camera frame.", "info");
          }
          absenceStartMs = null;
        }

        // 2. Multiple Persons Detected (require >= 4 consecutive ticks / ~3s to avoid single-frame ghosts)
        if (faceCount > 1 || personCount > 1) {
          multiPersonStreak++;
          if (multiPersonStreak >= 4 && now - lastMultiPersonMs >= 7000) {
            lastMultiPersonMs = now;
            const count = Math.max(faceCount, personCount);
            const msg = `Multiple people detected in camera frame (${count} people).`;
            pushLog(`ALERT: ${msg}`, "error");
            onViolationRef.current("secondary_person_detected", msg, "CRITICAL", "VISION_AI");
          }
        } else {
          multiPersonStreak = 0;
        }

        // 3. Prohibited Object / Phone Detected (require >= 4 consecutive ticks / ~3s at >= 62% confidence)
        if (prohibitedHits.length > 0) {
          objectStreak++;
          const top = prohibitedHits.sort((a, b) => b.score - a.score)[0]!;
          if (objectStreak >= 4 && now - lastObjectMs >= 7000) {
            lastObjectMs = now;
            const isPhone = top.label.includes("phone") || top.label.includes("mobile");
            const msg = `${isPhone ? "Mobile phone" : `Prohibited object (${top.label})`} detected (${Math.round(top.score * 100)}% confidence).`;
            pushLog(`ALERT: ${msg}`, "error");
            onViolationRef.current(isPhone ? "phone_detected" : "suspicious_object", msg, "CRITICAL", "VISION_AI");
          }
        } else {
          objectStreak = 0;
        }

        if (tickCount % 15 === 0 && faceCount === 1 && prohibitedHits.length === 0) {
          pushLog(`Heartbeat OK · Faces: ${faceCount} · Objects: ${labels.slice(0, 3).join(", ") || "none"}`, "info");
        }

        setStatus({
          ready: true,
          engineStatus: engineMode,
          faceCount,
          personCount,
          detectedObjects: labels,
          noPersonAlert,
          logs: [...logs],
        });
      }, 750);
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
