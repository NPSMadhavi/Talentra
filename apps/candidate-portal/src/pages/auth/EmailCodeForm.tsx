import { zodResolver } from "@hookform/resolvers/zod";
import { emailCodeRequestSchema } from "@verity/shared";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { useRequestCode, useVerifyCode } from "@/api/hooks";
import { Button } from "@/components/ui/Button";
import { InlineError, Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";

const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/) });

export function EmailCodeForm({
  tenantSlug, fixedEmail, intentId, onDone, sendLabel,
}: { tenantSlug?: string; fixedEmail?: string; intentId?: string; onDone: (returnTo: string | null) => void; sendLabel?: string }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const request = useRequestCode();
  const verify = useVerifyCode();

  const emailForm = useForm<z.infer<typeof emailCodeRequestSchema>>({
    resolver: zodResolver(emailCodeRequestSchema),
    defaultValues: { email: fixedEmail ?? "" },
  });
  const codeForm = useForm<z.infer<typeof codeSchema>>({ resolver: zodResolver(codeSchema), defaultValues: { code: "" } });

  const send = (value: string) =>
    request.mutateAsync({ email: value, tenant: tenantSlug }).then(() => setEmail(value));

  if (!email) {
    return (
      <form className="flex flex-col gap-3.5" onSubmit={emailForm.handleSubmit((v) => send(v.email))} noValidate>
        {!fixedEmail && (
          <Field label={t("auth.emailLabel")} htmlFor="email" error={emailForm.formState.errors.email && t("errors.validation_failed")}>
            <div className="relative">
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                inputMode="email"
                className="h-12 !rounded-full border-slate-200 bg-[#F3F4F6] pl-5 pr-11 text-sm text-ink placeholder:text-slate-400 focus:bg-white"
                {...emailForm.register("email")}
                aria-invalid={!!emailForm.formState.errors.email}
              />
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              >
                <rect width="20" height="16" x="2" y="4" rx="2" />
                <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
              </svg>
            </div>
          </Field>
        )}
        <Button
          type="submit"
          size="lg"
          block
          loading={request.isPending}
          className="h-12 !rounded-full !bg-[#0B1F4D] hover:!bg-[#132E6B] !text-white font-semibold shadow-sm"
        >
          {sendLabel ?? t("auth.sendCode")}
          {!request.isPending && <span aria-hidden="true" className="ml-1">→</span>}
        </Button>
        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          We&apos;ll send a 6-digit code to verify it&apos;s you. No password needed.
        </p>
        <InlineError error={request.error} />
      </form>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={codeForm.handleSubmit((v) => verify.mutateAsync({ email, code: v.code, intentId }).then((r) => onDone(r.returnTo)))}
    >
      <Notice tone="info">{t("auth.codeSent", { email })}</Notice>
      <Field label={t("auth.codeLabel")} htmlFor="code" error={codeForm.formState.errors.code && t("errors.validation_failed")}>
        <Input
          id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="text-center text-xl tracking-[0.4em]"
          {...codeForm.register("code")} aria-invalid={!!codeForm.formState.errors.code}
        />
      </Field>
      <Button type="submit" size="lg" block loading={verify.isPending}>{t("auth.verify")}</Button>
      <InlineError error={verify.error} />
      {resent && <p className="text-xs text-ok-ink" role="status">{t("auth.resent")}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        {!fixedEmail && <Button variant="text" onClick={() => setEmail(null)}>{t("auth.useDifferentEmail")}</Button>}
        <Button variant="text" onClick={() => send(email).then(() => setResent(true))} loading={request.isPending}>{t("auth.resend")}</Button>
      </div>
    </form>
  );
}
