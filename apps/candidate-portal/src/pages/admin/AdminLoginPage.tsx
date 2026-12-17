import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminPasswordLogin, useRequestAdminPasswordReset } from "@/api/hooks";
import type { AdminCompanyChoice } from "@verity/shared";
import { TalentraLogo } from "@/components/layout/BrandMark";
import { Button } from "@/components/ui/Button";
import { InlineError, Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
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
    // Common /admin login: company resolved from master DB by admin email.
    login.mutate(
      { email, password, ...(selectedCompanyId ? { companyId: selectedCompanyId } : {}) },
      {
        onSuccess: () => {
          // All company admins land on the shared dashboard URL; tenant DB/branding is resolved server-side.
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
    <div className="grid min-h-screen grid-cols-1 bg-white p-3 text-ink lg:grid-cols-[1.06fr_1fr] lg:p-4">
      {/* Left Blue Showcase Panel */}
      <aside className="relative hidden flex-col justify-start overflow-hidden rounded-[22px] bg-[linear-gradient(145deg,#1A73D9_0%,#0B55A8_55%,#07397A_100%)] p-10 text-white lg:flex lg:h-[calc(100vh-2rem)] xl:p-11">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-24 h-[380px] w-[380px] rounded-full border border-white/10"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-[360px]">
          <TalentraLogo height={26} />
          <h2 className="font-display text-[36px] font-bold leading-[1.12] tracking-[-0.02em] text-white xl:text-[40px]">
            One place for your hiring team
          </h2>
          <p className="mt-3 max-w-[330px] text-[13.5px] leading-[1.55] text-white/85">
            Sign in to manage your company’s hiring workflow.
          </p>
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
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setSelectedCompanyId("");
                      login.reset();
                    }}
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
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setSelectedCompanyId("");
                    login.reset();
                  }}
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
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setSelectedCompanyId("");
                      login.reset();
                    }}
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

              {companyChoices.length > 0 && (
                <Field label={<span className="text-[13px] font-semibold text-[#334155]">Company</span>} htmlFor="admin-company">
                  <select
                    id="admin-company"
                    value={selectedCompanyId}
                    onChange={(event) => setSelectedCompanyId(event.target.value)}
                    required
                    className="h-[48px] w-full rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[15px] text-ink focus:border-[#0082C8] focus:outline-none"
                  >
                    <option value="">Select a company</option>
                    {companyChoices.map((company) => (
                      <option key={company.id} value={company.id}>{company.name}</option>
                    ))}
                  </select>
                </Field>
              )}

              {login.error instanceof ApiError && login.error.code === "company_selection_required" ? (
                <Notice tone="info">Select your company to continue.</Notice>
              ) : (
                <InlineError error={login.error} />
              )}

              <div className="flex justify-end pt-0.5 text-[13px]">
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

              <Button
                type="submit"
                block
                loading={login.isPending}
                disabled={companyChoices.length > 0 && !selectedCompanyId}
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
