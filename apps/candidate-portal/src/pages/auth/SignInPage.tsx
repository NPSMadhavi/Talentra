import { candidateLoginSchema, returnToSchema } from "@verity/shared";
import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useCandidateForgotPassword, useCandidateLogin, useJob, useMe } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { PageLoader } from "@/components/ui/feedback";
import { ApiError } from "@/lib/api";
import { applyBrand } from "@/lib/brand";
import { RegisterForm } from "./RegisterForm";
import "./AuthScreen.css";

const TALENTRA_LOGO = "/talentra-logo-transparent.png";

function LeftJobContext({ jobRef }: { jobRef: string | null }) {
  const tenant = useTenantCtx();
  const job = useJob(tenant.slug, jobRef || "");

  if (!jobRef) {
    return (
      <div className="cl-apply">
        <small>Welcome to {tenant.name || "Talentra AI"}</small>
        <h2>Candidate Portal</h2>
        <span>Track applications · Complete assessments · Review offers</span>
      </div>
    );
  }

  if (job.isPending) {
    return (
      <div className="cl-apply">
        <small>You’re applying for</small>
        <div className="mt-2 h-8 w-56 animate-pulse rounded-lg bg-white/15" />
      </div>
    );
  }

  if (job.isError || !job.data) {
    return (
      <div className="cl-apply">
        <small>Candidate Portal</small>
        <h2>{tenant.name || "Talentra AI"}</h2>
        <span>Sign in to access your application</span>
      </div>
    );
  }

  const meta = [job.data.location, job.data.employmentType].filter(Boolean).join(" · ");

  return (
    <div className="cl-apply">
      <small>You’re applying for</small>
      <h2>{job.data.title}</h2>
      {meta && <span>{meta}</span>}
    </div>
  );
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (!err) return "";
  if (err instanceof ApiError) {
    if (err.code === "rate_limit_exceeded") return err.serverMessage ?? "Too many attempts. Please wait a few minutes and try again.";
    if (err.code === "network") return "Can’t reach the server. Check your connection and try again.";
    return err.serverMessage ?? fallback;
  }
  return fallback;
}

type Mode = "signin" | "register" | "forgot";

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  );
}

export function SignInPage() {
  const tenant = useTenantCtx();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const me = useMe();
  const login = useCandidateLogin();
  const forgot = useCandidateForgotPassword();

  const [mode, setMode] = useState<Mode>(params.get("mode") === "register" ? "register" : "signin");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const idRef = useRef<HTMLInputElement>(null);

  const forceReauth = params.get("reauth") === "1";
  const rawReturnTo = params.get("returnTo") ?? "";
  const defaultPath = tenant.slug ? `/${tenant.slug}/applications` : "/applications";
  const parsed = returnToSchema.safeParse(rawReturnTo || defaultPath);
  const returnTo = parsed.success ? parsed.data : defaultPath;
  const pathMatch =
    /(?:^|\/)apply\/([^/?#]+)/.exec(rawReturnTo) ||
    /(?:^|\/)apply\/([^/?#]+)/.exec(returnTo) ||
    /(?:^|\/)apply\/([^/?#]+)/.exec(window.location.pathname);
  const jobRef =
    params.get("job") ||
    params.get("jobRef") ||
    params.get("ref") ||
    (pathMatch ? decodeURIComponent(pathMatch[1]!) : null);
  const destination = () =>
    returnTo && returnTo !== "/" && returnTo !== "/signin" ? returnTo : jobRef ? `/apply/${encodeURIComponent(jobRef)}` : defaultPath;

  useEffect(() => {
    if (jobRef) {
      sessionStorage.setItem("bh_candidate_job_link", `/apply/${encodeURIComponent(jobRef)}`);
    }
  }, [jobRef]);

  useEffect(() => {
    applyBrand(tenant.brandColor || "#008EC4");
    document.title = tenant.name ? `${tenant.name} · Candidate Sign In` : "Candidate Sign In | Talentra AI";
  }, [tenant.brandColor, tenant.name]);

  useEffect(() => {
    if (mode !== "register") idRef.current?.focus();
  }, [mode]);

  if (me.data && !forceReauth) {
    const target = destination();
    if (window.location.pathname !== target) {
      return <Navigate to={target} replace />;
    }
  }

  const switchMode = (m: Mode) => {
    setMode(m);
    setError("");
    setForgotSent(false);
    login.reset();
    forgot.reset();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = candidateLoginSchema.safeParse({ identifier, password });
    if (!valid.success) {
      setError(valid.error.issues[0]?.message ?? "Enter your username and password.");
      return;
    }
    setError("");
    try {
      await login.mutateAsync({ ...valid.data, tenant: tenant.slug || undefined });
      navigate(destination(), { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to sign in. Please try again."));
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setError("Enter your username or email address.");
      return;
    }
    setError("");
    try {
      await forgot.mutateAsync({ identifier: identifier.trim(), tenant: tenant.slug || undefined });
      setForgotSent(true);
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to send the reset link. Please try again."));
    }
  };

  return (
    <section className="auth-screen candidate screen-enter">
      <div className="photo">
        <img
          src="https://images.pexels.com/photos/3182804/pexels-photo-3182804.jpeg?auto=compress&cs=tinysrgb&w=1600"
          alt=""
          onError={(e) => e.currentTarget.remove()}
        />
        <img
          src="https://images.pexels.com/photos/3182772/pexels-photo-3182772.jpeg?auto=compress&cs=tinysrgb&w=1600"
          alt=""
          onError={(e) => e.currentTarget.remove()}
        />
        <div className="caption">
          <h2>Your next role starts here</h2>
          <div className="steps">
            <span>Apply</span>
            <span>Assessment</span>
            <span>Interview</span>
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
          src={TALENTRA_LOGO}
          alt={tenant.name || "Talentra AI"}
        />

        {mode === "register" ? (
          <RegisterForm
            tenantSlug={tenant.slug || undefined}
            logoSrc={TALENTRA_LOGO}
            onDone={() => {
              const target = destination();
              const profilePath = tenant.slug ? `/${tenant.slug}/profile` : "/profile";
              navigate(target === defaultPath ? `${profilePath}?welcome=1` : target, { replace: true });
            }}
            onSignIn={() => switchMode("signin")}
          />
        ) : mode === "signin" ? (
          <>
            <h1>Welcome, candidate</h1>
            <p className="auth-lead">Sign in to follow your application.</p>
            <form className="auth-form" onSubmit={handleLogin} noValidate>
              <div className="field">
                <label htmlFor="cl-id">Email</label>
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
                    ref={idRef}
                    id="cl-id"
                    name="username"
                    type="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="you@email.com"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (error) setError("");
                    }}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="cl-pw">Password</label>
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
                    id="cl-pw"
                    name="password"
                    type={showPw ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError("");
                    }}
                    aria-describedby="cl-err"
                    required
                  />
                  <button
                    type="button"
                    className="toggle-pw"
                    onClick={() => setShowPw((v) => !v)}
                  >
                    {showPw ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {error && (
                <p className="text-[14px] font-medium text-red-600" id="cl-err" role="alert">
                  {error}
                </p>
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
                  onClick={() => switchMode("forgot")}
                >
                  Forgot password?
                </button>
              </div>

              <button className="submit-btn" type="submit" disabled={login.isPending}>
                {login.isPending ? "Signing in…" : "Sign in as candidate"}
              </button>

              <p className="text-center text-[14px] text-[#566078]">
                New here?{" "}
                <button
                  type="button"
                  className="forgot"
                  onClick={() => switchMode("register")}
                >
                  Create an account
                </button>
              </p>
            </form>
          </>
        ) : (
          <>
            <h1>Reset your password</h1>
            {forgotSent ? (
              <p className="auth-lead" role="status">
                If an account matches <b>{identifier.trim()}</b>, we’ve emailed a link to reset the password. It also
                reminds you of your username. The link works for 30 minutes.
              </p>
            ) : (
              <>
                <p className="auth-lead">Enter your username or email and we’ll email you a reset link.</p>
                <form className="auth-form" onSubmit={handleForgot} noValidate>
                  <div className="field">
                    <label htmlFor="cl-id">Email</label>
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
                        ref={idRef}
                        id="cl-id"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder="you@email.com"
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          if (error) setError("");
                        }}
                        required
                      />
                    </div>
                  </div>
                  {error && (
                    <p className="text-[14px] font-medium text-red-600" role="alert">
                      {error}
                    </p>
                  )}
                  <button className="submit-btn" type="submit" disabled={forgot.isPending}>
                    {forgot.isPending ? "Sending…" : "Email me a reset link"}
                  </button>
                  <div className="text-center">
                    <button type="button" className="forgot" onClick={() => switchMode("signin")}>
                      Back to sign in
                    </button>
                  </div>
                </form>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
