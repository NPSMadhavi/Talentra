import { useTranslation } from "react-i18next";
import { initials } from "@/lib/format";
import { useTenantCtx } from "./TenantContext";

export function TalentraLogo({ height = 34, className = "" }: { height?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        viewBox="0 0 44 36"
        style={{ height, width: "auto" }}
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Top cyan slanted bar */}
        <path d="M5 4h32c2.2 0 3.2 2.1 1.7 3.9l-3.4 4.1c-.8.9-1.9 1.5-3.2 1.5H2c-1.8 0-2.6-2-1.4-3.4L3.2 5.4C3.7 4.5 4.3 4 5 4z" fill="#00A8CE" />
        {/* Navy slanted stem */}
        <path d="M16 15.5h11.5c1.1 0 1.8 1.1 1.3 2.1l-6.6 14.5c-.6 1.2-1.8 1.9-3.1 1.9h-6.8c-1.2 0-2-1.2-1.5-2.3l4.1-14.9c.2-.8.7-1.3 1.1-1.3z" fill="#0B1F4D" />
      </svg>
      <span
        style={{ fontSize: Math.round(height * 0.62) }}
        className="font-display font-extrabold tracking-tight leading-none text-[#0B1F4D] inline-flex items-baseline"
      >
        <span>Talentra</span>
        <span className="ml-1.5 text-[#00A8CE]">AI</span>
        <sup className="ml-0.5 text-[0.38em] font-bold text-[#0B1F4D] -top-[0.9em]">™</sup>
      </span>
    </span>
  );
}

export function BrandMark({ sub: _sub, size = 32 }: { sub?: string; size?: number }) {
  const tenant = useTenantCtx();
  return (
    <span className="flex items-center gap-3">
      {tenant.logoUrl ? (
        <img src={tenant.logoUrl} alt={tenant.name} width={size} height={size} className="rounded-[10px] object-contain" />
      ) : (
        <TalentraLogo height={Math.max(28, size)} />
      )}
    </span>
  );
}

export function PoweredBy() {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
      <svg width="14" height="14" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#007EA7" />
        <path d="M9 11l7 11 7-11" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {t("common.poweredBy")}
    </span>
  );
}
