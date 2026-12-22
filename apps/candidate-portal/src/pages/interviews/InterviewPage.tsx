import { Link, Navigate, useParams } from "react-router-dom";
import { useInterview } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { ErrorState, PageLoader } from "@/components/ui/feedback";
import { Calendar, Clock, User, Video } from "@/components/ui/icons";
import { icsUrl } from "@/lib/api";
import { canJoin } from "./InterviewsPage";

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

/** One interview round of the signed-in candidate, from the server. */
export function InterviewPage() {
  const tenant = useTenantCtx();
  const { appId = "", roundId = "" } = useParams();
  const base = `/${tenant.slug}/applications/${appId}`;
  // Older emails linked to "round-1/2/3" instead of a real round: show the list instead.
  const legacyAlias = /^round-\d$/.test(roundId);
  const q = useInterview(tenant.slug, legacyAlias ? "" : roundId);

  if (legacyAlias) return <Navigate to={`${base}/interviews`} replace />;
  if (q.isPending) return <PageLoader />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const r = q.data;
  const joinable = canJoin(r);

  return (
    <>
      <div>
        <Link to={`${base}/interviews`} className="text-sm font-semibold text-brand no-underline">
          ‹ All interviews
        </Link>
        <p className="mt-2 text-[12px] font-semibold uppercase tracking-wide text-ink-muted">
          Round {r.sequence} of {r.totalRounds}
        </p>
        <h1 className="text-[30px]">{r.title}</h1>
      </div>

      <section className="card flex flex-col gap-4 p-6 md:p-7">
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink">
          <span className="inline-flex items-center gap-1.5">
            <Clock size={15} className="text-ink-muted" /> {r.durationMinutes} minutes
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Video size={15} className="text-ink-muted" /> Video call in the portal
          </span>
          {r.panelists.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <User size={15} className="text-ink-muted" /> {r.panelists.map((p) => (p.title ? `${p.name} (${p.title})` : p.name)).join(", ")}
            </span>
          )}
        </div>

        {r.status === "SCHEDULED" && r.scheduledStart ? (
          <div className="rounded-2xl border border-line bg-canvas/40 p-4">
            <p className="flex items-center gap-2 font-semibold text-ink">
              <Calendar size={16} /> {when(r.scheduledStart)}
            </p>
            <p className="mt-1 text-sm text-ink-muted">Join 5 minutes early to check your camera and microphone.</p>
          </div>
        ) : r.status === "AWAITING_BOOKING" ? (
          <div className="rounded-2xl border border-[#f5dca6] bg-[#fff6e5] p-4 text-sm text-[#8a5a00]">
            You haven’t booked a time yet{r.bookByAt ? `. Please book by ${when(r.bookByAt)}` : ""}.
          </div>
        ) : (
          <p className="text-sm text-ink-muted">This round is {r.status === "COMPLETED" ? "completed" : "cancelled"}.</p>
        )}

        {r.description && <p className="whitespace-pre-line text-[14.5px] leading-relaxed text-ink-3">{r.description}</p>}
        {r.preparation && (
          <div>
            <h2 className="text-[16px]">How to prepare</h2>
            <p className="mt-1 whitespace-pre-line text-[14.5px] leading-relaxed text-ink-3">{r.preparation}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          {r.status === "AWAITING_BOOKING" && (
            <Link to={base} className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white no-underline">
              Book a time
            </Link>
          )}
          {r.status === "SCHEDULED" && (
            <>
              {joinable ? (
                <Link
                  to={`${base}/interviews/${r.id}/join`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white no-underline"
                >
                  <Video size={15} /> Join now
                </Link>
              ) : (
                r.joinOpensAt && (
                  <span className="rounded-xl border border-line px-4 py-2.5 text-sm text-ink-muted">Join opens {when(r.joinOpensAt)}</span>
                )
              )}
              <a href={icsUrl(tenant.slug, r.id)} className="rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-ink no-underline hover:border-brand">
                Add to calendar
              </a>
              <Link to={base} className="rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-ink no-underline hover:border-brand">
                Change time
              </Link>
            </>
          )}
        </div>
      </section>
    </>
  );
}
