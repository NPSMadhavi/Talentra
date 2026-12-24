import { Navigate, useParams } from "react-router-dom";
import { useTenantCtx } from "@/components/layout/TenantContext";

/** Redirects to the main application overview, which already handles assessments. */
export function AssessmentsPage() {
  const tenant = useTenantCtx();
  const { appId = "" } = useParams();
  return <Navigate to={tenant?.slug ? `/${tenant.slug}/applications/${appId}` : `/applications/${appId}`} replace />;
}
