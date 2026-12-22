import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Shield } from "@/components/ui/icons";
import type { CalibrationTarget, LabAiTelemetry } from "@/hooks/useProctoringLab";

const CALIBRATION_PATH: Array<{ key: CalibrationTarget; x: number; y: number }> = [
  { key: "CENTER", x: 50, y: 50 },
  { key: "TOP", x: 50, y: 4 },
  { key: "RIGHT", x: 96, y: 50 },
  { key: "BOTTOM", x: 50, y: 96 },
  { key: "LEFT", x: 4, y: 50 },
];

export function GazeCalibrationModal({
  open,
  stream,
  target,
  step,
  total,
  error,
  sampling = false,
  progress = 0,
  remainingSec = 0,
  onCaptureDot,
  onCancel,
}: {
  open: boolean;
  stream: MediaStream | null;
  target: CalibrationTarget;
  step: number;
  total: number;
  error: string | null;
  sampling?: boolean;
  progress?: number;
  remainingSec?: number;
  onCaptureDot: () => void;
  onCancel: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const activeIdx = Math.max(0, CALIBRATION_PATH.findIndex((p) => p.key === target));
  const prevIdxRef = useRef(activeIdx);
  const [travelProgress, setTravelProgress] = useState(1);

  useEffect(() => {
    if (!open) {
      setStarted(false);
      prevIdxRef.current = 0;
      setTravelProgress(1);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !started) return;
    if (activeIdx > prevIdxRef.current) {
      let rafId = 0;
      const startTime = performance.now();
      const durationMs = 1100;
      setTravelProgress(0);

      const stepFrame = (now: number) => {
        const raw = Math.min(1, (now - startTime) / durationMs);
        const eased = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
        setTravelProgress(eased);
        if (raw < 1) {
          rafId = requestAnimationFrame(stepFrame);
        } else {
          prevIdxRef.current = activeIdx;
        }
      };
      rafId = requestAnimationFrame(stepFrame);
      return () => cancelAnimationFrame(rafId);
    }
    prevIdxRef.current = activeIdx;
    setTravelProgress(1);
  }, [activeIdx, open, started]);

  useEffect(() => {
    if (open && started && videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [open, started, stream]);

  const enterFullscreen = () => {
    setStarted(true);
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  useEffect(() => {
    if (!open || started) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        enterFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, started]);

  if (!open) return null;

  const isTraveling = travelProgress < 1 && activeIdx > 0;
  const travelFrom = isTraveling ? CALIBRATION_PATH[activeIdx - 1]! : null;
  const travelTo = isTraveling ? CALIBRATION_PATH[activeIdx]! : null;
  const travelerX = travelFrom && travelTo ? travelFrom.x + (travelTo.x - travelFrom.x) * travelProgress : null;
  const travelerY = travelFrom && travelTo ? travelFrom.y + (travelTo.y - travelFrom.y) * travelProgress : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] h-screen w-screen text-[#1d2a4a] select-none overflow-hidden"
      style={{
        background: "radial-gradient(circle at 50% 50%, #ffffff, #eaf4f9)",
        backgroundImage:
          "linear-gradient(#e3e8ef 1px, transparent 1px), linear-gradient(90deg, #e3e8ef 1px, transparent 1px), radial-gradient(circle at 50% 50%, #ffffff, #eaf4f9)",
        backgroundSize: "48px 48px, 48px 48px, 100% 100%",
      }}
    >
      {/* Top Pill (v19 .lcbar) — sits below the top dot and its label so it never covers them */}
      <div className={`absolute ${started ? "top-[112px]" : "top-4"} left-1/2 z-20 -translate-x-1/2 flex items-center gap-3.5 rounded-full border border-[#e3e8ef] bg-white pl-4 pr-1.5 py-1.5 shadow-[0_6px_20px_rgba(15,27,61,0.08)] whitespace-nowrap`}>
        <b className="text-[14px] font-bold text-[#0f1b3d]">Look check</b>
        <div className="flex items-center gap-1.5">
          {Array.from({ length: total }).map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 w-[22px] rounded transition-all ${
                idx + 1 < step
                  ? "bg-[#0f7a55]"
                  : idx + 1 === step && started
                  ? "bg-[#1a77a7]"
                  : "bg-[#d3dae5]"
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full bg-[#f5f7f9] px-3.5 py-1.5 text-[13px] font-semibold text-[#0f1b3d] hover:bg-[#e3e8ef] cursor-pointer"
        >
          Cancel
        </button>
      </div>

      {!started ? (
        <div className="relative h-full w-full flex items-center justify-center p-4">
          <div className="relative z-10 w-full max-w-sm rounded-[22px] border border-[#e3e8ef] bg-white p-6 text-center shadow-[0_24px_60px_rgba(15,27,61,0.1)] space-y-5">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf4f9] border border-[#d3e8f2] text-[#1a77a7] text-lg">
              👁
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-lg font-bold text-[#0f1b3d]">Follow the dot</h3>
              <p className="text-[13.5px] text-[#5d6985] leading-relaxed">
                Keep your head still and move only your eyes. Look at each dot, then click it.
              </p>
            </div>

            {/* 5-point path diagram */}
            <div className="relative h-28 rounded-xl border border-[#e3e8ef] bg-[#f5f7f9] p-3">
              <svg viewBox="0 0 200 90" className="w-full h-full">
                <polyline
                  points="100,45 20,15 180,15 180,75 20,75"
                  fill="none"
                  stroke="#8b95ad"
                  strokeWidth="1.8"
                  strokeDasharray="5 5"
                />
                {[
                  { x: 100, y: 45, n: 1 },
                  { x: 20, y: 15, n: 2 },
                  { x: 180, y: 15, n: 3 },
                  { x: 180, y: 75, n: 4 },
                  { x: 20, y: 75, n: 5 },
                ].map((pt) => (
                  <g key={pt.n}>
                    <circle cx={pt.x} cy={pt.y} r="8" fill="#1a77a7" />
                    <text
                      x={pt.x}
                      y={pt.y + 3}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="bold"
                      fill="#ffffff"
                    >
                      {pt.n}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] text-[#5d6985]">About 15 seconds</div>
              <button
                type="button"
                onClick={enterFullscreen}
                className="w-full rounded-full bg-gradient-to-r from-[#1a77a7] to-[#146592] hover:opacity-95 text-white font-semibold py-2.5 text-sm shadow-[0_6px_16px_rgba(26,119,167,0.28)] transition-opacity cursor-pointer"
              >
                Begin look check
              </button>
              <div className="text-[11.5px] text-[#8b95ad]">or press Space</div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {error && (
            <div className="absolute top-[164px] left-1/2 z-20 -translate-x-1/2 rounded-xl border border-[#c2362f] bg-[#fdeeed] px-4 py-2 text-xs font-medium text-[#0f1b3d]">
              {error}
            </div>
          )}

          {/* Path lines connecting calibration dots */}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
            <path d="M50 4 L96 50 L50 96 L4 50 Z" fill="none" stroke="#d3dae5" strokeWidth="0.25" strokeDasharray="1 1.4" />
            {CALIBRATION_PATH.slice(0, -1).map((from, idx) => {
              const to = CALIBRATION_PATH[idx + 1]!;
              const isCompletedSegment = idx < activeIdx - 1 || (idx === activeIdx - 1 && !isTraveling);
              const isActiveTransition = idx === activeIdx - 1 && isTraveling;
              return (
                <g key={`${from.key}-${to.key}`}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={isCompletedSegment ? "#1b9ab8" : "transparent"}
                    strokeWidth="0.4"
                    strokeLinecap="round"
                  />
                  {isActiveTransition && travelerX !== null && travelerY !== null && (
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={travelerX}
                      y2={travelerY}
                      stroke="#1b9ab8"
                      strokeWidth="0.4"
                      strokeLinecap="round"
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Smoothly gliding orb along the path */}
          {isTraveling && travelerX !== null && travelerY !== null && (
            <span
              style={{ left: `${travelerX}%`, top: `${travelerY}%` }}
              className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-[#1b9ab8]/20 ring-2 ring-[#1b9ab8] shadow-[0_0_20px_rgba(27,154,184,0.45)]"
            >
              <span className="h-3 w-3 rounded-full bg-[#1a77a7]" />
            </span>
          )}

          {/* Completed, Active, and Upcoming Dots */}
          {CALIBRATION_PATH.map((pt, idx) => {
            if (idx < activeIdx) {
              return (
                <span
                  key={pt.key}
                  style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-[#1b9ab8] text-[13px] font-bold text-white shadow"
                >
                  ✓
                </span>
              );
            }
            if (idx > activeIdx) {
              return (
                <span
                  key={pt.key}
                  style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full border-2 border-[#d3dae5] bg-white"
                />
              );
            }
            return (
              <button
                key={pt.key}
                type="button"
                disabled={sampling || isTraveling}
                onClick={onCaptureDot}
                style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 group flex items-center justify-center focus:outline-none disabled:cursor-wait transition-all duration-300 ${
                  isTraveling ? "opacity-45 scale-75" : "opacity-100 scale-100"
                }`}
              >
                <span
                  className={`relative flex h-14 w-14 items-center justify-center rounded-full border-4 transition-transform ${
                    sampling
                      ? "border-[#1a77a7] bg-[#eaf4f9] scale-110 animate-pulse"
                      : "border-[#d3e8f2] bg-[#eaf4f9] group-hover:scale-110"
                  }`}
                >
                  <span className="h-5 w-5 rounded-full bg-[#1a77a7] shadow-[0_0_0_7px_rgba(27,154,184,0.18)]" />
                </span>
                <span className={`absolute ${pt.key === "BOTTOM" ? "bottom-full mb-2" : "top-full mt-2"} left-1/2 -translate-x-1/2 rounded-full border border-[#d3e8f2] bg-white px-3 py-0.5 text-[12.5px] font-semibold text-[#146592] shadow-xs whitespace-nowrap`}>
                  {isTraveling ? "Follow the dot" : sampling ? `Keep looking… ${remainingSec}s` : "Click"}
                </span>
              </button>
            );
          })}

          {/* Live camera preview + hint, lifted above the bottom dot so the dot stays fully visible */}
          <div className="absolute bottom-[132px] left-1/2 z-20 -translate-x-1/2 flex flex-col items-center gap-2">
            <div className="overflow-hidden rounded-[10px] border-2 border-white bg-[#0f1b3d] shadow-[0_6px_18px_rgba(15,27,61,0.2)] w-[132px] aspect-[4/3] relative">
              <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover scale-x-[-1]" />
              <span className="absolute left-1.5 top-1.5 rounded-full bg-[#0f1b3d]/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                Live
              </span>
            </div>
            <p className="rounded-full bg-white/90 px-3 py-1 text-center text-[13px] text-[#5d6985] whitespace-nowrap">
              Keep your head still. Click each dot when ready.
            </p>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}

export function ProctoringLabStatusCard({
  telemetry,
  calibrated,
  baselineOk,
  onStartCalibration,
  compact = false,
}: {
  telemetry: LabAiTelemetry;
  calibrated: boolean;
  baselineOk: boolean;
  onStartCalibration?: () => void;
  compact?: boolean;
}) {
  return (
    <div className="rounded-xl border border-line bg-white p-3 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-ink">
          <Shield size={14} className="text-brand" />
          <span>Proctoring-Lab Vision AI</span>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
            telemetry.active
              ? "bg-emerald-100 text-emerald-800"
              : telemetry.online
                ? "bg-blue-100 text-blue-800"
                : "bg-slate-100 text-slate-600"
          }`}
        >
          {telemetry.active ? "ONNX ACTIVE" : telemetry.online ? "READY" : "STANDBY"}
        </span>
      </div>

      {!compact && (
        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          <div className="rounded-lg bg-canvas px-2 py-1">
            <span className="text-ink-muted block">Identity</span>
            <strong className="text-ink">{baselineOk ? "Verified" : "Pending"}</strong>
          </div>
          <div className="rounded-lg bg-canvas px-2 py-1">
            <span className="text-ink-muted block">Eye Gaze</span>
            <strong className="text-ink">{calibrated ? telemetry.gazeStatus : "Uncalibrated"}</strong>
          </div>
          <div className="rounded-lg bg-canvas px-2 py-1">
            <span className="text-ink-muted block">Body Framing</span>
            <strong className={telemetry.bodyFramingOk === false ? "text-rose-600" : "text-ink"}>
              {telemetry.bodyFramingOk === false ? "Adjust (<25%)" : "OK (25%+)"}
            </strong>
          </div>
          <div className="rounded-lg bg-canvas px-2 py-1">
            <span className="text-ink-muted block">Phone / Objects</span>
            <strong className={telemetry.phoneDetected ? "text-rose-600" : "text-emerald-700"}>
              {telemetry.phoneDetected ? "Detected!" : "Clear"}
            </strong>
          </div>
        </div>
      )}

      {telemetry.lastError && <p className="text-[10px] text-amber-700">{telemetry.lastError}</p>}

      {onStartCalibration && !calibrated && (
        <Button type="button" size="sm" variant="primary" onClick={onStartCalibration} className="w-full text-[11px]">
          Run Full-Screen Eye Gaze Calibration
        </Button>
      )}
    </div>
  );
}
