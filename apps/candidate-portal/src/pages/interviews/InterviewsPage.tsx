import type { InterviewRoundDto } from "@verity/shared";
import { Link, useParams } from "react-router-dom";
import { useInterviews } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { EmptyState, ErrorState, PageLoader } from "@/components/ui/feedback";
import { Calendar, Clock, Video } from "@/components/ui/icons";
import { icsUrl } from "@/lib/api";

const STATUS_TEXT: Record<string, { label: string; cls: string }> = {
  AWAITING_BOOKING: { label: "Book a time", cls: "bg-[#fff6e5] text-[#8a5a00] border-[#f5dca6]" },
  SCHEDULED: { label: "Booked", cls: "bg-[#eaf4f9] text-[#146592] border-[#cfe5f1]" },
  COMPLETED: { label: "Completed", cls: "bg-[#e8f7ef] text-[#17794a] border-[#bfe8d0]" },
  CANCELLED: { label: "Cancelled", cls: "bg-[#f1f4f8] text-[#46536f] border-[#dfe5ee]" },
};

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function canJoin(r: InterviewRoundDto, now = Date.now()) {
  return (
    r.status === "SCHEDULED" &&
    Boolean(r.joinOpensAt) &&
    new Date(r.joinOpensAt!).getTime() <= now &&
    (!r.joinClosesAt || new Date(r.joinClosesAt).getTime() >= now)
  );
}

/** Every interview round of this application, from the server (only the signed-in candidate's own). */
export function InterviewsPage() {
  const tenant = useTenantCtx();
  const { appId = "" } = useParams();
  const q = useInterviews(tenant.slug, appId);
  const base = `/${tenant.slug}/applications/${appId}`;

  if (q.isPending) return <PageLoader />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const rounds = [...q.data].sort((a, b) => a.sequence - b.sequence);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to={base} className="text-sm font-semibold text-brand no-underline">
            ‹ Back to my application
          </Link>
          <h1 className="mt-1 text-[32px]">Interviews</h1>
        </div>
      </div>

      {rounds.length === 0 ? (
        <EmptyState
          icon={<Calendar size={26} />}
          title="No interviews yet"
          body="When you reach an interview round, it appears here and we email you how to book a time."
        />
      ) : (
        <ul className="grid gap-4">
          {rounds.map((r) => {
            const st = STATUS_TEXT[r.status] ?? STATUS_TEXT.CANCELLED!;
            const joinable = canJoin(r);
            return (
              <li key={r.id} className="card flex flex-col gap-3 p-5 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-ink-muted">Round {r.sequence}</p>
                    <h2 className="text-[19px]">{r.title}</h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-muted">
                      <Clock size={14} /> {r.durationMinutes} minutes · on video
                    </p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${st.cls}`}>{st.label}</span>
                </div>

                {r.status === "SCHEDULED" && r.scheduledStart && (
                  <p className="text-sm text-ink">
                    <b>{when(r.scheduledStart)}</b>
                    {r.panelists.length > 0 && <> with {r.panelists.map((p) => p.name).join(", ")}</>}
                  </p>
                )}
                {r.status === "AWAITING_BOOKING" && (
                  <p className="text-sm text-ink-muted">
                    Pick a time that suits you{r.bookByAt ? ` by ${when(r.bookByAt)}` : ""}. Times are first come, first served.
                  </p>
                )}

                <div className="flex flex-wrap gap-2.5">
                  {r.status === "AWAITING_BOOKING" && (
                    <Link to={base} className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white no-underline">
                      Book a time
                    </Link>
                  )}
                  {r.status === "SCHEDULED" && (
                    <>
                      {joinable ? (
                        <Link
                          to={`${base}/interviews/${r.id}/join`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white no-underline"
                        >
                          <Video size={15} /> Join now
                        </Link>
                      ) : (
                        r.joinOpensAt && (
                          <span className="rounded-xl border border-line px-4 py-2 text-sm text-ink-muted">
                            Join opens {when(r.joinOpensAt)}
                          </span>
                        )
                      )}
                      <a
                        href={icsUrl(tenant.slug, r.id)}
                        className="rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink no-underline hover:border-brand"
                      >
                        Add to calendar
                      </a>
                      <Link to={`${base}/interviews/${r.id}`} className="rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink no-underline hover:border-brand">
                        Details
                      </Link>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
