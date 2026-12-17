import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { TalentraLogo } from "@/components/layout/BrandMark";
import "./LandingPage.css";

const NAV_LINKS = [
  { href: "#top", label: "Home" },
  { href: "#about", label: "About Us" },
  { href: "#features", label: "Features" },
  { href: "#how", label: "Hiring Journey" },
  { href: "#why", label: "Why Talentra" },
  { href: "#faq", label: "FAQ" },
];

const HERO_PHOTOS = [
  {
    src: "https://images.unsplash.com/photo-1590650516494-0c8e4a4dd67e?auto=format&fit=crop&crop=faces&q=78&w=500",
    alt: "Hiring team meeting around a table",
  },
  {
    src: "https://images.unsplash.com/photo-1758691737246-95bf8f09a997?auto=format&fit=crop&crop=faces&q=78&w=500",
    alt: "Two colleagues reviewing candidates on a laptop",
  },
  {
    src: "https://images.unsplash.com/photo-1542744095-fcf48d80b0fd?auto=format&fit=crop&crop=faces&q=78&w=500",
    alt: "Recruiter taking notes at desk",
  },
  {
    src: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&crop=faces&q=78&w=500",
    alt: "Interviewer greeting a candidate",
  },
  {
    src: "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&crop=faces&q=78&w=500",
    alt: "Hiring lead in interview",
  },
  {
    src: "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&crop=faces&q=78&w=500",
    alt: "Candidate smiling at laptop",
  },
  {
    src: "https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&crop=faces&q=78&w=500",
    alt: "Offer agreed with a handshake",
  },
];

const AVATARS = [
  "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&crop=faces&q=75&w=200",
  "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&crop=faces&q=75&w=200",
  "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&crop=faces&q=75&w=200",
  "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&crop=faces&q=75&w=200",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&crop=faces&q=75&w=200",
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&crop=faces&q=75&w=200",
];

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
  },
  {
    n: "02",
    title: "Post & Discover Jobs",
    body: "Publish job opportunities and connect with candidates who match your requirements.",
  },
  {
    n: "03",
    title: "Screen & Assess",
    body: "Evaluate candidate profiles, conduct screening tests, and assess relevant skills.",
  },
  {
    n: "04",
    title: "Interview & Evaluate",
    body: "Schedule interviews, coordinate interview slots, and manage candidate evaluations.",
  },
  {
    n: "05",
    title: "Select & Onboard",
    body: "Identify the right candidates and streamline the onboarding process.",
  },
];

const WHY_CARDS = [
  {
    title: "Intelligent Recruitment",
    body: "Leverage AI-powered capabilities to support smarter hiring workflows.",
  },
  {
    title: "Centralized Management",
    body: "Manage recruitment activities from one unified platform.",
  },
  {
    title: "Seamless Experience",
    body: "Enjoy simple and intuitive workflows for recruiters and candidates.",
  },
  {
    title: "Efficient Evaluation",
    body: "Streamline screening, assessments, and interview processes.",
  },
  {
    title: "Better Visibility",
    body: "Track candidate progress throughout the hiring journey.",
  },
  {
    title: "Simplified Onboarding",
    body: "Make the transition from selection to onboarding smoother.",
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

function SectionPill({ children, dark = false }: { children: string; dark?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium ${
        dark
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
            className="tl2-bento-stack absolute left-1/2 w-[82%] rounded-xl border border-[#E3E7EF] bg-white px-3.5 py-2.5 shadow-[0_10px_24px_-18px_rgba(11,18,51,0.5)]"
            style={{ top: `${16 + i * 24}%`, ["--i" as string]: i }}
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
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                  i === 2 ? "bg-[#DCFCE7] text-[#166534]" : "bg-[#F5F7FB] text-[#64748B]"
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
        <div className="relative size-[170px]">
          {AVATARS.map((src, i) => {
            const angle = (i / AVATARS.length) * Math.PI * 2;
            return (
              <img
                key={i}
                src={src}
                alt=""
                className="absolute size-9 rounded-xl object-cover shadow-[0_6px_14px_-6px_rgba(11,18,51,0.5)] ring-2 ring-white"
                style={{
                  left: `calc(50% + ${Math.cos(angle) * 68}px - 18px)`,
                  top: `calc(50% + ${Math.sin(angle) * 68}px - 18px)`,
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
        <div className="absolute size-[176px] rounded-full border border-dashed border-[#1477A8]/25" />
        <div className="absolute size-[118px] rounded-full bg-[#EEF6FA]" />
        <div className="relative flex items-center gap-3 rounded-2xl border border-[#E3E7EF] bg-white px-4 py-3 shadow-[0_18px_36px_-20px_rgba(11,18,51,0.5)]">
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
                className={`flex-1 rounded-t-md ${idx === 5 ? "bg-[#1477A8]" : "bg-[#C9E3F2]"}`}
                style={{ height: `${val}%` }}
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
              className={`mt-1.5 rounded-md border px-2 py-1 text-[11px] ${
                idx === 1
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
        <div className="w-[88%] rounded-xl border border-[#E3E7EF] bg-white p-3">
          <div className="grid grid-cols-5 gap-1.5 text-center text-[10.5px] text-[#64748B]">
            {["Mon", "Tue", "Wed", "Thu", "Fri"].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1.5">
            {Array.from({ length: 15 }, (_, idx) => (
              <span
                key={idx}
                className={`h-5 rounded-md ${
                  idx === 8
                    ? "bg-[#0B1233]"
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
        <div className="w-[86%] rounded-xl border border-[#E3E7EF] bg-white p-3.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="flex items-center gap-2 font-semibold text-[#0B1233]">
              <img src={AVATARS[2]} alt="" className="size-6 rounded-md object-cover" />
              Meera Iyer
            </span>
            <span className="font-semibold text-[#1477A8]">3 of 4</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#F5F7FB]">
            <span className="block h-full w-3/4 rounded-full bg-[#1477A8]" />
          </div>
          {["Offer letter signed", "ID proof", "Bank details", "Laptop request"].map((doc, idx) => (
            <p key={doc} className="mt-1.5 flex items-center gap-2 text-[11.5px] text-[#334155]">
              <span
                className={`grid size-4 place-items-center rounded-full ${
                  idx < 3 ? "bg-[#16A34A] text-white" : "border border-[#CBD5E1]"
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
              className={`flex-1 rounded-t-md ${idx === 3 ? "bg-[#1477A8]" : "bg-[#C9E3F2]"}`}
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
    </div>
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
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const deckRef = useRef<HTMLDivElement>(null);
  const aboutRef = useRef<HTMLParagraphElement>(null);
  const journeyRef = useRef<HTMLDivElement>(null);
  const routePathRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setDeckStage(2);
      setAboutProgress(1);
      setJourneyProgress(1);
      return;
    }
    const t1 = window.setTimeout(() => setDeckStage(1), 250);
    const t2 = window.setTimeout(() => setDeckStage(2), 900);

    const onScroll = () => {
      setHeroScroll(Math.min(1, Math.max(0, window.scrollY / 520)));
      if (aboutRef.current) {
        const r = aboutRef.current.getBoundingClientRect();
        const h = window.innerHeight;
        setAboutProgress(Math.min(1, Math.max(0, (h * 0.85 - r.top) / (r.height + h * 0.35))));
      }
      if (journeyRef.current) {
        const r = journeyRef.current.getBoundingClientRect();
        const h = window.innerHeight;
        setJourneyProgress(Math.min(1, Math.max(0, (h * 0.8 - r.top) / (r.height * 0.75))));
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
  const aboutText =
    "Bringing Talent and Opportunities Together. Talentra AI is designed to make recruitment simpler, faster, and more efficient.";
  const aboutWords = aboutText.split(" ");

  return (
    <div id="top" className="tl2-page min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[#E3E7EF]/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-[74px] w-full max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
          <a href="#top" className="flex items-center no-underline">
            <TalentraLogo height={30} />
          </a>

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-[14.5px] font-medium text-[#334155] no-underline transition-colors hover:text-[#1477A8]"
              >
                {item.label}
              </a>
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
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0B1233] px-5 text-[14px] font-semibold text-white no-underline shadow-sm transition-colors hover:bg-[#1477A8]"
            >
              Get Started
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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
            <div className="mx-auto flex max-w-[1200px] flex-col gap-1 px-5 py-4">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-3 text-[16px] font-medium text-[#0B1233] no-underline hover:bg-[#F5F7FB]"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-3 grid gap-2 border-t border-[#E3E7EF] pt-4 md:hidden">
                <Link
                  to="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0B1233] px-4 text-sm font-semibold text-white no-underline"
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

      <main>
        {/* Hero */}
        <section className="tl2-hero relative overflow-hidden">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center px-5 pb-20 pt-14 text-center sm:px-8 sm:pt-16">
            <h1 className="max-w-[1040px] font-display text-[36px] font-extrabold leading-[1.08] tracking-[-0.035em] text-[#0B1233] sm:text-[50px] lg:text-[62px]">
              Smarter Hiring. Stronger Teams.
              <br />
              Better Futures.
            </h1>

            {/* Fanned Card Deck */}
            <div
              ref={deckRef}
              className="relative mt-10 w-full"
              style={{ height: Math.max(190, Math.round(310 * deckScale)) }}
            >
              <div
                className="absolute left-1/2 top-1/2"
                style={{ transform: `translate(-50%, -50%) scale(${deckScale})` }}
              >
                {HERO_PHOTOS.map((photo, idx) => {
                  const offset = idx - (HERO_PHOTOS.length - 1) / 2;
                  const visible = deckStage >= 2 || (deckStage === 1 && idx === HERO_PHOTOS.length - 1);
                  const tx = offset * 136 * spread;
                  const ty = Math.abs(offset) * Math.abs(offset) * 4 * spread + (deckStage === 0 ? 90 : 0);
                  const rot = deckStage === 0 ? -12 : deckStage === 1 ? -6 : offset * 3.2 * spread;
                  return (
                    <img
                      key={photo.src}
                      src={photo.src}
                      alt={photo.alt}
                      draggable={false}
                      className={`tl2-deck-card absolute left-0 top-0 h-[240px] w-[195px] max-w-none rounded-[14px] object-cover ${
                        visible ? "opacity-100" : "opacity-0"
                      }`}
                      style={{
                        transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) rotate(${rot}deg)`,
                        zIndex: idx,
                      }}
                    />
                  );
                })}
                <span
                  className="absolute whitespace-nowrap rounded-full bg-[#2D55D6] px-3 py-1.5 text-[13px] font-semibold text-white shadow-md"
                  style={{ left: -460, top: -145 }}
                >
                  @priya · recruiter
                </span>
                <span
                  className="absolute whitespace-nowrap rounded-full bg-[#1F8A5B] px-3 py-1.5 text-[13px] font-semibold text-white shadow-md"
                  style={{ left: 325, top: -132 }}
                >
                  @asha · candidate
                </span>
              </div>
            </div>

            <p className="mt-10 max-w-[720px] text-[16.5px] leading-relaxed text-[#5B6478]">
              Transform your recruitment process with Talentra AI. Discover the right talent, simplify hiring
              workflows, and manage every stage of recruitment through one intelligent platform.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
              <Link
                to="/admin"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#0B1233] px-7 text-[15px] font-semibold text-white no-underline shadow-md transition-colors hover:bg-[#1477A8]"
              >
                Get Started
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
              <Link
                to="/admin"
                className="inline-flex min-h-[48px] items-center rounded-xl border border-[#D8E0EE] bg-white px-6 text-[15px] font-semibold text-[#0B1233] no-underline transition-colors hover:border-[#1477A8] hover:text-[#1477A8]"
              >
                Sign In
              </Link>
            </div>
          </div>
        </section>

        {/* About Us */}
        <section id="about" className="bg-white py-20 sm:py-28">
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <SectionPill>About us</SectionPill>
            <p
              ref={aboutRef}
              className="mt-8 max-w-[1040px] font-display text-[28px] font-bold leading-[1.22] tracking-[-0.025em] sm:text-[42px] lg:text-[50px]"
              aria-label={aboutText}
            >
              {aboutWords.map((word, idx) => {
                const amt = Math.min(1, Math.max(0, aboutProgress * (aboutWords.length + 4) - idx));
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
                <div className="relative h-[170px] w-full sm:h-[190px] sm:w-[300px]">
                  <div className="absolute inset-0 overflow-hidden rounded-[999px] bg-[#E3F1FB]">
                    <div className="flex h-full items-end justify-center pt-4">
                      {[0, 3, 2, 5].map((avIdx, i) => (
                        <img
                          key={avIdx}
                          src={AVATARS[avIdx]}
                          alt=""
                          className="relative h-[78%] w-auto rounded-t-[40px] object-cover ring-2 ring-white"
                          style={{ marginLeft: i ? -22 : 0, zIndex: 5 - i }}
                        />
                      ))}
                    </div>
                  </div>
                  <span className="absolute -top-3 left-4 flex items-center gap-2 rounded-full bg-[#BDEBFA] py-1 pl-3 pr-1.5 text-[12.5px] font-semibold text-[#0B1233]">
                    Recruiters &amp; candidates
                    <span className="grid size-6 place-items-center rounded-full bg-white text-[#1477A8]">✓</span>
                  </span>
                </div>

                <div className="relative h-[170px] w-full sm:h-[190px] sm:w-[300px]">
                  <div className="absolute inset-0 overflow-hidden rounded-[999px]">
                    <img
                      src={AVATARS[0]}
                      alt="AI match score 92"
                      className="h-full w-full object-cover object-[50%_30%]"
                    />
                  </div>
                  <span className="absolute -bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-lg bg-[#0B1233] px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-md">
                    AI-powered screening
                  </span>
                </div>
              </div>

              <p className="max-w-[390px] text-[17px] leading-relaxed text-[#334155] lg:justify-self-end">
                From candidate discovery to final selection, our platform streamlines the hiring journey with
                intelligent tools and seamless workflows.
              </p>
            </div>
          </div>
        </section>

        {/* Features Bento Grid */}
        <section id="features" className="tl2-bento-section py-20 sm:py-28">
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <div className="mx-auto max-w-[720px] text-center">
              <SectionPill>Our features</SectionPill>
              <h2 className="tl2-sec-title">
                Everything You Need for
                <br />
                Smarter Recruitment
              </h2>
            </div>

            <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feat) => (
                <article
                  key={feat.id}
                  className={`tl2-bento-card flex flex-col overflow-hidden rounded-[22px] bg-white ${
                    feat.wide ? "lg:col-span-2" : ""
                  }`}
                >
                  <div className="tl2-bento-art relative h-[210px] overflow-hidden p-4">
                    <BentoPreview id={feat.id} />
                  </div>
                  <div className="px-6 pb-6 pt-2">
                    <h3 className="text-[18px] font-bold tracking-[-0.01em] text-[#0B1233]">{feat.title}</h3>
                    <p className="mt-1.5 max-w-[440px] text-[14px] leading-relaxed text-[#5B6478]">{feat.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 5-Step Hiring Journey */}
        <section id="how" className="relative overflow-hidden bg-white pb-24 pt-20 sm:pb-32 sm:pt-28">
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <div className="mx-auto max-w-[760px] text-center">
              <SectionPill>How it works</SectionPill>
              <h2 className="tl2-sec-title">
                Your Entire Hiring Journey
                <br />
                in One Place
              </h2>
            </div>

            {/* Desktop Curved Route */}
            <div ref={journeyRef} className="relative mt-24 hidden h-[1060px] md:block">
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
                      className={`tl2-route-star absolute ${active ? "tl2-route-star-on" : ""}`}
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
                      className={`tl2-route-step absolute w-[300px] ${active ? "tl2-route-step-on" : ""}`}
                      style={{ left: `calc(${pt.x}% + 34px)`, top: `${pt.y}%` }}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-[13px] font-bold tracking-[0.06em] text-[#1477A8]">
                          STEP {step.n}
                        </span>
                      </div>
                      <h3 className="mt-2 text-[22px] font-bold tracking-[-0.01em] text-[#0B1233]">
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
              {JOURNEY_STEPS.map((step) => (
                <li key={step.n} className="relative">
                  <span className="absolute -left-[41px] top-1 grid size-6 place-items-center rounded-full bg-white text-[#1477A8]">
                    <svg width="16" height="16" viewBox="0 0 24 24">
                      <path
                        d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8 Z"
                        fill="currentColor"
                      />
                    </svg>
                  </span>
                  <span className="text-[13px] font-bold tracking-[0.06em] text-[#1477A8]">STEP {step.n}</span>
                  <h3 className="mt-1.5 text-[20px] font-bold text-[#0B1233]">{step.title}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-[#5B6478]">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Why Talentra AI */}
        <section id="why" className="tl2-why-band py-20 sm:py-28">
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <div className="mx-auto max-w-[720px] text-center">
              <SectionPill dark>Why Talentra AI</SectionPill>
              <h2 className="mt-4 font-display text-[30px] font-extrabold leading-[1.1] tracking-[-0.03em] text-white sm:text-[46px]">
                Making Recruitment More
                <br />
                Intelligent and Efficient
              </h2>
            </div>

            <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {WHY_CARDS.map((card, idx) => (
                <div
                  key={card.title}
                  className="flex flex-col justify-between rounded-[22px] bg-white p-6 shadow-[0_20px_45px_-22px_rgba(0,0,0,0.45)]"
                >
                  <div className="flex items-start justify-between">
                    <span className="grid size-11 place-items-center rounded-xl bg-[#EEF6FA] text-[#1477A8]">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2Z" />
                      </svg>
                    </span>
                    <span className="text-[13px] font-bold tabular-nums text-[#94A3B8]">0{idx + 1}</span>
                  </div>
                  <div className="mt-8">
                    <h3 className="text-[20px] font-bold tracking-[-0.02em] text-[#0B1233]">{card.title}</h3>
                    <p className="mt-2 text-[14.5px] leading-relaxed text-[#5B6478]">{card.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="bg-white py-20 sm:py-28">
          <div className="mx-auto w-full max-w-[840px] px-5 sm:px-8">
            <div className="text-center">
              <SectionPill>FAQ</SectionPill>
              <h2 className="tl2-sec-title">Frequently asked questions</h2>
              <p className="mx-auto mt-3 max-w-[560px] text-[15.5px] text-[#5B6478]">
                Find answers to common questions about Talentra AI. Can&apos;t find what you&apos;re looking for?
                Contact our team.
              </p>
            </div>

            <div className="mt-12 divide-y divide-[#E3E7EF] rounded-2xl border border-[#E3E7EF] bg-white">
              {FAQS.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div key={item.q} className="px-6 py-4">
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenFaq((cur) => (cur === idx ? null : idx))}
                      className="flex w-full items-center justify-between gap-4 py-1 text-left text-[16px] font-semibold text-[#0B1233] cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className={`shrink-0 text-[#64748B] transition-transform duration-200 ${
                          open ? "rotate-180" : ""
                        }`}
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                    {open && <p className="mt-2.5 pb-1 text-[14.5px] leading-relaxed text-[#5B6478]">{item.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA Band */}
        <section className="px-5 pb-16 sm:px-8">
          <div className="tl2-dark-band relative mx-auto max-w-[1080px] overflow-hidden rounded-[28px] text-white/75">
            <div className="relative px-6 py-14 sm:px-12 sm:py-16">
              <div className="flex flex-wrap items-end justify-between gap-8">
                <div className="max-w-[600px]">
                  <h2 className="font-display text-[32px] font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-[46px]">
                    Ready to Transform Your Hiring Experience?
                  </h2>
                  <p className="mt-5 max-w-[560px] text-[16px] leading-relaxed text-white/70">
                    Take the next step towards smarter recruitment with Talentra AI. Whether you&apos;re searching for
                    exceptional talent or your next career opportunity, we&apos;re here to make the journey easier.
                  </p>
                </div>
                <Link
                  to="/admin"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-white px-6 text-[15px] font-semibold text-[#0B1233] no-underline shadow-md transition-colors hover:bg-[#E3F1FB]"
                >
                  Get Started Today
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer id="contact" className="border-t border-[#E3E7EF] bg-white">
        <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
          <div className="grid gap-12 pb-14 pt-16 sm:pt-20 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
            <div>
              <TalentraLogo height={30} />
              <p className="mt-5 max-w-[360px] text-[14.5px] leading-relaxed text-[#5B6478]">
                Smarter recruitment begins with better connections. Bringing recruiters and talented professionals
                together through an intelligent hiring experience.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <span className="text-[15px] font-semibold text-[#0B1233]">Quick Links</span>
              {NAV_LINKS.slice(0, 4).map((l) => (
                <a key={l.href} href={l.href} className="text-[14px] text-[#5B6478] no-underline hover:text-[#1477A8]">
                  {l.label}
                </a>
              ))}
            </div>

            <div className="flex flex-col gap-3">
              <span className="text-[15px] font-semibold text-[#0B1233]">For Users</span>
              <Link to="/admin" className="text-[14px] text-[#5B6478] no-underline hover:text-[#1477A8]">
                Recruiter Login
              </Link>
              <Link to="/signin" className="text-[14px] text-[#5B6478] no-underline hover:text-[#1477A8]">
                Candidate Login
              </Link>
              <Link to="/admin" className="text-[14px] text-[#5B6478] no-underline hover:text-[#1477A8]">
                Get Started
              </Link>
            </div>

            <div className="flex flex-col gap-3">
              <span className="text-[15px] font-semibold text-[#0B1233]">Legal</span>
              <a href="#contact" className="text-[14px] text-[#5B6478] no-underline hover:text-[#1477A8]">
                Privacy Policy
              </a>
              <a href="#contact" className="text-[14px] text-[#5B6478] no-underline hover:text-[#1477A8]">
                Terms &amp; Conditions
              </a>
            </div>
          </div>

          <p className="border-t border-[#E3E7EF] py-6 text-center text-[13px] text-[#64748B]">
            © 2026 Talentra AI. All Rights Reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
