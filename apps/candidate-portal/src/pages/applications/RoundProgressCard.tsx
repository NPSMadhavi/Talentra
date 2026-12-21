import type { RoundOutcomeKey, RoundStatusDto, RoundsOverviewDto } from "@verity/shared";

const ROUND_INFO: Record<number, { what: string }> = {
  1: { what: "AI-proctored online assessment" },
  2: { what: "Proctored live task with test cases" },
  3: { what: "Video interview with the hiring team" },
};

const TONE: Record<RoundOutcomeKey, { label: string; cls: string; dot: string }> = {
  PENDING: { label: "Pending", cls: "bg-[#f1f4f8] text-[#46536f] border-[#dfe5ee]", dot: "bg-[#8b97ad]" },
  SELECTED: { label: "Selected", cls: "bg-[#e8f7ef] text-[#17794a] border-[#bfe8d0]", dot: "bg-[#22a565]" },
  ON_HOLD: { label: "On hold", cls: "bg-[#fff6e5] text-[#8a5a00] border-[#f5dca6]", dot: "bg-[#e0a21b]" },
  REJECTED: { label: "Not selected", cls: "bg-[#fdecef] text-[#a3263f] border-[#f5c4cf]", dot: "bg-[#d64561]" },
};

const fmt = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })
    : null;

/** What the candidate should know about one round, in plain words. */
function explain(r: RoundStatusDto, overview: RoundsOverviewDto): string {
  if (r.status === "SELECTED") {
    return r.round === 3
      ? "You cleared the final round. Your offer is being prepared."
      : `You cleared this round${r.decidedAt ? ` on ${fmt(r.decidedAt)}` : ""} and moved to the next one.`;
  }
  if (r.status === "REJECTED") return "The team decided not to move forward after this round. We emailed you the details.";
  if (r.status === "ON_HOLD") return "The hiring team has paused this round for now. We'll email you as soon as they decide.";
  if (!r.started) {
    return overview.closed ? "Not reached." : "Unlocks when you clear the previous round.";
  }
  if (r.scheduledStart) return `Booked for ${fmt(r.scheduledStart)}. The result is emailed to you once it's reviewed.`;
  if (r.round === 1) return "Take the assessment from this page. Your result is emailed to you once it's reviewed.";
  return "Book a time from this page. Each time is first come, first served.";
}

export function RoundProgressCard({ overview }: { overview: RoundsOverviewDto }) {
  return (
    <section className="v19-card" data-v19-rise="200" aria-labelledby="round-progress-title">
      <div className="v19-hd">
        <h2 id="round-progress-title">Your rounds</h2>
        <p className="v19-lead">
          {overview.completed
            ? "You have cleared all three rounds."
            : overview.closed
              ? "This application is closed."
              : `You are in the ${overview.rounds.find((r) => r.round === overview.currentRound)?.name ?? "First Round"}. You get an email after every decision.`}
        </p>
      </div>
      <div className="v19-bd">
        <ol className="grid gap-3 md:grid-cols-3">
          {overview.rounds.map((r) => {
            const tone = TONE[r.status];
            const here = r.isCurrent && !overview.completed && !overview.closed;
            return (
              <li
                key={r.round}
                aria-current={here ? "step" : undefined}
                className={`rounded-[18px] border p-4 ${here ? "border-[#1a77a7] bg-[#f3f9fc] shadow-[0_0_0_3px_rgba(26,119,167,0.12)]" : "border-[#e3e8ef] bg-white"} ${
                  !r.started && !here ? "opacity-70" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-[#5d6985]">Round {r.round}</p>
                    <h3 className="font-display text-[16px] font-bold text-[#0f1b3d]">{r.name}</h3>
                    <p className="text-[12.5px] text-[#5d6985]">{ROUND_INFO[r.round]?.what}</p>
                  </div>
                  {here && (
                    <span className="rounded-full bg-[#1a77a7] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">You are here</span>
                  )}
                </div>
                <span className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${tone.cls}`}>
                  <i className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                  {tone.label}
                </span>
                <p className="mt-2 text-[13px] leading-relaxed text-[#46536f]">{explain(r, overview)}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
