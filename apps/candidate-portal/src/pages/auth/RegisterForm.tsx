import { zodResolver } from "@hookform/resolvers/zod";
import { candidateAccountSchema } from "@verity/shared";
import { useEffect, useRef, useState } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { z } from "zod";
import { useCandidateRegister, useCandidateRegisterCode } from "@/api/hooks";
import { InlineError } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { ApiError } from "@/lib/api";

const formSchema = candidateAccountSchema
  .extend({ confirmPassword: z.string().min(1, "Re-enter your password") })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords don’t match", path: ["confirmPassword"] });
type RegisterValues = z.infer<typeof formSchema>;

const RESEND_SECONDS = 30;

/**
 * Account only (name, username, email, password), then the email is verified with a 6-digit code
 * on this same panel. Personal details, education and experience are added later on the profile page.
 */
export function RegisterForm({
  tenantSlug,
  logoSrc,
  onDone,
  onSignIn,
}: {
  tenantSlug?: string;
  logoSrc: string;
  onDone: () => void;
  onSignIn: () => void;
}) {
  const [showPw, setShowPw] = useState(false);
  const [phase, setPhase] = useState<"details" | "verify">("details");
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [sentTo, setSentTo] = useState("");
  const codeRef = useRef<HTMLInputElement | null>(null);
  const sendCode = useCandidateRegisterCode();
  const register = useCandidateRegister();
  const form = useForm<RegisterValues>({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    defaultValues: { firstName: "", lastName: "", username: "", email: "", password: "", confirmPassword: "" },
  });
  const { formState, register: reg } = form;
  const err = (k: keyof RegisterValues) => formState.errors[k]?.message as string | undefined;

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (phase === "verify") codeRef.current?.focus();
  }, [phase]);

  /** Show server problems with the account details on the details step. */
  const applyServerErrors = (e: unknown) => {
    if (!(e instanceof ApiError)) return false;
    const fieldErrors: [string, string][] = [];
    if (e.code === "username_taken") fieldErrors.push(["username", e.serverMessage ?? "That username is already taken."]);
    if (e.code === "email_taken") fieldErrors.push(["email", e.serverMessage ?? "This email already has an account."]);
    for (const [k, msgs] of Object.entries(e.fields ?? {})) if (k !== "code" && msgs?.[0]) fieldErrors.push([k, msgs[0]]);
    if (!fieldErrors.length) return false;
    for (const [k, m] of fieldErrors) form.setError(k as FieldPath<RegisterValues>, { type: "server", message: m });
    setPhase("details");
    return true;
  };

  const requestCode = async () => {
    const { firstName, username, email } = form.getValues();
    setCodeError("");
    try {
      const r = await sendCode.mutateAsync({ firstName, username, email, tenant: tenantSlug });
      setSentTo(r.email);
      setCode("");
      setResendIn(RESEND_SECONDS);
      setPhase("verify");
      sendCode.reset();
    } catch (e) {
      if (applyServerErrors(e)) sendCode.reset();
    }
  };

  const onDetails = form.handleSubmit(() => requestCode());

  const onVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setCodeError("Enter the 6-digit code from the email.");
      return;
    }
    setCodeError("");
    const { confirmPassword: _c, ...values } = form.getValues();
    try {
      await register.mutateAsync({ ...values, code, tenant: tenantSlug });
      onDone();
    } catch (err) {
      if (err instanceof ApiError && (err.code === "code_incorrect" || err.code === "code_invalid_or_expired")) {
        setCodeError(err.serverMessage ?? "That code isn’t right.");
        register.reset();
        return;
      }
      if (applyServerErrors(err)) register.reset();
    }
  };

  if (phase === "verify") {
    return (
      <form className="cl-form cl-reg" onSubmit={onVerify} noValidate>
        <img className="cl-logo" src={logoSrc} alt="Talentra AI" />
        <h3>Verify your email</h3>
        <p className="cl-lead">
          We sent a 6-digit code to <b>{sentTo}</b>. Enter it below to create your account.
        </p>
        <div className="cl-verify-box">
          <label htmlFor="r-code" className="sr-only">
            Verification code
          </label>
          <input
            ref={codeRef}
            id="r-code"
            className={`cl-code${codeError ? " bad" : ""}`}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="••••••"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
              if (codeError) setCodeError("");
            }}
            aria-invalid={!!codeError}
            aria-describedby="r-code-err"
          />
          <p className="cl-msg" id="r-code-err" role="alert">
            {codeError}
          </p>
        </div>

        <InlineError error={register.error ?? sendCode.error} />

        <button className="cl-go" type="submit" disabled={register.isPending || code.length !== 6}>
          {register.isPending ? "Creating account…" : "Verify & create account"} {!register.isPending && <span aria-hidden="true">→</span>}
        </button>

        <div className="cl-verify-row">
          <button type="button" onClick={() => setPhase("details")}>
            ‹ Change details
          </button>
          <button type="button" disabled={resendIn > 0 || sendCode.isPending} onClick={() => void requestCode()}>
            {sendCode.isPending ? "Sending…" : resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className="cl-form cl-reg" onSubmit={onDetails} noValidate>
      <img className="cl-logo" src={logoSrc} alt="Talentra AI" />
      <h3>Create your account</h3>
      <p className="cl-lead">
        Just the basics to get started. We’ll email you a code to verify your address. You can add your personal
        details, education and experience on your profile page.
      </p>

      <div className="grid gap-4 text-left">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name *" htmlFor="r-first" error={err("firstName")}>
            <Input id="r-first" autoComplete="given-name" {...reg("firstName")} aria-invalid={!!err("firstName")} />
          </Field>
          <Field label="Last name *" htmlFor="r-last" error={err("lastName")}>
            <Input id="r-last" autoComplete="family-name" {...reg("lastName")} aria-invalid={!!err("lastName")} />
          </Field>
        </div>
        <Field label="Username *" htmlFor="r-username" hint="4–30 characters: letters, numbers, . _ -" error={err("username")}>
          <Input id="r-username" autoComplete="username" autoCapitalize="none" spellCheck={false} {...reg("username")} aria-invalid={!!err("username")} />
        </Field>
        <Field label="Email address *" htmlFor="r-email" hint="We’ll send a verification code here" error={err("email")}>
          <Input id="r-email" type="email" autoComplete="email" inputMode="email" {...reg("email")} aria-invalid={!!err("email")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password *" htmlFor="r-password" hint="8+ characters, with a letter and a number" error={err("password")}>
            <Input id="r-password" type={showPw ? "text" : "password"} autoComplete="new-password" {...reg("password")} aria-invalid={!!err("password")} />
          </Field>
          <Field label="Confirm password *" htmlFor="r-confirm" error={err("confirmPassword")}>
            <Input id="r-confirm" type={showPw ? "text" : "password"} autoComplete="new-password" {...reg("confirmPassword")} aria-invalid={!!err("confirmPassword")} />
          </Field>
        </div>
        <label className="cl-check">
          <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} /> Show password
        </label>
      </div>

      <InlineError error={sendCode.error} />

      <button className="cl-go" type="submit" disabled={sendCode.isPending}>
        {sendCode.isPending ? "Sending code…" : "Continue"} {!sendCode.isPending && <span aria-hidden="true">→</span>}
      </button>

      <p className="cl-switch">
        Already registered?{" "}
        <button type="button" onClick={onSignIn}>
          Sign in
        </button>
      </p>
    </form>
  );
}
