import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { InfiniteGridBackground } from "@/components/ui/infinite-grid-background";
import {
  ABOUT_SCREENING_PHOTO,
  HERO_DECK_PHOTOS,
  LANDING_AVATARS,
  LANDING_LOGO,
} from "./landingAssets";
import "./LandingPage.css";

const NAV_LINKS = [
  { to: "/", label: "Home" },
  { to: "/about", label: "About Us" },
  { to: "/features", label: "Features" },
  { to: "/how", label: "How it works" },
  { to: "/why", label: "Why Talentra AI" },
];

const HERO_PHOTO_ALTS = [
  "Hiring team meeting around a table",
  "Two colleagues reviewing candidates on a laptop",
  "Recruiter taking notes at his desk",
  "Two candidates in a panel interview",
  "Interviewer greeting a candidate with a handshake",
  "Offer agreed with a handshake",
  "Candidate smiling at her laptop",
];

const HERO_PHOTOS = HERO_DECK_PHOTOS.map((src, i) => ({
  src,
  alt: HERO_PHOTO_ALTS[i] || "Talentra AI recruitment",
}));

const AVATARS = LANDING_AVATARS;

const FEATURES = [
  {
    id: "jobs",
    title: "Job Management",
    body: "Create, publish, and manage job openings while keeping recruitment activities organized.",
  },
  {
    id: "candidates",
    title: "Candidate Management",
    body: "Manage candidate profiles, resumes, applications, and hiring progress from one centralized platform.",
  },
  {
    id: "screening",
    title: "AI-Powered Screening",
    body: "Simplify candidate screening and identify relevant talent through intelligent evaluation workflows.",
  },
  {
    id: "assessments",
    title: "Online Assessments",
    body: "Create and manage assessments to evaluate candidate skills, knowledge, and capabilities.",
    wide: true,
  },
  {
    id: "interviews",
    title: "Interview Management",
    body: "Schedule interviews, manage interview slots, and coordinate seamlessly with candidates and interviewers.",
  },
  {
    id: "onboarding",
    title: "Candidate Onboarding",
    body: "Simplify onboarding with structured workflows and an organized candidate experience.",
  },
  {
    id: "analytics",
    title: "Recruitment Analytics",
    body: "Track hiring activities, monitor recruitment progress, and gain meaningful insights.",
    wide: true,
  },
];

const JOURNEY_STEPS = [
  {
    n: "01",
    title: "Create an Account",
    body: "Get started with Talentra AI and access your personalized recruitment workspace.",
    icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M22 11h-6",
  },
  {
    n: "02",
    title: "Post & Discover Jobs",
    body: "Publish job opportunities and connect with candidates who match your requirements.",
    icon: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.35-4.35",
  },
  {
    n: "03",
    title: "Screen & Assess",
    body: "Evaluate candidate profiles, conduct screening tests, and assess relevant skills.",
    icon: "M5 3h14v18H5zM8 10l2 2 5-5M8 17h8",
  },
  {
    n: "04",
    title: "Interview & Evaluate",
    body: "Schedule interviews, coordinate interview slots, and manage candidate evaluations.",
    icon: "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4",
  },
  {
    n: "05",
    title: "Select & Onboard",
    body: "Identify the right candidates and streamline the onboarding process.",
    icon: "M5 21V4h13l-2.5 4.5L18 13H5",
  },
];

const WHY_CARDS = [
  {
    title: "Intelligent Recruitment",
    body: "Leverage AI-powered capabilities to support smarter hiring workflows.",
    icon: "M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2Z",
  },
  {
    title: "Centralized Management",
    body: "Manage recruitment activities from one unified platform.",
    icon: "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  },
  {
    title: "Seamless Experience",
    body: "Enjoy simple and intuitive workflows for recruiters and candidates.",
    icon: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM8 14s1.5 2 4 2 4-2 4-2M9 8.5v1.5M15 8.5v1.5",
  },
  {
    title: "Efficient Evaluation",
    body: "Streamline screening, assessments, and interview processes.",
    icon: "M13 2L3 14h9l-1 8 10-12h-9l1-8z",
  },
  {
    title: "Better Visibility",
    body: "Track candidate progress throughout the hiring journey.",
    icon: "M12 5c-7 0-10 7-10 7s3 7 10 7 10-7 10-7-3-7-10-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8z",
  },
  {
    title: "Simplified Onboarding",
    body: "Make the transition from selection to onboarding smoother.",
    icon: "M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09zM12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z",
  },
];

const FAQS = [
  {
    q: "What is Talentra AI?",
    a: "Talentra AI is an AI-powered recruitment platform designed to simplify hiring and candidate management.",
  },
  {
    q: "Who can use Talentra AI?",
    a: "The platform is designed for recruiters, hiring teams, and candidates.",
  },
  {
    q: "Can recruiters manage the entire hiring process?",
    a: "Yes. Recruiters can manage job postings, candidate applications, assessments, interviews, and onboarding through the platform.",
  },
  {
    q: "Can candidates track their applications?",
    a: "Candidates can access their application journey and stay informed about their recruitment progress.",
  },
  {
    q: "Does Talentra AI support online assessments?",
    a: "Yes. The platform provides assessment capabilities to evaluate candidates during the recruitment process.",
  },
];

const ROUTE_PATH =
  "M 40 0 C 40 230, 150 320, 360 430 C 540 520, 630 600, 670 730 C 695 820, 705 900, 710 1000";
const ROUTE_FRACTIONS = [0.07, 0.3, 0.52, 0.74, 0.93];

const delayStyle = (ms: number): CSSProperties => ({ ["--d" as string]: `${ms}ms` });
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smoothstep = (t: number) => t * t * (3 - 2 * t);

function SectionPill({ children, dark = false }: { children: string; dark?: boolean }) {
  return (
    <span
      className={`reveal inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium ${dark
          ? "border-white/15 bg-white/10 text-white/90"
          : "border-[#E3E7EF] bg-white text-[#334155]"
        }`}
    >
      <span className={`size-1.5 rounded-full ${dark ? "bg-[#7FC3E3]" : "bg-[#1477A8]"}`} />
      {children}
    </span>
  );
}

function BentoPreview({ id }: { id: string }) {
  if (id === "jobs") {
    return (
      <div className="relative h-full w-full">
        {["Customer Success Manager", "Product Designer", "Senior Data Engineer"].map((title, i) => (
          <div
            key={title}
            className="bento-stack absolute left-1/2 w-[80%] rounded-xl border border-[#E3E7EF] bg-white px-3.5 py-2.5 shadow-[0_10px_24px_-18px_rgba(11,18,51,0.5)]"
            style={{ top: `${18 + i * 22}%`, ["--i" as string]: i }}
          >
            <div className="flex items-center gap-2.5">
              <span className="grid size-7 place-items-center rounded-lg bg-[#EEF6FA] text-[#1477A8]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="7" width="18" height="13" rx="2" />
                  <path d="M9 7V4h6v3" />
                </svg>
              </span>
              <span className="min-w-0 flex-1 truncate text-left text-[12.5px] font-semibold text-[#0B1233]">
                {title}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${i === 2 ? "bg-[#DCFCE7] text-[#166534]" : "bg-[#F5F7FB] text-[#64748B]"
                  }`}
              >
                {i === 2 ? "Published" : "Draft"}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (id === "candidates") {
    return (
      <div className="relative grid h-full w-full place-items-center">
        <div className="bento-ring relative size-[170px]">
          {AVATARS.slice(0, 8).map((src, i) => {
            const angle = (i / 8) * Math.PI * 2;
            return (
              <img
                key={i}
                src={src}
                alt=""
                className="absolute size-9 rounded-xl object-cover shadow-[0_6px_14px_-6px_rgba(11,18,51,0.5)] ring-2 ring-white"
                style={{
                  left: `calc(50% + ${Math.cos(angle) * 72}px - 18px)`,
                  top: `calc(50% + ${Math.sin(angle) * 72}px - 18px)`,
                }}
              />
            );
          })}
        </div>
        <span className="absolute grid size-14 place-items-center rounded-full bg-[#0B1233] text-white shadow-lg">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        </span>
      </div>
    );
  }

  if (id === "screening") {
    return (
      <div className="relative grid h-full w-full place-items-center">
        <div className="absolute size-[180px] rounded-full border border-dashed border-[#1477A8]/25" />
        <div className="absolute size-[120px] rounded-full bg-[#EEF6FA]" />
        <div className="bento-toast relative flex items-center gap-3 rounded-2xl border border-[#E3E7EF] bg-white px-4 py-3 shadow-[0_18px_36px_-20px_rgba(11,18,51,0.5)]">
          <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-[#16A9CF] to-[#1477A8] text-white">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2Z" />
            </svg>
          </span>
          <span className="text-left leading-tight">
            <span className="block text-[13px] font-semibold text-[#0B1233]">Strong match · 92</span>
            <span className="block text-[11.5px] text-[#64748B]">6 skills matched JD</span>
          </span>
        </div>
      </div>
    );
  }

  if (id === "assessments") {
    return (
      <div className="flex h-full w-full items-end gap-4 px-2">
        <div className="flex-1 rounded-xl border border-[#E3E7EF] bg-white p-3.5">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="font-semibold text-[#0B1233]">Assessment scores</span>
            <span className="rounded-md bg-[#F5F7FB] px-2 py-0.5 text-[#64748B]">This month</span>
          </div>
          <div className="mt-3 flex h-[96px] items-end gap-2">
            {[52, 70, 46, 88, 64, 92, 58, 76, 84, 60].map((val, idx) => (
              <span
                key={idx}
                className={`bento-bar flex-1 rounded-t-md ${idx === 5 ? "bg-[#1477A8]" : "bg-[#C9E3F2]"}`}
                style={{ height: `${val}%`, ["--i" as string]: idx }}
              />
            ))}
          </div>
        </div>
        <div className="hidden w-[38%] rounded-xl border border-[#E3E7EF] bg-white p-3.5 sm:block">
          <p className="text-[11px] text-[#64748B]">Question 7 of 20</p>
          <p className="mt-1 text-[12.5px] font-semibold leading-snug text-[#0B1233]">
            Which join keeps every order?
          </p>
          {["INNER JOIN", "LEFT JOIN"].map((opt, idx) => (
            <p
              key={opt}
              className={`mt-1.5 rounded-md border px-2 py-1 text-[11px] ${idx === 1
                  ? "border-[#1477A8] bg-[#EEF6FA] font-semibold text-[#1477A8]"
                  : "border-[#E3E7EF] text-[#334155]"
                }`}
            >
              {opt}
            </p>
          ))}
        </div>
      </div>
    );
  }

  if (id === "interviews") {
    return (
      <div className="grid h-full w-full place-items-center">
        <div className="w-[86%] rounded-xl border border-[#E3E7EF] bg-white p-3">
          <div className="grid grid-cols-5 gap-1.5 text-center text-[10.5px] text-[#64748B]">
            {["Mon", "Tue", "Wed", "Thu", "Fri"].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1.5">
            {Array.from({ length: 15 }, (_, idx) => (
              <span
                key={idx}
                className={`h-5 rounded-md ${idx === 8
                    ? "bento-pulse bg-[#0B1233]"
                    : idx % 4 === 1
                      ? "bg-[#F5F7FB]"
                      : "border border-[#1477A8]/25 bg-[#EEF6FA]"
                  }`}
              />
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-lg bg-[#F5F7FB] px-2.5 py-2">
            <span className="flex items-center gap-2 text-[11.5px] font-semibold text-[#0B1233]">
              <img src={AVATARS[3]} alt="" className="size-6 rounded-md object-cover" />
              Thu · 11:00
            </span>
            <span className="rounded-md bg-[#0B1233] px-2 py-1 text-[10px] font-semibold text-white">
              Join call
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (id === "onboarding") {
    return (
      <div className="grid h-full w-full place-items-center">
        <div className="w-[84%] rounded-xl border border-[#E3E7EF] bg-white p-3.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="flex items-center gap-2 font-semibold text-[#0B1233]">
              <img src={AVATARS[2]} alt="" className="size-6 rounded-md object-cover" />
              Meera Iyer
            </span>
            <span className="font-semibold text-[#1477A8]">3 of 4</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#F5F7FB]">
            <span className="bento-fill block h-full rounded-full bg-[#1477A8]" />
          </div>
          {["Offer letter signed", "ID proof", "Bank details", "Laptop request"].map((doc, idx) => (
            <p key={doc} className="mt-1.5 flex items-center gap-2 text-[11.5px] text-[#334155]">
              <span
                className={`grid size-4 place-items-center rounded-full ${idx < 3 ? "bg-[#16A34A] text-white" : "border border-[#CBD5E1]"
                  }`}
              >
                {idx < 3 && (
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </span>
              {doc}
            </p>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-end gap-4 px-2">
      <div className="flex-1 rounded-xl border border-[#E3E7EF] bg-white p-3">
        <p className="text-[11.5px] font-semibold text-[#0B1233]">Candidates</p>
        {[
          { name: "Asha Verma", stage: "Assessment", av: 0 },
          { name: "Rahul Menon", stage: "Interview", av: 3 },
          { name: "Nisha Rao", stage: "Offer", av: 5 },
        ].map((row) => (
          <p key={row.name} className="mt-2 flex items-center gap-2 text-[11px]">
            <img src={AVATARS[row.av]} alt="" className="size-6 rounded-md object-cover" />
            <span className="flex-1 font-medium text-[#0B1233]">{row.name}</span>
            <span className="rounded-full bg-[#EEF6FA] px-2 py-0.5 font-semibold text-[#1477A8]">
              {row.stage}
            </span>
          </p>
        ))}
      </div>
      <div className="hidden w-[44%] rounded-xl border border-[#E3E7EF] bg-white p-3 sm:block">
        <div className="flex items-center justify-between text-[11.5px]">
          <span className="font-semibold text-[#0B1233]">Hiring funnel</span>
          <span className="text-[#64748B]">30 days</span>
        </div>
        <div className="mt-3 flex h-[78px] items-end gap-1.5">
          {[100, 68, 41, 22, 9].map((h, idx) => (
            <span
              key={idx}
              className={`bento-bar flex-1 rounded-t-md ${idx === 3 ? "bg-[#1477A8]" : "bg-[#C9E3F2]"}`}
              style={{ height: `${h}%`, ["--i" as string]: idx }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Scroll-driven 3D flying card deck for "Why Talentra AI" (ported from `ov` in reference HTML).
 */
function ScrollDeck3D({
  cards,
  overlay,
  children,
}: {
  cards: Array<{ label: string; content: ReactNode }>;
  overlay: ReactNode;
  children: ReactNode;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);
  const cardsVisibleRef = useRef(false);

  useEffect(() => {
    const outer = outerRef.current;
    const stage = stageRef.current;
    if (!outer || !stage) return;

    const cardEls = Array.from(stage.querySelectorAll<HTMLElement>("[data-card]"));
    const introEl = stage.querySelector<HTMLElement>("[data-intro]");
    const overlayEl = stage.querySelector<HTMLElement>("[data-overlay]");
    const glowEl = stage.querySelector<HTMLElement>("[data-glow]");
    const whiteGlowEls = Array.from(stage.querySelectorAll<HTMLElement>("[data-white-glow]"));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const count = cardEls.length;

    let rafId = 0;
    let lastTime = performance.now();
    let smoothedP = -1;
    let width = 0;
    let height = 0;
    let cardSize = { w: 300, h: 186 };
    let targets: Array<{ x: number; y: number }> = [];
    let panMax = 0;
    let sides: number[] = [];
    let active = false;
    let inView = true;

    const layout = () => {
      width = stage.clientWidth;
      height = stage.clientHeight;
      const isMobile = width < 640;
      const cols = isMobile ? 1 : Math.min(width < 1000 ? 2 : 3, count);
      const rows = Math.ceil(count / cols);
      const gap = isMobile ? 14 : Math.min(22, Math.max(12, width * 0.014));
      const maxW = Math.min(width * 0.94, 1520);
      const topOffset = isMobile ? height * 0.25 : Math.max(175, height * 0.25);
      const bottomPad = Math.max(32, height * 0.14);
      const availH = Math.max(200, height - topOffset - bottomPad);
      const cw = isMobile
        ? Math.min(maxW, 520)
        : Math.min((maxW - gap * (cols - 1)) / cols, (availH - gap * (rows - 1)) / rows / 0.62);
      const ch = cw * 0.62;
      cardSize = { w: cw, h: ch };
      const totalW = cols * cw + (cols - 1) * gap;
      const totalH = rows * ch + (rows - 1) * gap;
      panMax = Math.max(0, totalH - availH);
      const topY = topOffset + Math.max(0, (availH - totalH) / 2) - height / 2;

      sides = cardEls.map((_, idx) => (cols === 1 ? (idx % 2 ? 1 : -1) : idx % cols < cols / 2 ? -1 : 1));
      targets = cardEls.map((_, idx) => {
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        return {
          x: -totalW / 2 + c * (cw + gap) + cw / 2,
          y: topY + r * (ch + gap) + ch / 2,
        };
      });

      cardEls.forEach((el) => {
        el.style.width = `${cardSize.w.toFixed(1)}px`;
        el.style.height = `${cardSize.h.toFixed(1)}px`;
      });
      stage.style.perspective = `${Math.max(900, width * 1.1)}px`;
      outer.style.height = `calc(3.4 * 100svh + ${Math.round(panMax * 1.6)}px)`;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const rect = outer.getBoundingClientRect();
      if (rect.top <= 74 && rect.bottom >= window.innerHeight) {
        stage.style.position = "fixed";
        stage.style.top = "74px";
        stage.style.bottom = "auto";
      } else if (rect.bottom < window.innerHeight) {
        stage.style.position = "absolute";
        stage.style.top = "auto";
        stage.style.bottom = "0px";
      } else {
        stage.style.position = "absolute";
        stage.style.top = "0px";
        stage.style.bottom = "auto";
      }
      const rawP = reduced ? 1 : clamp01(-(rect.top - 74) / Math.max(1, rect.height - height));
      smoothedP = smoothedP < 0 ? rawP : smoothedP + (rawP - smoothedP) * (1 - Math.exp(-dt * 14));
      stage.style.setProperty("--p", smoothedP.toFixed(4));

      const startP = 0.04;
      const span = count > 1 ? (0.8 - startP) / (1 + (count - 1) * 0.32) : 0.76;
      const stepOffset = span * 0.32;
      const panU = clamp01((smoothedP - (startP + span * 0.8)) / (0.95 - (startP + span * 0.8)));
      const pan = panMax * smoothstep(panU);
      stage.style.setProperty("--pan", pan.toFixed(1));

      let formedSum = 0;
      const cardsPhaseStart = 0.14;
      const cardsPhaseEnd = 0.96;
      const seg = (cardsPhaseEnd - cardsPhaseStart) / Math.max(1, count);

      cardEls.forEach((el, idx) => {
        const tgt = targets[idx] || { x: 0, y: 0 };
        const endPos = { x: tgt.x - cardSize.w / 2, y: tgt.y - pan - cardSize.h / 2 };
        const side = sides[idx] || 1;
        const start = cardsPhaseStart + idx * seg;
        const end = start + seg;
        const localP = reduced ? 1 : clamp01((smoothedP - start) / (end - start));
        const t = reduced ? 1 : clamp01(localP / 0.55);
        const easeT = 1 - (1 - t) ** 1.45;
        const inv = 1 - easeT;

        const p0 = { x: endPos.x + side * width * 0.2, y: height / 2 + cardSize.h * 0.75 + height * 0.08 };
        const p1 = { x: endPos.x + side * width * 0.03, y: endPos.y + height * 0.3 };
        const bx = inv * inv * p0.x + 2 * inv * easeT * p1.x + easeT * easeT * endPos.x;
        const by = inv * inv * p0.y + 2 * inv * easeT * p1.y + easeT * easeT * endPos.y;
        const bz = Math.sin(Math.PI * t) * 140;

        const tiltBase = (1 - t) ** 1.5;
        const rx = 28 * tiltBase;
        const ry = -side * 62 * tiltBase ** 1.3;
        const rz = -side * 58 * tiltBase ** 1.2;

        el.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, ${bz.toFixed(
          1,
        )}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
        el.style.opacity = "1";
        el.style.visibility = t <= 0.01 ? "hidden" : "visible";
        const blueLayer = el.querySelector<HTMLElement>("[data-blue-layer]");
        if (blueLayer) {
          if (t < 0.35) {
            const p = clamp01(t / 0.35) * 125 - 25;
            const mask = `linear-gradient(to right, black ${p}%, transparent ${p + 25}%)`;
            blueLayer.style.maskImage = mask;
            blueLayer.style.webkitMaskImage = mask;
            blueLayer.style.opacity = "1";
          } else if (t < 0.65) {
            blueLayer.style.maskImage = "none";
            blueLayer.style.webkitMaskImage = "none";
            blueLayer.style.opacity = "1";
          } else {
            const p = clamp01((t - 0.65) / 0.35) * 125 - 25;
            const mask = `linear-gradient(to right, transparent ${p}%, black ${p + 25}%)`;
            blueLayer.style.maskImage = mask;
            blueLayer.style.webkitMaskImage = mask;
            blueLayer.style.opacity = p >= 100 ? "0" : "1";
          }
        }
        formedSum += smoothstep(clamp01((t - 0.6) / 0.4)) / count;
      });
      stage.style.setProperty("--form", formedSum.toFixed(3));

      const fadeOut = Math.min(1, Math.max(0, smoothedP * 4));
      if (introEl) {
        introEl.style.opacity = String(1 - fadeOut);
        introEl.style.filter = "none";
      }
      if (overlayEl) {
        const fadeIn = Math.min(1, Math.max(0, (smoothedP - 0.2) * 5));
        overlayEl.style.opacity = String(fadeIn);
      }
      if (glowEl) {
        glowEl.style.opacity = String(clamp01((smoothedP - 0.55) / 0.28));
      }
      const whiteOpacity = String(clamp01((smoothedP - 0.55) / 0.28));
      whiteGlowEls.forEach((el) => {
        el.style.opacity = whiteOpacity;
      });
      cardsVisibleRef.current = smoothedP >= 0.25;
      if (!cardsVisibleRef.current && spotlightRef.current) {
        spotlightRef.current.style.opacity = "0";
      }

      if (inView && Math.abs(rawP - smoothedP) > 1e-4) {
        rafId = requestAnimationFrame(tick);
      } else {
        active = false;
      }
    };

    const schedule = () => {
      if (!active && inView) {
        active = true;
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = Boolean(entry?.isIntersecting);
        schedule();
      },
      { rootMargin: "100px" },
    );
    io.observe(outer);

    const ro = new ResizeObserver(() => {
      layout();
      schedule();
    });
    ro.observe(stage);

    layout();
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("scroll", schedule);
    };
  }, [cards.length]);

  return (
    <section id="why" ref={outerRef} data-no-grid className="relative min-h-[350vh] scroll-mt-[74px] bg-[#0B1233]">
      <div
        ref={stageRef}
        onMouseMove={(e) => {
          const spot = spotlightRef.current;
          const stage = stageRef.current;
          if (!spot || !stage) return;
          const rect = stage.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          spot.style.background = `radial-gradient(700px circle at ${x}px ${y}px, rgba(56, 189, 248, 0.62), rgba(20, 119, 168, 0.34) 40%, rgba(12, 74, 110, 0.14) 60%, transparent 78%)`;
          spot.style.opacity = cardsVisibleRef.current ? "1" : "0";
        }}
        onMouseEnter={() => {
          if (spotlightRef.current) spotlightRef.current.style.opacity = cardsVisibleRef.current ? "1" : "0";
        }}
        onMouseLeave={() => {
          if (spotlightRef.current) spotlightRef.current.style.opacity = "0";
        }}
        className="absolute left-0 right-0 top-0 h-[calc(100svh-74px)] w-full overflow-hidden bg-[#040F29]"
      >
        <div
          ref={spotlightRef}
          className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-500 ease-out"
          style={{ opacity: 0 }}
        />
        <div
          data-glow
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: 0,
            background:
              "radial-gradient(90% 98% at 50% 108%, #ffffff 0%, #B5E0EE 16%, #5CB3D1 28%, #1E88B5 42%, #0E5A8A 56%, #082F49 70%, transparent 86%)",
          }}
        />
        <div
          data-white-glow
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: 0,
            background:
              "radial-gradient(110% 34% at 50% 100%, #ffffff 0%, rgba(255,255,255,0.9) 32%, rgba(224,242,254,0.45) 60%, transparent 100%)",
          }}
        />
        <div
          data-white-glow
          className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[60px]"
          style={{
            opacity: 0,
            background: "linear-gradient(to bottom, transparent 0%, rgba(255, 255, 255, 0.7) 55%, #FFFFFF 100%)",
          }}
        />
        {children}
        <div className="pointer-events-none absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
          {cards.map((card) => (
            <div
              key={card.label}
              data-card
              className="pointer-events-auto absolute left-1/2 top-1/2 overflow-hidden rounded-[22px]"
              style={{ transformOrigin: "center center" }}
            >
              {card.content}
            </div>
          ))}
        </div>
        {overlay}
      </div>
    </section>
  );
}

export function LandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [deckStage, setDeckStage] = useState(0);
  const [heroScroll, setHeroScroll] = useState(0);
  const [deckScale, setDeckScale] = useState(1);
  const [aboutProgress, setAboutProgress] = useState(0);
  const [journeyProgress, setJourneyProgress] = useState(0);
  const [routeLen, setRouteLen] = useState(0);
  const [routePoints, setRoutePoints] = useState<Array<{ x: number; y: number }>>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isInitialMount = useRef(true);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      window.scrollTo(0, 0);
      if (pathname !== "/") {
        navigate("/", { replace: true });
      }
      return;
    }

    const sectionMap: Record<string, string> = {
      "/about": "about",
      "/features": "features",
      "/how": "how",
      "/why": "why",
      "/contact": "contact",
    };
    const targetId = sectionMap[pathname];
    const timer = window.setTimeout(() => {
      if (targetId) {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } else if (pathname === "/") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }, 100);
    return () => window.clearTimeout(timer);
  }, [pathname, navigate]);

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    const onScroll = () => {
      const aboutEl = document.getElementById("about");
      if (aboutEl) {
        const rect = aboutEl.getBoundingClientRect();
        setShowScrollTop(rect.top <= window.innerHeight * 0.75);
      } else {
        setShowScrollTop(window.scrollY > 600);
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const deckRef = useRef<HTMLDivElement>(null);
  const aboutRef = useRef<HTMLParagraphElement>(null);
  const journeyRef = useRef<HTMLDivElement>(null);
  const routePathRef = useRef<SVGPathElement>(null);

  // Global `.reveal` IntersectionObserver (`Sy`)
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    document.querySelectorAll(".tl2-page .reveal").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // Scroll-linked hero deck collapse, About word sharpen, and Journey path draw
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setDeckStage(2);
      setAboutProgress(1);
      setJourneyProgress(1);
      return;
    }
    const t1 = window.setTimeout(() => setDeckStage(1), 350);
    const t2 = window.setTimeout(() => setDeckStage(2), 1500);

    const onScroll = () => {
      setHeroScroll(clamp01(window.scrollY / 520));
      if (aboutRef.current) {
        const r = aboutRef.current.getBoundingClientRect();
        const h = window.innerHeight;
        setAboutProgress(clamp01((h * 0.85 - r.top) / (r.height + h * 0.35)));
      }
      if (journeyRef.current) {
        const r = journeyRef.current.getBoundingClientRect();
        const h = window.innerHeight;
        setJourneyProgress(clamp01((h * 0.8 - r.top) / (r.height * 0.75)));
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    const el = deckRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setDeckScale(Math.min(1, el.clientWidth / 1100)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const pathEl = routePathRef.current;
    if (!pathEl) return;
    const total = pathEl.getTotalLength();
    setRouteLen(total);
    setRoutePoints(
      ROUTE_FRACTIONS.map((f) => {
        const pt = pathEl.getPointAtLength(total * f);
        return { x: pt.x / 10, y: pt.y / 10 };
      }),
    );
  }, []);

  const spread = deckStage === 2 ? 1 - heroScroll : 0;
  const heroLines = [
    ...["Smarter", "Hiring.", "Stronger", "Teams."].map((w) => ({ w, br: false })),
    { w: "", br: true },
    ...["Better", "Futures."].map((w) => ({ w, br: false })),
  ];
  let wordCounter = 0;

  const aboutLead = "Bringing Talent and Opportunities Together.";
  const aboutWords = aboutLead.split(" ");

  const whyCards = WHY_CARDS.map((card, idx) => ({
    label: `${card.title}: ${card.body}`,
    content: (
      <div className="relative h-full w-full bg-white text-[#0B1233] shadow-[inset_0_0_0_1px_rgba(11,18,51,0.07)] [container-type:size]">
        <div className="flex h-full flex-col justify-between p-[6.5cqw]">
          <div className="flex items-start justify-between">
            <span className="grid size-[13cqw] place-items-center rounded-[3.6cqw] bg-[#EEF6FA] text-[#1477A8]">
              <svg className="size-[6.4cqw]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d={card.icon} />
              </svg>
            </span>
            <span className="text-[3.6cqw] font-semibold tabular-nums tracking-[0.04em] text-[#8A94A6]">
              0{idx + 1}
            </span>
          </div>
          <div>
            <h3 className="text-[7cqw] font-bold leading-[1.1] tracking-[-0.02em] text-[#0B1233]">
              {card.title}
            </h3>
            <p className="mt-[2.2cqw] max-w-[90%] text-[4.3cqw] leading-[1.42] text-[#5B6478]">
              {card.body}
            </p>
          </div>
        </div>
        <div
          data-blue-layer
          className="pointer-events-none absolute inset-0 flex h-full flex-col justify-between bg-[#1477A8] p-[6.5cqw]"
          style={{ opacity: 0 }}
        >
          <div className="flex items-start justify-between">
            <span className="grid size-[13cqw] place-items-center rounded-[3.6cqw] bg-white/15 text-white">
              <svg className="size-[6.4cqw]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d={card.icon} />
              </svg>
            </span>
            <span className="text-[3.6cqw] font-semibold tabular-nums tracking-[0.04em] text-white/80">
              0{idx + 1}
            </span>
          </div>
          <div>
            <h3 className="text-[7cqw] font-bold leading-[1.1] tracking-[-0.02em] text-white">
              {card.title}
            </h3>
            <p className="mt-[2.2cqw] max-w-[90%] text-[4.3cqw] leading-[1.42] text-white/85">
              {card.body}
            </p>
          </div>
        </div>
      </div>
    ),
  }));

  return (
    <div id="top" className="tl2-page min-h-screen overflow-x-clip">
      {/* Header */}
      <header className="fixed left-0 right-0 top-0 z-40 border-b border-[#E5E7EB]/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-[74px] w-full max-w-[1800px] items-center justify-between gap-4 px-6 sm:px-8 lg:px-12 xl:px-16">
          <a href="#top" className="flex items-center no-underline">
            <img src={LANDING_LOGO} alt="Talentra AI" className="h-9 w-auto" />
          </a>

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="text-[14.5px] font-medium text-[#334155] no-underline transition-colors hover:text-[#1477A8]"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto hidden items-center gap-4 md:flex lg:ml-0">
            <Link
              to="/admin"
              className="text-[14.5px] font-semibold text-[#0B1233] no-underline transition-colors hover:text-[#1477A8]"
            >
              Sign In
            </Link>
            <Link
              to="/admin"
              className="group inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1477A8] px-6 text-[14px] font-semibold text-white no-underline shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#0F5F87] hover:shadow-[0_10px_20px_-6px_rgba(20,119,168,0.45)]"
            >
              Get Started
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="one-cta-arrow"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          </div>

          <button
            type="button"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="ml-auto grid size-11 place-items-center rounded-xl text-[#0B1233] md:ml-0 lg:hidden"
          >
            {mobileOpen ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-[#E3E7EF] bg-white lg:hidden">
            <div className="mx-auto flex max-w-[1800px] flex-col gap-1 px-5 py-4">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-3 text-[16px] font-medium text-[#0B1233] no-underline hover:bg-[#F5F7FB]"
                >
                  {item.label}
                </Link>
              ))}
              <div className="mt-3 grid gap-2 border-t border-[#E3E7EF] pt-4 md:hidden">
                <Link
                  to="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#1477A8] px-4 text-sm font-semibold text-white no-underline"
                >
                  Get Started
                </Link>
                <Link
                  to="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E3E7EF] bg-white px-4 text-sm font-semibold text-[#0B1233] no-underline"
                >
                  Sign In
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="pt-[74px]">
        {/* Hero */}
        <section className="tl2-hero relative overflow-hidden">
          <InfiniteGridBackground />
          <div className="relative mx-auto flex w-full max-w-[1800px] flex-col items-center px-6 pb-20 pt-14 text-center sm:px-8 lg:px-12 xl:px-16 sm:pt-16">
            <h1 className="max-w-[1320px] font-display text-[34px] font-semibold leading-[1.08] tracking-[-0.035em] text-[#0B1233] sm:text-[48px] lg:text-[60px]">
              {heroLines.map((item, idx) =>
                item.br ? (
                  <br key={idx} />
                ) : (
                  <span
                    key={idx}
                    className="word-sharp inline-block"
                    style={delayStyle(80 + wordCounter++ * 110)}
                  >
                    {item.w}&nbsp;
                  </span>
                ),
              )}
            </h1>

            {/* Animated Fanned Card Deck */}
            <div
              ref={deckRef}
              className="relative mt-8 w-full"
              style={{ height: Math.max(170, Math.round(320 * deckScale)) }}
            >
              <div
                className="absolute left-1/2 top-1/2"
                style={{ transform: `translate(-50%, -50%) scale(${deckScale})` }}
              >
                {HERO_PHOTOS.map((photo, idx) => {
                  const offset = idx - (HERO_PHOTOS.length - 1) / 2;
                  const isCenter = idx === HERO_PHOTOS.length - 1;
                  const visible = deckStage >= 2 || (deckStage === 1 && isCenter);
                  const tx = offset * 136 * spread;
                  const ty =
                    Math.abs(offset) * Math.abs(offset) * 4 * spread + (deckStage === 0 ? 120 : 0);
                  const rot =
                    deckStage === 0
                      ? -16
                      : deckStage === 1
                        ? -8
                        : offset * 3.2 * spread + (1 - spread) * (idx % 2 ? 2 : -2);
                  return (
                    <img
                      key={photo.src}
                      src={photo.src}
                      alt={photo.alt}
                      draggable={false}
                      className={`deck-card absolute left-0 top-0 h-[250px] w-[200px] max-w-[1800px] rounded-[14px] object-cover ${visible ? "opacity-100" : "opacity-0"
                        }`}
                      style={{
                        transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) rotate(${rot}deg)`,
                        zIndex: idx,
                        transitionDelay: deckStage === 2 && heroScroll === 0 ? `${Math.abs(offset) * 40}ms` : "0ms",
                      }}
                    />
                  );
                })}
                <span
                  className={`hero-tag absolute whitespace-nowrap rounded-full bg-[#2D55D6] px-3 py-1.5 text-[13px] font-semibold text-white ${deckStage === 2 && heroScroll < 0.4 ? "hero-tag-in" : ""
                    }`}
                  style={{ left: -470, top: -150 }}
                >
                  @priya · recruiter
                </span>
                <span
                  className={`hero-tag absolute whitespace-nowrap rounded-full bg-[#1F8A5B] px-3 py-1.5 text-[13px] font-semibold text-white ${deckStage === 2 && heroScroll < 0.4 ? "hero-tag-in" : ""
                    }`}
                  style={{ left: 330, top: -138, transitionDelay: "160ms" }}
                >
                  @asha · candidate
                </span>
              </div>
            </div>

            <p
              className="word-sharp mt-10 max-w-[720px] text-[16px] leading-relaxed text-[#5B6478]"
              style={delayStyle(1700)}
            >
              Transform your recruitment process with Talentra AI. Discover the right talent, simplify hiring
              workflows, and manage every stage of recruitment through one intelligent platform.
            </p>

            <div className="word-sharp mt-7 flex flex-wrap items-center justify-center gap-4" style={delayStyle(1900)}>
              <Link
                to="/admin"
                className="group inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#1477A8] px-7 text-[15px] font-semibold text-white no-underline shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#0F5F87] hover:shadow-[0_10px_20px_-6px_rgba(20,119,168,0.45)]"
              >
                Get Started
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="one-cta-arrow"
                >
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
            </div>
          </div>
        </section>

        {/* About Us */}
        <section id="about" className="relative overflow-hidden bg-white py-14 sm:py-20">
          <InfiniteGridBackground />
          <div className="mx-auto w-full max-w-[1800px] px-6 sm:px-8 lg:px-12 xl:px-16">
            <SectionPill>About us</SectionPill>
            <p
              ref={aboutRef}
              className="mt-8 max-w-[1040px] font-display text-[28px] font-semibold leading-[1.22] tracking-[-0.025em] sm:text-[44px] lg:text-[52px]"
              aria-label={aboutLead}
            >
              {aboutWords.map((word, idx) => {
                const amt = clamp01(aboutProgress * (aboutWords.length + 4) - idx);
                return (
                  <span
                    key={idx}
                    aria-hidden="true"
                    className="inline-block"
                    style={{
                      color: `rgba(11, 18, 51, ${0.18 + 0.82 * amt})`,
                      transition: "color 0.25s linear",
                    }}
                  >
                    {word}&nbsp;
                  </span>
                );
              })}
            </p>

            <div className="mt-14 grid items-center gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
              <div className="flex flex-wrap gap-5">
                <div className="reveal pill-pic relative h-[170px] w-full sm:h-[190px] sm:w-[300px]">
                  <div className="absolute inset-0 overflow-hidden rounded-[999px] bg-[#E3F1FB]">
                    <img
                      src="/images/about-recruiters-candidates.jpg"
                      alt="Recruiters and candidates"
                      className="h-full w-full translate-y-2 object-cover"
                    />
                  </div>
                  <span
                    className="pill-chip absolute -top-3 left-4 flex items-center gap-2 rounded-full bg-[#BDEBFA] py-1 pl-3 pr-1 text-[12.5px] font-semibold text-[#0B1233]"
                    style={delayStyle(300)}
                  >
                    Recruiters &amp; candidates
                    <span className="grid size-6 place-items-center rounded-full bg-white text-[#1477A8]">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                      </svg>
                    </span>
                  </span>
                </div>

                <div
                  className="reveal pill-pic relative h-[170px] w-full sm:h-[190px] sm:w-[300px]"
                  style={delayStyle(120)}
                >
                  <div className="absolute inset-0 overflow-hidden rounded-[999px]">
                    <img
                      src="/images/about-ai-screening.jpg"
                      alt="AI match score 92"
                      className="h-full w-full scale-[1.14] object-cover object-center"
                    />
                  </div>
                  <span
                    className="pill-chip absolute bottom-6 right-4 grid size-11 place-items-center rounded-full bg-white text-[#1477A8] shadow-lg"
                    style={delayStyle(420)}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 20h16" />
                      <path d="M7 20v-6" />
                      <path d="M12 20V8" />
                      <path d="M17 20v-4" />
                    </svg>
                  </span>
                  <span
                    className="pill-chip absolute -bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-lg bg-[#0B1233] px-3 py-2 text-[12.5px] font-semibold text-white shadow-lg"
                    style={delayStyle(520)}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" className="text-[#93C5FD]">
                      <path d="M12 2l2.1 7.9L22 12l-7.9 2.1L12 22l-2.1-7.9L2 12l7.9-2.1Z" />
                    </svg>
                    AI-powered screening
                  </span>
                </div>
              </div>

              <div
                className="reveal reveal-right max-w-[380px] lg:justify-self-end"
                style={delayStyle(200)}
              >
                <p className="text-[16.5px] leading-relaxed text-[#334155]">
                  Talentra AI is designed to make recruitment simpler, faster, and more efficient.
                  From candidate discovery to final selection, our platform streamlines the hiring journey with
                  intelligent tools and seamless workflows.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Features Bento Grid */}
        <section id="features" className="tl2-bento-v1 relative overflow-hidden py-14 sm:py-20">
          <InfiniteGridBackground />
          <div className="mx-auto w-full max-w-[1800px] px-6 sm:px-8 lg:px-12 xl:px-16">
            <div className="reveal mx-auto max-w-[720px] text-center">
              <SectionPill>Our features</SectionPill>
              <h2 className="tl2-sec-title">
                Everything You Need for
                <br />
                Smarter Recruitment
              </h2>
            </div>

            <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feat, idx) => (
                <article
                  key={feat.id}
                  className={`reveal bento-card group flex flex-col overflow-hidden rounded-[22px] bg-white ${feat.wide ? "lg:col-span-2" : ""
                    }`}
                  style={delayStyle((idx % 3) * 110)}
                >
                  <div className="bento-art relative h-[210px] overflow-hidden p-4">
                    <BentoPreview id={feat.id} />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white via-white/45 to-transparent" />
                  </div>
                  <div className="px-6 pb-6 pt-1">
                    <h3 className="text-[18px] font-bold tracking-[-0.01em] text-[#0B1233]">{feat.title}</h3>
                    <p className="mt-1.5 max-w-[440px] text-[14px] leading-relaxed text-[#5B6478]">{feat.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 5-Step Hiring Journey */}
        <section id="how" className="relative overflow-hidden bg-white pb-16 pt-14 sm:pb-20 sm:pt-20">
          <InfiniteGridBackground />
          <div className="relative mx-auto w-full max-w-[1800px] px-6 sm:px-8 lg:px-12 xl:px-16">
            <div className="reveal mx-auto max-w-[760px] text-center">
              <SectionPill>How it works</SectionPill>
              <h2 className="tl2-sec-title">
                Your Entire Hiring Journey
                <br />
                in One Place
              </h2>
            </div>

            {/* Desktop Curved Route */}
            <div ref={journeyRef} className="relative mt-28 hidden h-[1100px] md:block">
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="tl2-route" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#16A9CF" />
                    <stop offset="0.55" stopColor="#1477A8" />
                    <stop offset="1" stopColor="#7C5CFF" />
                  </linearGradient>
                  <linearGradient id="tl2-route-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#E3F1FB" stopOpacity="0.9" />
                    <stop offset="1" stopColor="#E3F1FB" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d={`${ROUTE_PATH} L 0 1000 Z`}
                  fill="url(#tl2-route-fill)"
                  style={{ opacity: Math.min(1, journeyProgress * 1.4) }}
                />
                <path
                  d={ROUTE_PATH}
                  fill="none"
                  stroke="#E3E7EF"
                  strokeWidth="3"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  ref={routePathRef}
                  d={ROUTE_PATH}
                  fill="none"
                  stroke="url(#tl2-route)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  style={{
                    strokeDasharray: routeLen || 1,
                    strokeDashoffset: routeLen ? routeLen * (1 - journeyProgress) : 1,
                  }}
                />
              </svg>

              {routePoints.map((pt, idx) => {
                const active = journeyProgress >= ROUTE_FRACTIONS[idx]! - 0.03;
                const step = JOURNEY_STEPS[idx]!;
                return (
                  <div key={step.n}>
                    <span
                      className={`route-star absolute ${active ? "route-star-on" : ""}`}
                      style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                      aria-hidden="true"
                    >
                      <svg width="22" height="22" viewBox="0 0 24 24">
                        <path
                          d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8 Z"
                          fill="currentColor"
                        />
                      </svg>
                    </span>
                    <div
                      className={`route-step absolute w-[300px] ${active ? "route-step-on" : ""}`}
                      style={{ left: `calc(${pt.x}% + 34px)`, top: `${pt.y}%` }}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`grid size-10 place-items-center rounded-xl transition-colors duration-500 ${active ? "bg-[#E3F1FB] text-[#1477A8]" : "bg-[#F5F7FB] text-[#64748B]"
                            }`}
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                            <path d={step.icon} />
                          </svg>
                        </span>
                        <span className="text-[13px] font-semibold tracking-[0.06em] text-[#1477A8]">
                          STEP {step.n}
                        </span>
                      </div>
                      <h3 className="mt-3 text-[22px] font-bold tracking-[-0.01em] text-[#0B1233]">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-[15px] leading-relaxed text-[#5B6478]">{step.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Mobile Vertical Steps */}
            <ol className="relative mt-12 flex flex-col gap-10 border-l-2 border-[#E3E7EF] pl-8 md:hidden">
              {JOURNEY_STEPS.map((step, idx) => (
                <li key={step.n} className="reveal relative" style={delayStyle(idx * 80)}>
                  <span className="absolute -left-[43px] top-1 grid size-6 place-items-center rounded-full bg-white text-[#1477A8]">
                    <svg width="18" height="18" viewBox="0 0 24 24">
                      <path
                        d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8 Z"
                        fill="currentColor"
                      />
                    </svg>
                  </span>
                  <span className="text-[13px] font-semibold tracking-[0.06em] text-[#1477A8]">
                    STEP {step.n}
                  </span>
                  <h3 className="mt-2 text-[22px] font-bold text-[#0B1233]">{step.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-[#5B6478]">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Why Talentra AI */}
        <ScrollDeck3D
          cards={whyCards}
          overlay={
            <div data-overlay className="pointer-events-none absolute inset-x-0 top-16 z-10 px-5 text-center opacity-0">
              <p className="text-[13px] font-semibold uppercase tracking-[0.18em] text-[#689AC0]">
                Why Talentra AI
              </p>
              <h2 className="mt-1 font-display text-[22px] font-semibold tracking-[-0.02em] text-white sm:text-[28px]">
                Making Recruitment More Intelligent and Efficient
              </h2>
            </div>
          }
        >
          <div data-intro className="flex h-full w-full flex-col items-center justify-center px-5 text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-[13px] font-semibold text-white/90">
              <span className="size-1.5 rounded-full bg-[#38BDF8]" />
              Why Talentra AI
            </span>
            <h2 className="mx-auto mt-5 max-w-[760px] font-display text-[32px] font-semibold leading-[1.1] tracking-[-0.03em] text-white sm:text-[48px]">
              Making Recruitment More Intelligent and Efficient
            </h2>
          </div>
        </ScrollDeck3D>

        {/* FAQ */}
        <section id="faq" className="relative overflow-hidden bg-white py-14 sm:py-20">
          <InfiniteGridBackground />
          <div className="mx-auto w-full max-w-[1400px] px-6 sm:px-8 lg:px-12 xl:px-16">
            <div className="reveal text-center">
              <SectionPill>FAQ</SectionPill>
              <h2 className="tl2-sec-title">Frequently asked questions</h2>
              <p className="mx-auto mt-3 max-w-[780px] text-[17px] text-[#5B6478]">
                Find answers to common questions about Talentra AI. Can&apos;t find what you&apos;re looking for?{" "}
                <br className="hidden sm:inline" />
                Contact our team.
              </p>
            </div>

            <div className="reveal mt-12" onMouseLeave={() => setOpenFaq(null)}>
              {FAQS.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    onMouseEnter={() => setOpenFaq(idx)}
                    className="border-b border-[#E5E7EB] py-5"
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenFaq((cur) => (cur === idx ? null : idx))}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 py-1 text-left text-[18px] font-semibold text-[#0B1233] transition-colors duration-200 hover:text-[#64748B]"
                    >
                      <span>{item.q}</span>
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className={`shrink-0 text-[#64748B] transition-transform duration-200 ${open ? "rotate-180" : ""
                          }`}
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                    <div
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                        }`}
                    >
                      <div className="overflow-hidden">
                        <p className="mt-2.5 pb-1 text-[16px] leading-relaxed text-[#5B6478]">{item.a}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA Band */}
        <section className="relative overflow-hidden px-6 pb-16 sm:px-8 lg:px-12 xl:px-16">
          <InfiniteGridBackground />
          <div
            className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[28px] text-white/75"
            style={{
              background:
                "radial-gradient(55% 75% at 92% 10%, rgba(20, 119, 168, 0.32) 0%, transparent 72%), radial-gradient(48% 68% at 8% 92%, rgba(20, 119, 168, 0.22) 0%, transparent 72%), #051640",
            }}
          >
            <div className="relative px-6 py-14 sm:px-12 sm:py-16">
              <div className="reveal flex flex-wrap items-end justify-between gap-8">
                <div className="max-w-[600px]">
                  <h2 className="font-display text-[32px] font-semibold leading-[1.1] tracking-[-0.03em] text-white sm:text-[48px]">
                    Ready to Transform Your Hiring Experience?
                  </h2>
                  <p className="mt-5 max-w-[560px] text-[16px] leading-relaxed text-white/65">
                    Take the next step towards smarter recruitment with Talentra AI. Whether you&apos;re searching for
                    exceptional talent or your next career opportunity, we&apos;re here to make the journey easier.
                  </p>
                </div>
                <Link
                  to="/admin"
                  className="group inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#1477A8] px-7 text-[15px] font-semibold text-white no-underline shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#0F5F87] hover:shadow-[0_10px_20px_-6px_rgba(20,119,168,0.45)]"
                >
                  Get Started Today
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="one-cta-arrow"
                  >
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer id="contact" className="bg-white">
        <div className="mx-auto w-full max-w-[1800px] px-6 sm:px-8 lg:px-12 xl:px-16">
          <div className="grid gap-12 pb-14 pt-10 sm:pt-12 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
            <div>
              <img src={LANDING_LOGO} alt="Talentra AI" className="h-9 w-auto" />
              <p className="mt-5 max-w-[360px] text-[14.5px] leading-relaxed text-[#5B6478]">
                Smarter recruitment begins with better connections. Bringing recruiters and talented professionals
                together through an intelligent hiring experience.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <span className="text-[15px] font-semibold text-[#0B1233]">Quick Links</span>
              {NAV_LINKS.map((l) => (
                <Link key={l.to} to={l.to} className="inline-block text-[14px] text-[#5B6478] no-underline transition-all duration-200 hover:translate-x-1.5 hover:text-[#1477A8]">
                  {l.label}
                </Link>
              ))}
            </div>

            <div className="flex flex-col gap-3">
              <span className="text-[15px] font-semibold text-[#0B1233]">For Users</span>
              <Link to="/admin" className="inline-block text-[14px] text-[#5B6478] no-underline transition-all duration-200 hover:translate-x-1.5 hover:text-[#1477A8]">
                Recruiter Login
              </Link>
              <Link to="/signin" className="inline-block text-[14px] text-[#5B6478] no-underline transition-all duration-200 hover:translate-x-1.5 hover:text-[#1477A8]">
                Candidate Login
              </Link>
              <Link to="/admin" className="inline-block text-[14px] text-[#5B6478] no-underline transition-all duration-200 hover:translate-x-1.5 hover:text-[#1477A8]">
                Get Started
              </Link>
            </div>

            <div className="flex flex-col gap-3">
              <span className="text-[15px] font-semibold text-[#0B1233]">Legal</span>
              <Link to="/privacy-policy" className="inline-block text-[14px] text-[#5B6478] no-underline transition-all duration-200 hover:translate-x-1.5 hover:text-[#1477A8]">
                Privacy Policy
              </Link>
              <Link to="/terms-and-conditions" className="inline-block text-[14px] text-[#5B6478] no-underline transition-all duration-200 hover:translate-x-1.5 hover:text-[#1477A8]">
                Terms &amp; Conditions
              </Link>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-3 border-t border-[#E3E7EF] py-6 text-[14px] text-[#5B6478] sm:flex-row">
            <p>© 2026 RSV Infotech Pte Ltd. All rights reserved.</p>
            <div className="flex flex-wrap items-center gap-6">
              <span>Singapore • Since 2008</span>
              <Link to="/privacy-policy" className="text-[#5B6478] no-underline transition-colors hover:text-[#1477A8]">
                Privacy Policy
              </Link>
              <Link to="/terms-and-conditions" className="text-[#5B6478] no-underline transition-colors hover:text-[#1477A8]">
                Terms &amp; Conditions
              </Link>
            </div>
          </div>
        </div>
      </footer>

      <button
        type="button"
        aria-label="Scroll to top"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        className={`fixed bottom-6 right-6 z-50 grid size-12 cursor-pointer place-items-center rounded-full bg-[#1477A8] text-white shadow-[0_10px_24px_-6px_rgba(20,119,168,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#0F5F87] hover:shadow-[0_14px_28px_-6px_rgba(20,119,168,0.65)] ${showScrollTop ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
          }`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 19V5" />
          <path d="M5 12l7-7 7 7" />
        </svg>
      </button>
    </div>
  );
}
