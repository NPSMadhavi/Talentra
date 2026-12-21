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

const TALENTRA_LOGO_DATA_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAoAAAABnCAYAAACQE/MwAAAQAElEQVR4AexdB2AVN9Ke0e57z92mdwgE0nu9tEvvAQKEJJBGyqVXUu5Sf6ddem8HaQRCrwECKdQEkhAChI7B9I6Nu1/bXen/tM/PuDwbG0zJnYW+lVYajUajkTS7axtBByh0Jkp4qMvpzR5/5vFD//nhh0f3/WroiTd/NeK0K198q8ulTz5/02XPvtDniudevPXKZ1++7cp04LnXbr9SI/0V3O/C5S+8ctsVz79261XP//vWzi+80ueK9Jf7dAaufP7ft1z1wss3X/XCqzd3fu7fN12Z/uqNVzz30k2Xpb984+XPv3SDi+eQunjlhqvSX+6tccWzL/S+FLjsuZd6Xfbc87Hx7AvXX/Fseu8IXkAKgF63r4QXXu0NGXpf8fwrvTSufOHV6zGe67u89mb3W8d9f6bGjeMmnnnjyHGATieeecPoSWdpXD9g6IW6bddX3+595ctv3Hj1a+/cdNWrb93ctQSdX3vzpi6vvHlD51de79UV/Vz52mu3dH3lzTu6vfjarV1fePmO7s++cNbpl1+ecoCmuL7beg3Ua6BeA/UaqNdAvQYOUg3sNwfw9KaJzfrcc8/fer/zyQ0XvDPw6W0vfvLp9DPuGj654bHjJxjNvpsYipvyi5UwbUWbY0dmHn7G56sOPeOzVR3P/HRlp7/1X9HxjP4ZR54ewWF/67/ysNM/zeiEe6QrDzsD+dM+XYF0+WFnfLbyiLM+W374GZ+h/vMVnU7/fMVhp36+/MjTv8g4/NQvVxx1xhcrj/zblxmH/22AiyP/NgBlX6486vQvlx955oDlR5w5YMXRZw9YefRZAzJwn3Hk2Uhj4Kizvlp+7DlfLj/6nC9XHH2mi+VHgdcxZ325oiJQngGsPObMAasA5L/KOOasr5Z1OHnYz2HPzJ8tz8xfQ/Ezf5VJAFJK+Ok3GT9TY15yi+9XHXvWwIwjTxuYefQZXy0/4tSvVh15+oAVRwFIMZYBGUec9lXG4ScNXH70qV+tPOr0L1Yde1q/NUef2m/Zcad+tLXtIUMEmSdSfajXQL0G6jVQSQP1BfUaqNfA/7IG9pkDqIj4prvvbnrVw0/c0OPdLz6m//tq4k/Hdh47xXPoF/Pi2760vNUxvVc1O+LcFQ0OP2pZQvvWK72tG2aazRLXilTPak72rKZEY5WKd7GaEoxMGccu3LIEkanLVAKvduJ5tUK9Ey8y7bgIJPIMGk4yMwVgJBuZZrK5xkiJQKQaa8xUc40n1VxrpnhWG0me1ZzoWS0SPWtwv9ZM9az1pHjXelLLw4t7L8rjAF2P/BpfqldjLdJMM9GbaZRB5N6zykj0ZIoE7yqgtN5M8mR6kk0t12pfirk6Lg1INVd7Uwzcu1jlSTYyjARjBcUbGSJeZHA8uSCkKo4yVBxnsM9YacSbKz0J5irpE8ss5oVseDJDtlco3nh4s0YLqT7Ua6BeA/UaqNdAvQbqNVCvgTIaqHMH8BGi+O7PvHLRuS+/+8myk6/4bf5xV371Q1L7exYmtThlfVKD5lmpad78RJ8qMlgFhVSSpBKOo0xHKqEs3Ichnq1IOIq4BMpRrBzSIIm6MmBpKUAKspUBeg0GX9IgR7ECX5IkkBJoybEUKYvcVOc10C8RyjVkWFEUurwsdHv0jf6UC9SJEjBStx2hfRQqmgdvBjR/nVaELte0JdC8diGsWPPTdRK6iYJtrSciIaErQ5ERp9jwKREH+AS1ys3K8M2Y8tSAAQPyQBgz1hfWa6BeA/UaqNdAvQbqNfC/qYE6dQBve/bZM2a/8p9Pl7Q5csSitqfcNc9Ia79FkCj2eOA2KQQJwBFSNglyiFiSEhZJM0wOIA2UkYFyiKU0InmGa8gS77Okm1MCeYE8wzVS4KSISaFdBLpdBGhDBNdQOagHSIFfTEToSfcpmRh8YwESkAvQRFNGnsHbTdE+2ieh311goigNyjVNFBgL6byuj4K1GkpR0hbtCXJVAsauZWGMn4SXiAQ3Dlh0mDRG/n3IV7NQUB/rNVCvgXoN1GugXgNlNVCfr9cAwfPZey30vPvuVhe8M+DjaS1PGre02dE3rPG2aJBvw1URUgr2IGMy3tvhXR+RfnHFjkFSl5NJCiA4Zdp5IzhQxEoRoZg18HYLeUUO2koXCsVK4MqAlh55PQpdBr8QfHU5WETqlcJbwShc3kIpN9X96LxGNA/eqCOl22oQeEXTaB738PlI+2I6lSoil051mQYxRhAD0TqdlodCA1kKcCQFvi5IRvLoV8tWEcySBDxGJWxij0MGPOMGO7bMbzBrysB0QmNwrY/1GqjXQL0G6jVQr4F6DdRroKwGtAtV9r7W+fP6Pn7VoqMvmPhrkyPv2ZjQrKlfmMqR+tMrWEmDJXw45Ti4gUekkBAucG7g1SjSn2U1CE5ZFLrO9Vu0Q1RCq9vA0dHODxqBEk6RLivTjCTobfTjII2Wu3zAQ9O6QL0C4FCShs5rlIgFx025IJdYgQbdOZEUn5OVcpQLkkqiPwVZUUnamdMsSPe9O0AfDIAFafHAAikTs1kK0o4w6akRxHizx4w3l8RULpSMUSFV4OcN2ETFQUoqDDiN1q18bvSQAavK0dff1GugrAbq8/UaqNdAvQbqNfA/rQGxp6NfctRR3rOfffOZ1Yf+/cuNya1PCNtSRfwjOFgMv8l1WMqyh6vE8N1EBLjWvmuwgLcF5rqDEkiksVD6Gg/1u8trz1JD86+pVBgLhqj2FBxtT6pGPVZw/3a1wWtIYTN5LUmmtLhF1sYZs199fvIugvpcvQbqNVCvgXoN1GugXgP1GohoIHoV0Uxt0hFvvx1/U5/73p/f/ujntyS1aBxwvHgJpfBSC84M3kjF5KUdnho6O+Xal3XuXEcOtejGZVUxRZUbK5bv7l6ilYbmX7a/inmQ1W2EYK5e9oIrPp/rd5RhD3Fa7o5NjdYuf4r1d+G9YFnftF4D9Rqo10C9Buo1UK+B/24N1NoBfPjh9LQ3zAZfLmve6a6AkSikDCnWP9gHxw+OB7GowFI7OPpn7Gqqx4pOWE3aoW/3jWI0xedZiiJaVl0apY2mUdqKfZc6hHA/ZQm0vPDjcIdPucjgc6wrS8W2JfcKfURRUuQm7qdc9KtTt6CGF61aic/ZBhVQG9s/5ufXX/6jhk3ryeo1UK+B/0kN1A+6XgP1GqjXAFEFb616lbzd85H4X1u3e2uFp/m1FI5TTHB7cDEdO3ZD7Z2AJGal6zhV+DyrHSz4UDHpKxbCWYKjpan3FypKUOYe46BYKEOyj7KMbk2DuWl+zvoWi376Ct3od5lI6mO9Buo1UK+Beg3Ua6BeA/UaiK2B2jiAPOSQRg+sSml1m9+ThHd+JrGD5nA3bPfPj1TowHX+KpRFb6ty2aL1NU7BSDuCNaavIaHmWRnKdThr8ooOYrl+r05r2GXNyOBtg1D/4rP2vZFFoiiFJbXetOm9iR/1n++W7eZSX12vgXoN1GugXgP1GqjXwMGrgXPOOafFSSed1f1vZ176jzPPvfye8y+85olzL7zmyTP+ftVDfzvr4jtO+9uFt5xw0lk3nHXWuRd37nzNVWeccdldp/3tgruPPfaUDlWMik866fTjOnQ6/qpDDjn23LZtj20AD64K0grF5z//Vvf1HU5+JteTRMowlGMQSYo4JAruoPs6ELduqn/RoyRfysZ1hnShdl8ARj6KUqIaZHQbTeam4KHz+xsOvMMIiPQP4EWhZYrClYnhNLqZ0gvjE3kUbqEqUaJ7U/mi/c0I9FgFiJkEuhe4NXBnYBJa7dy2pMfh4j9UH+o1UK+Beg3Ua6BeA1VroL7mL6KBpKSk5pu2+29Ykpl1z5/Lt/b+feHmHn8szLr6z2Xbui5YuvmKJSu2d16xcuvlcAc6+nwJJ69c57952dpg3+KwtydCfMVhXnLJJU1yCunWDdvkbTl+89bk5LizRUWiWPd3PvPioRsatHmuKCk5GfXwR+C1oFfkS6IqSZGwfvdVcq+Tip96QbKH0eWGtmVT3O5BZAhfG1TdRUQWsKuaBE6g+3k4FgW8ODhxsWoqlek+8KZPCSabMW3SJOHxcZqVX9Bw/eoXHrm2b7BSm/qCeg3Ua6BeA/UaqNdAvQbqNVCvgXoN1GugXgP1GqjXwP+CBv6Z8dZbqVn5BQ2yduY7uQUFjXJ3Fta2+X8zA/UaqNdAvQbqNVCvgXoN1GugXgP1GqjXQL0G6jVQr4F6DfzPaYBZ/f9vAAD//6t5qZAAAABJRU5ErkJggg==";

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
          <span className="cl-brand">
            <img src={TALENTRA_LOGO_DATA_URI} alt="Talentra AI" />
          </span>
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
            logoSrc={TALENTRA_LOGO_DATA_URI}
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
            <img className="cl-logo" src={TALENTRA_LOGO_DATA_URI} alt={tenant.name || "Talentra AI"} />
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
            <img className="cl-logo" src={TALENTRA_LOGO_DATA_URI} alt={tenant.name || "Talentra AI"} />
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
