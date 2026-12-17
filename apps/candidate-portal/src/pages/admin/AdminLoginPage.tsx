import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminPasswordLogin, useRequestAdminPasswordReset } from "@/api/hooks";
import type { AdminCompanyChoice } from "@verity/shared";
import { TalentraLogo } from "@/components/layout/BrandMark";
import { Button } from "@/components/ui/Button";
import { InlineError, Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { ApiError } from "@/lib/api";

const TEAM_HERO_IMG =
  "https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&crop=faces&q=82&w=1400";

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

export function AdminLoginPage() {
  const navigate = useNavigate();
  const login = useAdminPasswordLogin();
  const reset = useRequestAdminPasswordReset();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    <div className="grid min-h-screen grid-cols-1 bg-white text-[#0B1233] lg:h-screen lg:overflow-hidden lg:grid-cols-[0.88fr_1.12fr]">
      {/* Left Sign-In Form Panel */}
      <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-white px-8 py-8 sm:px-14 lg:min-h-0 lg:h-full lg:px-16 lg:py-9">
        {/* Subtle bottom-left geometric accent */}
        <div
          className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rotate-45 rounded-3xl bg-[#E8F4FA]/80"
          aria-hidden="true"
        />

        {/* Top-left Brand Mark */}
        <header className="relative z-10">
          <TalentraLogo height={44} />
        </header>

        {/* Centered Form */}
        <main className="relative z-10 mx-auto my-auto w-full max-w-[460px] py-4">
          <span className="inline-flex items-center rounded-full bg-[#DFF2FA] px-4 py-1.5 text-[13.5px] font-semibold text-[#007EA7]">
            Admin sign in
          </span>

          <h1 className="mt-4 font-display text-[36px] font-extrabold leading-[1.1] tracking-[-0.025em] text-[#0B1233] xl:text-[42px]">
            {forgotPassword ? "Reset password" : "Welcome back"}
          </h1>
          <p className="mt-2 text-[16px] leading-relaxed text-[#5B6478]">
            {forgotPassword
              ? "Enter your administrator email and we’ll send a reset link."
              : "Sign in to manage your hiring workspace."}
          </p>

          {forgotPassword ? (
            <form className="mt-7 flex flex-col gap-5" onSubmit={handleResetRequest}>
              {resetSent ? (
                <Notice tone="ok">
                  If an administrator account matches this email, a password reset link will be sent shortly.
                </Notice>
              ) : (
                <Field
                  label={<span className="text-[14.5px] font-semibold text-[#0B1233]">Email address</span>}
                  htmlFor="admin-email"
                >
                  <Input
                    id="admin-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setSelectedCompanyId("");
                      login.reset();
                    }}
                    className="!min-h-[54px] h-[54px] rounded-[12px] border-[#CBD5E1] bg-[#F4F7FA] px-4 text-[15.5px] focus:bg-white"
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
                  className="mt-1 h-[54px] min-h-[54px] rounded-[12px] bg-[#007EA7] text-[16px] font-semibold text-white hover:bg-[#00688B]"
                >
                  Send reset link
                </Button>
              )}
              <Button
                type="button"
                variant="text"
                className="self-center text-[14.5px] font-semibold text-[#007EA7]"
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
            <form className="mt-7 flex flex-col gap-5" onSubmit={handleLogin}>
              <Field
                label={<span className="text-[14.5px] font-semibold text-[#0B1233]">Email address</span>}
                htmlFor="admin-email"
              >
                <Input
                  id="admin-email"
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setSelectedCompanyId("");
                    login.reset();
                  }}
                  className="!min-h-[54px] h-[54px] rounded-[12px] border-[#CBD5E1] bg-[#F4F7FA] px-4 text-[15.5px] focus:bg-white"
                  required
                />
              </Field>

              <Field
                label={<span className="text-[14.5px] font-semibold text-[#0B1233]">Password</span>}
                htmlFor="admin-password"
              >
                <div className="relative">
                  <Input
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
                    className="!min-h-[54px] h-[54px] rounded-[12px] border-[#CBD5E1] bg-[#F4F7FA] px-4 pr-12 text-[15.5px] focus:bg-white"
                    required
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-4 flex items-center text-slate-500 hover:text-[#007EA7] cursor-pointer"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    <EyeToggleIcon open={showPassword} />
                  </button>
                </div>
              </Field>

              {companyChoices.length > 0 && (
                <Field
                  label={<span className="text-[14.5px] font-semibold text-[#0B1233]">Company</span>}
                  htmlFor="admin-company"
                >
                  <select
                    id="admin-company"
                    value={selectedCompanyId}
                    onChange={(event) => setSelectedCompanyId(event.target.value)}
                    required
                    className="h-[54px] w-full rounded-[12px] border border-[#CBD5E1] bg-[#F4F7FA] px-4 text-[15.5px] text-[#0B1233] focus:border-[#007EA7] focus:bg-white focus:outline-none"
                  >
                    <option value="">Select a company</option>
                    {companyChoices.map((company) => (
                      <option key={company.id} value={company.id}>
                        {company.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              {login.error instanceof ApiError && login.error.code === "company_selection_required" ? (
                <Notice tone="info">Select your company to continue.</Notice>
              ) : (
                <InlineError error={login.error} />
              )}

              <div className="flex justify-end text-[14px]">
                <button
                  type="button"
                  className="font-semibold text-[#007EA7] hover:underline cursor-pointer"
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
                className="mt-1 h-[54px] min-h-[54px] rounded-[12px] bg-[#007EA7] text-[16px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(0,126,167,0.45)] hover:bg-[#00688B]"
              >
                Sign in
              </Button>
            </form>
          )}
        </main>

        <footer className="relative z-10 text-center text-[13px] text-[#64748B]">
          © {new Date().getFullYear()} Talentra AI &nbsp;|&nbsp; Admin Control Center
        </footer>
      </div>

      {/* Right Blue Showcase Panel */}
      <div className="hidden lg:flex lg:h-full">
        <aside className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-l-[38px] bg-[linear-gradient(150deg,#062D54_0%,#045683_48%,#00A9CF_100%)] text-white shadow-xl">
          {/* Subtle glowing arcs */}
          <div
            className="pointer-events-none absolute -right-28 -top-24 h-[380px] w-[380px] rounded-full border border-cyan-300/20"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -right-12 top-10 h-[320px] w-[320px] rounded-full border border-cyan-200/15"
            aria-hidden="true"
          />

          <div className="relative z-10 px-12 pt-12 xl:px-14 xl:pt-14">
            <h2 className="font-display text-[40px] font-extrabold leading-[1.1] tracking-[-0.025em] text-white xl:text-[48px]">
              Great teams start with
              <br />
              <span className="text-[#1EE0FF]">great hiring.</span>
            </h2>
            <p className="mt-3 max-w-[460px] text-[16.5px] leading-relaxed text-white/85">
              Manage every step of recruitment in one place.
            </p>
          </div>

          {/* Arched Team Photo Showcase */}
          <div className="relative z-10 mt-5 min-h-0 flex-1 overflow-hidden pt-2">
            <div className="relative h-full w-full overflow-hidden rounded-t-[320px] border-t-[4px] border-[#1EE0FF]/85 shadow-[0_-10px_40px_rgba(30,224,255,0.22)]">
              <img
                src={TEAM_HERO_IMG}
                alt="Hiring team collaborating around a laptop"
                className="h-full w-full object-cover object-center"
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
