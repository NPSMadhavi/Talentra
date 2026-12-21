import { zodResolver } from "@hookform/resolvers/zod";
import { candidateRegisterSchema } from "@verity/shared";
import { useState } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { z } from "zod";
import { useCandidateRegister } from "@/api/hooks";
import { InlineError } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { ApiError } from "@/lib/api";

const formSchema = candidateRegisterSchema
  .extend({ confirmPassword: z.string().min(1, "Re-enter your password") })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords don’t match", path: ["confirmPassword"] });
type RegisterValues = z.infer<typeof formSchema>;

/** Account only: personal details, education and experience are added later on the profile page. */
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
  const register = useCandidateRegister();
  const form = useForm<RegisterValues>({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    defaultValues: { firstName: "", lastName: "", username: "", email: "", password: "", confirmPassword: "" },
  });
  const { formState, register: reg } = form;
  const err = (k: keyof RegisterValues) => formState.errors[k]?.message as string | undefined;

  const submit = form.handleSubmit(async ({ confirmPassword: _c, ...values }) => {
    try {
      await register.mutateAsync({ ...values, tenant: tenantSlug });
      onDone();
    } catch (e) {
      if (!(e instanceof ApiError)) return;
      const fieldErrors: [string, string][] = [];
      if (e.code === "username_taken") fieldErrors.push(["username", e.serverMessage ?? "That username is already taken."]);
      if (e.code === "email_taken") fieldErrors.push(["email", e.serverMessage ?? "This email already has an account."]);
      for (const [k, msgs] of Object.entries(e.fields ?? {})) if (msgs?.[0]) fieldErrors.push([k, msgs[0]]);
      if (fieldErrors.length) {
        for (const [k, m] of fieldErrors) form.setError(k as FieldPath<RegisterValues>, { type: "server", message: m });
        register.reset();
      }
    }
  });

  return (
    <form className="cl-form cl-reg" onSubmit={submit} noValidate>
      <img className="cl-logo" src={logoSrc} alt="Talentra AI" />
      <h3>Create your account</h3>
      <p className="cl-lead">
        Just the basics to get started. You can add your personal details, education and experience on your profile page.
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
        <Field label="Email address *" htmlFor="r-email" hint="We’ll send interview and offer updates here" error={err("email")}>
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

      <InlineError error={register.error} />

      <button className="cl-go" type="submit" disabled={register.isPending}>
        {register.isPending ? "Creating account…" : "Create account"} {!register.isPending && <span aria-hidden="true">→</span>}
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
