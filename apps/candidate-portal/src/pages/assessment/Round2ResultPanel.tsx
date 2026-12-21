import { Link } from "react-router-dom";
import { clsx } from "clsx";
import { Alert, Check } from "@/components/ui/icons";
import type { Round2ResultDto } from "./Round2ProjectWorkspace";

/** Result of the Round 2 live task, shown right after submit and on later visits. */
export function Round2ResultPanel({ result, base }: { result: Round2ResultDto | null; base: string }) {
  const report = result?.aiReport;
  const outcome = result?.outcome ?? (result?.passedRound2 ? "PASSED" : report ? "REJECTED" : undefined);
  const passed = outcome === "PASSED";
  const onHold = outcome === "ON_HOLD";

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-8">
      <div className="card flex flex-col items-center gap-4 p-8 text-center">
        <span
          className={clsx(
            "flex h-12 w-12 items-center justify-center rounded-xl border",
            passed ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700",
          )}
        >
          {passed ? <Check size={22} /> : <Alert size={22} />}
        </span>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-ink">
            {passed ? "Congratulations, you passed Round 2!" : onHold ? "Live task submitted: under review" : report ? "Round 2 result" : "Live task submitted"}
          </h1>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-ink-muted">
            {passed
              ? "You are through to the final round. We have emailed you; book your interview slot now."
              : onHold
                ? "Your session was placed on hold because of proctoring alerts. The hiring team will review it and contact you."
                : report
                  ? `You needed ${report.passPercentage}% to continue. We have emailed you the result.`
                  : "Your submission has been recorded."}
          </p>
        </div>

        {report && (
          <div className="grid w-full max-w-xl grid-cols-3 gap-3 pt-1 text-left">
            <div className="rounded-xl border border-line bg-canvas p-3">
              <div className="text-[11px] font-semibold text-ink-muted">Score</div>
              <div className="mt-0.5 text-lg font-bold text-ink">{report.overallScore}%</div>
            </div>
            <div className="rounded-xl border border-line bg-canvas p-3">
              <div className="text-[11px] font-semibold text-ink-muted">Test cases</div>
              <div className="mt-0.5 text-lg font-bold text-ink">
                {report.testSummary.passed}/{report.testSummary.total}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-canvas p-3">
              <div className="text-[11px] font-semibold text-ink-muted">Pass mark</div>
              <div className="mt-0.5 text-lg font-bold text-ink">{report.passPercentage}%</div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-3">
          {passed && (
            <Link to={`${base}/interviews`} className="rounded-xl bg-[#007EA7] px-5 py-2.5 text-xs font-bold text-white no-underline hover:opacity-95">
              Book your final round slot
            </Link>
          )}
          <Link to={base} className="rounded-xl border border-line px-5 py-2.5 text-xs font-bold text-ink no-underline hover:bg-canvas">
            Back to my application
          </Link>
        </div>
      </div>

      {report && report.testResults.length > 0 && (
        <div className="card space-y-3 p-6">
          <h2 className="text-base font-bold text-ink">Test results</h2>
          <ul className="space-y-1.5">
            {report.testResults.map((t) => (
              <li
                key={t.id}
                className={clsx(
                  "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs",
                  t.passed ? "border-emerald-200 bg-emerald-50/50" : "border-rose-200 bg-rose-50/50",
                )}
              >
                <span className="font-semibold text-ink">
                  {t.title}
                  {t.hidden && <span className="ml-2 font-normal text-ink-muted">(hidden)</span>}
                </span>
                <span className={t.passed ? "text-emerald-700" : "text-rose-700"}>
                  {t.passed ? "Passed" : t.status.replace(/_/g, " ").toLowerCase()}
                  {typeof t.timeMs === "number" && t.timeMs > 0 ? ` · ${t.timeMs} ms` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
