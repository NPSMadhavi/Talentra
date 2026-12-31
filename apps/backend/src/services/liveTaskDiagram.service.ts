export type DiagramNodeKind = "input" | "process" | "utility" | "alert" | "output" | "decision";
export type DiagramEdgeStyle = "solid" | "dashed" | "recycle" | "alert";

export interface LiveTaskDiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  metric?: string;
  kind?: DiagramNodeKind;
}

export interface LiveTaskDiagramEdge {
  from: string;
  to: string;
  label?: string;
  style?: DiagramEdgeStyle;
}

export interface LiveTaskDiagramSpec {
  title: string;
  subtitle?: string;
  layout?: "flow" | "layers" | "decision";
  nodes: LiveTaskDiagramNode[];
  edges: LiveTaskDiagramEdge[];
  callouts?: string[];
}

const VALID_NODE_KINDS = new Set<DiagramNodeKind>(["input", "process", "utility", "alert", "output", "decision"]);
const VALID_EDGE_STYLES = new Set<DiagramEdgeStyle>(["solid", "dashed", "recycle", "alert"]);

const trunc = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Extract concise numeric specs (e.g. "50 bar", "80 °C", "2000 kg/h") from a question prompt. */
function extractSpecs(text: string): string[] {
  const regex =
    /\b\d[\d,.]*\s*(?:°C|°F|bar[g]?|kPa|MPa|kg\/h|kg\/day|kg\/m³|m³\/h|L\/min|g\/min|kJ\/kg·?K|W\/m²·?K|kWh\/day|kW|HP|rpm|ppm|%|ms|req\/s|GB|MB|KB|hrs?|min|days?)\b|\$\s?\d[\d,.]*\s?[kKmM]?/gi;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of text.matchAll(regex)) {
    const val = m[0].replace(/\s+/g, " ").trim();
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(val);
    }
    if (out.length >= 6) break;
  }
  return out;
}

export function sanitizeDiagramSpec(raw: unknown): LiveTaskDiagramSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const rawNodes = Array.isArray(r.nodes) ? r.nodes : [];
  const nodes: LiveTaskDiagramNode[] = [];
  const seenIds = new Set<string>();
  for (const n of rawNodes) {
    if (!n || typeof n !== "object") continue;
    const obj = n as Record<string, unknown>;
    const id = trunc(obj.id || `n${nodes.length + 1}`, 24).replace(/[^a-zA-Z0-9_-]/g, "") || `n${nodes.length + 1}`;
    const label = trunc(obj.label, 38);
    if (!label || seenIds.has(id)) continue;
    seenIds.add(id);
    const kindRaw = String(obj.kind ?? "process").toLowerCase() as DiagramNodeKind;
    nodes.push({
      id,
      label,
      ...(obj.sublabel ? { sublabel: trunc(obj.sublabel, 42) } : {}),
      ...(obj.metric ? { metric: trunc(obj.metric, 34) } : {}),
      kind: VALID_NODE_KINDS.has(kindRaw) ? kindRaw : "process",
    });
    if (nodes.length >= 6) break;
  }
  if (nodes.length < 2) return null;

  const rawEdges = Array.isArray(r.edges) ? r.edges : [];
  const edges: LiveTaskDiagramEdge[] = [];
  for (const e of rawEdges) {
    if (!e || typeof e !== "object") continue;
    const obj = e as Record<string, unknown>;
    const from = trunc(obj.from, 24).replace(/[^a-zA-Z0-9_-]/g, "");
    const to = trunc(obj.to, 24).replace(/[^a-zA-Z0-9_-]/g, "");
    if (!seenIds.has(from) || !seenIds.has(to) || from === to) continue;
    const styleRaw = String(obj.style ?? "solid").toLowerCase() as DiagramEdgeStyle;
    edges.push({
      from,
      to,
      ...(obj.label ? { label: trunc(obj.label, 28) } : {}),
      style: VALID_EDGE_STYLES.has(styleRaw) ? styleRaw : "solid",
    });
    if (edges.length >= 8) break;
  }
  if (edges.length === 0) {
    for (let i = 0; i < nodes.length - 1; i++) {
      edges.push({ from: nodes[i]!.id, to: nodes[i + 1]!.id, style: "solid" });
    }
  }

  const layoutRaw = String(r.layout ?? "flow").toLowerCase();
  const layout: LiveTaskDiagramSpec["layout"] =
    layoutRaw === "layers" || layoutRaw === "decision" ? layoutRaw : "flow";
  const callouts = Array.isArray(r.callouts)
    ? r.callouts.map((c) => trunc(c, 80)).filter(Boolean).slice(0, 4)
    : undefined;

  return {
    title: trunc(r.title, 72) || "Task Diagram",
    ...(r.subtitle ? { subtitle: trunc(r.subtitle, 96) } : {}),
    layout,
    nodes,
    edges,
    ...(callouts?.length ? { callouts } : {}),
  };
}

/**
 * Generates a neat, question-specific diagram directly from title/prompt/skillTag
 * whenever an AI diagram wasn't stored yet (e.g. older saved bank items or manual entry).
 */
export function buildFallbackDiagram(q: {
  title: string;
  prompt: string;
  skillTag?: string;
  expectedFocus?: string[];
}): LiveTaskDiagramSpec {
  const combined = `${q.title} ${q.skillTag ?? ""} ${q.prompt}`.toLowerCase();
  const specs = extractSpecs(q.prompt);
  const callouts = specs.length > 0 ? specs.slice(0, 4) : (q.expectedFocus ?? []).slice(0, 3);

  // 1. Pump / Hydraulic / Pressure failure
  if (/\bpump\b|impeller|cavitation|suction|outlet pressure|inlet pressure/.test(combined)) {
    const pIn = specs.find((s) => /bar|kpa|mpa/i.test(s) && /inlet/i.test(q.prompt)) || specs[1] || "Inlet P";
    const pOut = specs.find((s) => /bar|kpa|mpa/i.test(s)) || "Outlet P";
    const flow = specs.find((s) => /m³\/h|l\/min/i.test(s)) || "Measured Flow";
    const temp = specs.find((s) => /°c|°f/i.test(s)) || "";
    return {
      title: trunc(q.title, 64),
      subtitle: "Hydraulic Pressure-Drop Diagnostic Flow",
      layout: "flow",
      nodes: [
        { id: "suction", label: "Suction Line", sublabel: "Process feed", metric: pIn, kind: "input" },
        { id: "pump", label: "Centrifugal Pump", sublabel: specs.find((s) => /hp/i.test(s)) || "Check head & NPSH", metric: flow, kind: "alert" },
        { id: "discharge", label: "Discharge Line", sublabel: "Pressure check", metric: pOut, kind: "process" },
        { id: "action", label: "Root Cause & Fix", sublabel: "Restore design head", ...(temp ? { metric: `At ${temp}` } : {}), kind: "output" },
      ],
      edges: [
        { from: "suction", to: "pump", label: "feed", style: "solid" },
        { from: "pump", to: "discharge", label: "ΔP drop", style: "alert" },
        { from: "discharge", to: "action", label: "diagnose", style: "dashed" },
      ],
      callouts,
    };
  }

  // 2. Two-Step Synthesis / PFD / Recycle
  if (/\bpfd\b|two-step|recycle|synthesis|mass balance/.test(combined)) {
    return {
      title: trunc(q.title, 64),
      subtitle: "Process Flow Diagram with Recycle Stream",
      layout: "flow",
      nodes: [
        { id: "feed", label: "Fresh Feeds", sublabel: "Reactants", metric: specs.slice(0, 2).join(" + ") || "A + B", kind: "input" },
        { id: "r1", label: "Reaction Step 1", sublabel: "Primary conversion", metric: specs.find((s) => /%/.test(s)) || "Yield %", kind: "process" },
        { id: "r2", label: "Reaction Step 2", sublabel: "Secondary stage", metric: specs.filter((s) => /%/.test(s))[1] || "Stage 2", kind: "process" },
        { id: "sep", label: "Separator / Product", sublabel: "Purify & recycle", metric: specs.filter((s) => /%/.test(s))[2] || "Target purity", kind: "output" },
      ],
      edges: [
        { from: "feed", to: "r1", label: "feed", style: "solid" },
        { from: "r1", to: "r2", label: "intermediate", style: "solid" },
        { from: "r2", to: "sep", label: "effluent", style: "solid" },
        { from: "sep", to: "r1", label: "unreacted recycle", style: "recycle" },
      ],
      callouts,
    };
  }

  // 3. Heat Exchanger / Thermal Sizing
  if (/heat.?exchanger|lmtd|specific heat|shell-and-tube|thermal|u-value/.test(combined)) {
    const temps = specs.filter((s) => /°c|°f/i.test(s));
    const flow = specs.find((s) => /kg\/h|l\/min|m³\/h/i.test(s)) || "Mass flow";
    const uVal = specs.find((s) => /w\/m²/i.test(s)) || "U coeff";
    return {
      title: trunc(q.title, 64),
      subtitle: "Shell-and-Tube Heat Transfer Balance",
      layout: "flow",
      nodes: [
        { id: "hotin", label: "Hot Stream In", sublabel: "Process liquid", metric: temps[0] || "T_in", kind: "alert" },
        { id: "hx", label: "Heat Exchanger", sublabel: "Q = m·Cp·ΔT = U·A·ΔTlm", metric: uVal, kind: "process" },
        { id: "hotout", label: "Cooled Outlet", sublabel: flow, metric: temps[1] || "T_out", kind: "output" },
        { id: "size", label: "Sizing Result", sublabel: "Required Q & Area A", metric: "m² / kW", kind: "utility" },
      ],
      edges: [
        { from: "hotin", to: "hx", label: "hot feed", style: "alert" },
        { from: "hx", to: "hotout", label: "cooled", style: "solid" },
        { from: "hx", to: "size", label: "heat balance", style: "dashed" },
      ],
      callouts,
    };
  }

  // 4. QC Sampling / Inspection / Testing Plan
  if (/\bqc\b|sampling|impurity|batch|acceptance|quality control|qa plan/.test(combined)) {
    return {
      title: trunc(q.title, 64),
      subtitle: "Quality Control Sampling & Release Gate",
      layout: "decision",
      nodes: [
        { id: "lot", label: "Production Batch", sublabel: "Lot size", metric: specs.find((s) => /kg|ton|unit/i.test(s)) || "Batch", kind: "input" },
        { id: "sample", label: "Representative Sample", sublabel: "Stratified draw", metric: "n samples", kind: "process" },
        { id: "test", label: "Lab Analysis", sublabel: "Spec threshold", metric: specs.find((s) => /%|ppm/i.test(s)) || "Limit", kind: "decision" },
        { id: "gate", label: "Pass / Fail Decision", sublabel: "Release or Hold", kind: "output" },
      ],
      edges: [
        { from: "lot", to: "sample", label: "draw", style: "solid" },
        { from: "sample", to: "test", label: "assay", style: "solid" },
        { from: "test", to: "gate", label: "accept/reject", style: "dashed" },
      ],
      callouts,
    };
  }

  // 5. Safety / Hazard / Compliance / P&ID Audit
  if (/safety|hazard|audit|flammable|p&id|psv|relief valve|compliance|evaporation/.test(combined)) {
    return {
      title: trunc(q.title, 64),
      subtitle: "Hazard Identification & Safety Controls",
      layout: "flow",
      nodes: [
        { id: "unit", label: "Process Unit", sublabel: "Operating envelope", metric: specs.slice(0, 2).join(" · ") || "Check limits", kind: "process" },
        { id: "hazard", label: "Identified Hazards", sublabel: "Risk & failure mode", kind: "alert" },
        { id: "controls", label: "Safety Controls", sublabel: "PSV, interlocks, SOP", kind: "utility" },
        { id: "safe", label: "Mitigated State", sublabel: "Acceptable residual risk", kind: "output" },
      ],
      edges: [
        { from: "unit", to: "hazard", label: "assess", style: "alert" },
        { from: "hazard", to: "controls", label: "mitigate", style: "dashed" },
        { from: "controls", to: "safe", label: "verify", style: "solid" },
      ],
      callouts,
    };
  }

  // 6. Prioritization / Cost / Optimization / Trade-off
  if (/prioritize|budget|upgrade|roi|energy|optimi[sz]|savings|trade-?off|compare/.test(combined)) {
    return {
      title: trunc(q.title, 64),
      subtitle: "Options Evaluation & Optimization Matrix",
      layout: "decision",
      nodes: [
        { id: "baseline", label: "Current Baseline", sublabel: "Cost / Energy / Perf", metric: specs[0] || "Baseline", kind: "input" },
        { id: "optA", label: "Option A", sublabel: "Primary lever", metric: specs[1] || "Evaluate", kind: "process" },
        { id: "optB", label: "Option B", sublabel: "Alternative lever", metric: specs[2] || "Compare", kind: "utility" },
        { id: "decision", label: "Recommended Plan", sublabel: "Best ROI & impact", kind: "output" },
      ],
      edges: [
        { from: "baseline", to: "optA", label: "model", style: "solid" },
        { from: "baseline", to: "optB", label: "model", style: "dashed" },
        { from: "optA", to: "decision", label: "score", style: "solid" },
        { from: "optB", to: "decision", label: "score", style: "dashed" },
      ],
      callouts,
    };
  }

  // 7. Software / API / Architecture / Debugging
  if (/\bapi\b|service|database|cache|queue|latency|auth|endpoint|bug|deploy|pipeline|code|react|sql/.test(combined)) {
    return {
      title: trunc(q.title, 64),
      subtitle: "System Architecture & Execution Flow",
      layout: "flow",
      nodes: [
        { id: "in", label: "Client / Request", sublabel: "Input & constraints", ...(specs[0] ? { metric: specs[0] } : {}), kind: "input" },
        { id: "core", label: trunc(q.skillTag || "Core Service", 28), sublabel: "Logic & validation", kind: "process" },
        { id: "store", label: "Data / Dependency", sublabel: "State & edge cases", kind: "utility" },
        { id: "out", label: "Verified Outcome", sublabel: "Tests & observability", kind: "output" },
      ],
      edges: [
        { from: "in", to: "core", label: "request", style: "solid" },
        { from: "core", to: "store", label: "read/write", style: "solid" },
        { from: "store", to: "out", label: "verify", style: "dashed" },
      ],
      callouts,
    };
  }

  // Generic crisp 4-stage execution diagram for any role
  const focus = (q.expectedFocus ?? []).slice(0, 3);
  return {
    title: trunc(q.title, 64),
    subtitle: q.skillTag ? `${q.skillTag} · Task Breakdown` : "Task Workflow Diagram",
    layout: "flow",
    nodes: [
      { id: "ctx", label: "Inputs & Context", sublabel: focus[0] ? trunc(focus[0], 34) : "Key constraints", ...(specs[0] ? { metric: specs[0] } : {}), kind: "input" },
      { id: "analyze", label: "Analysis", sublabel: focus[1] ? trunc(focus[1], 34) : "Root cause / model", kind: "process" },
      { id: "design", label: "Proposed Solution", sublabel: focus[2] ? trunc(focus[2], 34) : "Actionable plan", kind: "utility" },
      { id: "verify", label: "Validation", sublabel: "Metrics & edge cases", kind: "output" },
    ],
    edges: [
      { from: "ctx", to: "analyze", label: "review", style: "solid" },
      { from: "analyze", to: "design", label: "solve", style: "solid" },
      { from: "design", to: "verify", label: "check", style: "dashed" },
    ],
    callouts,
  };
}

export function ensureDiagram(q: {
  title: string;
  prompt: string;
  skillTag?: string;
  expectedFocus?: string[];
  diagram?: LiveTaskDiagramSpec | null;
}): LiveTaskDiagramSpec {
  const valid = sanitizeDiagramSpec(q.diagram);
  return valid ?? buildFallbackDiagram(q);
}
