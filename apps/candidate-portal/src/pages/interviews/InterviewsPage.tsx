import type { InterviewRoundDto } from "@verity/shared";
import { Navigate, useParams } from "react-router-dom";
import { useTenantCtx } from "@/components/layout/TenantContext";

export function canJoin(r: InterviewRoundDto, now = Date.now()) {
  return (
    r.status === "SCHEDULED" &&
    Boolean(r.joinOpensAt) &&
    new Date(r.joinOpensAt!).getTime() <= now &&
    (!r.joinClosesAt || new Date(r.joinClosesAt).getTime() >= now)
  );
}

/** Redirects to the main application overview, which already handles interview booking and joining. */
export function InterviewsPage() {
  const tenant = useTenantCtx();
  const { appId = "" } = useParams();
  return <Navigate to={tenant?.slug ? `/${tenant.slug}/applications/${appId}` : `/applications/${appId}`} replace />;
}
