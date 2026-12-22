import { candidateLoginSchema, returnToSchema } from "@verity/shared";
import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useCandidateForgotPassword, useCandidateLogin, useJob, useMe } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { PageLoader } from "@/components/ui/feedback";
import { ApiError } from "@/lib/api";
import { applyBrand } from "@/lib/brand";
import { RegisterForm } from "./RegisterForm";
import "./SignInPage.css";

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

  if (me.isPending) return <PageLoader />;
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
    <div className="cl-page">
      <section className="cl-panel" aria-label="About this role">
        <div>
          <h1>
            Make your next move <em>clearer.</em>
          </h1>
          <p className="cl-sub">
            Discover roles that fit, track your progress, and get ready for what’s next.
          </p>
        </div>
        <LeftJobContext jobRef={jobRef} />
      </section>

      <main className={`cl-side${mode === "register" ? " cl-side-reg" : ""}`}>
        {mode === "register" ? (
          <RegisterForm
            tenantSlug={tenant.slug || undefined}
            logoSrc={TALENTRA_LOGO}
            onDone={() => {
              // Straight to the job they came for; otherwise to the profile page to add their details.
              const target = destination();
              const profilePath = tenant.slug ? `/${tenant.slug}/profile` : "/profile";
              navigate(target === defaultPath ? `${profilePath}?welcome=1` : target, { replace: true });
            }}
            onSignIn={() => switchMode("signin")}
          />
        ) : mode === "signin" ? (
          <form className="cl-form" onSubmit={handleLogin} noValidate>
            <img className="cl-logo" src={TALENTRA_LOGO} alt={tenant.name || "Talentra AI"} />
            <h3>Candidate Sign In</h3>
            <p className="cl-lead">
              Sign in to track your applications, complete assessments, and review offers.
            </p>
            <label htmlFor="cl-id">Username or email</label>
            <div className="cl-field">
              <input
                ref={idRef}
                id="cl-id"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="your.username"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (error) setError("");
                }}
                className={error ? "bad" : undefined}
                required
              />
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21a8 8 0 0 1 16 0" />
              </svg>
            </div>
            <div className="cl-pw-label">
              <label htmlFor="cl-pw">Password</label>
              <button type="button" className="cl-link" onClick={() => switchMode("forgot")}>
                Forgot password?
              </button>
            </div>
            <div className="cl-field">
              <input
                id="cl-pw"
                name="password"
                type={showPw ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError("");
                }}
                className={error ? "bad" : undefined}
                aria-describedby="cl-err"
                required
              />
              <button
                type="button"
                className="cl-eye"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "Hide password" : "Show password"}
              >
                <EyeIcon off={showPw} />
              </button>
            </div>
            <p className="cl-msg" id="cl-err" role="alert">
              {error}
            </p>
            <button className="cl-go" type="submit" disabled={login.isPending}>
              {login.isPending ? (
                "Signing in…"
              ) : (
                <>
                  Sign in <span aria-hidden="true">→</span>
                </>
              )}
            </button>
            <p className="cl-switch">
              New here?{" "}
              <button type="button" onClick={() => switchMode("register")}>
                Create an account
              </button>
            </p>
          </form>
        ) : (
          <form className="cl-form" onSubmit={handleForgot} noValidate>
            <img className="cl-logo" src={TALENTRA_LOGO} alt={tenant.name || "Talentra AI"} />
            <button className="cl-back" type="button" onClick={() => switchMode("signin")}>
              ‹ Back to sign in
            </button>
            <h3>Reset your password</h3>
            {forgotSent ? (
              <p className="cl-lead" role="status">
                If an account matches <b>{identifier.trim()}</b>, we’ve emailed a link to reset the password. It also
                reminds you of your username. The link works for 30 minutes.
              </p>
            ) : (
              <>
                <p className="cl-lead">Enter your username or email and we’ll email you a reset link.</p>
                <label htmlFor="cl-id">Username or email</label>
                <div className="cl-field">
                  <input
                    ref={idRef}
                    id="cl-id"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (error) setError("");
                    }}
                    className={error ? "bad" : undefined}
                    required
                  />
                </div>
                <p className="cl-msg" role="alert">
                  {error}
                </p>
                <button className="cl-go" type="submit" disabled={forgot.isPending}>
                  {forgot.isPending ? "Sending…" : "Email me a reset link"}
                </button>
              </>
            )}
          </form>
        )}
      </main>
    </div>
  );
}
