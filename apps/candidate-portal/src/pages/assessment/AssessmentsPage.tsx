import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { useAssessments, useOverview } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Pill } from "@/components/ui/Card";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { Arrow, Clipboard } from "@/components/ui/icons";
import { useFormat } from "@/lib/format";

export function AssessmentsPage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const f = useFormat();
  const { appId = "" } = useParams();
  const q = useAssessments(tenant.slug, appId);
  const appOverview = useOverview(tenant.slug, appId);

  const items = q.data || [];
  const isTerminated = appOverview.data?.stage === "ON_HOLD" || appOverview.data?.stage === "REJECTED";

  if (q.isPending && items.length === 0) return <PageLoader />;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[32px]">{t("assessment.list")}</h1>
        <span className="rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-bold text-teal-800">
          Proctored by Talentra AI
        </span>
      </div>
      {items.length === 0 ? (
        <EmptyState icon={<Clipboard size={26} />} title={t("assessment.none")} body={t("assessment.noneBody")} />
      ) : (
        <ul className="flex max-w-[920px] flex-col gap-4">
          {items.map((a) => (
            <li key={a.id}>
              {isTerminated ? (
                <div className="card flex items-center gap-4 text-ink opacity-80 cursor-not-allowed">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><Clipboard /></span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-display text-lg font-bold">{a.title}</span>
                    <span className="text-[13px] text-ink-muted">
                      Assessment is on hold for hiring team review. Retakes are disabled.
                    </span>
                  </div>
                  <Pill tone="amber">On Hold</Pill>
                </div>
              ) : (
                <Link to={a.id} className="card flex items-center gap-4 text-ink no-underline hover:shadow-lift">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-warn-soft text-warn-ink"><Clipboard /></span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-display text-lg font-bold">{a.title}</span>
                    <span className="text-[13px] text-ink-muted">
                      {t("assessment.minutes", { count: a.durationMinutes })} · {t("assessment.closes", { date: f.dateTime(a.dueAt) })}
                    </span>
                  </div>
                  <Pill tone={a.status === "SUBMITTED" ? "teal" : a.status === "INVITED" || a.status === "IN_PROGRESS" ? "amber" : "gray"}>
                    {a.status === "INVITED" ? "Ready to Start" : t(`assessment.status.${a.status}`)}
                  </Pill>
                  <Arrow className="text-ink-muted" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
