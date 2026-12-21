import { candidatePasswordSchema } from "@verity/shared";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useCandidateResetPassword } from "@/api/hooks";
import { ApiError } from "@/lib/api";
import "./SignInPage.css";

/** Landing page for the emailed candidate password-reset link: /reset-password?token=…&t=<company> */
export function CandidateResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const tenantSlug = params.get("t") ?? undefined;
  const reset = useCandidateResetPassword();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [doneUser, setDoneUser] = useState<string | null | undefined>(undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = candidatePasswordSchema.safeParse(password);
    if (!valid.success) return setError(valid.error.issues[0]?.message ?? "Choose a stronger password.");
    if (password !== confirm) return setError("Passwords don’t match.");
    setError("");
    try {
      const res = await reset.mutateAsync({ token, password, tenantSlug });
      setDoneUser(res.username);
    } catch (err) {
      setError(err instanceof ApiError && err.serverMessage ? err.serverMessage : "This reset link is invalid or has expired. Request a new one.");
    }
  };

  return (
    <div className="cl-page" style={{ gridTemplateColumns: "1fr" }}>
      <main className="cl-side">
        {doneUser !== undefined ? (
          <div className="cl-form" role="status">
            <h3>Password updated</h3>
            <p className="cl-lead">
              {doneUser ? (
                <>
                  Sign in with your username <b>{doneUser}</b> and your new password.
                </>
              ) : (
                <>Sign in with your email address and your new password.</>
              )}
            </p>
            <Link className="cl-go" to="/signin">
              Go to sign in <span aria-hidden="true">→</span>
            </Link>
          </div>
        ) : !token ? (
          <div className="cl-form">
            <h3>Link incomplete</h3>
            <p className="cl-lead">Open the full link from your email, or request a new one from the sign-in page.</p>
            <Link className="cl-go" to="/signin">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form className="cl-form" onSubmit={submit} noValidate>
            <h3>Choose a new password</h3>
            <p className="cl-lead">Use at least 8 characters, with a letter and a number.</p>
            <label htmlFor="np">New password</label>
            <div className="cl-field">
              <input id="np" type={show ? "text" : "password"} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={error ? "bad" : undefined} />
            </div>
            <label htmlFor="np2" style={{ marginTop: 16 }}>
              Confirm new password
            </label>
            <div className="cl-field">
              <input id="np2" type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={error ? "bad" : undefined} />
            </div>
            <label className="cl-check" style={{ marginTop: 12 }}>
              <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password
            </label>
            <p className="cl-msg" role="alert">
              {error}
            </p>
            <button className="cl-go" type="submit" disabled={reset.isPending}>
              {reset.isPending ? "Saving…" : "Save new password"}
            </button>
            <p className="cl-switch">
              <Link to="/signin" className="cl-link">
                Back to sign in
              </Link>
            </p>
          </form>
        )}
      </main>
    </div>
  );
}
