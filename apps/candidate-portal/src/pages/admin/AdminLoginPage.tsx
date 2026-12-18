import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminPasswordLogin, useRequestAdminPasswordReset } from "@/api/hooks";
import type { AdminCompanyChoice } from "@verity/shared";
import { TalentraLogo } from "@/components/layout/BrandMark";
import { Button } from "@/components/ui/Button";
import { InlineError, Notice } from "@/components/ui/feedback";
import { ApiError } from "@/lib/api";

function EyeToggleIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-4 w-4" aria-hidden="true">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="1" y1="1" x2="23" y2="23" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-4 w-4" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function CommandCenterPreview() {
  const navItems = [
    { label: "Overview", badge: null, active: true },
    { label: "Candidates", badge: "9", active: false },
    { label: "Jobs", badge: "3", active: false },
    { label: "Assessments", badge: null, active: false },
    { label: "Talentra Score", badge: null, active: false },
    { label: "Interviews", badge: null, active: false },
    { label: "Interview Slots", badge: null, active: false },
    { label: "Offers", badge: null, active: false },
  ];

  return (
    <div
      className="relative z-10 mt-6 ml-4 sm:ml-8 xl:ml-10 flex-1 min-h-[340px] rounded-tl-[22px] border-t-[9px] border-l-[9px] border-[#11192B] bg-[#F8FAFC] text-[#0F1B3D] shadow-[0_24px_60px_rgba(6,24,60,0.42)] overflow-hidden select-none pointer-events-none"
      aria-hidden="true"
    >
      <div className="flex h-full w-[112%] min-w-[580px]">
        {/* Mini Sidebar */}
        <aside className="w-[148px] shrink-0 border-r border-slate-200/80 bg-white px-3 py-4 flex flex-col gap-3">
          <div>
            <TalentraLogo height={20} />
            <div className="mt-1 text-[7.5px] font-bold tracking-[0.08em] text-slate-400 uppercase">
              ADMIN COMMAND CENTER
            </div>
          </div>
          <nav className="mt-1 flex flex-col gap-1">
            {navItems.map((item) => (
              <div
                key={item.label}
                className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[10px] font-medium ${
                  item.active
                    ? "bg-[#1577A8] text-white shadow-sm"
                    : "text-slate-600"
                }`}
              >
                <span className="truncate">{item.label}</span>
                {item.badge && (
                  <span className="rounded-full bg-sky-50 px-1.5 py-0.5 text-[8px] font-bold text-[#1577A8]">
                    {item.badge}
                  </span>
                )}
              </div>
            ))}
          </nav>
        </aside>

        {/* Mini Main Area */}
        <div className="flex-1 bg-[#F8FAFC] p-4 space-y-3.5 overflow-hidden">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 w-[215px] text-[9.5px] text-slate-400">
              <span>Search candidates, emails or jobs...</span>
              <span className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[8px] font-medium text-slate-500">
                Ctrl K
              </span>
            </div>
            <div className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[9px] font-medium text-slate-600">
              Tue, 15 Dec
            </div>
          </div>

          {/* Section Title */}
          <div className="text-[15px] font-bold tracking-tight text-[#0F1B3D]">
            Hiring overview
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,27,61,0.03)]">
              <div className="text-[7.5px] font-semibold tracking-wider text-slate-400 uppercase">
                TOTAL APPLICATIONS
              </div>
              <div className="mt-1 flex items-end justify-between">
                <span className="text-[18px] font-bold leading-none text-[#0F1B3D]">9</span>
                <svg viewBox="0 0 60 18" className="h-4 w-12 text-[#1577A8]" fill="none">
                  <path d="M2 15 L18 14 L34 11 L46 8 L58 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </div>
              <div className="mt-2 flex items-center gap-1 text-[8px]">
                <span className="rounded bg-emerald-50 px-1 py-0.5 font-semibold text-emerald-700">Live</span>
                <span className="text-slate-400 truncate">1 offered or hired</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,27,61,0.03)]">
              <div className="text-[7.5px] font-semibold tracking-wider text-slate-400 uppercase">
                IN ACTIVE REVIEW
              </div>
              <div className="mt-1 text-[18px] font-bold leading-none text-[#0F1B3D]">1</div>
              <div className="mt-2 text-[8px] text-slate-400 truncate">1 scoring below 70 threshold</div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,27,61,0.03)]">
              <div className="text-[7.5px] font-semibold tracking-wider text-slate-400 uppercase">
                ACTIVE JOB LISTINGS
              </div>
              <div className="mt-1 text-[18px] font-bold leading-none text-[#0F1B3D]">3</div>
              <div className="mt-2 text-[8px] text-slate-400 truncate">3 total requisitions</div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,27,61,0.03)]">
              <div className="text-[7.5px] font-semibold tracking-wider text-slate-400 uppercase">
                SCHEDULED INTERVIEWS
              </div>
              <div className="mt-1 text-[18px] font-bold leading-none text-[#0F1B3D]">2</div>
              <div className="mt-2 text-[8px] text-slate-400 truncate">Rooms</div>
            </div>
          </div>

          {/* Recent Candidates Table */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-[#0F1B3D]">Recent candidates</div>
                <div className="text-[8.5px] text-slate-400">Automated screening against job requirements</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[8.5px] text-slate-400">
                Search candidate...
              </div>
            </div>
            <div className="mt-2.5 grid grid-cols-[1.3fr_1.2fr_0.6fr_0.7fr] gap-2 border-b border-slate-100 pb-1.5 text-[7.5px] font-semibold tracking-wider text-slate-400 uppercase">
              <span>CANDIDATE</span>
              <span>ROLE</span>
              <span>AI SCORE</span>
              <span>STAGE</span>
            </div>
            <div className="mt-2 grid grid-cols-[1.3fr_1.2fr_0.6fr_0.7fr] items-center gap-2 text-[9px]">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0F1B3D] text-[8px] font-bold text-white">
                  AV
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-[#0F1B3D] truncate">Asha Verma</div>
                  <div className="text-[7.5px] text-slate-400 truncate">asha.v@example.com</div>
                </div>
              </div>
              <span className="text-slate-600 truncate">Senior Software Engineer</span>
              <div className="flex items-center gap-1">
                <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[8.5px] font-bold text-emerald-700">
                  96
                </span>
                <span className="text-[7.5px] text-slate-400">/100</span>
              </div>
              <span className="inline-flex w-fit rounded-full bg-amber-50 px-2 py-0.5 text-[7.5px] font-bold text-amber-700">
                • ASSESSMENT
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminLoginPage() {
  const navigate = useNavigate();
  const login = useAdminPasswordLogin();
  const reset = useRequestAdminPasswordReset();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState("");

  const companyChoices: AdminCompanyChoice[] =
    login.error instanceof ApiError && login.error.code === "company_selection_required"
      ? login.error.companies ?? []
      : [];

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    login.mutate(
      { email, password, ...(selectedCompanyId ? { companyId: selectedCompanyId } : {}) },
      {
        onSuccess: () => {
          navigate("/admin", { replace: true });
        },
      },
    );
  };

  const handleResetRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    reset.mutate({ email }, { onSuccess: () => setResetSent(true) });
  };

  return (
    <div className="min-h-screen w-full bg-white text-[#0F1B3D] grid grid-cols-1 lg:grid-cols-[1.03fr_0.97fr]">
      {/* Left Blue Command Center Panel */}
      <div className="hidden lg:flex p-3 bg-white">
        <aside className="relative flex w-full min-h-[calc(100vh-24px)] flex-col justify-between overflow-hidden rounded-[22px] bg-[linear-gradient(145deg,#1882C4_0%,#1269A6_50%,#0B4E87_100%)] pt-10 pl-10 xl:pt-12 xl:pl-12 text-white">
          {/* Subtle Concentric Circles */}
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full border border-white/[0.08]"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -right-8 top-12 h-[340px] w-[340px] rounded-full border border-white/[0.06]"
            aria-hidden="true"
          />

          <div className="relative z-10 pr-10 max-w-[460px]">
            <h1 className="font-display text-[36px] xl:text-[42px] font-bold leading-[1.12] tracking-[-0.02em] text-white">
              Every hire, one
              <br />
              command center
            </h1>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#DCEEFB] max-w-[360px]">
              Screening, assessments, interviews and offers — reviewed and decided in one place.
            </p>
          </div>

          <CommandCenterPreview />
        </aside>
      </div>

      {/* Right Sign-In Form Panel */}
      <main className="relative flex min-h-screen flex-col justify-between bg-white px-6 py-8 sm:px-12">
        <div />

        <section className="mx-auto w-full max-w-[380px]">
          <div className="flex flex-col items-center text-center">
            <TalentraLogo height={40} />
            <h2 className="mt-5 font-display text-[26px] font-bold tracking-[-0.02em] text-[#0F1B3D]">
              {forgotPassword ? "Reset password" : "Admin Sign In"}
            </h2>
            <p className="mt-1.5 max-w-[330px] text-[13.5px] leading-relaxed text-[#6B7390]">
              {forgotPassword
                ? "Enter your administrator email and we’ll send a reset link."
                : "Enter your administrator credentials to access the recruitment & management dashboard."}
            </p>
          </div>

          {forgotPassword ? (
            <form className="mt-7 space-y-4" onSubmit={handleResetRequest}>
              {resetSent ? (
                <Notice tone="ok">
                  If an administrator account matches this email, a password reset link will be sent shortly.
                </Notice>
              ) : (
                <div>
                  <label htmlFor="admin-email" className="block text-[13px] font-medium text-[#1D2A4A] mb-1.5">
                    Email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setSelectedCompanyId("");
                      login.reset();
                    }}
                    className="h-[44px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F1B3D] placeholder:text-[#94A3B8] outline-none transition focus:border-[#1577A8] focus:ring-2 focus:ring-[#1577A8]/15"
                    required
                  />
                </div>
              )}

              <InlineError error={reset.error} />

              {!resetSent && (
                <Button
                  type="submit"
                  block
                  loading={reset.isPending}
                  className="h-[44px] min-h-[44px] w-full rounded-[8px] bg-[#1577A8] text-[14.5px] font-semibold text-white hover:bg-[#126590] shadow-none"
                >
                  Send reset link
                </Button>
              )}

              <div className="text-center">
                <button
                  type="button"
                  className="text-[13px] font-semibold text-[#1577A8] hover:underline cursor-pointer"
                  onClick={() => {
                    setForgotPassword(false);
                    setResetSent(false);
                    reset.reset();
                  }}
                >
                  Back to sign in
                </button>
              </div>
            </form>
          ) : (
            <form className="mt-7 space-y-4" onSubmit={handleLogin}>
              <div>
                <label htmlFor="admin-email" className="block text-[13px] font-medium text-[#1D2A4A] mb-1.5">
                  Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setSelectedCompanyId("");
                    login.reset();
                  }}
                  className="h-[44px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F1B3D] placeholder:text-[#94A3B8] outline-none transition focus:border-[#1577A8] focus:ring-2 focus:ring-[#1577A8]/15"
                  required
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-[13px] font-medium text-[#1D2A4A] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setSelectedCompanyId("");
                      login.reset();
                    }}
                    className="h-[44px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-3.5 pr-10 text-[14px] text-[#0F1B3D] placeholder:text-[#94A3B8] outline-none transition focus:border-[#1577A8] focus:ring-2 focus:ring-[#1577A8]/15"
                    required
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-[#1577A8] cursor-pointer"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    <EyeToggleIcon open={showPassword} />
                  </button>
                </div>
              </div>

              {companyChoices.length > 0 && (
                <div>
                  <label htmlFor="admin-company" className="block text-[13px] font-medium text-[#1D2A4A] mb-1.5">
                    Company
                  </label>
                  <select
                    id="admin-company"
                    value={selectedCompanyId}
                    onChange={(event) => setSelectedCompanyId(event.target.value)}
                    required
                    className="h-[44px] w-full rounded-[8px] border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F1B3D] outline-none transition focus:border-[#1577A8] focus:ring-2 focus:ring-[#1577A8]/15"
                  >
                    <option value="">Select a company</option>
                    {companyChoices.map((company) => (
                      <option key={company.id} value={company.id}>
                        {company.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {login.error instanceof ApiError && login.error.code === "company_selection_required" ? (
                <Notice tone="info">Select your company to continue.</Notice>
              ) : (
                <InlineError error={login.error} />
              )}

              <div className="flex items-center justify-between text-[13px]">
                <label className="inline-flex items-center gap-2 text-[#475569] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#1577A8] focus:ring-[#1577A8]"
                  />
                  <span>Remember</span>
                </label>

                <button
                  type="button"
                  className="font-semibold text-[#1577A8] hover:underline cursor-pointer"
                  onClick={() => {
                    setForgotPassword(true);
                    login.reset();
                  }}
                >
                  Forgot password?
                </button>
              </div>

              <Button
                type="submit"
                block
                loading={login.isPending}
                disabled={companyChoices.length > 0 && !selectedCompanyId}
                className="h-[44px] min-h-[44px] w-full rounded-[8px] bg-[#1577A8] text-[14.5px] font-semibold text-white hover:bg-[#126590] shadow-none"
              >
                Sign In as Admin
              </Button>
            </form>
          )}
        </section>

        <footer className="text-center text-[12px] text-[#6B7390]">
          © {new Date().getFullYear()} Talentra AI · Admin Control Center
        </footer>
      </main>
    </div>
  );
}
