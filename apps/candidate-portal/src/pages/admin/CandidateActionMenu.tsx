import { useEffect, useRef, useState } from "react";
import type { CandidateRoundsOverview, RoundOutcomeStatus } from "./RoundStatusesCard";

/**
 * The actions that make sense for a candidate right now, replacing the raw stage dropdown:
 * one move at a time, a reason for Hold / Reject, a confirmation before anything happens, and the
 * same server code path the automation uses (stage endpoint before the rounds, round-status endpoint in them).
 */
export type CandidateActionEffect =
  | { type: "stage"; stage: string }
  | { type: "round"; round: number; status: RoundOutcomeStatus }
  | { type: "open"; target: "offers" | "review" };

export interface CandidateAction {
  id: string;
  label: string;
  tone: "primary" | "neutral" | "danger";
  /** Hold and Reject ask why; the reason is saved and shown on the candidate. */
  needsReason?: boolean;
  confirmTitle: string;
  confirmMessage: string;
  effect: CandidateActionEffect;
}

export interface CandidateActionsResult {
  actions: CandidateAction[];
  /** Shown instead of (or above) actions when the next move is the candidate's. */
  waitingNote: string | null;
}

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : null;

export function candidateActions(
  stage: string,
  overview: CandidateRoundsOverview,
  opts: { isAdmin: boolean; who: string },
): CandidateActionsResult {
  const { who } = opts;
  const cur = overview.rounds[overview.currentRound - 1];
  const next = cur ? overview.rounds[cur.round] : undefined;
  const anyRoundStarted = overview.rounds.some((r) => r.started);
  const first = overview.rounds[0];

  const stageAct = (id: string, label: string, to: string, tone: CandidateAction["tone"], message: string, needsReason = false): CandidateAction => ({
    id,
    label,
    tone,
    needsReason,
    confirmTitle: `${label}?`,
    confirmMessage: `${who}: ${message}`,
    effect: { type: "stage", stage: to },
  });
  const roundAct = (
    id: string,
    label: string,
    status: RoundOutcomeStatus,
    tone: CandidateAction["tone"],
    message: string,
    needsReason = false,
  ): CandidateAction | null =>
    cur
      ? {
          id,
          label,
          tone,
          needsReason,
          confirmTitle: `${label}?`,
          confirmMessage: `${who}: ${message}${status === "PENDING" ? "" : " The candidate is emailed automatically."}`,
          effect: { type: "round", round: cur.round, status },
        }
      : null;
  const holdStage = stageAct("hold", "Put on Hold", "ON_HOLD", "neutral", "The application is paused until you resume it.", true);
  const rejectStage = stageAct("reject", "Reject", "NOT_SELECTED", "danger", "The application is closed and the candidate is told.", true);
  const shortlist = stageAct(
    "shortlist",
    `Shortlist & Send ${first?.title ?? "Round 1"}`,
    "SHORTLISTED",
    "primary",
    `Resume screening cleared. The ${first?.title ?? "First Round"} (${first?.subtitle ?? "AI assessment"}) link is emailed to the candidate.`,
  );
  const sendRound1Invite = stageAct(
    "shortlist",
    `Send ${first?.title ?? "Round 1"} Invite`,
    "SHORTLISTED",
    "primary",
    `The ${first?.title ?? "First Round"} (${first?.subtitle ?? "AI assessment"}) link is emailed to the candidate.`,
  );
  const list = (...a: (CandidateAction | null)[]) => a.filter(Boolean) as CandidateAction[];

  switch (stage) {
    case "DRAFT":
      return { actions: [], waitingNote: "Waiting for candidate to submit" };
    case "SUBMITTED":
      return {
        actions: list(
          stageAct("screen", "Move to Review", "IN_REVIEW", "primary", "The application moves into resume screening."),
          shortlist,
          holdStage,
          rejectStage,
        ),
        waitingNote: null,
      };
    case "SHORTLISTED":
      return { actions: list(sendRound1Invite, holdStage, rejectStage), waitingNote: null };
    case "OFFER":
      return {
        actions: [
          {
            id: "offer",
            label: "View Offer",
            tone: "primary",
            confirmTitle: "",
            confirmMessage: "",
            effect: { type: "open", target: "offers" },
          },
        ],
        waitingNote: "Awaiting candidate response",
      };
    case "ONBOARDING":
      return {
        actions: list(
          { id: "offer", label: "View Onboarding", tone: "neutral", confirmTitle: "", confirmMessage: "", effect: { type: "open", target: "offers" } },
          stageAct("joined", "Confirm Joined", "HIRED", "primary", "The candidate has joined and becomes an employee."),
        ),
        waitingNote: null,
      };
    case "HIRED":
      return { actions: [], waitingNote: "Joined" };
    case "WITHDRAWN":
      return { actions: [], waitingNote: "Withdrawn by candidate" };
    case "REJECTED":
    case "NOT_SELECTED":
      if (!opts.isAdmin) return { actions: [], waitingNote: "Closed" };
      return {
        actions: list(
          anyRoundStarted && cur?.started
            ? roundAct("reopen", `Reopen in ${cur.title}`, "PENDING", "neutral", `The application is reopened in the ${cur.title}, pending your decision.`)
            : stageAct("reopen", "Reopen Review", "IN_REVIEW", "neutral", "The application is reopened in resume screening."),
        ),
        waitingNote: null,
      };
  }

  // On hold
  if (stage === "ON_HOLD") {
    if (cur?.started && cur.status === "ON_HOLD") {
      return {
        actions: list(
          roundAct("resume", `Resume ${cur.title}`, "PENDING", "primary", `The ${cur.title} goes back to pending review.`),
          roundAct("reject", "Reject", "REJECTED", "danger", "The application is closed and any upcoming rounds are cancelled.", true),
        ),
        waitingNote: "On hold",
      };
    }
    return {
      actions: list(
        anyRoundStarted
          ? stageAct("resume", `Resume ${cur?.title ?? "Round"}`, cur?.roundKind === "LIVE_INTERVIEW" ? "INTERVIEW" : "ASSESSMENT", "primary", "The application continues where it was paused.")
          : stageAct("resume", "Resume Review", "IN_REVIEW", "primary", "The application goes back to resume screening."),
        rejectStage,
      ),
      waitingNote: "On hold",
    };
  }

  // Resume screening (a below-the-bar Round 1 also lands in IN_REVIEW with the round started).
  if (stage === "IN_REVIEW" && !anyRoundStarted) {
    return { actions: list(shortlist, holdStage, rejectStage), waitingNote: null };
  }

  // In the rounds.
  if (!cur) return { actions: [], waitingNote: null };
  if (overview.completed) {
    return {
      actions: [{ id: "offer", label: "Create Offer", tone: "primary", confirmTitle: "", confirmMessage: "", effect: { type: "open", target: "offers" } }],
      waitingNote: "Ready for offer",
    };
  }
  if (!cur.started) {
    const waiting =
      cur.roundKind === "LIVE_INTERVIEW"
        ? `Waiting for candidate to book ${cur.title}`
        : `Waiting for candidate to start ${cur.title}`;
    return { actions: list(holdStage, rejectStage), waitingNote: waiting };
  }

  const selectLabel = cur.isFinal ? "Select for Offer" : `Approve & Advance to ${next?.title ?? "Next Round"}`;
  const selectMsg = cur.isFinal
    ? `Selected in the ${cur.title} (the final round). The offer stage starts.`
    : `Selected in the ${cur.title}. The ${next?.title ?? "next round"} (${next?.subtitle ?? ""}) starts and the candidate is emailed the details.`;
  const select = roundAct("select", selectLabel, "SELECTED", "primary", selectMsg);
  const hold = roundAct("hold", "Put on Hold", "ON_HOLD", "neutral", `The ${cur.title} is put on hold and the application paused.`, true);
  const reject = roundAct("reject", "Reject", "REJECTED", "danger", "The application is closed and any upcoming rounds are cancelled.", true);
  const resume = roundAct("resume", `Resume ${cur.title}`, "PENDING", "neutral", `The ${cur.title} goes back to pending review.`);

  let waitingNote: string | null = null;
  if (cur.status === "PENDING" && cur.roundKind === "LIVE_INTERVIEW" && cur.scheduledStart && new Date(cur.scheduledStart) > new Date()) {
    waitingNote = `Interview booked for ${fmtDate(cur.scheduledStart)}`;
  }
  if (cur.status === "ON_HOLD") return { actions: list(resume, select, reject), waitingNote: "On hold" };
  if (cur.status === "REJECTED") return { actions: opts.isAdmin ? list(resume) : [], waitingNote: "Closed" };
  return { actions: list(select, hold, reject), waitingNote };
}

const TONE: Record<CandidateAction["tone"], string> = {
  primary: "text-brand font-semibold",
  neutral: "text-ink",
  danger: "text-rose-600",
};

/** "Actions ▾" button with the candidate's next moves. */
export function CandidateActionMenu({
  result,
  onPick,
  busy = false,
  label,
}: {
  result: CandidateActionsResult;
  onPick: (action: CandidateAction) => void;
  busy?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const primary = result.actions.find((a) => a.tone === "primary");
  if (result.actions.length === 0) return null;
  return (
    <select
      aria-label={label ?? (primary ? primary.label : "Next step")}
      disabled={busy}
      value=""
      onChange={(e) => {
        const picked = result.actions.find((a) => a.id === e.target.value);
        if (picked) onPick(picked);
      }}
      className="h-9 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink focus:border-[#007EA7] focus:outline-none cursor-pointer disabled:opacity-60 disabled:cursor-wait"
    >
      <option value="" disabled hidden>{busy ? "Working…" : label ?? "Select next step"}</option>
      {result.actions.map((a) => (
        <option key={a.id} value={a.id}>
          {a.label}
        </option>
      ))}
    </select>
  );
}
