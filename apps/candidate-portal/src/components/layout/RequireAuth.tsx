import { Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import { useMe } from "@/api/hooks";
import { PageLoader } from "@/components/ui/feedback";

export function RequireAuth() {
  const me = useMe("candidate");
  const loc = useLocation();
  if (me.isPending) return <PageLoader />;
  if (!me.data) {
    const savedJobLink = sessionStorage.getItem("bh_candidate_job_link");
    const returnTo = `${loc.pathname}${loc.search}`;
    if (returnTo.includes("/apply/") || returnTo.includes("/applications") || returnTo.includes("/profile") || returnTo.includes("/notifications")) {
      return <Navigate to={`/signin?${new URLSearchParams({ returnTo })}`} replace />;
    }
    if (savedJobLink) {
      return <Navigate to={`/signin?${new URLSearchParams({ returnTo: savedJobLink })}`} replace />;
    }
    return <Navigate to="/signin" replace />;
  }
  return <Outlet />;
}
