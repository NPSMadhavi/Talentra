import { useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView, keymap } from "@codemirror/view";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { getCodeMirrorLanguageExtension } from "@/lib/codeMirrorLanguages";

export type CodeLanguage = "javascript" | "typescript" | "python" | "java";

export interface CodingChallengeDto {
  source: "ai" | "bank";
  inputFormat: string;
  outputFormat: string;
  constraints: string[];
  languages: CodeLanguage[];
  defaultLanguage: CodeLanguage;
  starterCode: Record<string, string>;
  samples: Array<{ id: string; input: string; output: string }>;
  totalTests: number;
  hiddenTestCount: number;
  passPercentage: number;
}

interface TestResult {
  id: string;
  title: string;
  passed: boolean;
  status: "PASSED" | "WRONG_ANSWER" | "RUNTIME_ERROR" | "TIME_LIMIT_EXCEEDED" | "COMPILE_ERROR";
  timeMs: number;
  input?: string;
  expectedOutput?: string;
  actualOutput?: string;
  stderr?: string;
}

type RunOutput =
  | { mode: "samples"; compiled: boolean; compileOutput: string; results: TestResult[]; passed: number; total: number }
  | { mode: "custom"; compiled: boolean; compileOutput: string; stdout: string; stderr: string; timeMs: number; timedOut: boolean; exitCode: number | null };

export const LANGUAGE_LABEL: Record<CodeLanguage, string> = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  python: "Python 3",
  java: "Java",
};

export const STATUS_LABEL: Record<TestResult["status"], string> = {
  PASSED: "Passed",
  WRONG_ANSWER: "Wrong answer",
  RUNTIME_ERROR: "Runtime error",
  TIME_LIMIT_EXCEEDED: "Time limit exceeded",
  COMPILE_ERROR: "Compile error",
};

export function ItSandboxWorkspace({
  tenantSlug,
  appId,
  challenge,
  language,
  code,
  onChangeLanguage,
  onChangeCode,
  onClipboardViolation,
}: {
  tenantSlug: string;
  appId: string;
  challenge: CodingChallengeDto;
  language: CodeLanguage;
  code: string;
  onChangeLanguage: (lang: CodeLanguage) => void;
  onChangeCode: (code: string) => void;
  onClipboardViolation: (kind: "copy" | "paste", detail: string) => void;
}) {
  const [running, setRunning] = useState<"samples" | "custom" | null>(null);
  const [output, setOutput] = useState<RunOutput | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [customInput, setCustomInput] = useState(() => challenge.samples[0]?.input ?? "");
  const [showCustom, setShowCustom] = useState(false);
  const internalClipboard = useRef<string>("");
  const runRef = useRef<(mode: "samples" | "custom") => Promise<void>>(async () => undefined);
  const violationRef = useRef(onClipboardViolation);
  violationRef.current = onClipboardViolation;

  const run = async (mode: "samples" | "custom") => {
    setRunning(mode);
    setRunError(null);
    try {
      const res = await fetch(`/api/t/${tenantSlug}/workflow/applications/${appId}/round2/run-sandbox`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({ language, code, ...(mode === "custom" ? { customInput } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = typeof data?.error === "object" ? data.error?.code : data?.error;
        throw new Error(
          code === "run_too_fast"
            ? "Please wait a moment before running again."
            : code === "code_required"
              ? "Write some code first before running tests."
              : "We couldn't run your code right now. Please try again in a moment.",
        );
      }
      setOutput(data as RunOutput);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : "Run failed.");
    } finally {
      setRunning(null);
    }
  };

  runRef.current = run;

  const editorExtensions = useMemo(() => {
    const captureCopyOrCut = (event: ClipboardEvent, view: EditorView) => {
      const { from, to } = view.state.selection.main;
      internalClipboard.current = from === to ? "" : view.state.doc.sliceString(from, to);
      event.stopPropagation();
      return false;
    };

    const clipboardGuard = EditorView.domEventHandlers({
      copy: captureCopyOrCut,
      cut: captureCopyOrCut,
      paste: (event) => {
        event.stopPropagation();
        const text = event.clipboardData?.getData("text") ?? "";
        if (text && text === internalClipboard.current) return false;
        event.preventDefault();
        violationRef.current("paste", `Pasted ${text.length} characters from outside the code editor (blocked).`);
        return true;
      },
    });

    const runShortcut = keymap.of([
      {
        key: "Mod-Enter",
        run: () => {
          void runRef.current("samples");
          return true;
        },
      },
    ]);

    return [...getCodeMirrorLanguageExtension(language), runShortcut, clipboardGuard];
  }, [language]);

  const sampleResults = output?.mode === "samples" ? output : null;
  const custom = output?.mode === "custom" ? output : null;

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-slate-50 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-white p-0.5">
          {challenge.languages.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => onChangeLanguage(l)}
              className={clsx(
                "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                language === l ? "bg-[#1a77a7] text-white" : "text-ink-2 hover:text-ink",
              )}
            >
              {LANGUAGE_LABEL[l]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => setShowCustom((v) => !v)}>
            {showCustom ? "Hide custom input" : "Custom input"}
          </Button>
          <Button size="sm" loading={running === "samples"} disabled={running !== null} onClick={() => void run("samples")}>
            ▶ Run sample tests
          </Button>
        </div>
      </div>

      <div className="relative bg-[#0f172a] font-mono text-xs" aria-label={`${LANGUAGE_LABEL[language]} solution`}>
        <CodeMirror
          value={code}
          height="420px"
          theme={oneDark}
          extensions={editorExtensions}
          onChange={onChangeCode}
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            highlightSpecialChars: true,
            foldGutter: true,
            drawSelection: true,
            indentOnInput: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: true,
            highlightActiveLine: true,
            tabSize: 4,
          }}
        />
      </div>

      {showCustom && (
        <div className="space-y-2 border-t border-line bg-white p-4">
          <div className="flex items-center justify-between">
            <label htmlFor="custom-stdin" className="text-xs font-bold text-ink">
              Custom stdin
            </label>
            <Button size="sm" variant="ghost" loading={running === "custom"} disabled={running !== null} onClick={() => void run("custom")}>
              Run with this input
            </Button>
          </div>
          <textarea
            id="custom-stdin"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            rows={4}
            spellCheck={false}
            className="w-full rounded-lg border border-line-2 bg-slate-50 p-2 font-mono text-[11px] focus:border-brand focus:outline-none"
          />
        </div>
      )}

      {(output || runError) && (
        <div className="space-y-3 border-t border-line bg-slate-50 p-4 text-xs">
          {runError && <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 font-medium text-rose-700">{runError}</div>}

          {output && !output.compiled && (
            <div>
              <p className="mb-1 font-bold text-rose-700">Compilation failed</p>
              <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-rose-950 p-3 font-mono text-[11px] text-rose-200">{output.compileOutput}</pre>
            </div>
          )}

          {custom && custom.compiled && (
            <div className="space-y-2">
              <p className="font-bold text-ink">
                Output · {custom.timeMs} ms{custom.timedOut ? " · time limit exceeded" : ""}
                {custom.exitCode !== 0 && !custom.timedOut ? ` · exit code ${custom.exitCode}` : ""}
              </p>
              <pre className="min-h-[2rem] overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">{custom.stdout || " "}</pre>
              {custom.stderr && <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-rose-950 p-3 font-mono text-[11px] text-rose-200">{custom.stderr}</pre>}
            </div>
          )}

          {sampleResults && sampleResults.compiled && (
            <div className="space-y-2">
              <p className="font-bold text-ink">
                Sample tests: {sampleResults.passed}/{sampleResults.total} passed
                <span className="ml-2 font-medium text-ink-muted">
                  · {challenge.hiddenTestCount} hidden tests run when you submit
                </span>
              </p>
              {sampleResults.results.map((r) => (
                <details key={r.id} open={!r.passed} className={clsx("rounded-xl border p-2.5", r.passed ? "border-emerald-200 bg-emerald-50/70" : "border-rose-200 bg-rose-50/70")}>
                  <summary className="flex cursor-pointer items-center justify-between gap-2 font-semibold text-ink">
                    <span>{r.title}</span>
                    <span className={r.passed ? "text-emerald-700" : "text-rose-700"}>
                      {STATUS_LABEL[r.status]} · {r.timeMs} ms
                    </span>
                  </summary>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    <div>
                      <p className="mb-0.5 text-[10px] font-bold uppercase text-ink-muted">Input</p>
                      <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-white p-2 font-mono text-[11px]">{r.input}</pre>
                    </div>
                    <div>
                      <p className="mb-0.5 text-[10px] font-bold uppercase text-ink-muted">Expected</p>
                      <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-white p-2 font-mono text-[11px]">{r.expectedOutput}</pre>
                    </div>
                    <div>
                      <p className="mb-0.5 text-[10px] font-bold uppercase text-ink-muted">Your output</p>
                      <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-white p-2 font-mono text-[11px]">{r.actualOutput || " "}</pre>
                    </div>
                  </div>
                  {r.stderr && <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded bg-rose-950 p-2 font-mono text-[11px] text-rose-200">{r.stderr}</pre>}
                </details>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
