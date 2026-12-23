import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

const STAGE_W = 900;
const STAGE_H = 420;
const FLOOR_Y = 350;

const HOME_X = 290;
const HOME_Y = 232;
const BALL_R = 40;
const MAX_PULL = 135;
const LAUNCH_SCALE = 0.21;
const GRAVITY = 0.52;

const RIM_LEFT_X = 626;
const RIM_RIGHT_X = 738;
const RIM_Y = 196;
const RIM_R = 5;
const BOARD_X = 744;
const BOARD_TOP = 112;
const BOARD_BOTTOM = 216;

type Phase = "idle" | "dragging" | "flying";

interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
}

export function NotFoundPage() {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const phaseRef = useRef<Phase>("idle");
  const scoredThisShotRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);

  const ballRef = useRef<BallState>({
    x: HOME_X,
    y: HOME_Y,
    vx: 0,
    vy: 0,
    rot: 0,
    vrot: 0,
  });

  const [ball, setBall] = useState<BallState>(ballRef.current);
  const [phase, setPhase] = useState<Phase>("idle");
  const [score, setScore] = useState(0);
  const [scorePop, setScorePop] = useState(false);
  const [swish, setSwish] = useState(false);

  const level = Math.floor(score / 3) + 1;

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const resetBallToHome = useCallback(() => {
    stopLoop();
    phaseRef.current = "idle";
    setPhase("idle");
    scoredThisShotRef.current = false;
    const next: BallState = { x: HOME_X, y: HOME_Y, vx: 0, vy: 0, rot: 0, vrot: 0 };
    ballRef.current = next;
    setBall(next);
  }, [stopLoop]);

  const handleResetGame = useCallback(() => {
    setScore(0);
    setSwish(false);
    resetBallToHome();
  }, [resetBallToHome]);

  useEffect(() => () => stopLoop(), [stopLoop]);

  const toSvgPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: HOME_X, y: HOME_Y };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * STAGE_W,
      y: ((clientY - rect.top) / rect.height) * STAGE_H,
    };
  };

  const collideCircle = (b: BallState, cx: number, cy: number, cr: number, restitution = 0.72) => {
    const dx = b.x - cx;
    const dy = b.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = BALL_R + cr;
    if (dist < minDist && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      b.x = cx + nx * minDist;
      b.y = cy + ny * minDist;
      const dot = b.vx * nx + b.vy * ny;
      if (dot < 0) {
        b.vx -= (1 + restitution) * dot * nx;
        b.vy -= (1 + restitution) * dot * ny;
        b.vrot = b.vx * 0.6;
      }
    }
  };

  const stepPhysics = useCallback(() => {
    const b = { ...ballRef.current };
    const prevY = b.y;

    b.vy += GRAVITY;
    b.x += b.vx;
    b.y += b.vy;
    b.rot += b.vrot;

    // Backboard collision
    if (
      b.x + BALL_R > BOARD_X &&
      b.x - BALL_R < BOARD_X + 10 &&
      b.y + BALL_R > BOARD_TOP &&
      b.y - BALL_R < BOARD_BOTTOM
    ) {
      if (b.vx > 0) {
        b.x = BOARD_X - BALL_R;
        b.vx = -b.vx * 0.72;
        b.vrot = -b.vy * 0.4;
      }
    }

    // Rim edges collision
    collideCircle(b, RIM_LEFT_X, RIM_Y, RIM_R);
    collideCircle(b, RIM_RIGHT_X, RIM_Y, RIM_R);

    // Score detection: passing downward through rim opening
    if (
      !scoredThisShotRef.current &&
      prevY <= RIM_Y &&
      b.y > RIM_Y &&
      b.vy > 0 &&
      b.x > RIM_LEFT_X + 8 &&
      b.x < RIM_RIGHT_X - 8
    ) {
      scoredThisShotRef.current = true;
      setScore((s) => s + 1);
      setScorePop(true);
      setSwish(true);
      window.setTimeout(() => setScorePop(false), 320);
      window.setTimeout(() => setSwish(false), 550);
    }

    // Floor collision
    if (b.y + BALL_R >= FLOOR_Y) {
      b.y = FLOOR_Y - BALL_R;
      if (Math.abs(b.vy) > 1.8) {
        b.vy = -b.vy * 0.62;
        b.vx *= 0.88;
        b.vrot = b.vx * 1.1;
      } else {
        b.vy = 0;
        b.vx *= 0.92;
        b.vrot = b.vx * 1.1;
      }
    }

    ballRef.current = b;
    setBall(b);

    const offScreen = b.x < -BALL_R * 2 || b.x > STAGE_W + BALL_R * 2;
    const settled =
      b.y + BALL_R >= FLOOR_Y - 0.5 && Math.abs(b.vx) < 0.25 && Math.abs(b.vy) < 0.25;

    if (offScreen) {
      resetBallToHome();
      return;
    }

    if (settled) {
      if (settleTimerRef.current === null) {
        settleTimerRef.current = window.setTimeout(() => {
          resetBallToHome();
        }, 650);
      }
    }

    rafRef.current = requestAnimationFrame(stepPhysics);
  }, [resetBallToHome]);

  const onPointerDown = (e: React.PointerEvent<SVGGElement>) => {
    if (phaseRef.current === "flying") return;
    e.preventDefault();
    (e.currentTarget as SVGGElement).setPointerCapture(e.pointerId);
    stopLoop();
    phaseRef.current = "dragging";
    setPhase("dragging");
  };

  const onPointerMove = (e: React.PointerEvent<SVGGElement>) => {
    if (phaseRef.current !== "dragging") return;
    const pt = toSvgPoint(e.clientX, e.clientY);
    let dx = pt.x - HOME_X;
    let dy = pt.y - HOME_Y;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_PULL) {
      dx = (dx / dist) * MAX_PULL;
      dy = (dy / dist) * MAX_PULL;
    }
    const next: BallState = {
      x: HOME_X + dx,
      y: HOME_Y + dy,
      vx: 0,
      vy: 0,
      rot: dx * 0.4,
      vrot: 0,
    };
    ballRef.current = next;
    setBall(next);
  };

  const onPointerUp = (e: React.PointerEvent<SVGGElement>) => {
    if (phaseRef.current !== "dragging") return;
    try {
      (e.currentTarget as SVGGElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore if not captured
    }

    const dx = HOME_X - ballRef.current.x;
    const dy = HOME_Y - ballRef.current.y;
    const pullDist = Math.hypot(dx, dy);

    if (pullDist < 10) {
      resetBallToHome();
      return;
    }

    scoredThisShotRef.current = false;
    phaseRef.current = "flying";
    setPhase("flying");

    ballRef.current = {
      ...ballRef.current,
      vx: dx * LAUNCH_SCALE,
      vy: dy * LAUNCH_SCALE,
      vrot: dx * 0.12,
    };
    rafRef.current = requestAnimationFrame(stepPhysics);
  };

  // Trajectory preview dots while dragging
  const previewDots: Array<{ x: number; y: number; r: number; opacity: number }> = [];
  if (phase === "dragging") {
    const dx = HOME_X - ball.x;
    const dy = HOME_Y - ball.y;
    if (Math.hypot(dx, dy) >= 10) {
      const vx = dx * LAUNCH_SCALE;
      const vy = dy * LAUNCH_SCALE;
      for (let i = 1; i <= 10; i++) {
        const t = i * 3.2;
        const px = ball.x + vx * t;
        const py = ball.y + vy * t + 0.5 * GRAVITY * t * t;
        if (py > FLOOR_Y) break;
        previewDots.push({
          x: px,
          y: py,
          r: Math.max(2.2, 4.5 - i * 0.22),
          opacity: Math.max(0.15, 0.75 - i * 0.06),
        });
      }
    }
  }

  return (
    <div
      className="relative isolate flex min-h-screen flex-col justify-between bg-white px-5 py-7 text-[#0C1B46] sm:px-10 sm:py-10"
      style={{
        fontFamily: "'Outfit', 'Segoe UI', system-ui, sans-serif",
        background:
          "radial-gradient(70% 55% at 50% 0, rgba(92, 200, 236, 0.12), transparent 70%), #ffffff",
      }}
    >
      {/* Top Header + Score HUD */}
      <header className="relative mx-auto flex w-full max-w-[1040px] items-start justify-center gap-4">
        <div className="pt-6 text-center sm:pt-10">
          <h1
            className="text-[36px] font-bold uppercase tracking-[-0.01em] text-[#0C1B46] sm:text-[52px]"
            style={{ fontFamily: "'Outfit', 'Segoe UI', system-ui, sans-serif" }}
          >
            PAGE NOT FOUND.
          </h1>
          <p className="mt-1 text-[17px] text-[#566078] sm:text-[20px]">
            This page is out of bounds. Shoot a few hoops instead.
          </p>
        </div>

      </header>

      {/* Center Play Area */}
      <main className="mx-auto my-auto flex w-full max-w-[1040px] flex-col items-center justify-center py-4">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
          className="w-full max-w-[920px] select-none overflow-visible"
          role="img"
          aria-label="404 interactive basketball game"
        >
          <defs>
            <radialGradient id="ballGrad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="55%" stopColor="#008EC4" />
              <stop offset="100%" stopColor="#0A6FB0" />
            </radialGradient>
          </defs>

          {/* 404 Typography */}
          <text
            x="175"
            y="282"
            textAnchor="middle"
            fill="#0C1B46"
            fontFamily="'Outfit', 'Segoe UI', system-ui, sans-serif"
            fontSize="168"
            fontWeight="700"
            letterSpacing="-4"
          >
            4
          </text>
          <text
            x="405"
            y="282"
            textAnchor="middle"
            fill="#0C1B46"
            fontFamily="'Outfit', 'Segoe UI', system-ui, sans-serif"
            fontSize="168"
            fontWeight="700"
            letterSpacing="-4"
          >
            4
          </text>

          {/* Dashed circular outline when ball is pulled/flying */}
          {phase !== "idle" && (
            <circle
              cx={HOME_X}
              cy={HOME_Y}
              r={BALL_R - 2}
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="2.5"
              strokeDasharray="6 6"
            />
          )}

          {/* Subtle instruction text */}
          <text
            x={HOME_X}
            y="314"
            textAnchor="middle"
            fill="#566078"
            fontSize="13.5"
            fontWeight="500"
            style={{
              opacity: phase === "idle" ? 1 : 0,
              transition: "opacity 0.25s ease",
            }}
          >
            Pull back &amp; release to shoot
          </text>

          {/* Trajectory preview dots */}
          {previewDots.map((dot, idx) => (
            <circle
              key={idx}
              cx={dot.x}
              cy={dot.y}
              r={dot.r}
              fill="#008EC4"
              opacity={dot.opacity}
            />
          ))}

          {/* Basketball Hoop Stand (Right Side) */}
          <g aria-hidden="true">
            {/* Floor stand base */}
            <rect x="734" y={FLOOR_Y - 8} width="54" height="8" rx="4" fill="#0C1B46" />
            {/* Vertical pole */}
            <rect x="756" y="156" width="8" height={FLOOR_Y - 160} rx="4" fill="#0C1B46" />
            {/* Support arm */}
            <rect x="744" y="156" width="16" height="6" rx="3" fill="#0C1B46" />
            {/* Backboard */}
            <rect x={BOARD_X} y={BOARD_TOP} width="8" height={BOARD_BOTTOM - BOARD_TOP} rx="4" fill="#0C1B46" />

            {/* Diamond mesh net */}
            <g
              stroke="#94A3B8"
              strokeWidth="1.6"
              fill="none"
              style={{
                transformOrigin: `${(RIM_LEFT_X + RIM_RIGHT_X) / 2}px ${RIM_Y}px`,
                transform: swish ? "skewX(-10deg) scaleY(1.08)" : "none",
                transition: "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <path d={`M ${RIM_LEFT_X + 6} ${RIM_Y + 2} L ${RIM_LEFT_X + 24} ${RIM_Y + 58}`} />
              <path d={`M ${RIM_RIGHT_X - 6} ${RIM_Y + 2} L ${RIM_RIGHT_X - 24} ${RIM_Y + 58}`} />
              <path d={`M ${RIM_LEFT_X + 6} ${RIM_Y + 2} L ${RIM_LEFT_X + 42} ${RIM_Y + 30} L ${RIM_LEFT_X + 24} ${RIM_Y + 58}`} />
              <path d={`M ${RIM_RIGHT_X - 6} ${RIM_Y + 2} L ${RIM_RIGHT_X - 42} ${RIM_Y + 30} L ${RIM_RIGHT_X - 24} ${RIM_Y + 58}`} />
              <path d={`M ${RIM_LEFT_X + 34} ${RIM_Y + 2} L ${RIM_RIGHT_X - 24} ${RIM_Y + 58}`} />
              <path d={`M ${RIM_RIGHT_X - 34} ${RIM_Y + 2} L ${RIM_LEFT_X + 24} ${RIM_Y + 58}`} />
            </g>

            {/* Horizontal rim */}
            <line
              x1={RIM_LEFT_X}
              y1={RIM_Y}
              x2={RIM_RIGHT_X}
              y2={RIM_Y}
              stroke="#008EC4"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </g>

          {/* Floor line */}
          <line
            x1="20"
            y1={FLOOR_Y}
            x2={STAGE_W - 20}
            y2={FLOOR_Y}
            stroke="#DDE6F0"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Interactive Basketball */}
          <g
            transform={`translate(${ball.x}, ${ball.y}) rotate(${ball.rot})`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{
              cursor: phase === "dragging" ? "grabbing" : phase === "idle" ? "grab" : "default",
              touchAction: "none",
            }}
          >
            <circle cx="0" cy="0" r={BALL_R} fill="url(#ballGrad)" stroke="#0C1B46" strokeWidth="2.5" />
            {/* Classic basketball seam lines */}
            <line x1={-BALL_R} y1="0" x2={BALL_R} y2="0" stroke="#0C1B46" strokeWidth="2" />
            <line x1="0" y1={-BALL_R} x2="0" y2={BALL_R} stroke="#0C1B46" strokeWidth="2" />
            <path
              d={`M ${-BALL_R * 0.65} ${-BALL_R * 0.74} Q ${-BALL_R * 0.15} 0 ${-BALL_R * 0.65} ${BALL_R * 0.74}`}
              fill="none"
              stroke="#0C1B46"
              strokeWidth="2"
            />
            <path
              d={`M ${BALL_R * 0.65} ${-BALL_R * 0.74} Q ${BALL_R * 0.15} 0 ${BALL_R * 0.65} ${BALL_R * 0.74}`}
              fill="none"
              stroke="#0C1B46"
              strokeWidth="2"
            />
          </g>
        </svg>
      </main>

      {/* Bottom Action Buttons */}
      <footer className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-center gap-4 pb-2">
        <Link
          to="/"
          className="inline-flex h-[48px] items-center justify-center rounded-full bg-[#008EC4] px-7 text-[15px] font-semibold text-white no-underline shadow-sm transition hover:bg-[#1474A8]"
        >
          Back to home
        </Link>

        <button
          type="button"
          onClick={handleResetGame}
          className="inline-flex h-[48px] items-center justify-center gap-2 rounded-full border border-[#D5DFEC] bg-white px-6 text-[15px] font-semibold text-[#0C1B46] transition hover:border-[#008EC4] hover:text-[#008EC4]"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
          Reset game
        </button>
      </footer>
    </div>
  );
}
