import { returnToSchema, type AuthProviderKey } from "@verity/shared";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useJob, useMe } from "@/api/hooks";
import { BrandMark } from "@/components/layout/BrandMark";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { ButtonAnchor } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/feedback";
import { ProviderLogo } from "@/components/ui/icons";
import { oidcStartUrl } from "@/lib/api";
import { applyBrand } from "@/lib/brand";
import { EmailCodeForm } from "./EmailCodeForm";

function LeftJobContext({ jobRef }: { jobRef: string | null }) {
  const tenant = useTenantCtx();
  const job = useJob(tenant.slug, jobRef || "");

  if (!jobRef) {
    return (
      <div className="relative z-10 space-y-1.5">
        <p className="text-xs font-medium text-slate-200/90">Welcome to {tenant.name || "Talentra AI"}</p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-white">
          Candidate Portal
        </h2>
        <p className="text-xs font-medium text-[#6DD5FA]">
          Track applications · Complete assessments · Review offers
        </p>
      </div>
    );
  }

  if (job.isPending) {
    return (
      <div className="relative z-10 space-y-1.5">
        <p className="text-xs font-medium text-slate-200/90">You&apos;re applying for</p>
        <div className="h-8 w-56 animate-pulse rounded-lg bg-white/15" />
      </div>
    );
  }

  if (job.isError || !job.data) {
    return (
      <div className="relative z-10 space-y-1">
        <p className="text-xs font-medium text-slate-200/90">Candidate Portal</p>
        <h2 className="font-display text-2xl font-bold text-white">{tenant.name || "Talentra AI"}</h2>
        <p className="text-xs text-[#6DD5FA]">Sign in to access your application</p>
      </div>
    );
  }

  const meta = [job.data.location, job.data.employmentType].filter(Boolean).join(" · ");

  return (
    <div className="relative z-10 space-y-1.5">
      <p className="text-xs font-medium text-slate-200/90">You&apos;re applying for</p>
      <h2 className="font-display text-3xl sm:text-[34px] font-bold leading-tight text-white">
        {job.data.title}
      </h2>
      {meta && <p className="text-xs font-medium text-[#6DD5FA]">{meta}</p>}
    </div>
  );
}

export function SignInPage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const me = useMe();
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

  useEffect(() => {
    if (jobRef) {
      sessionStorage.setItem("bh_candidate_job_link", `/apply/${encodeURIComponent(jobRef)}`);
    }
  }, [jobRef]);

  useEffect(() => {
    applyBrand(tenant.brandColor || "#008EC4");
    document.title = tenant.name ? `${tenant.name} · Candidate Sign In` : "Candidate Sign In";
  }, [tenant.brandColor, tenant.name]);

  if (me.isPending) return <PageLoader />;
  if (me.data && !forceReauth) {
    const target =
      returnTo && returnTo !== "/" && returnTo !== "/signin"
        ? returnTo
        : jobRef
          ? `/apply/${encodeURIComponent(jobRef)}`
          : defaultPath;

    if (window.location.pathname !== target) {
      return <Navigate to={target} replace />;
    }
  }

  const oidc: AuthProviderKey[] = ["GOOGLE", "MICROSOFT", "LINKEDIN"];

  return (
    <div className="min-h-screen w-full bg-white grid grid-cols-1 lg:grid-cols-2">
      {/* Left Editorial / Job Context Panel */}
      <div className="p-3 sm:p-4 lg:p-5 bg-white flex">
        <aside className="relative w-full min-h-[300px] lg:min-h-[calc(100vh-2.5rem)] rounded-[24px] overflow-hidden bg-[#0B1F4D] text-white flex flex-col justify-between p-8 sm:p-10 lg:p-12 shadow-lg">
          <img
            src="https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1400&q=80"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#0B1F4D]/88 via-[#112B66]/78 to-[#09183E]/92"
          />

          <div className="relative z-10 max-w-md space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.1] tracking-tight text-white">
              Make your next move{" "}
              <span className="italic text-[#00C2FF]">clearer.</span>
            </h1>
            <p className="text-sm sm:text-[15px] leading-relaxed text-slate-200/90 max-w-sm">
              Discover roles that fit, track your progress, and get ready for what&apos;s next.
            </p>
          </div>

          <LeftJobContext jobRef={jobRef} />
        </aside>
      </div>

      {/* Right Sign-In Form Panel */}
      <main className="relative flex min-h-[calc(100vh-2.5rem)] flex-col items-center justify-center bg-white px-8 py-10 sm:px-12 lg:px-16 overflow-hidden">
        {/* Subtle top-right corner geometry */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-bl-[120px] bg-sky-50/80"
        />

        <section className="relative z-10 w-full max-w-[440px] space-y-6" aria-labelledby="signin-h">
          <div className="flex flex-col items-center text-center space-y-3">
            {tenant.careersUrl ? (
              <a href={tenant.careersUrl} className="no-underline">
                <BrandMark />
              </a>
            ) : (
              <BrandMark />
            )}
            <div className="space-y-1.5 pt-1">
              <h2 id="signin-h" className="font-display text-[28px] sm:text-[30px] font-bold tracking-tight text-[#0B1F4D]">
                Candidate Sign In
              </h2>
              <p className="text-[13px] leading-relaxed text-slate-500 max-w-[360px] mx-auto">
                Sign in to track your applications, complete proctored assessments, and review offers.
              </p>
            </div>
          </div>

          {forceReauth && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-center text-xs font-medium text-[#0B4F6C]">
              Sign in with your candidate account to start this application.
            </div>
          )}

          {/* 6-Digit Email Code Flow */}
          <EmailCodeForm
            tenantSlug={tenant.slug || undefined}
            onDone={(r) => navigate(r ?? returnTo, { replace: true })}
          />

          {/* Divider */}
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            <span>or with your email</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          {/* Social / OAuth Sign-In Options */}
          <div className="flex flex-col gap-2.5">
            {oidc.map((p) => (
              <ButtonAnchor
                key={p}
                href={oidcStartUrl(p, returnTo)}
                variant="ghost"
                size="lg"
                block
                icon={<ProviderLogo provider={p} />}
                className="h-11 !justify-center !rounded-full border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-none"
              >
                {p === "GOOGLE"
                  ? "Continue with Google"
                  : p === "MICROSOFT"
                    ? "Continue with Microsoft"
                    : "Continue with LinkedIn"}
              </ButtonAnchor>
            ))}
          </div>

          {(tenant.termsUrl || tenant.privacyNoticeUrl) && (
            <p className="pt-2 text-center text-[11px] leading-relaxed text-slate-400">
              {t("auth.agree")}{" "}
              {tenant.termsUrl && (
                <a href={tenant.termsUrl} target="_blank" rel="noreferrer" className="underline">
                  {t("common.terms")}
                </a>
              )}
              {tenant.termsUrl && tenant.privacyNoticeUrl && ` ${t("auth.and")} `}
              {tenant.privacyNoticeUrl && (
                <a href={tenant.privacyNoticeUrl} target="_blank" rel="noreferrer" className="underline">
                  {t("common.privacyNotice")}
                </a>
              )}
              .
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
