import { useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";

export interface ChemicalControlState {
  feedFlowLpm: number;
  feedTempC: number;
  coolantValvePct: number;
  agitatorRpm: number;
  catalystDoseGpm: number;
  refluxRatio: number;
  reboilerDutyKw: number;
  /** Legacy (PSV-201 is automatic now); never sent as a control. */
  reliefValvePct?: number;
  batchDecisions: Record<string, "RELEASE" | "QUARANTINE" | "REWORK">;
}

export interface ChemicalBatchSampleDto {
  batchId: string;
  product: string;
  assayPct: number;
  moisturePct: number;
  impurityPpm: number;
  specAssayMin: number;
  specMoistureMax: number;
  specImpurityMax: number;
}

export type ChemicalControlKey = "feedFlowLpm" | "coolantValvePct" | "agitatorRpm" | "catalystDoseGpm" | "refluxRatio" | "reboilerDutyKw";

export interface ChemicalControlLimit {
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export interface ChemicalGuideDto {
  exerciseContext: string;
  processDescription: string;
  operatingGuide: string[];
  modelNotes: string[];
  metricDefinitions: string[];
  qcContext: string;
  scoring: string[];
  disturbanceEnvelope: string;
  notesGuidance: string;
  proctoringPolicy: string;
  controlLimits: Record<ChemicalControlKey, ChemicalControlLimit>;
  limits: {
    tempTargetMinC: number;
    tempTargetMaxC: number;
    tempRunawayC: number;
    pressureTargetBarg: number;
    psvSetPressureBarg: number;
    columnLoadTargetPct: number;
    columnLoadCriticalPct: number;
  };
}

/** Used only if an older server sends no guide. Matches the server's CHEMICAL_CONTROL_LIMITS. */
const FALLBACK_LIMITS: Record<ChemicalControlKey, ChemicalControlLimit> = {
  feedFlowLpm: { label: "Feed flow (FV-101)", min: 15, max: 100, step: 1, unit: "L/min" },
  coolantValvePct: { label: "Coolant valve (jacket cooling water)", min: 0, max: 100, step: 1, unit: "% open" },
  agitatorRpm: { label: "Agitator speed", min: 60, max: 550, step: 10, unit: "rpm" },
  catalystDoseGpm: { label: "Catalyst feed", min: 5, max: 45, step: 1, unit: "g/min" },
  refluxRatio: { label: "Reflux ratio (L/D)", min: 0.5, max: 5.5, step: 0.1, unit: "" },
  reboilerDutyKw: { label: "Reboiler duty", min: 60, max: 380, step: 5, unit: "kW" },
};
const CONTROL_ORDER: ChemicalControlKey[] = ["feedFlowLpm", "coolantValvePct", "agitatorRpm", "catalystDoseGpm", "refluxRatio", "reboilerDutyKw"];

interface AlarmDto {
  code: string;
  level: "CRITICAL" | "WARNING";
  message: string;
}

interface SimulationOutput {
  state: {
    reactorTempC: number;
    reactorPressureBar: number;
    conversionPct: number;
    yieldPct: number;
    selectivityPct: number;
    overheadPurityPct: number;
    bottomsPurityPct: number;
    columnDeltaPBar: number;
    floodingPct: number;
    heatDutyKw: number;
    safetyStatus: "SAFE" | "WARNING" | "CRITICAL" | "RUNAWAY_RISK";
    alarms: string[];
    alarmDetails?: AlarmDto[];
    psvStatus?: "CLOSED" | "LIFTING";
    batchCorrectCount: number;
    batchTotalCount: number;
  };
  assertionResults: Array<{ id: string; title: string; passed: boolean; actual: string; expected: string }>;
}

const RUN_COOLDOWN_MS = 1200;

const settingsKey = (c: ChemicalControlState) => CONTROL_ORDER.map((k) => c[k]).join("|");

function decimalsOf(step: number) {
  const s = String(step);
  return s.includes(".") ? s.split(".")[1]!.length : 0;
}

function snapValue(v: number, lim: ChemicalControlLimit) {
  const clamped = Math.max(lim.min, Math.min(lim.max, v));
  const snapped = lim.min + Math.round((clamped - lim.min) / lim.step) * lim.step;
  return Number(snapped.toFixed(decimalsOf(lim.step)));
}

function ControlField({
  id,
  lim,
  value,
  onChange,
}: {
  id: ChemicalControlKey;
  lim: ChemicalControlLimit;
  value: number;
  onChange: (v: number) => void;
}) {
  const dp = decimalsOf(lim.step);
  const [draft, setDraft] = useState(value.toFixed(dp));
  useEffect(() => setDraft(value.toFixed(dp)), [value, dp]);
  const commit = () => {
    const n = Number(draft);
    if (Number.isFinite(n)) onChange(snapValue(n, lim));
    else setDraft(value.toFixed(dp));
  };
  const unit = lim.unit ? ` ${lim.unit}` : "";
  return (
    <div className="rounded-xl border border-line bg-canvas p-2.5 space-y-1">
      <div className="flex items-center justify-between gap-2 font-semibold text-ink">
        <label htmlFor={`ctl-${id}`}>{lim.label}</label>
        <span className="flex items-center gap-1">
          <input
            type="number"
            inputMode="decimal"
            aria-label={`${lim.label} value${unit}`}
            min={lim.min}
            max={lim.max}
            step={lim.step}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
            }}
            className="w-[68px] rounded-md border border-line-2 bg-white px-1.5 py-0.5 text-right font-mono text-[12px] text-brand focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          />
          {lim.unit && <span className="font-mono text-[11px] text-ink-2">{lim.unit}</span>}
        </span>
      </div>
      <input
        id={`ctl-${id}`}
        type="range"
        min={lim.min}
        max={lim.max}
        step={lim.step}
        value={value}
        aria-valuetext={`${value.toFixed(dp)}${unit}`}
        onChange={(e) => onChange(snapValue(Number(e.target.value), lim))}
        className="w-full accent-[#007EA7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
      />
      <div className="flex justify-between gap-2 font-mono text-[10px] text-ink-muted whitespace-nowrap">
        <span>{lim.min}{unit}</span>
        <span>step {lim.step}</span>
        <span>{lim.max}{unit}</span>
      </div>
    </div>
  );
}

export function ChemicalSandboxWorkspace({
  tenantSlug,
  appId,
  controls,
  batchSamples,
  qcRule,
  guide,
  onChangeControls,
}: {
  tenantSlug: string;
  appId: string;
  controls: ChemicalControlState;
  batchSamples: ChemicalBatchSampleDto[];
  qcRule?: string;
  guide?: ChemicalGuideDto;
  onChangeControls: (next: ChemicalControlState) => void;
}) {
  const limits = guide?.controlLimits ?? FALLBACK_LIMITS;
  const psvSet = guide?.limits.psvSetPressureBarg ?? 4.0;
  const loadTarget = guide?.limits.columnLoadTargetPct ?? 78;

  const [simulating, setSimulating] = useState(false);
  const [simOut, setSimOut] = useState<SimulationOutput | null>(null);
  const [simError, setSimError] = useState<string | null>(null);
  const [run, setRun] = useState<{ n: number; at: string; key: string } | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const seqRef = useRef(0);
  const runCountRef = useRef(0);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    const stop = window.setTimeout(() => {
      window.clearInterval(id);
      setNow(Date.now());
    }, cooldownUntil - Date.now() + 50);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(stop);
    };
  }, [cooldownUntil]);
  const coolingDown = cooldownUntil > now;

  const runSimulation = async (targetControls = controls) => {
    if (cooldownUntil > Date.now()) return;
    const seq = ++seqRef.current;
    const key = settingsKey(targetControls);
    setSimulating(true);
    setSimError(null);
    setCooldownUntil(Date.now() + RUN_COOLDOWN_MS);
    setNow(Date.now());
    try {
      const { reliefValvePct: _psv, ...sent } = targetControls;
      const res = await fetch(`/api/t/${tenantSlug}/workflow/applications/${appId}/round2/run-sandbox`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({ domain: "CHEMICAL", chemicalState: sent }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const code = typeof err?.error === "object" ? err.error?.code : err?.error;
        if (code === "run_too_fast") {
          setCooldownUntil(Date.now() + RUN_COOLDOWN_MS);
          throw new Error("Runs are limited to one per second. The button comes back in a moment; your last result is unchanged.");
        }
        throw new Error("The simulation is temporarily unavailable. Please try again in a moment.");
      }
      const data = await res.json();
      // A slower, older response never replaces a newer one.
      if (seq !== seqRef.current) return;
      if (data.state) {
        runCountRef.current += 1;
        setSimOut({ state: data.state, assertionResults: Array.isArray(data.assertionResults) ? data.assertionResults : [] });
        setRun({ n: runCountRef.current, at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }), key });
      }
    } catch (err: any) {
      if (seq === seqRef.current) setSimError(err?.message || "Failed to run simulation.");
    } finally {
      if (seq === seqRef.current) setSimulating(false);
    }
  };

  useEffect(() => {
    void runSimulation(controls);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const st = simOut?.state;
  const isCritical = st?.safetyStatus === "CRITICAL" || st?.safetyStatus === "RUNAWAY_RISK";
  const safetyColor = st?.safetyStatus === "SAFE" ? "#10b981" : isCritical ? "#ef4444" : "#f59e0b";
  const pending = Boolean(run) && run!.key !== settingsKey(controls);
  const alarms: AlarmDto[] = useMemo(() => {
    if (!st) return [];
    if (Array.isArray(st.alarmDetails)) return st.alarmDetails;
    return st.alarms.map((m) => ({ code: "", level: /^CRITICAL|^RUNAWAY|^PSV|FLOODING/.test(m) ? "CRITICAL" : "WARNING", message: m }) as AlarmDto);
  }, [st]);
  const critical = alarms.filter((a) => a.level === "CRITICAL");
  const warnings = alarms.filter((a) => a.level !== "CRITICAL");
  const metCount = simOut ? simOut.assertionResults.filter((a) => a.passed).length : 0;
  const totalTargets = simOut?.assertionResults.length ?? 0;
  const psvLifting = st?.psvStatus === "LIFTING";

  const decidedCount = batchSamples.filter((b) => controls.batchDecisions[b.batchId]).length;
  const spec = batchSamples[0];

  const updateControl = <K extends keyof ChemicalControlState>(key: K, value: ChemicalControlState[K]) => {
    onChangeControls({ ...controls, [key]: value });
  };

  const statusLabel = !st ? "" : st.safetyStatus === "SAFE" ? "No alarms" : isCritical ? `Critical alarm (${critical.length})` : `Warning (${warnings.length})`;
  const p2 = (n: number) => n.toFixed(2);

  return (
    <div className="flex flex-col rounded-2xl border border-line bg-white shadow-sm">
      {/* Toolbar + compact results summary: stays visible while scrolling the controls. */}
      <div className="sticky top-0 z-20 rounded-t-2xl border-b border-line bg-slate-50/95 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold text-ink">Process &amp; QC Lab</span>
            {st && (
              <span
                className={clsx(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  st.safetyStatus === "SAFE" ? "bg-emerald-100 text-emerald-800" : isCritical ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800",
                )}
              >
                {statusLabel}
              </span>
            )}
            <span className={clsx("text-[11px] font-medium", pending ? "text-amber-800" : "text-ink-muted")}>
              {pending
                ? "Settings changed since the last run: results below are out of date."
                : run
                  ? `Run #${run.n} at ${run.at} · results match your current settings`
                  : "Running the first simulation..."}
            </span>
          </div>
          <Button size="sm" loading={simulating} disabled={coolingDown && !simulating} onClick={() => void runSimulation()}>
            {coolingDown && !simulating ? `Ready in ${Math.max(1, Math.ceil((cooldownUntil - now) / 1000))} s` : "▶ Run Simulation"}
          </Button>
        </div>
        {st && (
          <div className="grid grid-cols-3 gap-x-3 gap-y-1 border-t border-line px-4 py-2 font-mono text-[11.5px] text-ink-2 sm:grid-cols-7">
            <span>TI-201 <b className="text-ink">{st.reactorTempC} °C</b></span>
            <span>PI-201 <b className="text-ink">{p2(st.reactorPressureBar)} barg</b></span>
            <span>Purity <b className="text-ink">{st.overheadPurityPct}%</b></span>
            <span>Yield <b className="text-ink">{st.yieldPct}%</b></span>
            <span>Load <b className="text-ink">{st.floodingPct}% flood</b></span>
            <span>PSV-201 <b className={psvLifting ? "text-rose-700" : "text-ink"}>{psvLifting ? "LIFTING" : "closed"}</b></span>
            <span>Targets <b className="text-ink">{metCount}/{totalTargets}</b></span>
          </div>
        )}
      </div>

      {/* Process diagram */}
      <div className="bg-[#0b1320] p-4 border-b border-slate-800">
        <div className="overflow-x-auto">
          <svg viewBox="0 0 900 312" className="w-full min-w-[680px] h-auto select-none" role="img" aria-label="Process diagram: feed tank, feed valve, reactor with cooling jacket and safety valve, distillation column with reflux and reboiler, product tank and bottoms to recovery">
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#cbd5e1" />
              </marker>
            </defs>
            {/* Feed → reactor */}
            <path d="M 112 162 H 213" stroke="#38bdf8" strokeWidth="4" fill="none" markerEnd="url(#arrow)" />
            {/* Reactor → column */}
            <path d="M 345 162 H 478" stroke={safetyColor} strokeWidth="4" fill="none" markerEnd="url(#arrow)" />
            <text x="412" y="152" textAnchor="middle" fill="#cbd5e1" fontSize="11">reactor outlet</text>
            {/* Overhead distillate → product */}
            <path d="M 525 76 V 42 H 775 V 124" stroke="#34d399" strokeWidth="4" fill="none" markerEnd="url(#arrow)" />
            <text x="650" y="30" textAnchor="middle" fill="#a7f3d0" fontSize="11.5" fontWeight="600">overhead distillate (B) → V-401</text>
            {/* Reflux return */}
            <path d="M 608 42 V 92 H 572" stroke="#fbbf24" strokeWidth="2.5" fill="none" markerEnd="url(#arrow)" />
            <text x="618" y="88" fill="#fde68a" fontSize="11">reflux R = {controls.refluxRatio.toFixed(1)}</text>
            {/* Bottoms → recovery (dashed) */}
            <path d="M 525 254 V 282 H 684" stroke="#94a3b8" strokeWidth="3" strokeDasharray="6 4" fill="none" markerEnd="url(#arrow)" />
            <text x="694" y="279" fill="#cbd5e1" fontSize="11">bottoms: A, solvent, heavies C</text>
            <text x="694" y="294" fill="#94a3b8" fontSize="10.5">→ solvent recovery (not modelled)</text>

            {/* Feed tank */}
            <rect x="22" y="112" width="90" height="100" rx="10" fill="#132238" stroke="#38bdf8" strokeWidth="2" />
            <text x="67" y="134" textAnchor="middle" fill="#e2e8f0" fontSize="12" fontWeight="bold">T-101 FEED</text>
            <text x="67" y="150" textAnchor="middle" fill="#94a3b8" fontSize="10.5">A + solvent</text>
            <text x="67" y="170" textAnchor="middle" fill="#38bdf8" fontSize="12" fontFamily="monospace">{controls.feedFlowLpm} L/min</text>
            <text x="67" y="188" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontFamily="monospace">{controls.feedTempC} °C fixed</text>

            {/* Feed valve */}
            <polygon points="150,152 170,162 150,172" fill="#38bdf8" />
            <polygon points="190,152 170,162 190,172" fill="#38bdf8" />
            <text x="170" y="143" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontFamily="monospace">FV-101</text>

            {/* Reactor with jacket */}
            <rect x="207" y="90" width="144" height="152" rx="22" fill="none" stroke="#38bdf8" strokeWidth="2" strokeDasharray="4 3" />
            <rect x="215" y="98" width="128" height="136" rx="18" fill="#111d2e" stroke={safetyColor} strokeWidth="2.5" />
            <line x1="279" y1="78" x2="279" y2="198" stroke="#94a3b8" strokeWidth="2" />
            <line x1="252" y1="198" x2="306" y2="198" stroke="#cbd5e1" strokeWidth="3" />
            <text x="279" y="118" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="bold">CSTR R-201</text>
            <text x="279" y="136" textAnchor="middle" fill={safetyColor} fontSize="13" fontWeight="bold" fontFamily="monospace">
              TI-201 {st ? `${st.reactorTempC} °C` : "--"}
            </text>
            <text x="279" y="153" textAnchor="middle" fill="#e2e8f0" fontSize="11.5" fontFamily="monospace">
              PI-201 {st ? `${p2(st.reactorPressureBar)} barg` : "--"}
            </text>
            <text x="279" y="170" textAnchor="middle" fill="#34d399" fontSize="10.5" fontFamily="monospace">
              Conv {st ? `${st.conversionPct}%` : "--"} · Sel {st ? `${st.selectivityPct}%` : "--"}
            </text>
            <text x="279" y="220" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontFamily="monospace">
              {controls.agitatorRpm} rpm
            </text>
            <text x="279" y="264" textAnchor="middle" fill="#7dd3fc" fontSize="11">
              cooling jacket · valve {controls.coolantValvePct}% open
            </text>

            {/* PSV-201 (automatic — clean headroom with no overlap) */}
            <line x1="316" y1="98" x2="316" y2="62" stroke={psvLifting ? "#f87171" : "#fbbf24"} strokeWidth="2.5" />
            <polygon points="308,62 324,62 316,50" fill={psvLifting ? "#f87171" : "#fbbf24"} />
            <rect x="200" y="18" width="232" height="24" rx="6" fill={psvLifting ? "#450a0a" : "#1e293b"} stroke={psvLifting ? "#f87171" : "#fbbf24"} strokeWidth="1" />
            <text x="316" y="34" textAnchor="middle" fill={psvLifting ? "#fca5a5" : "#fde68a"} fontSize="10.5" fontFamily="monospace" fontWeight="600">
              PSV-201 auto · set {psvSet.toFixed(1)} barg · {psvLifting ? "LIFTING" : "closed"}
            </text>

            {/* Column with reboiler */}
            <rect x="480" y="76" width="90" height="178" rx="14" fill="#111d2e" stroke="#60a5fa" strokeWidth="2.5" />
            <line x1="490" y1="116" x2="560" y2="116" stroke="#334155" strokeDasharray="4 3" />
            <line x1="490" y1="150" x2="560" y2="150" stroke="#334155" strokeDasharray="4 3" />
            <line x1="490" y1="184" x2="560" y2="184" stroke="#334155" strokeDasharray="4 3" />
            <text x="525" y="104" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="bold">COL C-301</text>
            <text x="525" y="172" textAnchor="middle" fill={st && st.floodingPct > loadTarget ? "#f87171" : "#cbd5e1"} fontSize="11.5" fontFamily="monospace">
              Load {st ? `${st.floodingPct}%` : "--"}
            </text>
            <text x="525" y="187" textAnchor="middle" fill="#94a3b8" fontSize="10">of flood</text>
            <rect x="490" y="218" width="70" height="26" rx="6" fill="#1f2937" stroke="#fbbf24" strokeWidth="1.5" />
            <text x="525" y="235" textAnchor="middle" fill="#fde68a" fontSize="10.5" fontFamily="monospace">reb {controls.reboilerDutyKw} kW</text>

            {/* Product tank */}
            <rect x="690" y="126" width="175" height="104" rx="12" fill="#102520" stroke="#34d399" strokeWidth="2" />
            <text x="777" y="148" textAnchor="middle" fill="#ecfdf5" fontSize="12" fontWeight="bold">PRODUCT V-401</text>
            <text x="777" y="168" textAnchor="middle" fill="#34d399" fontSize="12.5" fontWeight="bold" fontFamily="monospace">
              Purity {st ? `${st.overheadPurityPct} mol% B` : "--"}
            </text>
            <text x="777" y="187" textAnchor="middle" fill="#e2e8f0" fontSize="11.5" fontFamily="monospace">
              Yield {st ? `${st.yieldPct}%` : "--"}
            </text>
            <text x="777" y="206" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontFamily="monospace">
              QC lots {decidedCount}/{batchSamples.length} classified
            </text>
          </svg>
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300" aria-label="Diagram legend">
          <li><span className="mr-1 inline-block h-0.5 w-5 bg-sky-400 align-middle" />feed</li>
          <li><span className="mr-1 inline-block h-0.5 w-5 align-middle" style={{ background: safetyColor }} />reactor outlet (colour = alarm state)</li>
          <li><span className="mr-1 inline-block h-0.5 w-5 bg-emerald-400 align-middle" />overhead distillate</li>
          <li><span className="mr-1 inline-block h-0.5 w-5 bg-amber-300 align-middle" />reflux / reboiler (utility)</li>
          <li><span className="mr-1 inline-block w-5 border-t-2 border-dashed border-slate-400 align-middle" />bottoms to recovery</li>
          <li><span className="mr-1 inline-block w-5 border-t-2 border-dashed border-sky-400 align-middle" />cooling jacket</li>
        </ul>

        {alarms.length > 0 && (
          <div className="mt-2 space-y-1.5" aria-label="Active alarms">
            {critical.length > 0 && (
              <div className="rounded-lg border border-rose-700/60 bg-rose-950/60 px-3 py-2 text-xs text-rose-100 space-y-0.5">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-rose-300">Critical — submitting with any of these fails the safety condition</div>
                {critical.map((a, idx) => (
                  <div key={idx} className="font-semibold">⛔ {a.message}</div>
                ))}
              </div>
            )}
            {warnings.length > 0 && (
              <div className="rounded-lg border border-amber-600/60 bg-amber-950/50 px-3 py-2 text-xs text-amber-100 space-y-0.5">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-amber-300">Warnings — each one fails the "no active alarm" target</div>
                {warnings.map((a, idx) => (
                  <div key={idx} className="font-semibold">⚠ {a.message}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Controls & QC */}
      <div className="grid gap-5 p-4 xl:grid-cols-2">
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">Process controls (6 adjustable)</h3>
          <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
            {CONTROL_ORDER.map((key) => (
              <ControlField key={key} id={key} lim={limits[key]} value={Number(controls[key])} onChange={(v) => updateControl(key, v)} />
            ))}
            <div className="rounded-xl border border-dashed border-line bg-white p-2.5 sm:col-span-2" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-ink">
                <span>Pressure relief PSV-201 (automatic — not an operator control)</span>
                <span className={clsx("rounded-full px-2 py-0.5 text-[11px] font-bold", psvLifting ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-ink-2")}>
                  {psvLifting ? "LIFTING" : "CLOSED"}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-2">
                Spring-loaded safety valve, set pressure {psvSet.toFixed(1)} barg. It opens by itself only if reactor pressure goes above its set pressure, which is a
                critical alarm. Reactor pressure follows reactor temperature; there is no pressure controller.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">QC batch classification (recommendation)</h3>
          {spec && (
            <p className="text-[11px] font-semibold text-ink">
              Limits: assay ≥ {spec.specAssayMin}% · water ≤ {spec.specMoistureMax}% · impurity ≤ {spec.specImpurityMax} ppm
            </p>
          )}
          {guide?.qcContext && <p className="text-[11px] leading-relaxed text-ink-2">{guide.qcContext}</p>}
          {qcRule && <p className="text-[11px] leading-relaxed text-ink-2"><b>Policy:</b> {qcRule} Classifications are graded when you submit.</p>}
          <div className="space-y-2">
            {batchSamples.map((b) => {
              const current = controls.batchDecisions[b.batchId];
              return (
                <div key={b.batchId} role="group" aria-label={`Batch ${b.batchId}`} className="rounded-xl border border-line bg-canvas p-2.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-ink">{b.batchId}</span>
                    <div className="flex items-center gap-2 font-mono text-[11.5px] text-ink-2">
                      <span>assay {b.assayPct}%</span>
                      <span>·</span>
                      <span>water {b.moisturePct}%</span>
                      <span>·</span>
                      <span>impurity {b.impurityPpm} ppm</span>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {(["RELEASE", "REWORK", "QUARANTINE"] as const).map((dec) => (
                      <button
                        key={dec}
                        type="button"
                        aria-pressed={current === dec}
                        onClick={() => updateControl("batchDecisions", { ...controls.batchDecisions, [b.batchId]: dec })}
                        className={clsx(
                          "flex-1 rounded-lg border py-1.5 text-[11px] font-bold transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand",
                          current === dec ? "border-[#007EA7] bg-[#007EA7] text-white" : "border-line bg-white text-ink-2 hover:bg-slate-50",
                        )}
                      >
                        {current === dec ? "✓ " : ""}
                        {dec}
                      </button>
                    ))}
                  </div>
                  {!current && <p className="text-[10.5px] font-semibold text-amber-800">No classification yet</p>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Target checks */}
      {(simOut || simError) && (
        <div className="border-t border-line bg-slate-50 p-4 space-y-2 rounded-b-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-ink">Plant targets{run ? ` · run #${run.n}` : ""}</span>
            {simOut && (
              <span className="font-semibold text-ink-2">
                {metCount}/{totalTargets} met{pending ? " (out of date)" : ""}
              </span>
            )}
          </div>
          {simError && <p className="text-xs font-semibold text-amber-800">{simError}</p>}
          {simOut && (
            <div className={clsx("grid gap-2 sm:grid-cols-2 xl:grid-cols-3", pending && "opacity-60")}>
              {simOut.assertionResults.map((a) => (
                <div key={a.id} className={clsx("rounded-xl border p-2 text-xs", a.passed ? "border-emerald-200 bg-emerald-50/70" : "border-rose-200 bg-rose-50/70")}>
                  <div className="flex items-start justify-between gap-2 font-semibold">
                    <span className="text-ink leading-snug">{a.title}</span>
                    <span className={a.passed ? "text-emerald-700" : "text-rose-700"} aria-label={a.passed ? "met" : "not met"}>
                      {a.passed ? "✓ met" : "✕ not met"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-2">
                    Now <strong>{a.actual}</strong> · required {a.expected}
                  </p>
                </div>
              ))}
            </div>
          )}
          <p className="sr-only" role="status" aria-live="polite">
            {run && simOut ? `Run ${run.n} complete: ${metCount} of ${totalTargets} targets met, ${critical.length} critical alarms, ${warnings.length} warnings.` : ""}
          </p>
        </div>
      )}
    </div>
  );
}
