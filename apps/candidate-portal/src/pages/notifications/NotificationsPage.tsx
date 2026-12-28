import { clsx } from "clsx";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useClearNotifications, useMarkAllRead, useNotifications } from "@/api/hooks";
import { useEventText } from "@/components/journey/eventText";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { Bell } from "@/components/ui/icons";
import { useFormat } from "@/lib/format";

/** View-only notifications for the signed-in candidate. */
export function NotificationsPage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const f = useFormat();
  const text = useEventText();
  const q = useNotifications(tenant.slug);
  const markAll = useMarkAllRead(tenant.slug);
  const clearAll = useClearNotifications(tenant.slug);
  const autoMarkedRef = useRef(false);

  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const unread = q.data?.pages[0]?.unread ?? 0;

  useEffect(() => {
    if (unread > 0 && !autoMarkedRef.current && !markAll.isPending) {
      autoMarkedRef.current = true;
      markAll.mutate();
    }
  }, [unread, markAll]);

  if (q.isPending) return <PageLoader />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[32px]">{t("notifications.title")}</h1>
        <div className="flex items-center gap-3">
          {unread > 0 && (
            <Button variant="text" loading={markAll.isPending} onClick={() => markAll.mutate()}>
              {t("notifications.markAll")}
            </Button>
          )}
          {items.length > 0 && (
            <Button variant="ghost" size="sm" loading={clearAll.isPending} onClick={() => clearAll.mutate()}>
              Clear all
            </Button>
          )}
        </div>
      </div>
      {items.length === 0 ? (
        <EmptyState icon={<Bell size={26} />} title={t("notifications.empty")} />
      ) : (
        <ul className="card max-w-[920px] overflow-hidden p-0">
          {items.map((n) => {
            const { title, body } = text(n);
            return (
              <li key={n.id} className="border-t border-line-soft first:border-t-0">
                <div className={clsx("flex w-full items-start gap-3.5 px-5 py-4", !n.readAt && "bg-brand/[0.04]")}>
                  <span className={clsx("mt-2 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand")} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap justify-between gap-3">
                      <span className="text-sm font-semibold text-ink">{title}</span>
                      <span className="text-[13px] text-ink-muted">{f.relative(n.createdAt)}</span>
                    </div>
                    {body && <span className="text-[13px] leading-relaxed text-ink-3">{body}</span>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {q.hasNextPage && (
        <Button variant="ghost" className="self-start" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
          {t("notifications.loadMore")}
        </Button>
      )}
    </>
  );
}
