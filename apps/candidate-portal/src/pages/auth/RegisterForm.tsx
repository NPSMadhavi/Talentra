import { zodResolver } from "@hookform/resolvers/zod";
import { candidateRegisterSchema, type CandidateRegisterInput } from "@verity/shared";
import { useState } from "react";
import { Controller, useForm, type FieldPath } from "react-hook-form";
import { z } from "zod";
import { useCandidateRegister } from "@/api/hooks";
import {
  EducationEditor,
  PersonalDetailFields,
  ProfessionalDetailFields,
  emptyEducation,
  type ProfileForm,
} from "@/components/profile/ProfileDetailFields";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { InlineError } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { ApiError } from "@/lib/api";

const formSchema = candidateRegisterSchema
  .extend({ confirmPassword: z.string().min(1, "Re-enter your password") })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords don’t match", path: ["confirmPassword"] });
type RegisterValues = z.infer<typeof formSchema>;
type Key = FieldPath<RegisterValues>;

const STEPS: { title: string; hint: string; fields: Key[] }[] = [
  { title: "Account", hint: "Choose how you’ll sign in", fields: ["username", "email", "password", "confirmPassword"] },
  {
    title: "Personal details",
    hint: "Tell us about yourself",
    fields: ["firstName", "lastName", "phone", "dateOfBirth", "gender", "city", "addressLine", "state", "country", "postalCode"],
  },
  {
    title: "Education & experience",
    hint: "Your qualifications and current work",
    fields: ["education", "experience", "noticePeriod", "currentCompany", "currentDesignation", "skills", "linkedinUrl", "portfolioUrl"],
  },
];

const stepOf = (field: string) => {
  const root = field.split(".")[0];
  const i = STEPS.findIndex((s) => s.fields.some((f) => f === root));
  return i < 0 ? 0 : i;
};

export function RegisterForm({ tenantSlug, onDone, onSignIn }: { tenantSlug?: string; onDone: () => void; onSignIn: () => void }) {
  const [step, setStep] = useState(0);
  const [showPw, setShowPw] = useState(false);
  const register = useCandidateRegister();
  const form = useForm<RegisterValues>({
    resolver: zodResolver(formSchema),
    mode: "onTouched",
    defaultValues: {
      username: "",
      email: "",
      password: "",
      confirmPassword: "",
      firstName: "",
      lastName: "",
      phone: "",
      city: "",
      dateOfBirth: "",
      addressLine: "",
      state: "",
      country: "India",
      postalCode: "",
      currentCompany: "",
      currentDesignation: "",
      skills: [],
      linkedinUrl: "",
      portfolioUrl: "",
      education: [emptyEducation()],
    },
  });
  const { formState, register: reg, control } = form;
  const err = (k: keyof RegisterValues) => formState.errors[k]?.message as string | undefined;
  const profileForm = form as unknown as ProfileForm;
  const last = step === STEPS.length - 1;

  const next = async () => {
    if (await form.trigger(STEPS[step]!.fields, { shouldFocus: true })) setStep((s) => s + 1);
  };

  const submit = form.handleSubmit(async ({ confirmPassword: _c, ...values }) => {
    try {
      await register.mutateAsync({ ...(values as CandidateRegisterInput), tenant: tenantSlug });
      onDone();
    } catch (e) {
      if (!(e instanceof ApiError)) return;
      const fieldErrors: [string, string][] = [];
      if (e.code === "username_taken") fieldErrors.push(["username", e.serverMessage ?? "That username is already taken."]);
      if (e.code === "email_taken") fieldErrors.push(["email", e.serverMessage ?? "This email already has an account."]);
      for (const [k, msgs] of Object.entries(e.fields ?? {})) if (msgs?.[0]) fieldErrors.push([k, msgs[0]]);
      if (fieldErrors.length) {
        for (const [k, m] of fieldErrors) form.setError(k as Key, { type: "server", message: m });
        setStep(Math.min(...fieldErrors.map(([k]) => stepOf(k))));
        register.reset();
      }
    }
  });

  return (
    <form className="cl-form cl-reg" onSubmit={last ? submit : (e) => (e.preventDefault(), void next())} noValidate>
      <h3>Create your account</h3>
      <p className="cl-lead">Register once with a username and password, then apply and track everything here.</p>

      <ol className="cl-steps" aria-label="Registration steps">
        {STEPS.map((s, i) => (
          <li key={s.title} className={i === step ? "on" : i < step ? "done" : undefined} aria-current={i === step ? "step" : undefined}>
            <span>{i < step ? "✓" : i + 1}</span>
            {s.title}
          </li>
        ))}
      </ol>
      <p className="cl-step-hint">{STEPS[step]!.hint}</p>

      <div className="cl-reg-body">
        {step === 0 && (
          <div className="grid gap-4">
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
        )}

        {step === 1 && (
          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name *" htmlFor="r-first" error={err("firstName")}>
                <Input id="r-first" autoComplete="given-name" {...reg("firstName")} aria-invalid={!!err("firstName")} />
              </Field>
              <Field label="Last name *" htmlFor="r-last" error={err("lastName")}>
                <Input id="r-last" autoComplete="family-name" {...reg("lastName")} aria-invalid={!!err("lastName")} />
              </Field>
              <Field label="Mobile number *" htmlFor="r-phone" error={err("phone")}>
                <Controller
                  name="phone"
                  control={control}
                  render={({ field }) => (
                    <PhoneInput id="r-phone" value={field.value} onChange={field.onChange} onBlur={field.onBlur} hasError={!!err("phone")} />
                  )}
                />
              </Field>
              <Field label="Current city *" htmlFor="r-city" error={err("city")}>
                <Input id="r-city" autoComplete="address-level2" placeholder="e.g. Hyderabad" {...reg("city")} aria-invalid={!!err("city")} />
              </Field>
            </div>
            <PersonalDetailFields form={profileForm} required />
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-6">
            <section className="grid gap-3">
              <h4 className="cl-sub-h">Education *</h4>
              <EducationEditor form={profileForm} />
            </section>
            <section className="grid gap-3">
              <h4 className="cl-sub-h">Experience</h4>
              <ProfessionalDetailFields form={profileForm} />
            </section>
          </div>
        )}
      </div>

      <InlineError error={register.error} />

      <div className="cl-reg-nav">
        {step > 0 ? (
          <button type="button" className="cl-ghost" onClick={() => setStep((s) => s - 1)}>
            ‹ Back
          </button>
        ) : (
          <span />
        )}
        <button className="cl-go" type="submit" disabled={register.isPending}>
          {last ? (register.isPending ? "Creating account…" : "Create account") : "Continue"} {!register.isPending && <span aria-hidden="true">→</span>}
        </button>
      </div>

      <p className="cl-switch">
        Already registered?{" "}
        <button type="button" onClick={onSignIn}>
          Sign in
        </button>
      </p>
    </form>
  );
}
