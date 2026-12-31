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

const NODE_THEME: Record<DiagramNodeKind, { fill: string; stroke: string; badge: string; badgeText: string; metricText: string }> = {
  input: { fill: "#F0F9FF", stroke: "#0284C7", badge: "#E0F2FE", badgeText: "#0369A1", metricText: "#0C4A6E" },
  process: { fill: "#FFFFFF", stroke: "#0B1B48", badge: "#EEF2F7", badgeText: "#0B1B48", metricText: "#007EA7" },
  utility: { fill: "#FFFBEB", stroke: "#D97706", badge: "#FEF3C7", badgeText: "#B45309", metricText: "#92400E" },
  alert: { fill: "#FFF1F2", stroke: "#E11D48", badge: "#FFE4E6", badgeText: "#BE123C", metricText: "#9F1239" },
  output: { fill: "#ECFDF5", stroke: "#059669", badge: "#D1FAE5", badgeText: "#047857", metricText: "#065F46" },
  decision: { fill: "#F5F3FF", stroke: "#7C3AED", badge: "#EDE9FE", badgeText: "#6D28D9", metricText: "#5B21B6" },
};

const EDGE_COLOR: Record<DiagramEdgeStyle, string> = {
  solid: "#0284C7",
  dashed: "#64748B",
  recycle: "#D97706",
  alert: "#E11D48",
};

const KIND_LABEL: Record<DiagramNodeKind, string> = {
  input: "Input",
  process: "Stage",
  utility: "Support",
  alert: "Risk / Fault",
  output: "Outcome",
  decision: "Gate",
};

function wrapLines(text: string, maxChars: number, maxLines = 2): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + " " + w).length <= maxChars) {
      current += " " + w;
    } else {
      lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) {
    const usedCount = lines.join(" ").split(/\s+/).filter(Boolean).length;
    const remaining = words.slice(usedCount).join(" ");
    lines.push(remaining.length > maxChars ? remaining.slice(0, maxChars - 1) + "…" : remaining);
  }
  return lines.slice(0, maxLines);
}

/**
 * Generates a neat client-side fallback diagram when an older/manual question has none yet.
 * Mirrors the backend heuristic so every question always has a relevant visual.
 */
export function buildClientFallbackDiagram(q: {
  title: string;
  prompt: string;
  skillTag?: string;
  expectedFocus?: string[];
  diagram?: LiveTaskDiagramSpec | null;
}): LiveTaskDiagramSpec {
  if (q.diagram && Array.isArray(q.diagram.nodes) && q.diagram.nodes.length >= 2) return q.diagram;
  const combined = `${q.title} ${q.skillTag ?? ""} ${q.prompt}`.toLowerCase();
  const specs = Array.from(
    new Set(
      (
        q.prompt.match(
          /\b\d[\d,.]*\s*(?:°C|°F|bar[g]?|kPa|MPa|kg\/h|kg\/day|kg\/m³|m³\/h|L\/min|g\/min|kJ\/kg·?K|W\/m²·?K|kWh\/day|kW|HP|rpm|ppm|%|ms|req\/s|GB|MB|KB|hrs?|min|days?)\b|\$\s?\d[\d,.]*\s?[kKmM]?/gi,
        ) || []
      ).map((s) => s.replace(/\s+/g, " ").trim()),
    ),
  ).slice(0, 4);
  const callouts = specs.length > 0 ? specs : (q.expectedFocus ?? []).slice(0, 3);

  if (/\bpump\b|impeller|cavitation|inlet pressure|outlet pressure/.test(combined)) {
    return {
      title: q.title,
      subtitle: "Hydraulic Pressure-Drop Diagnostic Flow",
      layout: "flow",
      nodes: [
        { id: "s", label: "Suction Line", sublabel: "Process inlet", metric: specs[1] || "Inlet P", kind: "input" },
        { id: "p", label: "Centrifugal Pump", sublabel: "Check head & NPSH", metric: specs[0] || "Outlet ΔP", kind: "alert" },
        { id: "d", label: "Discharge Line", sublabel: "Measured flow", metric: specs[2] || "Flow", kind: "process" },
        { id: "a", label: "Root Cause & Fix", sublabel: "Restore pressure", kind: "output" },
      ],
      edges: [
        { from: "s", to: "p", label: "feed", style: "solid" },
        { from: "p", to: "d", label: "ΔP drop", style: "alert" },
        { from: "d", to: "a", label: "diagnose", style: "dashed" },
      ],
      callouts,
    };
  }
  if (/\bpfd\b|two-step|recycle|synthesis|mass balance/.test(combined)) {
    return {
      title: q.title,
      subtitle: "Process Flow Diagram with Recycle Stream",
      layout: "flow",
      nodes: [
        { id: "f", label: "Fresh Feeds", sublabel: "Reactants", metric: specs.slice(0, 2).join(" + ") || "A + B", kind: "input" },
        { id: "r1", label: "Reaction Step 1", sublabel: "Primary stage", metric: specs.find((s) => /%/.test(s)) || "Yield 1", kind: "process" },
        { id: "r2", label: "Reaction Step 2", sublabel: "Secondary stage", kind: "process" },
        { id: "sep", label: "Product & Recycle", sublabel: "Purify stream", kind: "output" },
      ],
      edges: [
        { from: "f", to: "r1", label: "feed", style: "solid" },
        { from: "r1", to: "r2", label: "stream", style: "solid" },
        { from: "r2", to: "sep", label: "effluent", style: "solid" },
        { from: "sep", to: "r1", label: "recycle loop", style: "recycle" },
      ],
      callouts,
    };
  }
  const focus = (q.expectedFocus ?? []).slice(0, 3);
  return {
    title: q.title || "Task Diagram",
    subtitle: q.skillTag ? `${q.skillTag} · Scenario Overview` : "Scenario Workflow",
    layout: "flow",
    nodes: [
      { id: "in", label: "Inputs & Context", sublabel: focus[0] || "Given constraints", metric: specs[0], kind: "input" },
      { id: "an", label: "Analysis", sublabel: focus[1] || "Key evaluation", kind: "process" },
      { id: "sol", label: "Proposed Solution", sublabel: focus[2] || "Action plan", kind: "utility" },
      { id: "out", label: "Verification", sublabel: "Metrics & checks", kind: "output" },
    ],
    edges: [
      { from: "in", to: "an", label: "review", style: "solid" },
      { from: "an", to: "sol", label: "design", style: "solid" },
      { from: "sol", to: "out", label: "verify", style: "dashed" },
    ],
    callouts,
  };
}

export function LiveTaskDiagram({ spec, compact = false }: { spec: LiveTaskDiagramSpec; compact?: boolean }) {
  const nodes = spec.nodes.slice(0, 6);
  const count = Math.max(nodes.length, 1);
  const nodeW = compact ? 156 : 180;
  const nodeH = compact ? 92 : 104;
  const gapX = compact ? 46 : 58;
  const padX = 28;
  const hasRecycle = spec.edges.some((e) => {
    const fi = nodes.findIndex((n) => n.id === e.from);
    const ti = nodes.findIndex((n) => n.id === e.to);
    return e.style === "recycle" || (fi >= 0 && ti >= 0 && ti < fi);
  });
  const hasMultiForwardJump = spec.edges.some((e) => {
    const fi = nodes.findIndex((n) => n.id === e.from);
    const ti = nodes.findIndex((n) => n.id === e.to);
    return fi >= 0 && ti >= 0 && ti - fi > 1;
  });

  const topPad = hasMultiForwardJump ? 60 : 28;
  const bottomPad = hasRecycle ? 64 : 26;
  const totalW = padX * 2 + count * nodeW + (count - 1) * gapX;
  const totalH = topPad + nodeH + bottomPad;

  const pos = new Map<string, { x: number; y: number; idx: number }>();
  nodes.forEach((n, idx) => {
    pos.set(n.id, { x: padX + idx * (nodeW + gapX), y: topPad, idx });
  });

  const usedKinds = Array.from(new Set(nodes.map((n) => n.kind || "process")));
  const markerId = `lt-arrow-${Math.abs(spec.title.split("").reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 9999}`;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-2.5">
        <div className="min-w-0">
          <div className="text-xs font-bold text-ink truncate">{spec.title}</div>
          {spec.subtitle && <div className="text-[11px] text-ink-muted truncate">{spec.subtitle}</div>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {usedKinds.map((k) => {
            const theme = NODE_THEME[k] || NODE_THEME.process;
            return (
              <span
                key={k}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{ backgroundColor: theme.badge, color: theme.badgeText }}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: theme.stroke }} />
                {KIND_LABEL[k]}
              </span>
            );
          })}
        </div>
      </div>

      <div
        className="overflow-x-auto px-3 py-3"
        style={{
          backgroundImage: "radial-gradient(#CBD5E1 0.85px, transparent 0.85px)",
          backgroundSize: "16px 16px",
          backgroundColor: "#F8FAFC",
        }}
      >
        <svg
          viewBox={`0 0 ${totalW} ${totalH}`}
          className={compact ? "w-full min-w-[560px] h-auto select-none" : "w-full min-w-[660px] h-auto select-none"}
          role="img"
          aria-label={spec.title}
        >
          <defs>
            {(["solid", "dashed", "recycle", "alert"] as DiagramEdgeStyle[]).map((style) => (
              <marker
                key={style}
                id={`${markerId}-${style}`}
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill={EDGE_COLOR[style]} />
              </marker>
            ))}
          </defs>

          {/* Edges rendered underneath nodes */}
          {spec.edges.map((edge, i) => {
            const a = pos.get(edge.from);
            const b = pos.get(edge.to);
            if (!a || !b) return null;
            const style: DiagramEdgeStyle = edge.style || "solid";
            const color = EDGE_COLOR[style];
            const dash = style === "dashed" || style === "recycle" ? "6 4" : undefined;

            const isBackward = b.idx < a.idx || style === "recycle";
            const isLongForward = b.idx - a.idx > 1 && !isBackward;

            if (isBackward) {
              const x1 = a.x + nodeW / 2;
              const y1 = a.y + nodeH;
              const x2 = b.x + nodeW / 2;
              const y2 = b.y + nodeH;
              const laneY = totalH - 24;
              const d = `M ${x1} ${y1} L ${x1} ${laneY - 8} Q ${x1} ${laneY} ${x1 + (x2 > x1 ? 10 : -10)} ${laneY} L ${x2 + (x2 > x1 ? -10 : 10)} ${laneY} Q ${x2} ${laneY} ${x2} ${laneY - 8} L ${x2} ${y2 + 4}`;
              const midX = (x1 + x2) / 2;
              return (
                <g key={`${edge.from}-${edge.to}-${i}`}>
                  <path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeDasharray={dash} markerEnd={`url(#${markerId}-${style})`} />
                  {edge.label && (
                    <g>
                      <rect x={midX - 58} y={laneY - 11} width="116" height="20" rx="10" fill="#FFFBEB" stroke="#FCD34D" strokeWidth="1" />
                      <text x={midX} y={laneY + 3} textAnchor="middle" fill="#92400E" fontSize="10" fontWeight="600">
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            }

            if (isLongForward) {
              const x1 = a.x + nodeW / 2;
              const y1 = a.y;
              const x2 = b.x + nodeW / 2;
              const y2 = b.y;
              const laneY = 22;
              const d = `M ${x1} ${y1} L ${x1} ${laneY + 8} Q ${x1} ${laneY} ${x1 + 10} ${laneY} L ${x2 - 10} ${laneY} Q ${x2} ${laneY} ${x2} ${laneY + 8} L ${x2} ${y2 - 4}`;
              const midX = (x1 + x2) / 2;
              return (
                <g key={`${edge.from}-${edge.to}-${i}`}>
                  <path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeDasharray={dash} markerEnd={`url(#${markerId}-${style})`} />
                  {edge.label && (
                    <g>
                      <rect x={midX - 48} y={laneY - 10} width="96" height="19" rx="9.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
                      <text x={midX} y={laneY + 3} textAnchor="middle" fill="#334155" fontSize="10" fontWeight="600">
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            }

            const x1 = a.x + nodeW;
            const y1 = a.y + nodeH / 2;
            const x2 = b.x - 4;
            const y2 = b.y + nodeH / 2;
            const midX = (x1 + x2) / 2;
            return (
              <g key={`${edge.from}-${edge.to}-${i}`}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth="2.4" strokeDasharray={dash} markerEnd={`url(#${markerId}-${style})`} />
                {edge.label && (
                  <g>
                    <rect x={midX - Math.min(36, edge.label.length * 3.4 + 10)} y={y1 - 24} width={Math.min(72, edge.label.length * 6.8 + 18)} height="18" rx="9" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
                    <text x={midX} y={y1 - 11.5} textAnchor="middle" fill={color === "#E11D48" ? "#BE123C" : "#334155"} fontSize="9.5" fontWeight="600">
                      {edge.label.length > 14 ? edge.label.slice(0, 13) + "…" : edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {nodes.map((node, idx) => {
            const p = pos.get(node.id)!;
            const kind: DiagramNodeKind = node.kind || "process";
            const theme = NODE_THEME[kind] || NODE_THEME.process;
            const titleLines = wrapLines(node.label, compact ? 18 : 20, 2);
            const subLines = node.sublabel ? wrapLines(node.sublabel, compact ? 22 : 24, 2) : [];
            const titleStartY = node.metric ? 30 : 34;

            return (
              <g key={node.id} transform={`translate(${p.x}, ${p.y})`}>
                <rect x="0" y="0" width={nodeW} height={nodeH} rx="12" fill={theme.fill} stroke={theme.stroke} strokeWidth="2" />
                <rect x="0" y="0" width={nodeW} height="6" rx="3" fill={theme.stroke} />
                <circle cx="16" cy="18" r="8.5" fill={theme.badge} />
                <text x="16" y="21.5" textAnchor="middle" fill={theme.badgeText} fontSize="9.5" fontWeight="700">
                  {idx + 1}
                </text>
                {titleLines.map((line, li) => (
                  <text
                    key={li}
                    x={nodeW / 2 + 4}
                    y={titleStartY + li * 14}
                    textAnchor="middle"
                    fill="#0F172A"
                    fontSize={compact ? "11.5" : "12"}
                    fontWeight="700"
                  >
                    {line}
                  </text>
                ))}
                {subLines.slice(0, 1).map((line, li) => (
                  <text
                    key={li}
                    x={nodeW / 2}
                    y={titleStartY + titleLines.length * 14 + 4 + li * 12}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="10"
                  >
                    {line}
                  </text>
                ))}
                {node.metric && (
                  <g transform={`translate(10, ${nodeH - 26})`}>
                    <rect x="0" y="0" width={nodeW - 20} height="18" rx="6" fill={theme.badge} />
                    <text
                      x={(nodeW - 20) / 2}
                      y="12.5"
                      textAnchor="middle"
                      fill={theme.metricText}
                      fontSize="10"
                      fontFamily="ui-monospace, SFMono-Regular, monospace"
                      fontWeight="700"
                    >
                      {node.metric.length > 22 ? node.metric.slice(0, 21) + "…" : node.metric}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {spec.callouts && spec.callouts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 bg-white px-4 py-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mr-1">Key Specs:</span>
          {spec.callouts.map((c, idx) => (
            <span
              key={idx}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-ink-2"
            >
              {c}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
