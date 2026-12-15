import { Link } from "react-router-dom";
import { TalentraLogo } from "@/components/layout/BrandMark";

const PIPELINE_STAGES = [
  {
    step: "01",
    title: "AI Resume & Screening",
    description: "Structured resume parsing, JD-tailored screening questions, and instant cutoff scoring.",
  },
  {
    step: "02",
    title: "Proctored MCQ & Live Task",
    description: "Randomized role-specific MCQ banks, autonomous live tasks, and real-time proctoring.",
  },
  {
    step: "03",
    title: "Offer, Onboarding & Payroll",
    description: "AI-generated offer letters, document verification, joining negotiation, and HR payroll.",
  },
];

const CAPABILITIES = [
  {
    title: "Autonomous AI Evaluation",
    body: "Generate job-specific assessments, score candidate responses automatically, and override any rubric or decision in one click.",
  },
  {
    title: "Multi-Tenant Control",
    body: "Isolated company workspaces, role-based hiring teams, and embeddable Career APIs synced directly with open roles.",
  },
  {
    title: "Seamless HR Transition",
    body: "Move selected candidates from final interview to CTC approval, verified onboarding checklists, and employee payroll profiles.",
  },
];

export function LandingPage() {
  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-x-hidden bg-white text-[#172a25]">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[540px] bg-[radial-gradient(ellipse_at_top,rgba(0,153,198,0.14)_0%,rgba(11,27,72,0.05)_52%,transparent_78%)]"
        aria-hidden="true"
      />

      {/* Top Navigation Bar */}
      <header className="relative z-10 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 no-underline">
            <TalentraLogo height={32} />
          </Link>

          <nav className="flex items-center gap-3" aria-label="Primary">
            <Link
              to="/applications"
              className="hidden sm:inline-flex items-center rounded-lg px-3.5 py-2 text-sm font-semibold text-slate-600 no-underline transition hover:bg-slate-100 hover:text-[#0B1B48]"
            >
              Candidate Portal
            </Link>
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-[#007EA7] px-4 py-2 text-sm font-semibold text-white no-underline shadow-[0_6px_14px_rgba(0,126,167,0.22)] transition hover:bg-[#0B1B48]"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative z-10 flex-1">
        <section className="mx-auto max-w-6xl px-4 pb-14 pt-16 sm:px-6 sm:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#007EA7]/20 bg-[#007EA7]/8 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#007EA7]">
              Autonomous AI Hiring &amp; HR Platform
            </span>
            <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-[#0B1B48] sm:text-5xl sm:leading-[1.12]">
              Hire smarter from first resume to first day.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#5c6e68] sm:text-lg">
              Talentra AI automates JD-driven resume screening, proctored technical assessments, live tasks, offer
              letters, and HR onboarding &amp; payroll in one unified command center.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                to="/admin"
                className="inline-flex items-center gap-2 rounded-[11px] bg-[#007EA7] px-6 py-3 text-sm font-semibold text-white no-underline shadow-[0_10px_20px_rgba(0,126,167,0.24)] transition hover:bg-[#0B1B48]"
              >
                Sign In <span aria-hidden="true">→</span>
              </Link>
              <Link
                to="/applications"
                className="inline-flex items-center rounded-[11px] border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-[#0B1B48] no-underline shadow-xs transition hover:border-slate-300 hover:bg-slate-50"
              >
                Candidate Portal
              </Link>
            </div>
          </div>

          {/* 3-Stage Pipeline Strip */}
          <div className="mt-14 rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-[0_20px_50px_rgba(11,27,72,0.08)] sm:p-7">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0B1B48]">
                End-to-End Hiring Pipeline
              </span>
              <span className="text-xs font-medium text-slate-500">
                AI-automated with Human-in-the-Loop approvals
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {PIPELINE_STAGES.map((stage) => (
                <div
                  key={stage.step}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 transition hover:border-[#007EA7]/40 hover:bg-white"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0B1B48] text-xs font-bold text-[#38BDF8]">
                      {stage.step}
                    </span>
                    <h2 className="text-sm font-bold text-[#0B1B48]">{stage.title}</h2>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{stage.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Feature Highlights */}
        <section className="border-t border-slate-100 bg-slate-50/70 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {CAPABILITIES.map((item) => (
                <div key={item.title} className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
                  <h3 className="text-base font-bold text-[#0B1B48]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-slate-500 sm:px-6">
          <span>© {new Date().getFullYear()} Talentra AI. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <Link to="/applications" className="font-medium text-slate-600 no-underline hover:text-[#0B1B48]">
              Candidate Portal
            </Link>
            <Link to="/admin" className="font-semibold text-[#007EA7] no-underline hover:text-[#0B1B48]">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
