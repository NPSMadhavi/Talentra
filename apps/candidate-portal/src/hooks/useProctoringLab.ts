import { useCallback, useEffect, useRef, useState } from "react";
import {
  computeLocalCalibration,
  extractGazeAndHeadFromLandmarks,
  type LocalCalibrationSample,
} from "@/lib/proctoringRules";
import { saveActiveGazeCalibration } from "@/hooks/useClientVisionProctor";

export type CalibrationTarget = "CENTER" | "TOP" | "RIGHT" | "BOTTOM" | "LEFT";
export const CALIBRATION_TARGETS: CalibrationTarget[] = ["CENTER", "TOP", "RIGHT", "BOTTOM", "LEFT"];

export interface LabIncident {
  id: string;
  type: string;
  severity?: string;
  description?: string;
  timestamp?: string;
  at?: string;
  metadata?: Record<string, unknown>;
}

export interface LabAiTelemetry {
  online: boolean;
  active: boolean;
  provider?: string;
  fps?: number;
  faceCount: number;
  identityVerified: boolean | null;
  gazeStatus: string;
  headPoseStatus: string;
  bodyFramingOk: boolean | null;
  phoneDetected: boolean;
  lastError: string | null;
}

export interface UseProctoringLabOptions {
  roundLabel: "Round 1 (MCQ)" | "Round 2 (Coding)" | "Round 3 (Interview)";
  candidateName?: string;
  initialSessionId?: string | null;
  initialCalibrated?: boolean;
  manageStopOnUnmount?: boolean;
  /**
   * Stream camera frames to the server-side AI during the exam. Off by default: the in-browser
   * engine (useClientVisionProctor) does face/gaze/phone/person detection, and server inference
   * per candidate is expensive enough to stall the API.
   */
  streamFrames?: boolean;
  onViolation?: (
    eventType: string,
    description: string,
    severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
    source: "VISION_AI",
  ) => void;
}

async function captureJpegFromStream(
  stream: MediaStream,
  videoRef?: { current: HTMLVideoElement | null },
): Promise<Blob | null> {
  const track = stream.getVideoTracks()[0];
  if (!track || track.readyState !== "live") return null;

  let targetVideo = videoRef?.current ?? null;
  let tempVideo: HTMLVideoElement | null = null;

  if (videoRef) {
    if (!targetVideo) {
      targetVideo = document.createElement("video");
      targetVideo.muted = true;
      targetVideo.playsInline = true;
      targetVideo.autoplay = true;
      targetVideo.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;bottom:0;left:0;";
      document.body.appendChild(targetVideo);
      videoRef.current = targetVideo;
    }
    if (targetVideo.srcObject !== stream) {
      targetVideo.srcObject = stream;
      await targetVideo.play().catch(() => undefined);
    }
    if (targetVideo.readyState < 2) {
      await new Promise((r) => setTimeout(r, 120));
    }
  } else {
    tempVideo = document.createElement("video");
    tempVideo.muted = true;
    tempVideo.playsInline = true;
    tempVideo.srcObject = stream;
    await tempVideo.play().catch(() => undefined);
    await new Promise((r) => setTimeout(r, 120));
    targetVideo = tempVideo;
  }

  const w = targetVideo.videoWidth || 640;
  const h = targetVideo.videoHeight || 480;
  if (!w || !h) {
    if (tempVideo) tempVideo.srcObject = null;
    return null;
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    if (tempVideo) tempVideo.srcObject = null;
    return null;
  }
  ctx.drawImage(targetVideo, 0, 0, w, h);

  if (tempVideo) {
    tempVideo.pause();
    tempVideo.srcObject = null;
  }

  return await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.82));
}

function mapSeverity(raw?: string): "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" {
  const up = String(raw || "HIGH").toUpperCase();
  if (up === "LOW" || up === "MEDIUM" || up === "HIGH" || up === "CRITICAL") return up;
  return "HIGH";
}

function extractErrorText(payload: any, fallback: string): string {
  if (!payload) return fallback;
  if (typeof payload === "string") return payload;
  if (typeof payload.message === "string" && payload.message) return payload.message;
  if (typeof payload.error === "string" && payload.error) return payload.error;
  if (payload.error && typeof payload.error === "object") {
    if (typeof payload.error.message === "string" && payload.error.message) return payload.error.message;
    if (typeof payload.error.code === "string" && payload.error.code) return payload.error.code;
  }
  if (typeof payload.code === "string" && payload.code) return payload.code;
  return fallback;
}

export function useProctoringLab({
  roundLabel,
  candidateName,
  initialSessionId = null,
  initialCalibrated = false,
  manageStopOnUnmount = true,
  streamFrames = false,
  onViolation,
}: UseProctoringLabOptions) {
  const [sessionId, setSessionId] = useState<string | null>(initialSessionId);
  const [baselineOk, setBaselineOk] = useState(Boolean(initialSessionId));
  const [baselineLoading, setBaselineLoading] = useState(false);
  const [baselineError, setBaselineError] = useState<string | null>(null);
  const [calibrated, setCalibrated] = useState(initialCalibrated);
  const [calibrating, setCalibrating] = useState(false);
  const [calibrationIndex, setCalibrationIndex] = useState(0);
  const [calibrationError, setCalibrationError] = useState<string | null>(null);
  const [calibrationSampling, setCalibrationSampling] = useState(false);
  const [calibrationProgress, setCalibrationProgress] = useState(0);
  const [calibrationRemainingSec, setCalibrationRemainingSec] = useState(0);
  const [telemetry, setTelemetry] = useState<LabAiTelemetry>({
    online: Boolean(initialSessionId),
    active: false,
    faceCount: 1,
    identityVerified: initialSessionId ? true : null,
    gazeStatus: initialCalibrated ? "Focused (Calibrated)" : "Waiting",
    headPoseStatus: initialCalibrated ? "Aligned" : "Waiting",
    bodyFramingOk: initialSessionId ? true : null,
    phoneDetected: false,
    lastError: null,
  });

  const sessionIdRef = useRef<string | null>(initialSessionId);
  useEffect(() => {
    if (initialSessionId && sessionIdRef.current !== initialSessionId) {
      sessionIdRef.current = initialSessionId;
      setSessionId(initialSessionId);
      setBaselineOk(true);
      setTelemetry((t) => ({ ...t, online: true }));
    }
  }, [initialSessionId]);
  useEffect(() => {
    if (initialCalibrated) setCalibrated(true);
  }, [initialCalibrated]);
  const seenIncidentIds = useRef<Set<string>>(new Set());
  const frameTimerRef = useRef<number | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const localCalSamplesRef = useRef<LocalCalibrationSample[]>([]);
  const localCalLandmarkerRef = useRef<any>(null);
  const onViolationRef = useRef(onViolation);
  onViolationRef.current = onViolation;

  const ensureSession = useCallback(async (): Promise<string | null> => {
    if (sessionIdRef.current) return sessionIdRef.current;
    try {
      const createRes = await fetch("/api/proctor-lab/sessions", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({
          title: `Talentra AI ${roundLabel}`,
          candidateName: candidateName || "Candidate",
          examinerName: "HR Proctor",
          policy: {
            requireWebcam: true,
            requireMic: true,
            requireScreen: true,
            enableAiInference: true,
            targetFrameRateFps: 2,
            sameBrowserTestMode: true,
          },
        }),
      });
      if (!createRes.ok) {
        setTelemetry((t) => ({ ...t, online: false, lastError: `AI Lab HTTP ${createRes.status}` }));
        return null;
      }
      const created = await createRes.json();
      const id = String(created.id);

      const authRes = await fetch(`/api/proctor-lab/sessions/${id}/candidate-auth`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({}),
      });
      if (!authRes.ok) {
        setTelemetry((t) => ({ ...t, online: false, lastError: `Candidate auth failed (${authRes.status})` }));
        return null;
      }

      sessionIdRef.current = id;
      setSessionId(id);
      setTelemetry((t) => ({ ...t, online: true, lastError: null }));
      return id;
    } catch {
      setTelemetry((t) => ({ ...t, online: false, lastError: "Proctoring AI service offline" }));
      return null;
    }
  }, [candidateName, roundLabel]);

  const captureBaseline = useCallback(
    async (stream: MediaStream): Promise<boolean> => {
      setBaselineLoading(true);
      setBaselineError(null);
      try {
        const id = await ensureSession();
        if (!id) {
          setBaselineError("Proctoring-Lab AI service is offline.");
          return false;
        }
        const blob = await captureJpegFromStream(stream, hiddenVideoRef);
        if (!blob) {
          setBaselineError("Could not capture camera frame for baseline check.");
          return false;
        }
        const res = await fetch(`/api/proctor-lab/sessions/${id}/baseline`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "image/jpeg", "x-verity-csrf": "1" },
          signal: AbortSignal.timeout(15000),
          body: blob,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          setBaselineError(
            extractErrorText(
              data,
              "Face/body baseline check failed. Ensure face and upper body (25%+) are visible.",
            ),
          );
          setBaselineOk(false);
          return false;
        }
        setBaselineOk(true);
        setTelemetry((t) => ({ ...t, online: true, identityVerified: true, bodyFramingOk: true, faceCount: 1 }));
        return true;
      } catch {
        setBaselineError("Failed to connect to Proctoring-Lab baseline endpoint.");
        return false;
      } finally {
        setBaselineLoading(false);
      }
    },
    [ensureSession],
  );

  const startCalibration = useCallback(async () => {
    setCalibrationError(null);
    localCalSamplesRef.current = [];
    const id = await ensureSession();
    if (!id) {
      // Allow local browser-only calibration even if backend lab is offline
      sessionIdRef.current = `local-${Date.now()}`;
      setSessionId(sessionIdRef.current);
    }
    setCalibrationIndex(0);
    setCalibrating(true);
    return true;
  }, [ensureSession]);

  const submitCalibrationDot = useCallback(
    async (stream: MediaStream) => {
      const id = sessionIdRef.current;
      if (!id || calibrationSampling) return;
      const target = CALIBRATION_TARGETS[calibrationIndex] || "CENTER";
      setCalibrationError(null);
      setCalibrationSampling(true);
      setCalibrationProgress(0);
      setCalibrationRemainingSec(4);

      const TOTAL_DURATION_MS = 4000;
      const SAMPLE_COUNT = 4;
      const SAMPLE_INTERVAL_MS = 1000;
      let acceptedCount = 0;
      let lastErrText = "";
      const startedAt = Date.now();
      const pendingUploads: Promise<void>[] = [];

      // Lazy-load local MediaPipe FaceLandmarker for accurate in-browser 478-pt calibration
      if (!localCalLandmarkerRef.current) {
        try {
          const mpCdn = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";
          const mp: any = await import(/* @vite-ignore */ mpCdn);
          const vision = await mp.FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm",
          );
          localCalLandmarkerRef.current = await mp.FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            },
            runningMode: "IMAGE",
            numFaces: 1,
          });
        } catch {}
      }

      // Ensure hidden video is attached to DOM and playing `stream` before local landmark detection
      await captureJpegFromStream(stream, hiddenVideoRef).catch(() => null);

      const progressTimer = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const pct = Math.min(99, Math.round((elapsed / TOTAL_DURATION_MS) * 100));
        const rem = Math.max(1, Math.ceil((TOTAL_DURATION_MS - elapsed) / 1000));
        setCalibrationProgress(pct);
        setCalibrationRemainingSec(rem);
      }, 80);

      try {
        for (let s = 0; s < SAMPLE_COUNT; s++) {
          const targetTime = startedAt + s * SAMPLE_INTERVAL_MS;
          const waitMs = targetTime - Date.now();
          if (waitMs > 0) {
            await new Promise((r) => setTimeout(r, waitMs));
          }

          // Sample local 478 landmarks synchronously from hidden video
          if (localCalLandmarkerRef.current && hiddenVideoRef.current && hiddenVideoRef.current.readyState >= 2) {
            try {
              const lmRes = localCalLandmarkerRef.current.detect(hiddenVideoRef.current);
              const pts = lmRes?.faceLandmarks?.[0];
              if (pts) {
                const metrics = extractGazeAndHeadFromLandmarks(pts);
                if (metrics) {
                  if (!metrics.eyeClosed) {
                    localCalSamplesRef.current.push({
                      target,
                      gazeX: metrics.gazeX,
                      gazeY: metrics.gazeY,
                      yaw: metrics.yaw,
                      pitch: metrics.pitch,
                    });
                  }
                  acceptedCount++;
                }
              }
            } catch {}
          }

          if (!id.startsWith("local-")) {
            const uploadTask = (async () => {
              const blob = await captureJpegFromStream(stream, hiddenVideoRef);
              if (!blob) return;
              const res = await fetch(`/api/proctor-lab/sessions/${id}/calibrate-sample?target=${target}`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "image/jpeg", "x-verity-csrf": "1" },
                signal: AbortSignal.timeout(10000),
                body: blob,
              });
              if (res.ok) {
                const body = await res.json().catch(() => ({}));
                if (body?.accepted !== false) {
                  acceptedCount++;
                } else if (body?.reason) {
                  lastErrText = String(body.reason);
                }
              } else {
                const err = await res.json().catch(() => ({}));
                lastErrText = extractErrorText(err, `Calibration sample failed (${res.status})`);
              }
            })().catch(() => undefined);

            pendingUploads.push(uploadTask);
          }
        }

        const remainingWindowMs = startedAt + TOTAL_DURATION_MS - Date.now();
        if (remainingWindowMs > 0) {
          await new Promise((r) => setTimeout(r, remainingWindowMs));
        }
        await Promise.allSettled(pendingUploads);

        window.clearInterval(progressTimer);
        setCalibrationProgress(100);
        setCalibrationRemainingSec(0);

        if (acceptedCount === 0) {
          setCalibrationError(lastErrText || "Camera frame unavailable during calibration. Keep face clearly visible and retry.");
          return;
        }

        if (calibrationIndex + 1 < CALIBRATION_TARGETS.length) {
          setCalibrationIndex((i) => i + 1);
        } else {
          if (localCalSamplesRef.current.length > 0) {
            const localProfile = computeLocalCalibration(localCalSamplesRef.current);
            saveActiveGazeCalibration(localProfile);
          }
          if (!id.startsWith("local-")) {
            await fetch(`/api/proctor-lab/sessions/${id}/calibration/complete`, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
              body: JSON.stringify({}),
            }).catch(() => undefined);
          }
          setCalibrated(true);
          setCalibrating(false);
          setTelemetry((t) => ({ ...t, gazeStatus: "Calibrated (5-pt / 4s)", headPoseStatus: "Aligned" }));
        }
      } finally {
        window.clearInterval(progressTimer);
        setCalibrationSampling(false);
        setCalibrationProgress(0);
        setCalibrationRemainingSec(0);
      }
    },
    [calibrationIndex, calibrationSampling],
  );

  const cancelCalibration = useCallback(() => {
    setCalibrating(false);
  }, []);

  const stop = useCallback(async () => {
    if (frameTimerRef.current) {
      window.clearInterval(frameTimerRef.current);
      frameTimerRef.current = null;
    }
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (hiddenVideoRef.current) {
      hiddenVideoRef.current.pause();
      hiddenVideoRef.current.srcObject = null;
      hiddenVideoRef.current.remove();
      hiddenVideoRef.current = null;
    }
    const id = sessionIdRef.current;
    if (id && !id.startsWith("local-")) {
      await fetch(`/api/proctor-lab/sessions/${id}/stop`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({}),
      }).catch(() => undefined);
    }
    setTelemetry((t) => ({ ...t, active: false }));
  }, []);

  const start = useCallback(
    async (stream: MediaStream | null) => {
      if (!stream) return;
      if (!streamFrames) {
        // Browser-only monitoring: no server session, frames or polling during the exam.
        setTelemetry((t) => ({ ...t, online: true, active: true, lastError: null }));
        return;
      }
      const id = await ensureSession();
      if (!id) return;

      await fetch(`/api/proctor-lab/sessions/${id}/start`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({}),
      }).catch(() => undefined);

      if (!hiddenVideoRef.current) {
        const v = document.createElement("video");
        v.muted = true;
        v.playsInline = true;
        v.srcObject = stream;
        await v.play().catch(() => undefined);
        hiddenVideoRef.current = v;
      }

      setTelemetry((t) => ({ ...t, online: true, active: true, lastError: null }));

      if (frameTimerRef.current) window.clearInterval(frameTimerRef.current);
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);

      let inFlight = false;
      frameTimerRef.current = window.setInterval(async () => {
        if (inFlight || !sessionIdRef.current) return;
        inFlight = true;
        try {
          const blob = await captureJpegFromStream(stream, hiddenVideoRef);
          if (blob) {
            await fetch(`/api/proctor-lab/sessions/${sessionIdRef.current}/frame`, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "image/jpeg", "x-verity-csrf": "1" },
              body: blob,
            });
          }
        } catch {
          // ignore transient frame errors
        } finally {
          inFlight = false;
        }
      }, 650);

      pollTimerRef.current = window.setInterval(async () => {
        if (!sessionIdRef.current) return;
        try {
          const res = await fetch(`/api/proctor-lab/sessions/${sessionIdRef.current}/candidate-events`, {
            credentials: "include",
          });
          if (!res.ok) return;
          const data = await res.json();
          const events: LabIncident[] = Array.isArray(data?.events) ? data.events : [];
          const aiStatus = data?.aiStatus;

          let phoneDetected = false;
          let bodyOut = false;
          let gazeAway = false;

          for (const ev of events) {
            const evId = String(ev.id || `${ev.type}-${ev.at || ev.timestamp || ""}`);
            const evType = String(ev.type || "").toUpperCase();
            if (evType.includes("PHONE") || evType.includes("OBJECT")) phoneDetected = true;
            if (evType.includes("BODY")) bodyOut = true;
            if (evType.includes("GAZE")) gazeAway = true;

            if (!seenIncidentIds.current.has(evId)) {
              seenIncidentIds.current.add(evId);
              const evState = String(
                ev.metadata?.state ?? (ev as any).detail?.state ?? "",
              ).toUpperCase();
              const isResolvedEvent = evState === "RESOLVED";
              const isNonViolationInfo =
                !evType ||
                isResolvedEvent ||
                evType === "BODY_POSITION_VIOLATION" ||
                evType.startsWith("SESSION_") ||
                evType.startsWith("CALIBRATION_") ||
                evType.startsWith("BASELINE_") ||
                evType === "CANDIDATE_JOINED" ||
                evType === "EXAMINER_JOINED" ||
                evType === "HEARTBEAT" ||
                evType === "FRAME_PROCESSED";
              const isRound2AllowedViolation =
                evType.includes("PERSON") ||
                evType.includes("MULTI") ||
                evType.includes("SECONDARY") ||
                evType.includes("OBJECT") ||
                evType.includes("PHONE") ||
                evType.includes("DEVICE") ||
                evType.includes("FACE_ABSENCE") ||
                evType.includes("IDENTITY") ||
                evType.includes("BODY") ||
                evType.includes("GAZE") ||
                evType.includes("HEAD");
              const shouldForward =
                !isNonViolationInfo &&
                (roundLabel !== "Round 2 (Coding)" || isRound2AllowedViolation);
              if (shouldForward) {
                const detailMsg =
                  typeof ev.metadata?.message === "string"
                    ? ev.metadata.message
                    : typeof (ev as any).detail?.message === "string"
                      ? (ev as any).detail.message
                      : undefined;
                const detailSeverity =
                  ev.severity || (typeof (ev as any).detail?.severity === "string" ? (ev as any).detail.severity : undefined);
                onViolationRef.current?.(
                  evType.toLowerCase(),
                  ev.description || detailMsg || `Vision AI Alert: ${evType.replaceAll("_", " ")}`,
                  mapSeverity(detailSeverity),
                  "VISION_AI",
                );
              }
            }
          }

          const resolvedFaceCount =
            typeof aiStatus?.faceCount === "number"
              ? aiStatus.faceCount
              : typeof aiStatus?.lastFaceCount === "number"
                ? aiStatus.lastFaceCount
                : undefined;

          setTelemetry((t) => ({
            ...t,
            online: true,
            active: aiStatus?.aiProctoringActive ?? true,
            provider: aiStatus?.executionProvider || aiStatus?.provider || t.provider,
            fps: aiStatus?.fps ?? t.fps,
            faceCount: resolvedFaceCount !== undefined ? resolvedFaceCount : t.faceCount,
            identityVerified:
              aiStatus?.identityStatus === "IDENTITY_VERIFIED"
                ? true
                : aiStatus?.identityStatus === "POSSIBLE_MISMATCH"
                  ? false
                  : t.identityVerified,
            gazeStatus: gazeAway
              ? "Looking Away"
              : aiStatus?.gaze?.direction
                ? String(aiStatus.gaze.direction)
                : calibrated
                  ? "Focused (Calibrated)"
                  : "Tracking",
            headPoseStatus: aiStatus?.headPose?.status ? String(aiStatus.headPose.status) : "Monitored",
            bodyFramingOk:
              aiStatus?.bodyVisibility?.meetsMinHeightThreshold !== undefined
                ? Boolean(aiStatus.bodyVisibility.meetsMinHeightThreshold)
                : bodyOut
                  ? false
                  : t.bodyFramingOk ?? true,
            phoneDetected,
          }));
        } catch {
          // ignore polling glitch
        }
      }, 1500);
    },
    [calibrated, ensureSession, streamFrames],
  );

  useEffect(() => () => {
    if (manageStopOnUnmount) {
      void stop();
    }
  }, [manageStopOnUnmount, stop]);

  return {
    sessionId,
    baselineOk,
    baselineLoading,
    baselineError,
    calibrated,
    calibrating,
    calibrationTarget: CALIBRATION_TARGETS[calibrationIndex] || "CENTER",
    calibrationStep: calibrationIndex + 1,
    calibrationTotal: CALIBRATION_TARGETS.length,
    calibrationError,
    calibrationSampling,
    calibrationProgress,
    calibrationRemainingSec,
    telemetry,
    captureBaseline,
    startCalibration,
    submitCalibrationDot,
    cancelCalibration,
    start,
    stop,
  };
}
