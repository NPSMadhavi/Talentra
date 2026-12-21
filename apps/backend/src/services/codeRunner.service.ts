/**
 * Round 2 live-coding runner.
 *
 * Runs a candidate's program once per test case: test input goes to stdin and
 * stdout is compared with the expected output. Each run gets its own temp
 * directory, a stripped environment (no server secrets), a wall-clock timeout
 * and an output cap. JavaScript/TypeScript run under Node's permission model
 * (no file access outside the run dir, no child processes, no workers).
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import ts from "typescript";

export type CodeLanguage = "javascript" | "typescript" | "python" | "java";

export interface CodeTest {
  id: string;
  title?: string;
  input: string;
  expectedOutput: string;
  hidden?: boolean;
  weight?: number;
}

export type CodeTestStatus = "PASSED" | "WRONG_ANSWER" | "RUNTIME_ERROR" | "TIME_LIMIT_EXCEEDED" | "COMPILE_ERROR";

export interface CodeTestResult {
  id: string;
  title: string;
  hidden: boolean;
  passed: boolean;
  status: CodeTestStatus;
  timeMs: number;
  /** Only present for visible tests: hidden test data never leaves the server. */
  input?: string;
  expectedOutput?: string;
  actualOutput?: string;
  stderr?: string;
}

export interface CodeRunSummary {
  language: CodeLanguage;
  compiled: boolean;
  compileOutput: string;
  results: CodeTestResult[];
  passed: number;
  total: number;
  scorePct: number;
}

interface ProcessResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  outputLimited: boolean;
  timeMs: number;
}

interface Prepared {
  dir: string;
  cmd: string;
  args: string[];
  timeoutMs: number;
}

const OUTPUT_LIMIT_BYTES = 4 * 1024 * 1024;
const MAX_CODE_BYTES = 128 * 1024;
const MAX_CONCURRENT = Math.max(2, Math.min(6, os.cpus().length));
const PYTHON_BIN = process.env.PYTHON_BIN || (process.platform === "win32" ? "python" : "python3");

export const LANGUAGE_LABELS: Record<CodeLanguage, string> = {
  javascript: "JavaScript (Node.js)",
  typescript: "TypeScript",
  python: "Python 3",
  java: "Java",
};

// ── availability ───────────────────────────────────────────────────────────

let availableCache: CodeLanguage[] | null = null;

function commandWorks(cmd: string, args: string[]): boolean {
  try {
    const r = spawnSync(cmd, args, { timeout: 8000, windowsHide: true, encoding: "utf8" });
    return r.status === 0;
  } catch {
    return false;
  }
}

/** Languages this server can actually compile and run. Probed once. */
export function availableLanguages(): CodeLanguage[] {
  if (availableCache) return availableCache;
  const langs: CodeLanguage[] = ["javascript", "typescript"];
  if (commandWorks(PYTHON_BIN, ["--version"])) langs.push("python");
  if (commandWorks("javac", ["-version"]) && commandWorks("java", ["-version"])) langs.push("java");
  availableCache = langs;
  return langs;
}

export function isCodeLanguage(v: unknown): v is CodeLanguage {
  return v === "javascript" || v === "typescript" || v === "python" || v === "java";
}

// ── starter templates (stdin → stdout) ─────────────────────────────────────

export function starterCode(language: CodeLanguage): string {
  switch (language) {
    case "javascript":
      return `const input = require("fs").readFileSync(0, "utf8");

function solve(input) {
  const lines = input.split(/\\r?\\n/).filter((l) => l.length > 0);
  // TODO: compute the answer from the input lines
  return "";
}

process.stdout.write(String(solve(input)) + "\\n");
`;
    case "typescript":
      return `import { readFileSync } from "fs";

function solve(input: string): string {
  const lines = input.split(/\\r?\\n/).filter((l) => l.length > 0);
  // TODO: compute the answer from the input lines
  return "";
}

process.stdout.write(solve(readFileSync(0, "utf8")) + "\\n");
`;
    case "python":
      return `import sys


def solve(data: str) -> str:
    lines = [l for l in data.splitlines() if l.strip()]
    # TODO: compute the answer from the input lines
    return ""


if __name__ == "__main__":
    print(solve(sys.stdin.read()))
`;
    case "java":
      return `import java.io.*;
import java.util.*;

public class Main {
    static String solve(String input) {
        String[] lines = input.split("\\\\R");
        // TODO: compute the answer from the input lines
        return "";
    }

    public static void main(String[] args) throws IOException {
        String input = new String(System.in.readAllBytes(), "UTF-8");
        System.out.println(solve(input));
    }
}
`;
  }
}

export function starterTemplates(langs: CodeLanguage[] = availableLanguages()): Record<string, string> {
  return Object.fromEntries(langs.map((l) => [l, starterCode(l)]));
}

// ── process execution ──────────────────────────────────────────────────────

let running = 0;
const waiters: Array<() => void> = [];
async function acquire(): Promise<() => void> {
  if (running >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiters.push(resolve));
  running++;
  return () => {
    running--;
    waiters.shift()?.();
  };
}

function sandboxEnv(dir: string): NodeJS.ProcessEnv {
  // Never pass the server's environment (DB URL, SMTP, API keys) to candidate code.
  const keep = ["PATH", "Path", "SYSTEMROOT", "SystemRoot", "WINDIR", "COMSPEC", "PATHEXT", "JAVA_HOME", "LANG"];
  const out: NodeJS.ProcessEnv = {};
  for (const k of keep) if (process.env[k]) out[k] = process.env[k];
  out.TEMP = dir;
  out.TMP = dir;
  out.TMPDIR = dir;
  out.HOME = dir;
  out.USERPROFILE = dir;
  out.PYTHONIOENCODING = "utf-8";
  out.PYTHONDONTWRITEBYTECODE = "1";
  return out;
}

async function execProcess(cmd: string, args: string[], opts: { cwd: string; stdin: string; timeoutMs: number }): Promise<ProcessResult> {
  const release = await acquire();
  const started = Date.now();
  try {
    return await new Promise<ProcessResult>((resolve) => {
      let stdout = "";
      let stderr = "";
      let bytes = 0;
      let timedOut = false;
      let outputLimited = false;
      let settled = false;

      const child = spawn(cmd, args, { cwd: opts.cwd, env: sandboxEnv(opts.cwd), windowsHide: true });
      const kill = () => {
        try {
          child.kill("SIGKILL");
        } catch {
          /* already gone */
        }
      };
      const timer = setTimeout(() => {
        timedOut = true;
        kill();
      }, opts.timeoutMs);

      const onData = (chunk: Buffer, which: "out" | "err") => {
        bytes += chunk.length;
        if (bytes > OUTPUT_LIMIT_BYTES) {
          outputLimited = true;
          kill();
          return;
        }
        if (which === "out") stdout += chunk.toString("utf8");
        else stderr += chunk.toString("utf8");
      };
      child.stdout.on("data", (c: Buffer) => onData(c, "out"));
      child.stderr.on("data", (c: Buffer) => onData(c, "err"));
      child.stdin.on("error", () => undefined);

      const finish = (exitCode: number | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ stdout, stderr, exitCode, timedOut, outputLimited, timeMs: Date.now() - started });
      };
      child.on("error", (err) => {
        stderr += String(err.message || err);
        finish(-1);
      });
      child.on("close", (code) => finish(code));

      child.stdin.end(opts.stdin);
    });
  } finally {
    release();
  }
}

function javaMainClass(code: string): string {
  const m = code.match(/public\s+(?:final\s+|abstract\s+)*class\s+([A-Za-z_$][\w$]*)/);
  return m?.[1] ?? "Main";
}

async function prepare(language: CodeLanguage, code: string): Promise<{ prepared?: Prepared; compileError?: string }> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "talentra-run-"));
  switch (language) {
    case "javascript": {
      await fs.writeFile(path.join(dir, "main.js"), code, "utf8");
      return { prepared: { dir, cmd: process.execPath, args: nodeArgs(dir, "main.js"), timeoutMs: 4000 } };
    }
    case "typescript": {
      const out = ts.transpileModule(code, {
        reportDiagnostics: true,
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
      });
      const errors = (out.diagnostics ?? []).filter((d) => d.category === ts.DiagnosticCategory.Error);
      if (errors.length) {
        return { prepared: { dir, cmd: "", args: [], timeoutMs: 0 }, compileError: errors.map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n")).join("\n") };
      }
      await fs.writeFile(path.join(dir, "main.js"), out.outputText, "utf8");
      return { prepared: { dir, cmd: process.execPath, args: nodeArgs(dir, "main.js"), timeoutMs: 4000 } };
    }
    case "python": {
      await fs.writeFile(path.join(dir, "main.py"), code, "utf8");
      return { prepared: { dir, cmd: PYTHON_BIN, args: ["-I", "-S", "-B", "-X", "utf8", "main.py"], timeoutMs: 5000 } };
    }
    case "java": {
      const cls = javaMainClass(code);
      await fs.writeFile(path.join(dir, `${cls}.java`), code, "utf8");
      const compile = await execProcess("javac", ["-encoding", "UTF-8", "-nowarn", "-d", ".", `${cls}.java`], { cwd: dir, stdin: "", timeoutMs: 30_000 });
      if (compile.exitCode !== 0) {
        return { prepared: { dir, cmd: "", args: [], timeoutMs: 0 }, compileError: (compile.stderr || compile.stdout || "Compilation failed").slice(0, 4000) };
      }
      return { prepared: { dir, cmd: "java", args: ["-Xmx256m", "-Xss32m", "-XX:+UseSerialGC", "-cp", ".", cls], timeoutMs: 6000 } };
    }
  }
}

function nodeArgs(dir: string, file: string): string[] {
  return ["--permission", `--allow-fs-read=${dir}`, "--max-old-space-size=256", "--no-warnings", "--stack-size=4096", file];
}

export function normalizeOutput(s: string): string {
  return s
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .join("\n")
    .replace(/\n+$/, "")
    .replace(/^\n+/, "");
}

function cleanStderr(s: string, dir: string): string {
  return s.split(dir).join(".").slice(0, 2000);
}

/** Run once with custom stdin (the console's "Run with custom input"). */
export async function runOnce(language: CodeLanguage, code: string, stdin: string) {
  if (Buffer.byteLength(code, "utf8") > MAX_CODE_BYTES) throw new Error("code_too_large");
  const { prepared, compileError } = await prepare(language, code);
  try {
    if (compileError) return { compiled: false, compileOutput: cleanStderr(compileError, prepared!.dir), stdout: "", stderr: "", timeMs: 0, timedOut: false, exitCode: null };
    const p = prepared!;
    const r = await execProcess(p.cmd, p.args, { cwd: p.dir, stdin, timeoutMs: p.timeoutMs });
    return {
      compiled: true,
      compileOutput: "",
      stdout: r.stdout.slice(0, 20_000),
      stderr: cleanStderr(r.stderr, p.dir) + (r.outputLimited ? "\nOutput limit exceeded." : ""),
      timeMs: r.timeMs,
      timedOut: r.timedOut,
      exitCode: r.exitCode,
    };
  } finally {
    if (prepared) await fs.rm(prepared.dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Compile once, then run every test case. */
export async function runCodeTests(params: { language: CodeLanguage; code: string; tests: CodeTest[] }): Promise<CodeRunSummary> {
  const { language, code, tests } = params;
  if (Buffer.byteLength(code, "utf8") > MAX_CODE_BYTES) throw new Error("code_too_large");
  const totalWeight = tests.reduce((n, t) => n + (t.weight ?? 1), 0) || 1;
  const { prepared, compileError } = await prepare(language, code);
  try {
    if (compileError) {
      const msg = cleanStderr(compileError, prepared!.dir);
      return {
        language,
        compiled: false,
        compileOutput: msg,
        results: tests.map((t, i) => ({
          id: t.id,
          title: t.title || `Test ${i + 1}`,
          hidden: Boolean(t.hidden),
          passed: false,
          status: "COMPILE_ERROR",
          timeMs: 0,
          ...(t.hidden ? {} : { input: t.input, expectedOutput: t.expectedOutput }),
        })),
        passed: 0,
        total: tests.length,
        scorePct: 0,
      };
    }

    const p = prepared!;
    // Tests run concurrently (bounded by the process semaphore); limits are per process.
    const results: CodeTestResult[] = await Promise.all(
      tests.map(async (t, i): Promise<CodeTestResult> => {
        const r = await execProcess(p.cmd, p.args, { cwd: p.dir, stdin: t.input, timeoutMs: p.timeoutMs });
        let status: CodeTestStatus;
        if (r.timedOut) status = "TIME_LIMIT_EXCEEDED";
        else if (r.outputLimited || r.exitCode !== 0) status = "RUNTIME_ERROR";
        else status = normalizeOutput(r.stdout) === normalizeOutput(t.expectedOutput) ? "PASSED" : "WRONG_ANSWER";
        return {
          id: t.id,
          title: t.title || `Test ${i + 1}`,
          hidden: Boolean(t.hidden),
          passed: status === "PASSED",
          status,
          timeMs: r.timeMs,
          ...(t.hidden
            ? {}
            : {
                input: t.input,
                expectedOutput: t.expectedOutput,
                actualOutput: r.stdout.slice(0, 4000),
                stderr: cleanStderr(r.stderr, p.dir),
              }),
        };
      }),
    );
    const earned = tests.reduce((n, t, i) => n + (results[i]!.passed ? t.weight ?? 1 : 0), 0);
    return {
      language,
      compiled: true,
      compileOutput: "",
      results,
      passed: results.filter((r) => r.passed).length,
      total: tests.length,
      scorePct: Math.round((earned / totalWeight) * 100),
    };
  } finally {
    if (prepared) await fs.rm(prepared.dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
