import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { clsx } from "clsx";
import { Alert } from "@/components/ui/icons";

export interface ProctoringToast {
  id: string;
  title: string;
  message: string;
  severity: string;
}

/** Toast state for the bottom-left proctoring dock (same timings as the Round 1 runner). */
export function useProctoringToasts() {
  const [toast, setToast] = useState<ProctoringToast | null>(null);
  const [softBanner, setSoftBanner] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const bannerTimer = useRef<number | null>(null);

  const showToast = useCallback((title: string, message: string, severity = "HIGH") => {
    setToast({ id: `${Date.now()}`, title, message, severity });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 6000);
  }, []);

  const showSoftBanner = useCallback((message: string) => {
    setSoftBanner(message);
    if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
    bannerTimer.current = window.setTimeout(() => setSoftBanner(null), 5000);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
    },
    [],
  );

  return { toast, softBanner, showToast, showSoftBanner, dismiss: () => setToast(null) };
}

/** Bottom-left alert dock, same look as the Round 1 assessment. */
export function ProctoringAlertDock({
  toast,
  softBanner,
  noPersonAlert,
  alertCount,
  maxAlerts,
  consequence = "the assessment stops",
  onDismiss,
}: {
  toast: ProctoringToast | null;
  softBanner: string | null;
  noPersonAlert: string | null;
  alertCount: number;
  maxAlerts: number;
  consequence?: string;
  onDismiss: () => void;
}) {
  if (!toast && !softBanner && !noPersonAlert) return null;
  return createPortal(
    <div role="alert" aria-live="assertive" className="fixed bottom-4 right-4 z-[9998] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
      {noPersonAlert && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 shadow-lg">
          <Alert size={15} className="shrink-0 text-rose-600" />
          <span>{noPersonAlert}</span>
        </div>
      )}
      {softBanner && !toast && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 shadow-lg">
          <Alert size={15} className="shrink-0 text-amber-600" />
          <span>{softBanner}</span>
        </div>
      )}
      {toast && (
        <div
          className={clsx(
            "rounded-2xl border bg-white p-4 shadow-2xl animate-in fade-in slide-in-from-bottom-4",
            toast.severity === "MEDIUM" ? "border-amber-300" : "border-rose-300",
          )}
        >
          <div className="flex items-start gap-3">
            <span
              className={clsx(
                "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                toast.severity === "MEDIUM" ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700",
              )}
            >
              <Alert size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <p className={clsx("text-xs font-bold uppercase tracking-wide", toast.severity === "MEDIUM" ? "text-amber-800" : "text-rose-800")}>
                {toast.title}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-2">{toast.message}</p>
              <p className="mt-1.5 text-[11px] font-semibold text-ink-muted">
                Alerts: {Math.min(alertCount, maxAlerts)}/{maxAlerts} — at {maxAlerts}, {consequence}.
              </p>
            </div>
            <button type="button" onClick={onDismiss} className="text-xs font-semibold text-ink-muted hover:text-ink" aria-label="Dismiss">
              ✕
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
