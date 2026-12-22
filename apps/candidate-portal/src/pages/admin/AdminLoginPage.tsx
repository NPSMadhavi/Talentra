import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminPasswordLogin, useRequestAdminPasswordReset } from "@/api/hooks";
import type { AdminCompanyChoice } from "@verity/shared";
import { InlineError, Notice } from "@/components/ui/feedback";
import { ApiError } from "@/lib/api";
import "../auth/AuthScreen.css";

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
    <section className="auth-screen admin screen-enter">
      <div className="photo">
        <img
          src="https://images.pexels.com/photos/3183150/pexels-photo-3183150.jpeg?auto=compress&cs=tinysrgb&w=1600"
          alt=""
          onError={(e) => e.currentTarget.remove()}
        />
        <img
          src="https://images.pexels.com/photos/3184291/pexels-photo-3184291.jpeg?auto=compress&cs=tinysrgb&w=1600"
          alt=""
          onError={(e) => e.currentTarget.remove()}
        />
        <div className="caption">
          <h2>Run your hiring from one place</h2>
          <div className="steps">
            <span>Screen</span>
            <span>Interview</span>
            <span>Offer</span>
          </div>
        </div>
      </div>

      <div className="side">
        <button
          type="button"
          className="back-btn"
          onClick={() => navigate("/choose-access")}
          aria-label="Back to Choose your access"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
          <span>Back</span>
        </button>

        <img
          className="card-brand"
          src="/talentra-logo-transparent.png"
          alt="Talentra AI"
        />

        <h1>{forgotPassword ? "Reset password" : "Welcome, admin"}</h1>
        <p className="auth-lead">
          {forgotPassword
            ? "Enter your administrator email and we’ll send a reset link."
            : "Sign in to manage your hiring."}
        </p>

        {forgotPassword ? (
          <form className="auth-form" onSubmit={handleResetRequest}>
            {resetSent ? (
              <Notice tone="ok">
                If an administrator account matches this email, a password reset link will be sent shortly.
              </Notice>
            ) : (
              <div className="field">
                <label htmlFor="admin-email">Email</label>
                <div className="input-wrap">
                  <svg
                    className="input-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m3 7 9 6 9-6" />
                  </svg>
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
                    required
                  />
                </div>
              </div>
            )}

            <InlineError error={reset.error} />

            {!resetSent && (
              <button
                type="submit"
                className="submit-btn"
                disabled={reset.isPending}
              >
                {reset.isPending ? "Sending…" : "Send reset link"}
              </button>
            )}

            <div className="text-center">
              <button
                type="button"
                className="forgot"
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
          <form className="auth-form" onSubmit={handleLogin}>
            <div className="field">
              <label htmlFor="admin-email">Email</label>
              <div className="input-wrap">
                <svg
                  className="input-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3 7 9 6 9-6" />
                </svg>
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
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="admin-password">Password</label>
              <div className="input-wrap has-toggle">
                <svg
                  className="input-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="4" y="11" width="16" height="9" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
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
                  required
                />
                <button
                  type="button"
                  className="toggle-pw"
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {companyChoices.length > 0 && (
              <div className="field">
                <label htmlFor="admin-company">Company</label>
                <select
                  id="admin-company"
                  value={selectedCompanyId}
                  onChange={(event) => setSelectedCompanyId(event.target.value)}
                  required
                  className="h-[58px] w-full rounded-[12px] border border-[#D5DFEC] bg-white px-4 text-[16.5px] text-[#0C1B46] outline-none transition focus:border-[#3438A8]"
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

            <div className="form-opts">
              <label className="remember">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me</span>
              </label>

              <button
                type="button"
                className="forgot"
                onClick={() => {
                  setForgotPassword(true);
                  login.reset();
                }}
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              className="submit-btn"
              disabled={login.isPending || (companyChoices.length > 0 && !selectedCompanyId)}
            >
              {login.isPending ? "Signing in…" : "Sign in as admin"}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
