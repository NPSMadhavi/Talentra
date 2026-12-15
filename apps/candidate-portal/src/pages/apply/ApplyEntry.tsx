import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { ApiError } from "@/lib/api";
import { useMe, useStartApplication } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { ErrorState, PageLoader } from "@/components/ui/feedback";

/** Landing point for the company's Apply link: /:tenant/apply/:jobRef */
export function ApplyEntry() {
  const tenant = useTenantCtx();
  const { jobRef = "" } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useMe();
  const start = useStartApplication(tenant.slug);
  const started = useRef(false);
  const startMutateRef = useRef(start.mutate);
  startMutateRef.current = start.mutate;
  const [startError, setStartError] = useState<unknown>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);

  useEffect(() => {
    if (jobRef) {
      sessionStorage.setItem("bh_candidate_job_link", `/apply/${encodeURIComponent(jobRef)}`);
    }
  }, [jobRef]);

  useEffect(() => {
    if (!me.data || !jobRef || !tenant.slug || started.current) return;
    started.current = true;

    startMutateRef.current(jobRef, {
      onSuccess: (r) => {
        navigate(
          r.stage === "DRAFT"
            ? `/applications/${r.id}/apply/details`
            : `/applications/${r.id}`,
          { replace: true }
        );
      },
      onError: setStartError,
    });
  }, [me.data?.id, jobRef, navigate, retryAttempt, tenant.slug]);

  if (me.isPending) return <PageLoader />;
  if (!me.data) {
    const returnTo = `/apply/${encodeURIComponent(jobRef)}`;
    return <Navigate to={`/signin?${new URLSearchParams({ returnTo })}`} replace />;
  }
  if (startError) {
    const errCode = startError instanceof ApiError ? startError.code : "";
    const errStatus = startError instanceof ApiError ? startError.status : 0;
    if (
      errStatus === 401 ||
      errStatus === 403 ||
      errCode === "email_not_verified" ||
      errCode === "unauthenticated" ||
      errCode === "unauthorized"
    ) {
      const returnTo = `/apply/${encodeURIComponent(jobRef)}`;
      return <Navigate to={`/signin?${new URLSearchParams({ returnTo, reauth: "1" })}`} replace />;
    }
    return (
      <main className="page py-16">
        <ErrorState
          error={startError}
          onRetry={() => {
            started.current = false;
            start.reset();
            setStartError(null);
            setRetryAttempt((attempt) => attempt + 1);
          }}
        />
      </main>
    );
  }

  return (
    <div className="flex min-h-[50vh] items-center justify-center text-ink-muted" role="status">
      {t("apply.starting")}
    </div>
  );
}
