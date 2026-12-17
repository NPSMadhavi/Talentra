import type { JobPublic } from "@verity/shared";
import { clsx } from "clsx";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useUpdateDraft } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { InlineError } from "@/components/ui/feedback";
import { Check } from "@/components/ui/icons";
import { useApply } from "./ApplyLayout";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const MIN_TEXT_LEN = 20;

function isYesNoQuestion(q: JobPublic["questions"][number]): boolean {
  if (q.type !== "SINGLE_CHOICE") return false;
  if (q.options.length !== 2) return false;
  const norm = q.options.map((o) => o.trim().toLowerCase());
  return norm.includes("yes") && norm.includes("no");
}

export function QuestionsStep() {
  const tenant = useTenantCtx();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { draft, nextPath, pathFor } = useApply();
  const update = useUpdateDraft(tenant.slug, draft.id);

  const questions = draft.job.questions;
  const initialIdx = Math.min(
    Math.max(0, Number(searchParams.get("q") ?? 0) || 0),
    Math.max(0, questions.length - 1),
  );

  const [idx, setIdx] = useState(initialIdx);
  const [answers, setAnswers] = useState<Record<string, string | number>>(() =>
    Object.fromEntries(questions.map((q) => [q.id, draft.answers[q.id] ?? ""])),
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const qParam = searchParams.get("q");
    if (qParam !== null) {
      const n = Number(qParam);
      if (Number.isFinite(n) && n >= 0 && n < questions.length) {
        setIdx(n);
      }
    }
  }, [searchParams, questions.length]);

  if (questions.length === 0) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-[#5d6985]">No screening questions for this role.</p>
        <button
          type="button"
          onClick={() => navigate(nextPath("questions"))}
          className="mt-4 rounded-[12px] bg-[#1a77a7] px-5 py-2.5 text-[14px] font-semibold text-white"
        >
          Continue to Review →
        </button>
      </div>
    );
  }

  const q = questions[idx]!;
  const rawVal = answers[q.id] ?? "";
  const strVal = String(rawVal);
  const isText = q.type === "TEXT";
  const yesNo = isYesNoQuestion(q);

  const answeredCount = questions.filter((item) => {
    const v = String(answers[item.id] ?? "").trim();
    return v.length > 0;
  }).length;

  function setValue(val: string | number) {
    setAnswers((prev) => ({ ...prev, [q.id]: val }));
    setErrorMsg(null);
    if (update.isError) update.reset();
  }

  function validateCurrent(): boolean {
    const v = String(answers[q.id] ?? "").trim();
    if (q.required && !v) {
      setErrorMsg("Please answer this question to continue.");
      return false;
    }
    if (isText && q.required && v.length < MIN_TEXT_LEN) {
      setErrorMsg(`Please write at least ${MIN_TEXT_LEN} characters (${v.length}/${MIN_TEXT_LEN}).`);
      return false;
    }
    setErrorMsg(null);
    return true;
  }

  async function handleNext() {
    if (!validateCurrent()) return;
    if (update.isError) update.reset();

    // Build clean payload: only send non-empty answers and coerce NUMBER questions to numeric values
    const payloadAnswers: Record<string, string | number> = {};
    for (const item of questions) {
      const val = answers[item.id];
      if (val === undefined || val === null || String(val).trim() === "") continue;
      if (item.type === "NUMBER") {
        const num = Number(val);
        if (Number.isFinite(num)) payloadAnswers[item.id] = num;
      } else {
        payloadAnswers[item.id] = typeof val === "string" ? val : String(val);
      }
    }

    // Save progress to local storage + backend draft
    try {
      const local = localStorage.getItem(`bh_draft_${draft.id}`);
      if (local) {
        const parsed = JSON.parse(local);
        parsed.answers = payloadAnswers;
        localStorage.setItem(`bh_draft_${draft.id}`, JSON.stringify(parsed));
      }
    } catch {}

    if (idx < questions.length - 1) {
      void update.mutateAsync({ answers: payloadAnswers }).catch(() => {});
      setIdx(idx + 1);
    } else {
      await update.mutateAsync({ answers: payloadAnswers }).catch(() => {});
      navigate(nextPath("questions"));
    }
  }

  function handleBack() {
    setErrorMsg(null);
    if (idx > 0) setIdx(idx - 1);
    else navigate(pathFor("resume"));
  }

  const pct = Math.round(((idx + 1) / questions.length) * 100);

  return (
    <div>
      <div className="p-6 sm:p-8">
        <div className="mb-6">
          <h2 className="font-display text-[22px] font-bold text-[#0f1b3d]">Screening questions</h2>
          <p className="mt-1 text-[14px] text-[#5d6985]">
            Answer each short question so the hiring team can understand your background.
          </p>
        </div>

        {/* Segmented Progress Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-[#d3e8f2] bg-[#eaf4f9] px-4 py-3.5">
          <div className="text-[13.5px] text-[#146592]">
            <strong className="text-[#0f1b3d]">Question {idx + 1} of {questions.length}</strong> · {answeredCount} answered
          </div>
          <div className="flex w-full sm:w-[220px] gap-1.5" aria-label={`Progress ${pct}%`}>
            {questions.map((item, i) => {
              const filled = String(answers[item.id] ?? "").trim().length > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={`Question ${i + 1}`}
                  onClick={() => {
                    setErrorMsg(null);
                    setIdx(i);
                  }}
                  className={clsx(
                    "h-2 flex-1 rounded-full transition",
                    i === idx ? "bg-[#1a77a7]" : filled ? "bg-[#0f7a55]" : "bg-[#d3e8f2]",
                  )}
                />
              );
            })}
          </div>
        </div>

        {/* Active Question Card */}
        <div
          className={clsx(
            "rounded-[14px] border p-5 sm:p-6 transition",
            errorMsg ? "border-[#c2362f] bg-[#fffdfc]" : "border-[#e3e8ef] bg-white",
          )}
        >
          <div className="flex items-start gap-3.5">
            <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] bg-[#eaf4f9] text-[13px] font-bold text-[#146592]">
              {idx + 1}
            </span>
            <div className="min-w-0 flex-1">
              <span className="mb-1.5 inline-block rounded-full bg-[#e8fbff] px-2.5 py-0.5 text-[11px] font-semibold text-[#146592]">
                {q.required ? "Required" : "Optional"}
              </span>
              <h3 className="text-[16px] font-semibold leading-snug text-[#0f1b3d]">{q.prompt}</h3>
              {q.helpText && <p className="mt-1 text-[13px] text-[#5d6985]">{q.helpText}</p>}
            </div>
          </div>

          <div className="mt-5 sm:pl-[44px]">
            {yesNo ? (
              <div className="inline-flex gap-1 rounded-[12px] bg-[#f1f4f8] p-1">
                {q.options.map((opt) => {
                  const sel = strVal === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setValue(opt)}
                      className={clsx(
                        "rounded-[9px] px-7 py-2.5 text-[14px] font-semibold transition",
                        sel ? "bg-white text-[#146592] shadow-sm" : "text-[#5d6985] hover:text-[#0f1b3d]",
                      )}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            ) : q.type === "SINGLE_CHOICE" ? (
              <div className="grid gap-2.5">
                {q.options.map((opt, optIdx) => {
                  const sel = strVal === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setValue(opt)}
                      className={clsx(
                        "flex items-center gap-3 rounded-[12px] border px-4 py-3.5 text-left text-[14px] transition",
                        sel
                          ? "border-[#1a77a7] bg-[#eaf4f9] shadow-[0_0_0_3px_rgba(26,119,167,0.1)]"
                          : "border-[#d3dae5] bg-white hover:border-[#1a77a7]",
                      )}
                    >
                      <span
                        className={clsx(
                          "grid h-[26px] w-[26px] shrink-0 place-items-center rounded-[8px] text-[12px] font-bold",
                          sel ? "bg-[#1a77a7] text-white" : "bg-[#f1f4f8] text-[#5d6985]",
                        )}
                      >
                        {LETTERS[optIdx] ?? optIdx + 1}
                      </span>
                      <span className="font-medium text-[#0f1b3d]">{opt}</span>
                    </button>
                  );
                })}
              </div>
            ) : q.type === "NUMBER" ? (
              <div className="flex items-center gap-3">
                <input
                  id={q.id}
                  type="number"
                  inputMode="decimal"
                  value={strVal}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="Enter a number"
                  className="w-full max-w-[180px] rounded-[12px] border border-[#d3dae5] bg-white px-3.5 py-3 text-[14px] text-[#0f1b3d] outline-none focus:border-[#1a77a7] focus:shadow-[0_0_0_4px_#eaf4f9]"
                />
              </div>
            ) : (
              <div>
                <textarea
                  id={q.id}
                  rows={5}
                  value={strVal}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="Type your response here..."
                  className="w-full resize-y rounded-[12px] border border-[#d3dae5] bg-white px-3.5 py-3 text-[14px] leading-relaxed text-[#0f1b3d] outline-none transition placeholder:text-[#a3acbf] focus:border-[#1a77a7] focus:shadow-[0_0_0_4px_#eaf4f9]"
                />
                <div className="mt-1.5 flex items-center justify-between text-[12px]">
                  <span className={strVal.trim().length >= MIN_TEXT_LEN ? "text-[#0f7a55] font-medium" : "text-[#8b95ad]"}>
                    {strVal.trim().length >= MIN_TEXT_LEN ? (
                      <span className="inline-flex items-center gap-1"><Check size={12} /> Minimum met</span>
                    ) : (
                      `Minimum ${MIN_TEXT_LEN} characters`
                    )}
                  </span>
                  <span className="text-[#8b95ad]">{strVal.length} / 4000</span>
                </div>
              </div>
            )}

            {errorMsg && (
              <p className="mt-2.5 text-[12.5px] font-medium text-[#c2362f]" role="alert">
                {errorMsg}
              </p>
            )}
          </div>
        </div>

        <InlineError error={update.error} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e3e8ef] bg-[#fbfcfd] px-6 py-4 sm:px-8">
        <button
          type="button"
          onClick={handleBack}
          className="rounded-[12px] border border-[#d3dae5] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#0f1b3d] transition hover:border-[#1a77a7] hover:text-[#1a77a7]"
        >
          {idx > 0 ? "← Previous" : "← Back to Resume"}
        </button>
        <button
          type="button"
          disabled={update.isPending}
          onClick={() => void handleNext()}
          className="inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#1a77a7] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_16px_rgba(26,119,167,0.28)] transition hover:bg-[#146592] disabled:bg-[#a9c9da]"
        >
          {idx < questions.length - 1
            ? "Next Question →"
            : update.isPending
              ? "Saving..."
              : "Continue to Review →"}
        </button>
      </div>
    </div>
  );
}
