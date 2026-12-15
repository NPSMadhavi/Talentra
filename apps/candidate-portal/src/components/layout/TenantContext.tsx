import type { TenantPublic } from "@verity/shared";
import { createContext, useContext, useEffect, useMemo } from "react";
import { Outlet, useParams } from "react-router-dom";
import { useTenant } from "@/api/hooks";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { applyBrand } from "@/lib/brand";

export const DEFAULT_TENANT: TenantPublic = {
  slug: "talentra",
  name: "Talentra AI",
  logoUrl: null,
  brandColor: "#008EC4",
  careersUrl: null,
  privacyNoticeUrl: null,
  termsUrl: null,
  supportEmail: null,
  timezone: "Asia/Kolkata",
  talentPoolMonths: 12,
};

const TenantCtx = createContext<TenantPublic | null>(null);

export function useTenantCtx(): TenantPublic {
  const t = useContext(TenantCtx);
  return t ?? DEFAULT_TENANT;
}

/** Loads the company from the URL (/:tenant/...) and applies its branding. */
export function TenantLayout() {
  const { tenant: slug = "" } = useParams();
  const q = useTenant(slug);
  const tenant = useMemo(() => {
    if (!q.data) return q.data;
    if (q.data.slug === DEFAULT_TENANT.slug || q.data.slug === "brutallyhired") {
      const color =
        !q.data.brandColor || q.data.brandColor.toLowerCase() === "#007ea7"
          ? DEFAULT_TENANT.brandColor
          : q.data.brandColor;
      return { ...q.data, slug: DEFAULT_TENANT.slug, name: DEFAULT_TENANT.name, brandColor: color };
    }
    return q.data;
  }, [q.data]);

  useEffect(() => {
    if (tenant) {
      applyBrand(tenant.brandColor);
      document.title = tenant.name;
    }
  }, [tenant]);

  if (q.isPending) return <PageLoader />;
  if (q.isError) {
    if (slug === "talentra" || slug === "brutallyhired" || slug === "hexacheme" || !slug) {
      return (
        <TenantCtx.Provider value={DEFAULT_TENANT}>
          <Outlet />
        </TenantCtx.Provider>
      );
    }
    return (
      <main className="page py-16">
        <ErrorState error={q.error} />
      </main>
    );
  }
  if (!tenant) return <PageLoader />;
  return (
    <TenantCtx.Provider value={tenant}>
      <Outlet />
    </TenantCtx.Provider>
  );
}
