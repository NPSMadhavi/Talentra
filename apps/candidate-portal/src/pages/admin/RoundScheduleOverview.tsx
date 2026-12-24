import { useEffect, useState } from "react";
import { InlineError, Spinner } from "@/components/ui/feedback";
import { api, tp } from "@/lib/api";
import { tzShortName } from "@/lib/timezones";

interface ScheduleItem {
  id: string;
  applicationId: string;
  candidateName: string;
  email: string;
  jobTitle: string;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  dueAt: string | null;
  interviewer: string | null;
}

interface ScheduleRound {
  round: number;
  name: string;
  booking: string;
  items: ScheduleItem[];
}

interface ScheduleResponse {
  timezone: string;
  rounds: ScheduleRound[];
}

const STATUS_LABEL: Record<string, string> = {
  INVITED: "Not started",
  IN_PROGRESS: "In progress",
  SUBMITTED: "Submitted",
  EXPIRED: "Expired",
  PENDING_GENERATION: "Preparing task",
  GENERATED: "Preparing task",
  HR_APPROVED: "Ready",
  PASSED: "Passed",
  REJECTED: "Not passed",
  REVISION_REQUESTED: "Revision requested",
  AWAITING_BOOKING: "Waiting to book",
  SCHEDULED: "Booked",
  COMPLETED: "Completed",
};

/** Read-only view: when each candidate takes (or took) each round, and the final-round times they booked. */
export function RoundScheduleOverview({ tenantSlug, displayTimeZone }: { tenantSlug: string; displayTimeZone?: string }) {
  const [data, setData] = useState<ScheduleResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  /** Index of the open tab; the last tab (the final interview) by default. */
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<ScheduleResponse>(tp(tenantSlug, "/admin/slots/schedule"))
      .then((r) => !cancelled && setData(r))
      .catch((e) => !cancelled && setError(e));
    return () => {
      cancelled = true;
    };
  }, [tenantSlug]);

  const activeZone = displayTimeZone || data?.timezone || "UTC";
  const fmt = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: activeZone }).format(new Date(iso))
      : "—";

  if (error) return <InlineError error={error} />;
  if (!data) {
    return (
      <div className="flex justify-center py-8">
        <Spinner />
      </div>
    );
  }
  const activeIdx = active ?? data.rounds.length - 1;
  const round = data.rounds[activeIdx] ?? data.rounds[0]!;
  const isInterview = /slot/i.test(round.booking) && !/no slot/i.test(round.booking);

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-ink">Schedule by round</h3>
          <p className="text-xs text-ink-muted">Who has booked or taken each round (last 14 days and upcoming).</p>
        </div>
        <span className="rounded-full bg-canvas border border-line px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
          {tzShortName(activeZone)} · {activeZone}
        </span>
      </div>
      <div className="flex flex-wrap gap-2" role="tablist">
        {data.rounds.map((r, idx) => (
          <button
            key={`${idx}-${r.round}`}
            type="button"
            role="tab"
            aria-selected={activeIdx === idx}
            onClick={() => setActive(idx)}
            className={`rounded-xl border px-3.5 py-2 text-left text-xs transition-colors cursor-pointer ${
              activeIdx === idx ? "border-brand bg-brand/10 text-brand" : "border-line bg-white text-ink hover:border-brand/50"
            }`}
          >
            <span className="block font-bold">
              {r.name} ({r.items.length})
            </span>
            <span className="block text-[11px] text-ink-muted">{r.booking}</span>
          </button>
        ))}
      </div>
      {round.items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-canvas/40 p-5 text-center text-xs text-ink-muted">Nothing scheduled for this round.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 pr-4">Candidate</th>
                <th className="py-2.5 pr-4">Job</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">{isInterview ? "Booked time" : "Started"}</th>
                <th className="py-2.5 pr-4">{isInterview ? "Ends" : "Finished"}</th>
                <th className="py-2.5 pr-4">{isInterview ? "Book by" : "Due"}</th>
                {isInterview && <th className="py-2.5 pr-4">Interviewer</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {round.items.map((i) => (
                <tr key={i.id}>
                  <td className="py-2.5 pr-4">
                    <span className="block font-semibold text-ink">{i.candidateName}</span>
                    <span className="block text-[11px] text-ink-muted">{i.email}</span>
                  </td>
                  <td className="py-2.5 pr-4 text-ink">{i.jobTitle}</td>
                  <td className="py-2.5 pr-4 text-ink">{STATUS_LABEL[i.status] ?? i.status.replace(/_/g, " ").toLowerCase()}</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap text-ink">{fmt(i.startsAt)}</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap text-ink-muted">{fmt(i.endsAt)}</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap text-ink-muted">{fmt(i.dueAt)}</td>
                  {isInterview && <td className="py-2.5 pr-4 text-ink">{i.interviewer ?? "—"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
