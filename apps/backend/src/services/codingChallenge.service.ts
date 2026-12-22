/**
 * Round 2 IT live task: a console program (stdin → stdout) checked by test cases.
 *
 * Expected outputs are never guessed by an LLM. They come from a reference
 * solution that the server runs itself:
 *  - AI path: the model writes the problem plus a Python reference solution and
 *    test inputs; the reference is executed on every input to produce the
 *    expected outputs. Any failure → the vetted bank below.
 *  - Bank path: hand-written problems with TypeScript reference solutions and
 *    seeded random test generators, so every candidate gets different hidden tests.
 */
import crypto from "node:crypto";
import { aiEnabled } from "../config/env.js";
import { callAiJson } from "./ai.service.js";
import {
  availableLanguages,
  runOnce,
  starterTemplates,
  type CodeLanguage,
  type CodeTest,
} from "./codeRunner.service.js";
import { logger } from "../utils/logger.js";

export interface CodingSample {
  id: string;
  input: string;
  output: string;
}

export interface CodingChallenge {
  source: "ai" | "bank";
  problemId: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string[];
  languages: CodeLanguage[];
  defaultLanguage: CodeLanguage;
  starterCode: Record<string, string>;
  samples: CodingSample[];
  /** Server-only: every test case, samples first. Stripped before reaching the candidate. */
  tests: CodeTest[];
  passPercentage: number;
}

export interface GeneratedCodingTask {
  title: string;
  description: string;
  problemStatement: string;
  challenge: CodingChallenge;
}

export type Rng = () => number;

export function rngFrom(seed: string): Rng {
  let h = crypto.createHash("sha256").update(seed).digest().readUInt32LE(0);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
export const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;

interface BankProblem {
  id: string;
  title: string;
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string[];
  samples: string[];
  /** size: 0 = edge, 1 = normal, 2 = large */
  generate: (r: Rng, size: 0 | 1 | 2) => string;
  solve: (input: string) => string;
}

const lines = (s: string) => s.replace(/\r\n?/g, "\n").split("\n");

const SERVICES = ["auth", "billing", "search", "gateway", "orders", "payments", "notify", "catalog"] as const;
const WORDS = ["data", "cloud", "api", "cache", "queue", "deploy", "build", "test", "error", "user", "fast", "scale", "node", "sync"] as const;

export const CODING_BANK: BankProblem[] = [
  {
    id: "log-error-report",
    title: "Service Error Report",
    statement:
      "Your on-call dashboard receives raw application log lines. Count the ERROR entries per service and print a report so the busiest failing service is at the top.",
    inputFormat:
      "First line: N, the number of log lines. Each of the next N lines: `<timestamp> <LEVEL> <service> <message...>` where LEVEL is INFO, WARN or ERROR.",
    outputFormat:
      "For every service with at least one ERROR print `<service> <count>`, sorted by count (highest first), ties by service name (A→Z). If there are no ERROR lines print `NO ERRORS`.",
    constraints: ["0 ≤ N ≤ 20000", "service names are lowercase words", "messages may contain spaces"],
    samples: [
      "6\n10:00:01 INFO auth login ok\n10:00:02 ERROR billing card declined\n10:00:03 ERROR auth token expired\n10:00:04 WARN search slow query\n10:00:05 ERROR billing gateway timeout\n10:00:06 INFO billing retry ok\n",
      "2\n09:00:00 INFO search warmup\n09:00:01 WARN search cache miss\n",
    ],
    generate: (r, size) => {
      const n = size === 0 ? int(r, 0, 1) : size === 1 ? int(r, 5, 40) : int(r, 4000, 9000);
      const out = [String(n)];
      for (let i = 0; i < n; i++) {
        const level = pick(r, ["INFO", "INFO", "WARN", "ERROR"] as const);
        const ts = `${String(int(r, 0, 23)).padStart(2, "0")}:${String(int(r, 0, 59)).padStart(2, "0")}:${String(int(r, 0, 59)).padStart(2, "0")}`;
        out.push(`${ts} ${level} ${pick(r, SERVICES)} ${pick(r, WORDS)} ${pick(r, WORDS)}`);
      }
      return out.join("\n") + "\n";
    },
    solve: (input) => {
      const ls = lines(input);
      const n = Number(ls[0] || 0);
      const counts = new Map<string, number>();
      for (let i = 1; i <= n; i++) {
        const parts = (ls[i] || "").trim().split(/\s+/);
        if (parts[1] === "ERROR" && parts[2]) counts.set(parts[2], (counts.get(parts[2]) || 0) + 1);
      }
      if (!counts.size) return "NO ERRORS";
      return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
        .map(([s, c]) => `${s} ${c}`)
        .join("\n");
    },
  },
  {
    id: "merge-booking-windows",
    title: "Merge Booking Windows",
    statement:
      "A meeting-room service stores bookings as [start, end) minute ranges. Merge all bookings that overlap or touch so the calendar shows the minimum set of busy windows.",
    inputFormat: "First line: N. Each of the next N lines: two integers `start end` with start < end. Bookings are not sorted.",
    outputFormat: "First line: M, the number of merged windows. Then M lines `start end` in ascending order of start.",
    constraints: ["1 ≤ N ≤ 50000", "0 ≤ start < end ≤ 10^9", "windows that touch (end == next start) are merged"],
    samples: ["4\n30 45\n0 10\n5 20\n45 50\n", "3\n1 2\n5 6\n3 4\n"],
    generate: (r, size) => {
      const n = size === 0 ? 1 : size === 1 ? int(r, 3, 25) : int(r, 20000, 40000);
      const span = size === 2 ? 1_000_000_000 : 200;
      const out = [String(n)];
      for (let i = 0; i < n; i++) {
        const s = int(r, 0, span - 2);
        const e = Math.min(span, s + int(r, 1, size === 2 ? 60000 : 25));
        out.push(`${s} ${e}`);
      }
      return out.join("\n") + "\n";
    },
    solve: (input) => {
      const ls = lines(input);
      const n = Number(ls[0] || 0);
      const iv: Array<[number, number]> = [];
      for (let i = 1; i <= n; i++) {
        const [a, b] = (ls[i] || "").trim().split(/\s+/).map(Number);
        iv.push([a!, b!]);
      }
      iv.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      const merged: Array<[number, number]> = [];
      for (const [s, e] of iv) {
        const last = merged[merged.length - 1];
        if (last && s <= last[1]) last[1] = Math.max(last[1], e);
        else merged.push([s, e]);
      }
      return [String(merged.length), ...merged.map(([s, e]) => `${s} ${e}`)].join("\n");
    },
  },
  {
    id: "bracket-validator",
    title: "Config Bracket Validator",
    statement:
      "Before a configuration template is deployed, every bracket must be balanced and correctly nested. Brackets are (), [] and {}; every other character is ignored.",
    inputFormat: "First line: T. Each of the next T lines is one non-empty template string (no spaces).",
    outputFormat: "For each template print `YES` if its brackets are balanced and properly nested, otherwise `NO`.",
    constraints: ["1 ≤ T ≤ 2000", "1 ≤ length ≤ 10000"],
    samples: ["4\n{a:[1,2],b:(x)}\n([)]\n((ok)\nplain\n", "2\n{[()()]}\n}{\n"],
    generate: (r, size) => {
      const t = size === 0 ? int(r, 1, 3) : size === 1 ? int(r, 5, 15) : int(r, 200, 400);
      const out = [String(t)];
      const pairs = ["()", "[]", "{}"];
      for (let i = 0; i < t; i++) {
        const len = size === 2 ? int(r, 2000, 6000) : int(r, 1, 18);
        const stack: string[] = [];
        let s = "";
        for (let k = 0; k < len; k++) {
          const roll = r();
          if (roll < 0.35) {
            const p = pick(r, pairs);
            stack.push(p[1]!);
            s += p[0];
          } else if (roll < 0.7 && stack.length) s += stack.pop();
          else s += pick(r, ["a", "x", "1", ":", ","]);
        }
        if (r() < 0.6) while (stack.length) s += stack.pop();
        if (r() < 0.2 && s.length > 2) {
          const j = int(r, 0, s.length - 1);
          s = s.slice(0, j) + pick(r, [")", "]", "}"]) + s.slice(j + 1);
        }
        out.push(s || "x");
      }
      return out.join("\n") + "\n";
    },
    solve: (input) => {
      const ls = lines(input);
      const t = Number(ls[0] || 0);
      const close: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
      const res: string[] = [];
      for (let i = 1; i <= t; i++) {
        const st: string[] = [];
        let ok = true;
        for (const ch of (ls[i] || "").trim()) {
          if (ch === "(" || ch === "[" || ch === "{") st.push(ch);
          else if (close[ch]) {
            if (st.pop() !== close[ch]) {
              ok = false;
              break;
            }
          }
        }
        res.push(ok && st.length === 0 ? "YES" : "NO");
      }
      return res.join("\n");
    },
  },
  {
    id: "inventory-ledger",
    title: "Warehouse Inventory Ledger",
    statement:
      "Replay a warehouse ledger. ADD increases stock of a SKU. REMOVE decreases it, but if the SKU does not have enough stock the operation is rejected and stock stays unchanged.",
    inputFormat: "First line: N. Each of the next N lines: `ADD <sku> <qty>` or `REMOVE <sku> <qty>`.",
    outputFormat:
      "First, for every rejected REMOVE print `REJECTED <i>` where i is its 1-based line number among the N operations, in order. Then print `STOCK`, followed by `<sku> <qty>` for every SKU with qty > 0 sorted by SKU (A→Z); if none, print `EMPTY` after `STOCK`.",
    constraints: ["1 ≤ N ≤ 50000", "1 ≤ qty ≤ 10^6", "SKUs are uppercase letters/digits"],
    samples: ["5\nADD A100 5\nREMOVE A100 3\nREMOVE A100 4\nADD B200 2\nREMOVE B200 2\n", "2\nREMOVE X1 1\nADD X1 1\n"],
    generate: (r, size) => {
      const n = size === 0 ? 1 : size === 1 ? int(r, 5, 30) : int(r, 20000, 40000);
      const skus = Array.from({ length: size === 2 ? 300 : 5 }, (_, i) => `SKU${100 + i}`);
      const out = [String(n)];
      for (let i = 0; i < n; i++) out.push(`${r() < 0.55 ? "ADD" : "REMOVE"} ${pick(r, skus)} ${int(r, 1, size === 2 ? 1000 : 9)}`);
      return out.join("\n") + "\n";
    },
    solve: (input) => {
      const ls = lines(input);
      const n = Number(ls[0] || 0);
      const stock = new Map<string, number>();
      const out: string[] = [];
      for (let i = 1; i <= n; i++) {
        const [op, sku, q] = (ls[i] || "").trim().split(/\s+/);
        const qty = Number(q);
        const cur = stock.get(sku!) || 0;
        if (op === "ADD") stock.set(sku!, cur + qty);
        else if (cur < qty) out.push(`REJECTED ${i}`);
        else stock.set(sku!, cur - qty);
      }
      out.push("STOCK");
      const rows = [...stock.entries()].filter(([, q]) => q > 0).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      if (!rows.length) out.push("EMPTY");
      for (const [s, q] of rows) out.push(`${s} ${q}`);
      return out.join("\n");
    },
  },
  {
    id: "top-k-words",
    title: "Top-K Support Ticket Keywords",
    statement:
      "Find the most frequent keywords in support tickets. A word is a maximal run of letters a–z after converting the text to lowercase; everything else separates words.",
    inputFormat: "First line: K. All remaining lines are ticket text.",
    outputFormat:
      "Print up to K lines `<word> <count>`, ordered by count (highest first), ties by word (A→Z). If the text contains no words print `NONE`.",
    constraints: ["1 ≤ K ≤ 100", "total text ≤ 1 MB"],
    samples: ["2\nLogin failed. Login retry failed!\nPayment ok\n", "3\n123 456 !!!\n"],
    generate: (r, size) => {
      const k = int(r, 1, 6);
      const nl = size === 0 ? 1 : size === 1 ? int(r, 2, 8) : int(r, 3000, 6000);
      const out = [String(k)];
      for (let i = 0; i < nl; i++) {
        const words = Array.from({ length: size === 0 ? int(r, 0, 2) : int(r, 1, 12) }, () => {
          const w = pick(r, WORDS);
          return r() < 0.3 ? w.toUpperCase() : w;
        });
        out.push(words.join(pick(r, [" ", ", ", "! ", " - ", "  "])) + (r() < 0.3 ? " 42" : ""));
      }
      return out.join("\n") + "\n";
    },
    solve: (input) => {
      const ls = lines(input);
      const k = Number(ls[0] || 0);
      const counts = new Map<string, number>();
      for (const w of ls.slice(1).join("\n").toLowerCase().match(/[a-z]+/g) || []) counts.set(w, (counts.get(w) || 0) + 1);
      if (!counts.size) return "NONE";
      return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
        .slice(0, k)
        .map(([w, c]) => `${w} ${c}`)
        .join("\n");
    },
  },
  {
    id: "api-rate-limiter",
    title: "API Rate Limiter",
    statement:
      "Implement a sliding-window rate limiter. A request from a user at time t is allowed if fewer than L of that user's previously ALLOWED requests have a timestamp greater than t − W. Denied requests do not count.",
    inputFormat: "First line: `L W`. Second line: N. Each of the next N lines: `<timestamp> <userId>`; timestamps are non-decreasing integers (seconds).",
    outputFormat: "For each request print `ALLOW` or `DENY`.",
    constraints: ["1 ≤ L ≤ 1000", "1 ≤ W ≤ 10^6", "1 ≤ N ≤ 100000"],
    samples: ["2 10\n5\n1 alice\n2 alice\n3 alice\n11 alice\n12 bob\n", "1 1\n3\n5 u1\n5 u1\n6 u1\n"],
    generate: (r, size) => {
      const L = int(r, 1, 4);
      const W = int(r, 1, 20);
      const n = size === 0 ? 1 : size === 1 ? int(r, 5, 30) : int(r, 30000, 50000);
      const users = Array.from({ length: size === 2 ? 50 : 3 }, (_, i) => `user${i + 1}`);
      let t = int(r, 0, 5);
      const out = [`${L} ${W}`, String(n)];
      for (let i = 0; i < n; i++) {
        t += r() < 0.5 ? 0 : int(r, 1, 4);
        out.push(`${t} ${pick(r, users)}`);
      }
      return out.join("\n") + "\n";
    },
    solve: (input) => {
      const ls = lines(input);
      const [L, W] = (ls[0] || "").trim().split(/\s+/).map(Number) as [number, number];
      const n = Number(ls[1] || 0);
      const hist = new Map<string, number[]>();
      const head = new Map<string, number>();
      const out: string[] = [];
      for (let i = 0; i < n; i++) {
        const [ts, user] = (ls[i + 2] || "").trim().split(/\s+/);
        const t = Number(ts);
        const h = hist.get(user!) || [];
        let p = head.get(user!) || 0;
        while (p < h.length && h[p]! <= t - W) p++;
        head.set(user!, p);
        if (h.length - p < L) {
          h.push(t);
          hist.set(user!, h);
          out.push("ALLOW");
        } else out.push("DENY");
      }
      return out.join("\n");
    },
  },
  {
    id: "robot-shortest-route",
    title: "Warehouse Robot Shortest Route",
    statement:
      "A picking robot moves on a grid one cell up, down, left or right per step. `#` cells are shelves it cannot enter. Find the minimum number of steps from S to D.",
    inputFormat: "First line: `R C`. Next R lines: the grid, using `.`, `#`, `S` (exactly one) and `D` (exactly one).",
    outputFormat: "Print the minimum number of steps, or `-1` if D cannot be reached.",
    constraints: ["1 ≤ R, C ≤ 1000"],
    samples: ["3 4\nS..#\n.#..\n...D\n", "2 3\nS#D\n.#.\n"],
    generate: (r, size) => {
      const R = size === 0 ? int(r, 1, 2) : size === 1 ? int(r, 3, 9) : int(r, 300, 500);
      const C = size === 0 ? int(r, 2, 3) : size === 1 ? int(r, 3, 9) : int(r, 300, 500);
      const wall = size === 2 ? 0.28 : 0.3;
      const g = Array.from({ length: R }, () => Array.from({ length: C }, (): string => (r() < wall ? "#" : ".")));
      const cells = R * C;
      const s = int(r, 0, cells - 1);
      let d = int(r, 0, cells - 1);
      if (d === s) d = (s + 1) % cells;
      g[Math.floor(s / C)]![s % C] = "S";
      g[Math.floor(d / C)]![d % C] = "D";
      return `${R} ${C}\n${g.map((row) => row.join("")).join("\n")}\n`;
    },
    solve: (input) => {
      const ls = lines(input);
      const [R, C] = (ls[0] || "").trim().split(/\s+/).map(Number) as [number, number];
      const grid = ls.slice(1, R + 1).map((l) => l.trim());
      let start = -1;
      let dest = -1;
      for (let i = 0; i < R; i++)
        for (let j = 0; j < C; j++) {
          if (grid[i]![j] === "S") start = i * C + j;
          if (grid[i]![j] === "D") dest = i * C + j;
        }
      const dist = new Int32Array(R * C).fill(-1);
      const q = new Int32Array(R * C);
      let qh = 0;
      let qt = 0;
      dist[start] = 0;
      q[qt++] = start;
      while (qh < qt) {
        const cur = q[qh++]!;
        if (cur === dest) break;
        const ci = Math.floor(cur / C);
        const cj = cur % C;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const ni = ci + di;
          const nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= R || nj >= C || grid[ni]![nj] === "#") continue;
          const nx = ni * C + nj;
          if (dist[nx] !== -1) continue;
          dist[nx] = dist[cur]! + 1;
          q[qt++] = nx;
        }
      }
      return String(dist[dest]);
    },
  },
];

export const ROUND2_PASS_PERCENTAGE = 70;

function languagesFor(preferred?: string): { languages: CodeLanguage[]; defaultLanguage: CodeLanguage } {
  const languages = availableLanguages();
  const map: Record<string, CodeLanguage> = { node: "javascript", javascript: "javascript", react: "typescript", typescript: "typescript", python: "python", java: "java" };
  const want = preferred ? map[preferred] : undefined;
  return { languages, defaultLanguage: want && languages.includes(want) ? want : languages.includes("python") ? "python" : "javascript" };
}

function buildTests(samples: Array<{ input: string; output: string }>, hidden: Array<{ input: string; output: string; title: string }>): CodeTest[] {
  return [
    ...samples.map((s, i) => ({ id: `sample-${i + 1}`, title: `Sample ${i + 1}`, input: s.input, expectedOutput: s.output })),
    ...hidden.map((h, i) => ({ id: `hidden-${i + 1}`, title: h.title, input: h.input, expectedOutput: h.output, hidden: true })),
  ];
}

/** Bank problem with seeded hidden tests (deterministic for a seed, different per candidate). */
export function bankChallenge(seed: string, preferredRuntime?: string, problemId?: string): GeneratedCodingTask {
  const r = rngFrom(seed);
  const problem = CODING_BANK.find((p) => p.id === problemId) ?? CODING_BANK[Math.floor(r() * CODING_BANK.length)]!;
  const samples = problem.samples.map((input) => ({ input, output: problem.solve(input) }));
  const plan: Array<[0 | 1 | 2, string]> = [
    [0, "Edge case"],
    [1, "Typical case A"],
    [1, "Typical case B"],
    [1, "Typical case C"],
    [1, "Typical case D"],
    [2, "Large input (performance)"],
  ];
  const hidden = plan.map(([size, title]) => {
    const input = problem.generate(r, size);
    return { input, output: problem.solve(input), title };
  });
  const { languages, defaultLanguage } = languagesFor(preferredRuntime);
  return {
    title: problem.title,
    description: problem.statement,
    problemStatement: problem.statement,
    challenge: {
      source: "bank",
      problemId: problem.id,
      inputFormat: problem.inputFormat,
      outputFormat: problem.outputFormat,
      constraints: problem.constraints,
      languages,
      defaultLanguage,
      starterCode: starterTemplates(languages),
      samples: samples.map((s, i) => ({ id: `sample-${i + 1}`, input: s.input, output: s.output })),
      tests: buildTests(samples, hidden),
      passPercentage: ROUND2_PASS_PERCENTAGE,
    },
  };
}

interface AiProblem {
  title?: string;
  problemStatement?: string;
  inputFormat?: string;
  outputFormat?: string;
  constraints?: string[];
  referenceSolution?: string;
  testInputs?: string[];
}

/**
 * Ask the model for a role-flavoured problem + Python reference + inputs, then
 * execute the reference to produce expected outputs. Returns null when anything
 * does not check out.
 */
async function aiChallenge(input: {
  jobTitle: string;
  skills: string[];
  seniority: string;
  preferredRuntime?: string;
  jobDescription?: string | null;
}): Promise<GeneratedCodingTask | null> {
  if (!aiEnabled) return null;
  // The reference solution is run here to produce the expected outputs, so it must be in a language
  // this server can run: Python when installed, otherwise JavaScript (always available with Node).
  const refLang: CodeLanguage = availableLanguages().includes("python") ? "python" : "javascript";
  const refLabel = refLang === "python" ? "Python 3 program using only the standard library" : "Node.js (JavaScript) program using only built-in modules that reads all of process.stdin";
  const jd = (input.jobDescription || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 1500);
  const parsed = await callAiJson<AiProblem>({
    systemPrompt:
      "You write fair, unambiguous programming-contest style problems for hiring. Output ONLY valid JSON, no markdown.",
    message: `Write one console programming problem for a ${input.seniority} ${input.jobTitle} candidate (skills: ${input.skills.slice(0, 12).join(", ") || "general programming"}).
${jd ? `The job (base the scenario on this work): ${jd}\n` : ""}Rules:
- The program reads ALL input from stdin and prints the answer to stdout. Deterministic output, exactly one correct answer per input (define tie-breaking and formatting precisely).
- Solvable in 45 minutes. A realistic workplace scenario related to the role (logs, orders, scheduling, data cleanup...). No floating-point output.
- The scenario must come from this job's real day-to-day work and use its domain data (not a generic puzzle).
- "referenceSolution" is a correct, efficient ${refLabel} and prints the answer.
- "testInputs": 9 complete stdin inputs as JSON strings. Separate lines with the JSON newline escape only (each input must be a single JSON string; never write a backslash followed by n as literal text). The first 2 are simple examples shown to the candidate; include edge cases and one larger input (at most 300 lines).
Return JSON: {"title": "...", "problemStatement": "...", "inputFormat": "...", "outputFormat": "...", "constraints": ["..."], "referenceSolution": "...", "testInputs": ["...", "..."]}`,
    temperature: 0.3,
    timeoutMs: 120_000,
  }).catch(() => null);

  if (!parsed?.title || !parsed.problemStatement || !parsed.referenceSolution || !Array.isArray(parsed.testInputs)) return null;
  // Models sometimes write "\\n" as text instead of a line break; fix that before running.
  const inputs = parsed.testInputs
    .map(String)
    .map((s) => s.replace(/\\r?\\n/g, "\n"))
    .filter((s) => s.trim().length > 0)
    .slice(0, 12);
  if (inputs.length < 6) return null;

  const cases: Array<{ input: string; output: string }> = [];
  for (const raw of inputs) {
    const stdin = raw.endsWith("\n") ? raw : `${raw}\n`;
    const r = await runOnce(refLang, parsed.referenceSolution, stdin);
    if (!r.compiled || r.timedOut || r.exitCode !== 0 || !r.stdout.trim()) {
      logger.warn({ stderr: r.stderr?.slice(0, 400) }, "AI Round 2 reference solution failed; using problem bank");
      return null;
    }
    cases.push({ input: stdin, output: r.stdout.replace(/\r\n/g, "\n").trim() });
  }
  if (new Set(cases.map((c) => c.output)).size < 3) return null;

  const { languages, defaultLanguage } = languagesFor(input.preferredRuntime);
  const samples = cases.slice(0, 2);
  const hidden = cases.slice(2).map((c, i) => ({ ...c, title: `Hidden case ${i + 1}` }));
  return {
    title: String(parsed.title).slice(0, 120),
    description: String(parsed.problemStatement).slice(0, 300),
    problemStatement: String(parsed.problemStatement),
    challenge: {
      source: "ai",
      problemId: `ai-${crypto.randomBytes(4).toString("hex")}`,
      inputFormat: String(parsed.inputFormat || ""),
      outputFormat: String(parsed.outputFormat || ""),
      constraints: Array.isArray(parsed.constraints) ? parsed.constraints.map(String).slice(0, 8) : [],
      languages,
      defaultLanguage,
      starterCode: starterTemplates(languages),
      samples: samples.map((s, i) => ({ id: `sample-${i + 1}`, input: s.input, output: s.output })),
      tests: buildTests(samples, hidden),
      passPercentage: ROUND2_PASS_PERCENTAGE,
    },
  };
}

export async function generateCodingTask(input: {
  seed: string;
  jobTitle: string;
  skills: string[];
  seniority: string;
  preferredRuntime?: string;
  jobDescription?: string | null;
  useAi?: boolean;
}): Promise<GeneratedCodingTask> {
  if (input.useAi !== false) {
    // Two attempts: a problem is only used when its reference solution runs cleanly on every test.
    for (let attempt = 1; attempt <= 2; attempt++) {
      const ai = await aiChallenge(input).catch((err) => {
        logger.warn({ err, attempt }, "AI Round 2 problem generation failed");
        return null;
      });
      if (ai) return ai;
    }
    logger.warn({ jobTitle: input.jobTitle }, "AI Round 2 problem not usable; using the problem bank");
  }
  return bankChallenge(input.seed, input.preferredRuntime);
}
