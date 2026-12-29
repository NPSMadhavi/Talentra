import { Navigate, useParams } from "react-router-dom";
import { useTenantCtx } from "@/components/layout/TenantContext";

/** Redirects to the main application overview, avoiding duplicate interview detail screens. */
export function InterviewPage() {
  const tenant = useTenantCtx();
  const { appId = "" } = useParams();
  return <Navigate to={tenant?.slug ? `/${tenant.slug}/applications/${appId}` : `/applications/${appId}`} replace />;
}
