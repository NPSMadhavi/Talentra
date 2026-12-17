import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminPasswordLogin, useRequestAdminPasswordReset } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { TalentraLogo } from "@/components/layout/BrandMark";
import { Button } from "@/components/ui/Button";
import { InlineError, Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";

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

const PREVIEW_NAV = [
  { label: "Overview", active: true },
  { label: "Candidates", badge: "9" },
  { label: "Jobs", badge: "3" },
  { label: "Assessments" },
  { label: "Talentra Score" },
  { label: "Interviews" },
  { label: "Interview Slots" },
  { label: "Offers" },
  { label: "Onboarding" },
  { label: "Team", badge: "2" },
  { label: "My Profile" },
];

const PREVIEW_ROWS = [
  { initials: "AV", name: "Asha Verma", email: "asha.v@example.com", role: "Senior Software Engineer", score: "95" },
  { initials: "RM", name: "Rahul Menon", email: "rahul.m@example.com", role: "Senior Software Engineer", score: "92" },
  { initials: "MI", name: "Meera Iyer", email: "meera.i@example.com", role: "Product Designer", score: "89" },
  { initials: "KS", name: "Karan Shah", email: "karan.s@example.com", role: "Backend Engineer", score: "87" },
];

export function AdminLoginPage() {
  const tenant = useTenantCtx();
  const navigate = useNavigate();
  const returnTo = tenant.slug === "talentra" ? "/admin" : `/${tenant.slug}/admin`;
  const login = useAdminPasswordLogin();
  const reset = useRequestAdminPasswordReset();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    login.mutate(
      { email, password, tenantSlug: tenant.slug },
      {
        onSuccess: (res) => {
          const resolvedSlug = res?.tenantSlug;
          const targetPath =
            resolvedSlug && resolvedSlug !== "talentra" && resolvedSlug !== "brutallyhired"
              ? `/${resolvedSlug}/admin`
              : returnTo;
          navigate(targetPath, { replace: true });
        },
      },
    );
  };

  const handleResetRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    reset.mutate(
      { email, tenantSlug: tenant.slug },
      { onSuccess: () => setResetSent(true) },
    );
  };

  return (
    <div className="grid min-h-screen grid-cols-1 bg-white p-3 text-ink lg:grid-cols-[1.06fr_1fr] lg:p-4">
      {/* Left Blue Showcase Panel */}
      <aside className="relative hidden flex-col justify-start overflow-hidden rounded-[22px] bg-[linear-gradient(145deg,#1A73D9_0%,#0B55A8_55%,#07397A_100%)] p-10 text-white lg:flex lg:h-[calc(100vh-2rem)] xl:p-11">
        {/* Subtle decorative rings */}
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-24 h-[380px] w-[380px] rounded-full border border-white/10"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-[360px]">
          <h2 className="font-display text-[36px] font-bold leading-[1.12] tracking-[-0.02em] text-white xl:text-[40px]">
            Every hire, one command center
          </h2>
          <p className="mt-3 max-w-[330px] text-[13.5px] leading-[1.55] text-white/85">
            Screening, assessments, interviews and offers — reviewed and decided in one place.
          </p>
        </div>

        {/* Tilted Tablet Device Mockup */}
        <div
          className="relative z-10 -mt-1 ml-[24%] -mr-36 origin-top-left rotate-[13deg] scale-[1.12] select-none"
          aria-hidden="true"
        >
          <div className="rounded-[24px] border-[9px] border-[#0A1324] bg-[#F6F8FB] shadow-[0_32px_80px_rgba(6,24,56,0.45)] overflow-hidden">
            <div className="flex min-h-[440px] text-slate-900">
              {/* Mockup Sidebar */}
              <div className="w-40 shrink-0 border-r border-slate-200 bg-white px-2.5 py-3.5">
                <div className="px-1.5 pb-2.5">
                  <TalentraLogo height={18} />
                  <div className="mt-1 text-[7.5px] font-bold uppercase tracking-wider text-slate-400">
                    Admin Command Center
                  </div>
                </div>
                <div className="space-y-0.5">
                  {PREVIEW_NAV.map((item) => (
                    <div
                      key={item.label}
                      className={`flex items-center justify-between rounded-lg px-2 py-1 text-[9.5px] font-medium ${
                        item.active ? "bg-[#007EA7] text-white" : "text-slate-600"
                      }`}
                    >
                      <span>{item.label}</span>
                      {item.badge && (
                        <span
                          className={`rounded-full px-1.5 text-[8px] font-semibold ${
                            item.active ? "bg-white/20 text-white" : "bg-sky-50 text-[#007EA7]"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Mockup Main Content */}
              <div className="flex-1 p-3.5 space-y-3">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[9.5px] text-slate-400">
                  <span>Search candidates, emails or jobs...</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[7.5px] font-semibold text-slate-500">Ctrl K</span>
                </div>

                <div className="text-[16px] font-bold tracking-tight text-[#0B1B48]">Hiring overview</div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <div className="text-[7.5px] font-bold uppercase tracking-wider text-slate-400">Total Applications</div>
                    <div className="mt-1 flex items-end justify-between">
                      <span className="text-[16px] font-extrabold leading-none text-[#0B1B48]">9</span>
                      <svg viewBox="0 0 40 12" className="h-3 w-9 text-[#007EA7]" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <polyline points="0,10 12,8 24,9 40,2" />
                      </svg>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1 text-[7.5px] text-slate-400">
                      <span className="rounded bg-emerald-50 px-1 py-0.5 font-bold text-emerald-700">Live</span>
                      <span>1 offered or hired</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <div className="text-[7.5px] font-bold uppercase tracking-wider text-slate-400">In Active Review</div>
                    <div className="mt-1 text-[16px] font-extrabold leading-none text-[#0B1B48]">1</div>
                    <div className="mt-1.5 text-[7.5px] text-slate-400">1 scoring below 70 threshold</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <div className="text-[7.5px] font-bold uppercase tracking-wider text-slate-400">Active Job Listings</div>
                    <div className="mt-1 text-[16px] font-extrabold leading-none text-[#0B1B48]">3</div>
                    <div className="mt-1.5 text-[7.5px] text-slate-400">3 total requisitions</div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                  <div className="text-[10.5px] font-bold text-[#0B1B48]">Recent candidates</div>
                  <div className="text-[8px] text-slate-400 mb-1.5">Automated screening against job requirements</div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-1 text-[7px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Candidate</span>
                    <span>Role</span>
                    <span>AI Score</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {PREVIEW_ROWS.map((row) => (
                      <div key={row.email} className="flex items-center justify-between py-1.5 text-[9.5px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#0B1B48] text-[8px] font-bold text-white">
                            {row.initials}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-800">{row.name}</div>
                            <div className="truncate text-[7.5px] text-slate-400">{row.email}</div>
                          </div>
                        </div>
                        <span className="hidden xl:inline text-[8.5px] text-slate-600">{row.role}</span>
                        <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[8.5px] font-bold text-emerald-700">
                          {row.score}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Sign-In Form Panel */}
      <div className="flex min-h-screen flex-col items-center justify-between bg-white px-8 py-10 sm:px-12">
        <div />

        <main className="w-full max-w-[430px]">
          <div className="flex justify-center">
            <TalentraLogo height={42} />
          </div>
          <h1 className="mt-6 text-center font-display text-[28px] font-bold tracking-tight text-[#111827]">
            {forgotPassword ? "Reset your password" : "Admin Sign In"}
          </h1>
          <p className="mx-auto mt-2 max-w-[370px] text-center text-[14.5px] leading-[1.55] text-[#64748B]">
            {forgotPassword
              ? "Enter your administrator email and we’ll send you a password reset link."
              : "Enter your administrator credentials to access the recruitment & management dashboard."}
          </p>

          {forgotPassword ? (
            <form className="mt-8 flex flex-col gap-5" onSubmit={handleResetRequest}>
              {resetSent ? (
                <Notice tone="ok">
                  If an administrator account matches this email, a password reset link will be sent shortly.
                </Notice>
              ) : (
                <Field label={<span className="text-[13px] font-semibold text-[#334155]">Email</span>} htmlFor="admin-email">
                  <Input
                    id="admin-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="!min-h-[48px] h-[48px] rounded-[10px] border-[#E2E8F0] text-[15px]"
                    required
                  />
                </Field>
              )}
              <InlineError error={reset.error} />
              {!resetSent && (
                <Button
                  type="submit"
                  block
                  loading={reset.isPending}
                  className="h-[48px] min-h-[48px] rounded-[10px] bg-[#0B1B48] text-[15px] font-semibold text-white hover:bg-[#132968]"
                >
                  Send reset link
                </Button>
              )}
              <Button
                type="button"
                variant="text"
                className="self-center text-sm"
                onClick={() => {
                  setForgotPassword(false);
                  setResetSent(false);
                  reset.reset();
                }}
              >
                Back to sign in
              </Button>
            </form>
          ) : (
            <form className="mt-8 flex flex-col gap-5" onSubmit={handleLogin}>
              <Field label={<span className="text-[13px] font-semibold text-[#334155]">Email</span>} htmlFor="admin-email">
                <Input
                  id="admin-email"
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="!min-h-[48px] h-[48px] rounded-[10px] border-[#E2E8F0] text-[15px]"
                  required
                />
              </Field>
              <Field label={<span className="text-[13px] font-semibold text-[#334155]">Password</span>} htmlFor="admin-password">
                <div className="relative">
                  <Input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="!min-h-[48px] h-[48px] rounded-[10px] border-[#E2E8F0] pr-11 text-[15px]"
                    required
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-3.5 flex items-center text-slate-400 hover:text-[#0082C8]"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    <EyeToggleIcon open={showPassword} />
                  </button>
                </div>
              </Field>

              <div className="flex items-center justify-between pt-0.5 text-[13px]">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[#475569]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded-[4px] border-slate-300 text-[#0082C8] focus:ring-[#0082C8]"
                  />
                  <span>Remember</span>
                </label>
                <button
                  type="button"
                  className="font-semibold text-[#0082C8] hover:underline"
                  onClick={() => {
                    setForgotPassword(true);
                    login.reset();
                  }}
                >
                  Forgot password?
                </button>
              </div>

              <InlineError error={login.error} />
              <Button
                type="submit"
                block
                loading={login.isPending}
                className="mt-1 h-[48px] min-h-[48px] rounded-[10px] bg-[#0B1B48] text-[15px] font-semibold text-white shadow-sm hover:bg-[#132968]"
              >
                Sign in
              </Button>
            </form>
          )}
        </main>

        <footer className="pt-8 text-center text-xs text-[#64748B]">
          © {new Date().getFullYear()} Talentra AI · Admin Control Center
        </footer>
      </div>
    </div>
  );
}
