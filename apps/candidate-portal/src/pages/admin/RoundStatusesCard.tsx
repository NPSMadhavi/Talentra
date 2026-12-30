import type { JobRoundKindKey, RoundOutcomeKey, RoundsOverviewDto } from "@verity/shared";
import { Alert, Check, Clock, X } from "@/components/ui/icons";

/** Round outcome as stored on the server: Pending, Selected, On hold or Rejected. */
export type RoundOutcomeStatus = RoundOutcomeKey;

export interface RoundSummary {
  /** Position in the candidate's pipeline, from 1. */
  round: number;
  shortLabel: string;
  title: string;
  subtitle: string;
  roundKind: JobRoundKindKey;
  isFinal: boolean;
  status: RoundOutcomeStatus;
  score: string | null;
  isCurrent: boolean;
  started: boolean;
  scheduledStart: string | null;
  decidedAt: string | null;
}

export interface CandidateRoundsOverview {
  currentRound: number;
  currentRoundLabel: string;
  currentStatus: RoundOutcomeStatus;
  completed: boolean;
  closed: boolean;
  rounds: RoundSummary[];
}

/** Anything carrying the server's round statuses (admin application rows). */
export interface RoundSourceApp {
  roundStatuses?: RoundsOverviewDto | null;
}

/** Shown until the server's statuses load: the default three-round process. */
const DEFAULT_ROUNDS: { name: string; kind: string; roundKind: JobRoundKindKey }[] = [
  { name: "First Round", kind: "AI assessment", roundKind: "AI_ASSESSMENT" },
  { name: "Second Round", kind: "Live task", roundKind: "AI_LIVE_TASK" },
  { name: "Final Round", kind: "Live interview", roundKind: "LIVE_INTERVIEW" },
];

const scoreText = (kind: JobRoundKindKey, score: number | null) =>
  typeof score === "number" ? (kind === "LIVE_INTERVIEW" ? `${score}/100` : `${Math.round(score)}%`) : null;

/** Server round statuses → the shape the admin UI renders. */
export function computeCandidateRoundStatuses(app: RoundSourceApp): CandidateRoundsOverview {
  const src = app.roundStatuses;
  const list = src?.rounds?.length
    ? src.rounds
    : DEFAULT_ROUNDS.map((d, i) => ({
        round: i + 1,
        name: d.name,
        kind: d.kind,
        roundKind: d.roundKind,
        isFinal: i === DEFAULT_ROUNDS.length - 1,
        status: "PENDING" as RoundOutcomeStatus,
        started: false,
        isCurrent: i === 0,
        scheduledStart: null,
        decidedAt: null,
        score: null,
      }));
  const rounds = list.map(
    (r, i): RoundSummary => ({
      round: r.round,
      shortLabel: `R${r.round}`,
      title: r.name,
      subtitle: r.kind,
      roundKind: r.roundKind ?? "LIVE_INTERVIEW",
      isFinal: r.isFinal ?? i === list.length - 1,
      status: r.status ?? "PENDING",
      score: scoreText(r.roundKind ?? "LIVE_INTERVIEW", r.score ?? null),
      isCurrent: src ? src.currentRound === r.round : i === 0,
      started: r.started ?? false,
      scheduledStart: r.scheduledStart ?? null,
      decidedAt: r.decidedAt ?? null,
    }),
  );
  const currentRound = src?.currentRound ?? 1;
  return {
    currentRound,
    currentRoundLabel: rounds[currentRound - 1]?.title ?? `Round ${currentRound}`,
    currentStatus: src?.currentStatus ?? "PENDING",
    completed: src?.completed ?? false,
    closed: src?.closed ?? false,
    rounds,
  };
}

export const ROUND_STATUS_META: Record<RoundOutcomeStatus, { label: string; badgeCls: string; dotCls: string }> = {
  PENDING: { label: "Pending", badgeCls: "bg-slate-100 text-slate-700 border-slate-200", dotCls: "bg-slate-400" },
  SELECTED: { label: "Selected", badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200", dotCls: "bg-emerald-500" },
  ON_HOLD: { label: "On Hold", badgeCls: "bg-amber-50 text-amber-800 border-amber-200", dotCls: "bg-amber-500" },
  REJECTED: { label: "Rejected", badgeCls: "bg-rose-50 text-rose-700 border-rose-200", dotCls: "bg-rose-500" },
};

export const ROUND_STATUS_OPTIONS: RoundOutcomeStatus[] = ["PENDING", "SELECTED", "ON_HOLD", "REJECTED"];

export function RoundStatusBadge({ status, prefix, compact = false }: { status: RoundOutcomeStatus; prefix?: string; compact?: boolean }) {
  const meta = ROUND_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap ${meta.badgeCls} ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotCls}`} />
      {prefix ? `${prefix}: ` : ""}
      {meta.label}
    </span>
  );
}

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : null;

/** Compact table cell: which round the candidate is in now, plus each round's status. */
export function CandidateRoundsCell({ overview }: { overview: CandidateRoundsOverview }) {
  return (
    <div className="space-y-1.5 min-w-[230px]">
      <div className="flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-md bg-brand/10 px-2 py-0.5 text-[10px] font-bold text-brand">
          {overview.completed ? "All rounds cleared" : `In ${overview.currentRoundLabel}`}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {overview.rounds.map((r) => (
          <span
            key={r.round}
            title={`${r.title} (${r.subtitle}): ${ROUND_STATUS_META[r.status].label}${r.started ? "" : " · not started"}`}
            className={r.isCurrent ? "ring-1 ring-brand/40 rounded-full" : r.started ? undefined : "opacity-60"}
          >
            <RoundStatusBadge status={r.status} prefix={r.shortLabel} compact />
          </span>
        ))}
      </div>
    </div>
  );
}

/** Detailed per-round card in the candidate profile with per-round status controls. */
export function CandidateRoundStatusesCard({
  overview,
  savingRound,
  interviewCompleted = false,
  onChangeRoundStatus,
}: {
  overview: CandidateRoundsOverview;
  savingRound: number | null;
  interviewCompleted?: boolean;
  onChangeRoundStatus: (round: number, status: RoundOutcomeStatus) => void;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-ink">Round-wise assessment status</h3>
          <p className="text-xs text-ink-muted">
            {overview.completed ? (
              <>Selected in all {overview.rounds.length} rounds.</>
            ) : (
              <>
                Currently in <span className="font-semibold text-brand">{overview.currentRoundLabel}</span> (
                {ROUND_STATUS_META[overview.currentStatus].label})
              </>
            )}
            {overview.closed && <span className="ml-1 font-semibold text-rose-700">· Application closed</span>}
          </p>
        </div>
        <RoundStatusBadge status={overview.currentStatus} prefix={overview.currentRoundLabel} />
      </div>

      <div className={`grid gap-3 ${overview.rounds.length >= 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
        {overview.rounds.map((r) => {
          const StatusIcon = r.status === "SELECTED" ? Check : r.status === "ON_HOLD" ? Alert : r.status === "REJECTED" ? X : Clock;
          const iconCls =
            r.status === "SELECTED"
              ? "text-emerald-600"
              : r.status === "ON_HOLD"
                ? "text-amber-600"
                : r.status === "REJECTED"
                  ? "text-rose-600"
                  : "text-slate-400";
          return (
            <div
              key={r.round}
              className={`rounded-xl border p-4 transition-colors ${
                r.isCurrent ? "border-brand bg-brand/[0.03] ring-1 ring-brand/20" : "border-line bg-canvas/30"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-ink">{r.title}</span>
                    {r.isCurrent && !overview.completed && (
                      <span className="rounded bg-brand px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">Current</span>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    Round {r.round} · {r.subtitle}
                    {r.isFinal ? " · hire decision" : ""}
                  </p>
                </div>
                <StatusIcon size={16} className={iconCls} />
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <RoundStatusBadge status={r.status} />
                {r.score && <span className="text-[11px] font-bold text-ink">Score: {r.score}</span>}
              </div>
              <p className="mt-2 text-[11px] text-ink-muted">
                {!r.started
                  ? "Not started yet"
                  : r.decidedAt
                    ? `Decided ${fmt(r.decidedAt)}`
                    : r.isFinal && r.roundKind === "LIVE_INTERVIEW" && interviewCompleted
                      ? "Interview completed · Awaiting decision"
                      : r.scheduledStart
                        ? `Booked for ${fmt(r.scheduledStart)}`
                        : "In progress"}
              </p>

              <div className="mt-3 pt-3 border-t border-line-soft flex items-center justify-between gap-2">
                <label htmlFor={`round-status-${r.round}`} className="text-[11px] font-medium text-ink-muted">
                  Update status
                </label>
                <div className="flex items-center gap-1.5">
                  {r.started && r.status === "PENDING" && r.decidedAt && (
                    <button
                      type="button"
                      disabled={savingRound !== null}
                      onClick={() => onChangeRoundStatus(r.round, "PENDING")}
                      title="Reset this round so the candidate can take it again"
                      className="rounded-lg border border-brand/30 bg-brand/5 px-2 py-1 text-[11px] font-semibold text-brand hover:bg-brand/10 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Allow retry
                    </button>
                  )}
                  <select
                    id={`round-status-${r.round}`}
                    value={r.status}
                    disabled={savingRound !== null || !r.started}
                    title={r.started ? "The candidate is emailed when you change this" : "Available once the candidate reaches this round"}
                    onChange={(e) => onChangeRoundStatus(r.round, e.target.value as RoundOutcomeStatus)}
                    className="rounded-lg border border-line bg-white px-2 py-1 text-[11px] font-semibold text-ink shadow-xs focus:border-brand focus:outline-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {ROUND_STATUS_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {ROUND_STATUS_META[o].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {savingRound === r.round && <p className="mt-1.5 text-[11px] text-brand">Saving and emailing the candidate…</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type Tone = "gray" | "blue" | "amber" | "teal" | "red";
const TONE_CLS: Record<Tone, string> = {
  gray: "bg-slate-100 text-slate-700 border-slate-200",
  blue: "bg-sky-50 text-sky-800 border-sky-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  teal: "bg-emerald-50 text-emerald-700 border-emerald-200",
  red: "bg-rose-50 text-rose-700 border-rose-200",
};
const STATUS_TONE: Record<RoundOutcomeStatus, Tone> = { PENDING: "blue", SELECTED: "teal", ON_HOLD: "amber", REJECTED: "red" };

const ROUND_STAGES = new Set(["ASSESSMENT", "TEST_SUBMITTED", "ASSESSMENT_SUBMITTED", "ROUND_1_PASSED", "INTERVIEW"]);

/**
 * One label for where the candidate is in the hiring journey:
 * Applied → Resume screening → Shortlisted → Round N · status → Offer → Hired (or On hold / Rejected).
 */
export function candidateJourney(stage: string, overview: CandidateRoundsOverview): { label: string; detail: string | null; tone: Tone } {
  const cur = overview.rounds[overview.currentRound - 1] ?? overview.rounds[0] ?? { title: `Round ${overview.currentRound}`, subtitle: "", score: null };
  const roundLabel = cur.title;
  const anyRoundStarted = overview.rounds.some((r) => r.started || r.status !== "PENDING");
  switch (stage) {
    case "DRAFT":
      return { label: "Not applied yet", detail: "Profile registered", tone: "gray" };
    case "SUBMITTED":
      return { label: "Applied", detail: "Awaiting resume screening", tone: "blue" };
    case "IN_REVIEW":
      return { label: "Resume screening", detail: null, tone: "blue" };
    case "SHORTLISTED":
      return { label: "Shortlisted", detail: "Resume screening cleared", tone: "teal" };
    case "OFFER":
      return { label: "Offer", detail: "All rounds cleared", tone: "teal" };
    case "ONBOARDING":
      return { label: "Onboarding", detail: null, tone: "teal" };
    case "HIRED":
      return { label: "Hired", detail: null, tone: "teal" };
    case "WITHDRAWN":
      return { label: "Withdrawn", detail: null, tone: "gray" };
    case "ON_HOLD":
      return anyRoundStarted
        ? { label: `${roundLabel} · On hold`, detail: cur.subtitle, tone: "amber" }
        : { label: "On hold", detail: null, tone: "amber" };
    case "REJECTED":
    case "NOT_SELECTED":
      return anyRoundStarted
        ? { label: `Rejected in ${roundLabel}`, detail: cur.subtitle, tone: "red" }
        : { label: "Rejected", detail: "At resume screening", tone: "red" };
  }
  if (ROUND_STAGES.has(stage)) {
    if (overview.completed) return { label: "All rounds cleared", detail: null, tone: "teal" };
    return {
      label: `${roundLabel} · ${ROUND_STATUS_META[overview.currentStatus].label}`,
      detail: `${cur.subtitle}${cur.score ? ` · ${cur.score}` : ""}`,
      tone: STATUS_TONE[overview.currentStatus],
    };
  }
  return { label: stage.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()), detail: null, tone: "gray" };
}

/** Table cell: the candidate's single current stage (with the round status when they are in a round). */
export function CandidateStageCell({
  stage,
  overview,
  rejectionReason,
  holdReason,
}: {
  stage: string;
  overview: CandidateRoundsOverview;
  rejectionReason?: string;
  holdReason?: string;
}) {
  const j = candidateJourney(stage, overview);
  const note = j.tone === "red" ? rejectionReason : j.tone === "amber" ? holdReason : undefined;
  return (
    <div className="space-y-0.5 min-w-[150px]">
      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${TONE_CLS[j.tone]}`}>
        <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
        {j.label}
      </span>
      {j.detail && <span className="block text-[10px] text-ink-muted">{j.detail}</span>}
      {note && (
        <span className={`block max-w-[180px] truncate text-[10px] font-medium ${j.tone === "red" ? "text-rose-600" : "text-amber-700"}`} title={note}>
          {note}
        </span>
      )}
    </div>
  );
}
