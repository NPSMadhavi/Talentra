import { Alert, Check, Clock, X } from "@/components/ui/icons";

export type RoundOutcomeStatus = "PENDING" | "SHORTLISTED" | "ON_HOLD" | "REJECTED";

export interface RoundSummary {
  round: 1 | 2 | 3;
  shortLabel: "R1" | "R2" | "R3";
  title: string;
  subtitle: string;
  status: RoundOutcomeStatus;
  score: string | null;
  isCurrent: boolean;
}

export interface CandidateRoundsOverview {
  currentRound: 1 | 2 | 3;
  currentRoundLabel: string;
  currentStatus: RoundOutcomeStatus;
  rounds: [RoundSummary, RoundSummary, RoundSummary];
}

export interface RoundSourceApp {
  stage: string;
  round1Score?: number;
  round1Submitted?: boolean;
  round1Passed?: boolean;
  round1HrReviewStatus?: string | null;
  round2Status?: string | null;
  round2HrDecision?: string | null;
  round2Score?: number | null;
  round3Status?: string | null;
  round3HrDecision?: string | null;
  round3HrRecommendation?: string | null;
  round3Score?: number | null;
  roundStatusOverrides?: Partial<Record<1 | 2 | 3, RoundOutcomeStatus>>;
}

const STAGE_POST_R1 = new Set([
  "ROUND2_PENDING_HR_APPROVAL",
  "INTERVIEW",
  "ROUND3_PENDING_FINAL_HR_APPROVAL",
  "OFFER",
  "ONBOARDING",
  "HIRED",
]);

const STAGE_POST_R2 = new Set([
  "ROUND3_PENDING_FINAL_HR_APPROVAL",
  "OFFER",
  "ONBOARDING",
  "HIRED",
]);

const STAGE_FINAL_PASSED = new Set(["OFFER", "ONBOARDING", "HIRED"]);

function normalizeStatus(raw: string | null | undefined): RoundOutcomeStatus | null {
  if (!raw) return null;
  const v = raw.toUpperCase();
  if (v === "APPROVED" || v === "PASSED" || v === "HIRED" || v === "SELECTED" || v === "SHORTLISTED") {
    return "SHORTLISTED";
  }
  if (v === "ON_HOLD" || v === "HOLD" || v === "FURTHER_REVIEW" || v === "REVISION_REQUESTED") {
    return "ON_HOLD";
  }
  if (v === "REJECTED" || v === "NO_HIRE" || v === "NOT_SELECTED" || v === "DISQUALIFIED") {
    return "REJECTED";
  }
  if (v === "PENDING") return "PENDING";
  return null;
}

export function computeCandidateRoundStatuses(app: RoundSourceApp): CandidateRoundsOverview {
  const stage = String(app.stage || "").toUpperCase();
  const overrides = app.roundStatusOverrides ?? {};

  // ── Round 1 (First Round: Assessment) ───────────────────────────────
  let r1: RoundOutcomeStatus = "PENDING";
  const r1Explicit = normalizeStatus(app.round1HrReviewStatus);
  if (overrides[1]) {
    r1 = overrides[1];
  } else if (r1Explicit && r1Explicit !== "PENDING") {
    r1 = r1Explicit;
  } else if (app.round1Passed || STAGE_POST_R1.has(stage)) {
    r1 = "SHORTLISTED";
  } else if (stage === "ON_HOLD" && !app.round2Status && !app.round3Status) {
    r1 = "ON_HOLD";
  } else if ((stage === "REJECTED" || stage === "NOT_SELECTED") && !app.round2Status && !app.round3Status) {
    r1 = "REJECTED";
  }

  // ── Round 2 (Second Round: Technical / Live Task) ───────────────────
  let r2: RoundOutcomeStatus = "PENDING";
  const r2Explicit = normalizeStatus(app.round2HrDecision) ?? normalizeStatus(app.round2Status);
  const hasRound3Activity = Boolean(app.round3Status) || STAGE_POST_R2.has(stage);
  if (overrides[2]) {
    r2 = overrides[2];
  } else if (r2Explicit && r2Explicit !== "PENDING") {
    r2 = r2Explicit;
  } else if (STAGE_POST_R2.has(stage) || (stage === "INTERVIEW" && hasRound3Activity)) {
    r2 = "SHORTLISTED";
  } else if (stage === "ON_HOLD" && r1 === "SHORTLISTED" && !app.round3Status) {
    r2 = "ON_HOLD";
  } else if ((stage === "REJECTED" || stage === "NOT_SELECTED") && r1 === "SHORTLISTED" && !app.round3Status) {
    r2 = "REJECTED";
  }

  // ── Round 3 (Final Round: Interview) ────────────────────────────────
  let r3: RoundOutcomeStatus = "PENDING";
  const r3Explicit =
    normalizeStatus(app.round3HrDecision) ??
    (app.round3HrRecommendation?.toUpperCase() === "HOLD" ? "ON_HOLD" : null);
  if (overrides[3]) {
    r3 = overrides[3];
  } else if (r3Explicit && r3Explicit !== "PENDING") {
    r3 = r3Explicit;
  } else if (STAGE_FINAL_PASSED.has(stage)) {
    r3 = "SHORTLISTED";
  } else if (stage === "ON_HOLD" && (r2 === "SHORTLISTED" || Boolean(app.round3Status))) {
    r3 = "ON_HOLD";
  } else if ((stage === "REJECTED" || stage === "NOT_SELECTED") && (r2 === "SHORTLISTED" || Boolean(app.round3Status))) {
    r3 = "REJECTED";
  }

  // ── Determine Current Round ─────────────────────────────────────────
  let currentRound: 1 | 2 | 3 = 1;
  if (r1 === "REJECTED" || r1 === "ON_HOLD") {
    currentRound = 1;
  } else if (r2 === "REJECTED" || r2 === "ON_HOLD") {
    currentRound = 2;
  } else if (r3 !== "PENDING" || r2 === "SHORTLISTED" || hasRound3Activity) {
    currentRound = 3;
  } else if (r1 === "SHORTLISTED" || Boolean(app.round2Status) || stage === "ROUND2_PENDING_HR_APPROVAL") {
    currentRound = 2;
  } else {
    currentRound = 1;
  }

  const currentRoundLabel =
    currentRound === 1 ? "First Round" : currentRound === 2 ? "Second Round" : "Final Round";
  const currentStatus = currentRound === 1 ? r1 : currentRound === 2 ? r2 : r3;

  const rounds: [RoundSummary, RoundSummary, RoundSummary] = [
    {
      round: 1,
      shortLabel: "R1",
      title: "First Round",
      subtitle: "Assessment",
      status: r1,
      score: typeof app.round1Score === "number" ? `${app.round1Score}%` : null,
      isCurrent: currentRound === 1,
    },
    {
      round: 2,
      shortLabel: "R2",
      title: "Second Round",
      subtitle: "Live Task",
      status: r2,
      score: typeof app.round2Score === "number" ? `${app.round2Score}%` : null,
      isCurrent: currentRound === 2,
    },
    {
      round: 3,
      shortLabel: "R3",
      title: "Final Round",
      subtitle: "Final Interview",
      status: r3,
      score: typeof app.round3Score === "number" ? `${app.round3Score}/100` : null,
      isCurrent: currentRound === 3,
    },
  ];

  return { currentRound, currentRoundLabel, currentStatus, rounds };
}

export const ROUND_STATUS_META: Record<
  RoundOutcomeStatus,
  { label: string; badgeCls: string; dotCls: string }
> = {
  PENDING: {
    label: "Pending",
    badgeCls: "bg-slate-100 text-slate-700 border-slate-200",
    dotCls: "bg-slate-400",
  },
  SHORTLISTED: {
    label: "Shortlisted",
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotCls: "bg-emerald-500",
  },
  ON_HOLD: {
    label: "On Hold",
    badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
    dotCls: "bg-amber-500",
  },
  REJECTED: {
    label: "Rejected",
    badgeCls: "bg-rose-50 text-rose-700 border-rose-200",
    dotCls: "bg-rose-500",
  },
};

export function RoundStatusBadge({
  status,
  prefix,
  compact = false,
}: {
  status: RoundOutcomeStatus;
  prefix?: string;
  compact?: boolean;
}) {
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

/** Compact table cell showing which round the candidate is currently in + R1/R2/R3 statuses. */
export function CandidateRoundsCell({ overview }: { overview: CandidateRoundsOverview }) {
  return (
    <div className="space-y-1.5 min-w-[230px]">
      <div className="flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-md bg-brand/10 px-2 py-0.5 text-[10px] font-bold text-brand">
          Current: {overview.currentRoundLabel}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {overview.rounds.map((r) => (
          <span
            key={r.round}
            title={`${r.title} (${r.subtitle}): ${ROUND_STATUS_META[r.status].label}`}
            className={r.isCurrent ? "ring-1 ring-brand/40 rounded-full" : undefined}
          >
            <RoundStatusBadge status={r.status} prefix={r.shortLabel} compact />
          </span>
        ))}
      </div>
    </div>
  );
}

/** Detailed 3-round assessment card in the Candidate Profile view with inline status controls. */
export function CandidateRoundStatusesCard({
  overview,
  savingRound,
  onChangeRoundStatus,
}: {
  overview: CandidateRoundsOverview;
  savingRound: 1 | 2 | 3 | null;
  onChangeRoundStatus: (round: 1 | 2 | 3, status: RoundOutcomeStatus) => void;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-ink">Round-wise Assessment Status</h3>
          <p className="text-xs text-ink-muted">
            Currently in{" "}
            <span className="font-semibold text-brand">{overview.currentRoundLabel}</span>{" "}
            ({ROUND_STATUS_META[overview.currentStatus].label})
          </p>
        </div>
        <RoundStatusBadge
          status={overview.currentStatus}
          prefix={`Current (${overview.currentRoundLabel})`}
        />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {overview.rounds.map((r) => {
          const StatusIcon =
            r.status === "SHORTLISTED"
              ? Check
              : r.status === "ON_HOLD"
                ? Alert
                : r.status === "REJECTED"
                  ? X
                  : Clock;
          return (
            <div
              key={r.round}
              className={`rounded-xl border p-4 transition-colors ${
                r.isCurrent
                  ? "border-brand bg-brand/[0.03] ring-1 ring-brand/20"
                  : "border-line bg-canvas/30"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-ink">{r.title}</span>
                    {r.isCurrent && (
                      <span className="rounded bg-brand px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted">{r.subtitle}</p>
                </div>
                <StatusIcon
                  size={16}
                  className={
                    r.status === "SHORTLISTED"
                      ? "text-emerald-600"
                      : r.status === "ON_HOLD"
                        ? "text-amber-600"
                        : r.status === "REJECTED"
                          ? "text-rose-600"
                          : "text-slate-400"
                  }
                />
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <RoundStatusBadge status={r.status} />
                {r.score && (
                  <span className="text-[11px] font-bold text-ink">Score: {r.score}</span>
                )}
              </div>

              <div className="mt-3 pt-3 border-t border-line-soft flex items-center justify-between gap-2">
                <label
                  htmlFor={`round-status-${r.round}`}
                  className="text-[11px] font-medium text-ink-muted"
                >
                  Update status
                </label>
                <select
                  id={`round-status-${r.round}`}
                  value={r.status}
                  disabled={savingRound === r.round}
                  onChange={(e) =>
                    onChangeRoundStatus(r.round, e.target.value as RoundOutcomeStatus)
                  }
                  className="rounded-lg border border-line bg-white px-2 py-1 text-[11px] font-semibold text-ink shadow-xs focus:border-brand focus:outline-none cursor-pointer disabled:opacity-60"
                >
                  <option value="PENDING">Pending</option>
                  <option value="SHORTLISTED">Shortlisted</option>
                  <option value="ON_HOLD">On Hold</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
