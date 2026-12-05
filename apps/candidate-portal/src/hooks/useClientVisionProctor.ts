import { useEffect, useRef, useState } from "react";

export interface ClientVisionStatus {
  ready: boolean;
  faceCount: number;
  personCount: number;
  detectedObjects: string[];
  noPersonAlert: string | null;
}

const PROHIBITED_LABELS = new Set(["cell phone", "mobile phone", "telephone", "laptop", "book", "remote", "tablet"]);
const MEDIAPIPE_CDN_ESM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";
const MEDIAPIPE_WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";

export function useClientVisionProctor({
  enabled,
  stream,
  onViolation,
}: {
  enabled: boolean;
  stream: MediaStream | null;
  onViolation: (
    eventType: string,
    description: string,
    severity?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
    source?: "VISION_AI",
  ) => void;
}) {
  const [status, setStatus] = useState<ClientVisionStatus>({
    ready: false,
    faceCount: 1,
    personCount: 1,
    detectedObjects: [],
    noPersonAlert: null,
  });

  const onViolationRef = useRef(onViolation);
  onViolationRef.current = onViolation;

  useEffect(() => {
    if (!enabled || !stream) return;

    let cancelled = false;
    let timer: number | undefined;
    let faceDetector: any = null;
    let objectDetector: any = null;

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;

    let absenceStartMs: number | null = null;
    let lastAbsenceReportMs = 0;
    let multiPersonStreak = 0;
    let lastMultiPersonMs = 0;
    let objectStreak = 0;
    let lastObjectMs = 0;
    let lastTimestamp = -1;

    async function init() {
      try {
        await video.play().catch(() => undefined);
        const mp: any = await import(/* @vite-ignore */ MEDIAPIPE_CDN_ESM);
        const { FaceDetector, FilesetResolver, ObjectDetector } = mp;
        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);
        if (cancelled) return;

        const [fd, od] = await Promise.all([
          FaceDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            minDetectionConfidence: 0.45,
          }).catch(() =>
            FaceDetector.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath:
                  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
              },
              runningMode: "VIDEO",
              minDetectionConfidence: 0.45,
            }),
          ),
          ObjectDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite",
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            scoreThreshold: 0.35,
            maxResults: 8,
          }).catch(() =>
            ObjectDetector.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath:
                  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite",
              },
              runningMode: "VIDEO",
              scoreThreshold: 0.35,
              maxResults: 8,
            }),
          ),
        ]);

        if (cancelled) {
          fd.close();
          od.close();
          return;
        }
        faceDetector = fd;
        objectDetector = od;
        setStatus((s) => ({ ...s, ready: true }));

        timer = window.setInterval(() => {
          if (cancelled || !faceDetector || !objectDetector) return;
          if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;

          const nowPerf = Math.floor(performance.now());
          const ts = nowPerf > lastTimestamp ? nowPerf : lastTimestamp + 1;
          lastTimestamp = ts;

          const faceRes = faceDetector.detectForVideo(video, ts);
          const objRes = objectDetector.detectForVideo(video, ts);

          const faces = faceRes.detections || [];
          const detections = objRes.detections || [];

          const faceCount = faces.length;
          let personCount = 0;
          const prohibitedHits: Array<{ label: string; score: number }> = [];
          const labels: string[] = [];

          for (const d of detections) {
            const cat = d.categories?.[0];
            if (!cat) continue;
            const label = String(cat.categoryName || "").toLowerCase();
            const score = Number(cat.score || 0);
            labels.push(label);
            if (label === "person" && score >= 0.4) {
              personCount++;
            } else if (PROHIBITED_LABELS.has(label) && score >= 0.35) {
              prohibitedHits.push({ label, score });
            }
          }

          const now = Date.now();
          let noPersonAlert: string | null = null;

          // 1. No Person / Face Absence (show immediate error + log alert every 5s)
          if (faceCount === 0 && personCount === 0) {
            if (!absenceStartMs) absenceStartMs = now;
            const elapsedSec = Math.floor((now - absenceStartMs) / 1000);
            noPersonAlert = `No person visible in camera frame (${elapsedSec}s). Return to frame immediately.`;
            if (now - absenceStartMs >= 5000 && now - lastAbsenceReportMs >= 5000) {
              lastAbsenceReportMs = now;
              onViolationRef.current(
                "face_absence",
                `No person visible in camera frame for ${elapsedSec}s.`,
                "CRITICAL",
                "VISION_AI",
              );
            }
          } else {
            absenceStartMs = null;
          }

          // 2. Multiple Persons Detected
          if (faceCount > 1 || personCount > 1) {
            multiPersonStreak++;
            if (multiPersonStreak >= 2 && now - lastMultiPersonMs >= 8000) {
              lastMultiPersonMs = now;
              const count = Math.max(faceCount, personCount);
              onViolationRef.current(
                "secondary_person_detected",
                `Multiple people detected in camera frame (${count} people).`,
                "CRITICAL",
                "VISION_AI",
              );
            }
          } else {
            multiPersonStreak = 0;
          }

          // 3. Prohibited Object / Phone Detected
          if (prohibitedHits.length > 0) {
            objectStreak++;
            const top = prohibitedHits.sort((a, b) => b.score - a.score)[0]!;
            if ((objectStreak >= 2 || top.score >= 0.5) && now - lastObjectMs >= 8000) {
              lastObjectMs = now;
              const isPhone = top.label.includes("phone");
              onViolationRef.current(
                isPhone ? "phone_detected" : "suspicious_object",
                `${isPhone ? "Mobile phone" : `Prohibited object (${top.label})`} detected (${Math.round(top.score * 100)}% confidence).`,
                "CRITICAL",
                "VISION_AI",
              );
            }
          } else {
            objectStreak = 0;
          }

          setStatus({
            ready: true,
            faceCount,
            personCount,
            detectedObjects: labels,
            noPersonAlert,
          });
        }, 750);
      } catch {
        // Ignore initialization errors if offline
      }
    }

    void init();

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearInterval(timer);
      faceDetector?.close();
      objectDetector?.close();
      video.pause();
      video.srcObject = null;
    };
  }, [enabled, stream]);

  return status;
}
