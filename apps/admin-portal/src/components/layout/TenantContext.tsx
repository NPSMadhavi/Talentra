import type { TenantPublic } from "@verity/shared";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, tp } from "@/lib/api";
import { applyBrand } from "@/lib/brand";

export type TenantAdminInfo = TenantPublic & {
  eligibilityThreshold: number;
};

export const DEFAULT_TENANT: TenantAdminInfo = {
  slug: "talentra",
  name: "Talentra AI",
  logoUrl: null,
  brandColor: "#008EC4",
  careersUrl: null,
  privacyNoticeUrl: null,
  termsUrl: null,
  supportEmail: "hr@talentra.ai",
  timezone: "Asia/Kolkata",
  talentPoolMonths: 12,
  eligibilityThreshold: 60,
};

type TenantContextValue = {
  tenant: TenantAdminInfo;
  setTenantSlug: (slug: string) => void;
  isLoading: boolean;
};

const TenantContext = createContext<TenantContextValue>({
  tenant: DEFAULT_TENANT,
  setTenantSlug: () => {},
  isLoading: false,
});

export function useTenant() {
  return useContext(TenantContext);
}

const STORAGE_KEY = "talentra_admin_tenant_slug";

function readStoredSlug() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function TenantProvider({ children }: { children: ReactNode }) {
  // Common /admin login: tenant is resolved dynamically after auth (or from local storage).
  const [currentSlug, setCurrentSlug] = useState<string>(readStoredSlug());
  const [tenant, setTenant] = useState<TenantAdminInfo>(DEFAULT_TENANT);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      // If we don't know the tenant yet (before login), keep a neutral branded shell.
      if (!currentSlug) {
        setTenant(DEFAULT_TENANT);
        applyBrand(DEFAULT_TENANT.brandColor);
        document.title = `${DEFAULT_TENANT.name} — Admin`;
        return;
      }

      setIsLoading(true);
      try {
        const data = await api<TenantAdminInfo>(tp(currentSlug, "/admin/settings"));
        if (active && data) {
          setTenant({ ...DEFAULT_TENANT, ...data });
          applyBrand(data.brandColor || DEFAULT_TENANT.brandColor);
          document.title = `${data.name} — Admin Dashboard`;
          try {
            localStorage.setItem(STORAGE_KEY, data.slug);
          } catch {
            // ignore
          }
        }
      } catch {
        // Fallback to public tenant info or default
        try {
          const pub = await api<TenantPublic>(tp(currentSlug));
          if (active && pub) {
            setTenant({ ...DEFAULT_TENANT, ...pub });
            applyBrand(pub.brandColor || DEFAULT_TENANT.brandColor);
            document.title = `${pub.name} — Admin Dashboard`;
          }
        } catch {
          if (active) {
            setTenant({ ...DEFAULT_TENANT, slug: currentSlug });
            applyBrand(DEFAULT_TENANT.brandColor);
            document.title = `${DEFAULT_TENANT.name} — Admin Dashboard`;
          }
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [currentSlug]);

  const changeTenantSlug = (newSlug: string) => {
    const normalized = newSlug.trim().toLowerCase();
    setCurrentSlug(normalized);
    try {
      if (normalized) localStorage.setItem(STORAGE_KEY, normalized);
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return (
    <TenantContext.Provider value={{ tenant, setTenantSlug: changeTenantSlug, isLoading }}>
      {children}
    </TenantContext.Provider>
  );
}
