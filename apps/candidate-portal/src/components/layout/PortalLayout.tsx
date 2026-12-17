import { useTranslation } from "react-i18next";
import { Link, Outlet, useLocation, useMatch, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useApplications, useLogout, useMe, useNotifications, useProfile } from "@/api/hooks";
import { Bell, LogOut } from "@/components/ui/icons";
import { Avatar } from "@/components/ui/misc";
import { useRealtime } from "@/hooks/useRealtime";
import { pullSharedAdminState } from "@/lib/sharedStateSync";
import { TalentraLogo } from "./BrandMark";
import { Footer } from "./Footer";
import { useTenantCtx } from "./TenantContext";

export function PortalLayout() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const me = useMe("candidate");
  const navigate = useNavigate();
  const location = useLocation();
  const logout = useLogout("candidate");
  const tenantAppMatch = useMatch("/:tenant/applications/:appId/*");
  const rootAppMatch = useMatch("/applications/:appId/*");
  const appMatch = tenantAppMatch ?? rootAppMatch;
  const basePrefix = location.pathname.startsWith(`/${tenant.slug}/`) ? `/${tenant.slug}` : "";
  const apps = useApplications(tenant.slug);
  const activeAppId = appMatch?.params.appId || apps.data?.[0]?.id;
  const myAppTo = activeAppId ? `${basePrefix}/applications/${activeAppId}` : `${basePrefix}/applications`;
  const isMyAppActive = Boolean(appMatch) || location.pathname === `${basePrefix}/applications`;
  const notifications = useNotifications(tenant.slug, Boolean(me.data));
  const [, setNotifVersion] = useState(0);

  useEffect(() => {
    void pullSharedAdminState(tenant.slug);
    const onFocus = () => void pullSharedAdminState(tenant.slug);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [tenant.slug]);

  useEffect(() => {
    const onUpdate = () => setNotifVersion((v) => v + 1);
    window.addEventListener("storage", onUpdate);
    window.addEventListener("bh_application_updated", onUpdate);
    return () => {
      window.removeEventListener("storage", onUpdate);
      window.removeEventListener("bh_application_updated", onUpdate);
    };
  }, []);

  const localUnread = (() => {
    try {
      const rawEv = localStorage.getItem("bh_application_events");
      if (!rawEv) return 0;
      const parsedEv = JSON.parse(rawEv);
      if (!Array.isArray(parsedEv)) return 0;
      const rawRead = localStorage.getItem("bh_read_notifications");
      const readSet = new Set(rawRead ? JSON.parse(rawRead) : []);
      const userEmail = me.data?.email?.toLowerCase();
      return parsedEv.filter(
        (item: any) =>
          (!userEmail || !item.email || item.email.toLowerCase() === userEmail) &&
          item.event?.id &&
          !readSet.has(item.event.id),
      ).length;
    } catch {
      return 0;
    }
  })();

  const unread = (notifications.data?.pages[0]?.unread ?? 0) + localUnread;
  useRealtime(tenant.slug, Boolean(me.data));

  const profile = useProfile(tenant.slug);
  const candidateName =
    [profile.data?.profile?.firstName, profile.data?.profile?.lastName].filter(Boolean).join(" ") ||
    profile.data?.displayName ||
    me.data?.displayName ||
    me.data?.email;

  return (
    <div
      className="flex min-h-screen flex-col text-[#1d2a4a]"
      style={{
        background:
          "radial-gradient(60% 420px at 0 0, rgba(211,232,242,0.67), transparent), radial-gradient(50% 380px at 100% 0, rgba(213,240,241,0.67), transparent), #f5f7f9",
      }}
    >
      <header className="sticky top-0 z-20 border-b border-[#e3e8ef] bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-[1160px] items-center justify-between gap-4 px-6">
          <Link to={myAppTo} className="flex items-center gap-2.5 no-underline">
            <TalentraLogo height={28} />
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              to={myAppTo}
              className={`rounded-full px-4 py-2 text-[13.5px] font-semibold no-underline transition-colors ${
                isMyAppActive
                  ? "bg-[#eaf4f9] text-[#146592]"
                  : "text-[#5d6985] hover:bg-[#f5f7f9] hover:text-[#0f1b3d]"
              }`}
            >
              My application
            </Link>
            <Link
              to={`${basePrefix}/notifications`}
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[#e3e8ef] bg-white text-[#5d6985] transition hover:border-[#1a77a7] hover:text-[#1a77a7]"
              aria-label={unread ? t("common.notificationsUnread", { count: unread }) : t("common.notifications")}
            >
              <Bell size={18} />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-[#1a77a7] px-1 text-[11px] font-bold text-white">
                  {unread}
                </span>
              )}
            </Link>
            <Link
              to={`${basePrefix}/profile`}
              aria-label={t("common.myProfile")}
              className="flex items-center gap-2 rounded-full border border-[#e3e8ef] bg-white py-1 pl-1 pr-3 text-[13.5px] font-semibold text-[#0f1b3d] no-underline transition hover:border-[#1a77a7]"
            >
              <Avatar name={candidateName} />
              {candidateName && <span className="hidden max-w-[140px] truncate sm:inline">{candidateName}</span>}
            </Link>
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e3e8ef] bg-white text-[#5d6985] transition hover:border-[#c2362f] hover:text-[#c2362f]"
              aria-label={t("common.signOut")}
              onClick={() => {
                const jobLink = sessionStorage.getItem("bh_candidate_job_link");
                logout.mutate(undefined, {
                  onSuccess: () =>
                    navigate(jobLink ? `/signin?${new URLSearchParams({ returnTo: jobLink })}` : "/", { replace: true }),
                });
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col gap-6 px-6 py-7">
        <div key={location.pathname} className="rise flex flex-col gap-6">
          <Outlet />
        </div>
      </main>
      <Footer />
    </div>
  );
}
