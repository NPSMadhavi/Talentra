import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Shield } from "@/components/ui/icons";
import type { CalibrationTarget, LabAiTelemetry } from "@/hooks/useProctoringLab";

const CALIBRATION_PATH: Array<{ key: CalibrationTarget; x: number; y: number }> = [
  { key: "CENTER", x: 50, y: 50 },
  { key: "TOP", x: 10, y: 14 },
  { key: "RIGHT", x: 90, y: 14 },
  { key: "BOTTOM", x: 90, y: 82 },
  { key: "LEFT", x: 10, y: 82 },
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
      className="fixed inset-0 z-[9999] h-screen w-screen bg-[#091210] text-white select-none overflow-hidden"
      style={{
        backgroundImage:
          "linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)",
        backgroundSize: "48px 48px",
      }}
    >
      {/* Top Pill */}
      <div className="absolute top-5 left-1/2 z-20 -translate-x-1/2 flex items-center gap-3 rounded-full border border-white/15 bg-[#101c19]/95 px-4 py-1.5 shadow-2xl">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Look check
        </span>
        <div className="flex items-center gap-1">
          {Array.from({ length: total }).map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx + 1 < step
                  ? "w-3 bg-emerald-400"
                  : idx + 1 === step && started
                  ? "w-3 bg-white"
                  : "w-1.5 bg-white/25"
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer pl-1"
        >
          Cancel
        </button>
      </div>

      {!started ? (
        <div className="relative h-full w-full flex items-center justify-center p-4">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
            <rect
              x="10"
              y="14"
              width="80"
              height="68"
              fill="none"
              stroke="rgba(52, 211, 153, 0.14)"
              strokeWidth="0.15"
              strokeDasharray="0.8 0.8"
            />
            <line
              x1="50"
              y1="50"
              x2="7"
              y2="8"
              stroke="rgba(52, 211, 153, 0.18)"
              strokeWidth="0.15"
              strokeDasharray="0.8 0.8"
            />
          </svg>
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-white/10 bg-[#121e1b] p-6 text-center shadow-2xl space-y-5">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              👁
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-white">Follow the dot</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Keep your head still and move only your eyes. When the ring fills, click the dot.
              </p>
            </div>

            {/* 5-point path diagram */}
            <div className="relative h-28 rounded-xl border border-white/10 bg-[#0b1412] p-3">
              <svg viewBox="0 0 200 90" className="w-full h-full">
                <polyline
                  points="100,45 20,15 180,15 180,75 20,75"
                  fill="none"
                  stroke="rgba(52, 211, 153, 0.35)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                {[
                  { x: 100, y: 45, n: 1 },
                  { x: 20, y: 15, n: 2 },
                  { x: 180, y: 15, n: 3 },
                  { x: 180, y: 75, n: 4 },
                  { x: 20, y: 75, n: 5 },
                ].map((pt) => (
                  <g key={pt.n}>
                    <circle cx={pt.x} cy={pt.y} r="7" fill="#34d399" />
                    <text
                      x={pt.x}
                      y={pt.y + 3}
                      textAnchor="middle"
                      fontSize="8"
                      fontWeight="bold"
                      fill="#06281e"
                    >
                      {pt.n}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] text-slate-400">⏱ About 15 seconds</div>
              <button
                type="button"
                onClick={enterFullscreen}
                className="w-full rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold py-2.5 text-sm transition-colors cursor-pointer"
              >
                Begin
              </button>
              <div className="text-[11px] text-slate-500">or press Space</div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {error && (
            <div className="absolute top-16 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-rose-500/40 bg-rose-950/90 px-4 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Path lines connecting calibration dots */}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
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
                    stroke={isCompletedSegment ? "rgba(52, 211, 153, 0.78)" : "rgba(52, 211, 153, 0.2)"}
                    strokeWidth={isCompletedSegment ? "0.2" : "0.14"}
                    strokeDasharray={isCompletedSegment ? undefined : "0.6 0.6"}
                    strokeLinecap="round"
                  />
                  {isActiveTransition && travelerX !== null && travelerY !== null && (
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={travelerX}
                      y2={travelerY}
                      stroke="rgba(52, 211, 153, 0.9)"
                      strokeWidth="0.24"
                      strokeLinecap="round"
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Smoothly gliding orb along the path until it touches the next dot */}
          {isTraveling && travelerX !== null && travelerY !== null && (
            <span
              style={{ left: `${travelerX}%`, top: `${travelerY}%` }}
              className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-400/25 ring-2 ring-emerald-400/70 shadow-[0_0_20px_rgba(52,211,153,0.75)]"
            >
              <span className="h-3 w-3 rounded-full bg-emerald-300" />
            </span>
          )}

          {/* Completed, Active, and Upcoming Dots */}
          {CALIBRATION_PATH.map((pt, idx) => {
            if (idx < activeIdx) {
              return (
                <span
                  key={pt.key}
                  style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-[10px] font-bold text-slate-950 shadow transition-transform duration-300"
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
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-full border border-white/30 bg-transparent"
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
                  className={`relative flex h-12 w-12 items-center justify-center rounded-full border-2 border-emerald-400 transition-transform ${
                    sampling ? "bg-emerald-500/30 scale-110 animate-pulse" : "bg-emerald-500/15 group-hover:scale-110"
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full bg-emerald-400" />
                </span>
                <span className="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 rounded-full bg-[#1b332c] border border-emerald-500/40 px-3 py-0.5 text-[11px] font-semibold text-emerald-200 shadow whitespace-nowrap">
                  {isTraveling ? "Follow..." : sampling ? `Keep looking... ${remainingSec}s` : "Click"}
                </span>
              </button>
            );
          })}

          {/* Bottom-center Live Camera Preview */}
          <div className="absolute bottom-5 left-1/2 z-20 -translate-x-1/2 flex flex-col items-center gap-1.5">
            <div className="overflow-hidden rounded-xl border border-white/20 bg-black shadow-2xl w-36 aspect-video relative">
              <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover scale-x-[-1]" />
              <span className="absolute top-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-rose-400">
                ● Live
              </span>
            </div>
            <span className="text-[11px] text-slate-400">Keep your face in view</span>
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
