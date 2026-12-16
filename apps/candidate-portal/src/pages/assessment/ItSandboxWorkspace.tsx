import { useRef, useState } from "react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";

export type ItRuntime = "node" | "typescript" | "python" | "java" | "cpp" | "react";

export interface SandboxFile {
  filename: string;
  language: string;
  content: string;
}

interface ItRunOutput {
  runnerMode: string;
  syntaxValid: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
  testResults: Array<{ id: string; title: string; passed: boolean; details: string }>;
}

const COMPILERS: Array<{ id: ItRuntime; label: string; ext: string; lang: string; starter: string }> = [
  {
    id: "node",
    label: "JavaScript",
    ext: "solution.js",
    lang: "javascript",
    starter: `function solve(input) {\n  // Write your JavaScript solution here\n  return input;\n}\n\nmodule.exports = { solve };\n`,
  },
  {
    id: "typescript",
    label: "TypeScript",
    ext: "solution.ts",
    lang: "typescript",
    starter: `export function solve<T>(input: T): T {\n  // Write your TypeScript solution here\n  return input;\n}\n`,
  },
  {
    id: "python",
    label: "Python",
    ext: "solution.py",
    lang: "python",
    starter: `def solve(data):\n    # Write your Python solution here\n    return data\n\nif __name__ == "__main__":\n    print("Ready")\n`,
  },
  {
    id: "java",
    label: "Java",
    ext: "Solution.java",
    lang: "java",
    starter: `public class Solution {\n    public static String solve(String input) {\n        // Write your Java solution here\n        return input;\n    }\n    public static void main(String[] args) {\n        System.out.println("Ready");\n    }\n}\n`,
  },
  {
    id: "cpp",
    label: "C++",
    ext: "solution.cpp",
    lang: "cpp",
    starter: `#include <iostream>\n#include <string>\n\nstd::string solve(const std::string& input) {\n    // Write your C++ solution here\n    return input;\n}\n\nint main() {\n    std::cout << "Ready" << std::endl;\n    return 0;\n}\n`,
  },
  {
    id: "react",
    label: "React",
    ext: "App.tsx",
    lang: "tsx",
    starter: `import { useState } from "react";\n\nexport default function App() {\n  const [count, setCount] = useState(0);\n  return <button onClick={() => setCount((c) => c + 1)}>Count: {count}</button>;\n}\n`,
  },
];

export function ItSandboxWorkspace({
  tenantSlug,
  appId,
  initialRuntime = "node",
  files,
  onChangeFiles,
}: {
  tenantSlug: string;
  appId: string;
  initialRuntime?: ItRuntime;
  files: SandboxFile[];
  onChangeFiles: (next: SandboxFile[]) => void;
}) {
  const [runtime, setRuntime] = useState<ItRuntime>(initialRuntime);
  const [activeIdx, setActiveIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const [runOutput, setRunOutput] = useState<ItRunOutput | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const draftsByRuntimeRef = useRef<Partial<Record<ItRuntime, SandboxFile[]>>>({
    [initialRuntime]: files,
  });
  const editorRef = useRef<HTMLTextAreaElement>(null);

  const handleSelectRuntime = (nextRuntime: ItRuntime) => {
    if (nextRuntime === runtime) return;
    draftsByRuntimeRef.current[runtime] = files;
    const saved = draftsByRuntimeRef.current[nextRuntime];
    if (saved && saved.length > 0) {
      onChangeFiles(saved);
    } else {
      const spec = COMPILERS.find((c) => c.id === nextRuntime) ?? COMPILERS[0]!;
      onChangeFiles([{ filename: spec.ext, language: spec.lang, content: spec.starter }]);
    }
    setActiveIdx(0);
    setRuntime(nextRuntime);
    setRunError(null);
    requestAnimationFrame(() => editorRef.current?.focus());
  };

  const activeFile = files[activeIdx] || files[0] || { filename: "src/index.ts", language: "typescript", content: "" };
  const lineCount = Math.max(16, activeFile.content.split(/\r?\n/).length);

  const updateActiveContent = (content: string) => {
    const next = files.map((f, idx) => (idx === activeIdx ? { ...f, content } : f));
    onChangeFiles(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const updated = activeFile.content.slice(0, start) + "  " + activeFile.content.slice(end);
      updateActiveContent(updated);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  const handleRunTests = async () => {
    setRunning(true);
    setRunError(null);
    try {
      const res = await fetch(`/api/t/${tenantSlug}/workflow/applications/${appId}/round2/run-sandbox`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({
          domain: "IT",
          runtime,
          submissionFiles: files,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Compiler returned HTTP ${res.status}`);
      }
      const data = await res.json();
      setRunOutput({
        runnerMode: data.runnerMode || "VM_SANDBOX",
        syntaxValid: Boolean(data.syntaxValid),
        stdout: String(data.stdout || ""),
        stderr: String(data.stderr || ""),
        durationMs: Number(data.durationMs || 0),
        testResults: Array.isArray(data.testResults) ? data.testResults : [],
      });
    } catch (err: any) {
      setRunError(err?.message || "Failed to execute code.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
      {/* Compiler Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {files.map((f, idx) => (
            <button
              key={`${f.filename}-${idx}`}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={clsx(
                "rounded-lg px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer shrink-0",
                idx === activeIdx
                  ? "bg-white text-ink font-semibold border border-line shadow-xs"
                  : "text-ink-muted hover:text-ink",
              )}
            >
              {f.filename}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center rounded-lg border border-line bg-white p-0.5">
            {COMPILERS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectRuntime(c.id)}
                className={clsx(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  runtime === c.id ? "bg-[#1a77a7] text-white" : "text-ink-2 hover:text-ink",
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
          <Button size="sm" loading={running} onClick={() => void handleRunTests()}>
            ▶ Run
          </Button>
        </div>
      </div>

      {/* Code Editor */}
      <div className="relative flex bg-[#0f172a] font-mono text-xs text-slate-100">
        <div
          aria-hidden
          className="select-none border-r border-slate-800 bg-[#0b1120] px-3 py-3 text-right text-slate-500 leading-6"
        >
          {Array.from({ length: lineCount }).map((_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={editorRef}
          value={activeFile.content}
          onChange={(e) => updateActiveContent(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          rows={Math.max(16, Math.min(24, lineCount + 1))}
          className="w-full resize-y bg-transparent p-3 font-mono text-xs leading-6 text-slate-100 focus:outline-none"
          placeholder={`Write your ${runtime} solution...`}
        />
      </div>

      {/* Console & Test Results */}
      {(runOutput || runError) && (
        <div className="border-t border-line bg-slate-50 p-4 text-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-ink">
              Console {runOutput ? `· ${runOutput.durationMs}ms` : ""}
            </span>
            {runOutput && (
              <span
                className={clsx(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  runOutput.syntaxValid ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800",
                )}
              >
                {runOutput.syntaxValid ? "Compiled" : "Error"}
              </span>
            )}
          </div>

          {runError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700 font-medium">
              {runError}
            </div>
          )}

          {runOutput?.stdout && (
            <pre className="rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-emerald-300 overflow-x-auto whitespace-pre-wrap">
              {runOutput.stdout}
            </pre>
          )}
          {runOutput?.stderr && (
            <pre className="rounded-lg bg-rose-950 p-3 font-mono text-[11px] text-rose-200 overflow-x-auto whitespace-pre-wrap">
              {runOutput.stderr}
            </pre>
          )}

          {runOutput && runOutput.testResults.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-3">
              {runOutput.testResults.map((tr) => (
                <div
                  key={tr.id}
                  className={clsx(
                    "rounded-xl border p-2.5",
                    tr.passed ? "border-emerald-200 bg-emerald-50/70" : "border-rose-200 bg-rose-50/70",
                  )}
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-ink">
                    <span className="truncate">{tr.title}</span>
                    <span className={tr.passed ? "text-emerald-700" : "text-rose-700"}>
                      {tr.passed ? "PASS" : "FAIL"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-2">{tr.details}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
