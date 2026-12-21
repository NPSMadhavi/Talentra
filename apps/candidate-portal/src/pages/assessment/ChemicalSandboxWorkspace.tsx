import { useEffect, useState } from "react";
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
  reliefValvePct: number;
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
    safetyStatus: "SAFE" | "WARNING" | "RUNAWAY_RISK";
    alarms: string[];
    batchQcScore: number;
    batchCorrectCount: number;
    batchTotalCount: number;
  };
  assertionResults: Array<{
    id: string;
    title: string;
    passed: boolean;
    actual: string;
    expected: string;
  }>;
}

export function ChemicalSandboxWorkspace({
  tenantSlug,
  appId,
  controls,
  batchSamples,
  qcRule,
  onChangeControls,
}: {
  tenantSlug: string;
  appId: string;
  controls: ChemicalControlState;
  batchSamples: ChemicalBatchSampleDto[];
  qcRule?: string;
  onChangeControls: (next: ChemicalControlState) => void;
}) {
  const [simulating, setSimulating] = useState(false);
  const [simOut, setSimOut] = useState<SimulationOutput | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  const runSimulation = async (targetControls = controls) => {
    setSimulating(true);
    setSimError(null);
    try {
      const res = await fetch(`/api/t/${tenantSlug}/workflow/applications/${appId}/round2/run-sandbox`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({
          domain: "CHEMICAL",
          chemicalState: targetControls,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const code = typeof err?.error === "object" ? err.error?.code : err?.error;
        throw new Error(code === "run_too_fast" ? "Please wait a moment between simulations." : code || `Simulation returned HTTP ${res.status}`);
      }
      const data = await res.json();
      if (data.state) {
        setSimOut({
          state: data.state,
          assertionResults: Array.isArray(data.assertionResults) ? data.assertionResults : [],
        });
      }
    } catch (err: any) {
      setSimError(err?.message || "Failed to run simulation.");
    } finally {
      setSimulating(false);
    }
  };

  useEffect(() => {
    void runSimulation(controls);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const st = simOut?.state;
  const safetyColor =
    st?.safetyStatus === "SAFE"
      ? "#10b981"
      : st?.safetyStatus === "RUNAWAY_RISK"
      ? "#ef4444"
      : "#f59e0b";

  const decidedCount = batchSamples.filter((b) => controls.batchDecisions[b.batchId]).length;
  const spec = batchSamples[0];

  const updateControl = <K extends keyof ChemicalControlState>(key: K, value: ChemicalControlState[K]) => {
    onChangeControls({ ...controls, [key]: value });
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-bold text-ink">Live Process &amp; QC Lab</span>
          {st && (
            <span
              className={clsx(
                "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                st.safetyStatus === "SAFE"
                  ? "bg-emerald-100 text-emerald-800"
                  : st.safetyStatus === "RUNAWAY_RISK"
                  ? "bg-rose-100 text-rose-800"
                  : "bg-amber-100 text-amber-800",
              )}
            >
              {st.safetyStatus === "SAFE" ? "Stable" : st.safetyStatus === "RUNAWAY_RISK" ? "Critical Alarm" : "Warning"}
            </span>
          )}
        </div>
        <Button size="sm" loading={simulating} onClick={() => void runSimulation()}>
          ▶ Run Simulation
        </Button>
      </div>

      {/* Live P&ID Schematic */}
      <div className="bg-[#0b1320] p-4 border-b border-slate-800">
        <div className="overflow-x-auto">
          <svg viewBox="0 0 860 215" className="w-full min-w-[620px] h-auto select-none">
            <path d="M 110 110 H 215" stroke="#38bdf8" strokeWidth="4" fill="none" />
            <path d="M 335 110 H 460" stroke={safetyColor} strokeWidth="4" fill="none" />
            <path d="M 550 55 H 670 V 90" stroke="#34d399" strokeWidth="4" fill="none" />
            <path d="M 550 170 H 670" stroke="#94a3b8" strokeWidth="3" strokeDasharray="5 4" fill="none" />

            <rect x="25" y="65" width="85" height="90" rx="10" fill="#132238" stroke="#38bdf8" strokeWidth="2" />
            <text x="67" y="95" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="bold">T-101 FEED</text>
            <text x="67" y="114" textAnchor="middle" fill="#38bdf8" fontSize="11" fontFamily="monospace">{controls.feedFlowLpm} L/m</text>
            <text x="67" y="130" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace">{controls.feedTempC}°C</text>

            <polygon points="150,100 170,110 150,120" fill="#38bdf8" />
            <polygon points="190,100 170,110 190,120" fill="#38bdf8" />
            <text x="170" y="92" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="monospace">FV-101</text>

            <rect x="215" y="45" width="120" height="130" rx="18" fill="#111d2e" stroke={safetyColor} strokeWidth="2.5" />
            <line x1="275" y1="30" x2="275" y2="145" stroke="#94a3b8" strokeWidth="2" />
            <line x1="248" y1="140" x2="302" y2="140" stroke="#cbd5e1" strokeWidth="3" />
            <text x="275" y="70" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="bold">CSTR R-201</text>
            <text x="275" y="90" textAnchor="middle" fill={safetyColor} fontSize="12" fontWeight="bold" fontFamily="monospace">
              {st ? `${st.reactorTempC}°C` : "--"}
            </text>
            <text x="275" y="107" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="monospace">
              {st ? `${st.reactorPressureBar} bar` : "--"}
            </text>
            <text x="275" y="124" textAnchor="middle" fill="#34d399" fontSize="10" fontFamily="monospace">
              Conv {st ? `${st.conversionPct}%` : "--"}
            </text>
            <text x="275" y="162" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">
              Jacket {controls.coolantValvePct}% · {controls.agitatorRpm} RPM
            </text>

            <text x="275" y="22" textAnchor="middle" fill="#fbbf24" fontSize="9" fontFamily="monospace">
              PSV-201 ({controls.reliefValvePct}%)
            </text>

            <rect x="460" y="32" width="90" height="156" rx="14" fill="#111d2e" stroke="#60a5fa" strokeWidth="2.5" />
            <line x1="470" y1="68" x2="540" y2="68" stroke="#334155" strokeDasharray="4 3" />
            <line x1="470" y1="100" x2="540" y2="100" stroke="#334155" strokeDasharray="4 3" />
            <line x1="470" y1="132" x2="540" y2="132" stroke="#334155" strokeDasharray="4 3" />
            <text x="505" y="55" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="bold">COL C-301</text>
            <text x="505" y="88" textAnchor="middle" fill="#34d399" fontSize="10" fontFamily="monospace">
              RR {controls.refluxRatio.toFixed(1)}
            </text>
            <text x="505" y="119" textAnchor="middle" fill="#fbbf24" fontSize="10" fontFamily="monospace">
              {controls.reboilerDutyKw} kW
            </text>
            <text x="505" y="152" textAnchor="middle" fill={st && st.floodingPct > 78 ? "#f87171" : "#94a3b8"} fontSize="10" fontFamily="monospace">
              Flood {st ? `${st.floodingPct}%` : "--"}
            </text>

            <rect x="670" y="65" width="150" height="100" rx="12" fill="#102520" stroke="#34d399" strokeWidth="2" />
            <text x="745" y="92" textAnchor="middle" fill="#ecfdf5" fontSize="11" fontWeight="bold">PRODUCT V-401</text>
            <text x="745" y="114" textAnchor="middle" fill="#34d399" fontSize="12" fontWeight="bold" fontFamily="monospace">
              Purity {st ? `${st.overheadPurityPct}%` : "--"}
            </text>
            <text x="745" y="133" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="monospace">
              Yield {st ? `${st.yieldPct}%` : "--"}
            </text>
            <text x="745" y="150" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">
              QC {decidedCount}/{batchSamples.length} decided
            </text>
          </svg>
        </div>

        {st && st.alarms.length > 0 && (
          <div className="mt-2 rounded-lg border border-rose-700/60 bg-rose-950/50 px-3 py-2 text-xs text-rose-200 space-y-0.5">
            {st.alarms.map((a, idx) => (
              <div key={idx} className="font-semibold">⚠ {a}</div>
            ))}
          </div>
        )}
      </div>

      {/* Controls & QC Lab */}
      <div className="grid gap-5 p-4 lg:grid-cols-2">
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">Process Controls</h3>
          <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
            <label className="rounded-xl border border-line bg-canvas p-2.5 space-y-1">
              <div className="flex justify-between font-semibold text-ink">
                <span>Feed Flow</span>
                <span className="font-mono text-brand">{controls.feedFlowLpm} L/min</span>
              </div>
              <input type="range" min={15} max={100} step={1} value={controls.feedFlowLpm} onChange={(e) => updateControl("feedFlowLpm", Number(e.target.value))} className="w-full accent-[#007EA7]" />
            </label>

            <label className="rounded-xl border border-line bg-canvas p-2.5 space-y-1">
              <div className="flex justify-between font-semibold text-ink">
                <span>Coolant Valve</span>
                <span className="font-mono text-brand">{controls.coolantValvePct}%</span>
              </div>
              <input type="range" min={0} max={100} step={1} value={controls.coolantValvePct} onChange={(e) => updateControl("coolantValvePct", Number(e.target.value))} className="w-full accent-[#007EA7]" />
            </label>

            <label className="rounded-xl border border-line bg-canvas p-2.5 space-y-1">
              <div className="flex justify-between font-semibold text-ink">
                <span>Agitator</span>
                <span className="font-mono text-brand">{controls.agitatorRpm} RPM</span>
              </div>
              <input type="range" min={60} max={550} step={10} value={controls.agitatorRpm} onChange={(e) => updateControl("agitatorRpm", Number(e.target.value))} className="w-full accent-[#007EA7]" />
            </label>

            <label className="rounded-xl border border-line bg-canvas p-2.5 space-y-1">
              <div className="flex justify-between font-semibold text-ink">
                <span>Catalyst Feed</span>
                <span className="font-mono text-brand">{controls.catalystDoseGpm} g/min</span>
              </div>
              <input type="range" min={5} max={45} step={1} value={controls.catalystDoseGpm} onChange={(e) => updateControl("catalystDoseGpm", Number(e.target.value))} className="w-full accent-[#007EA7]" />
            </label>

            <label className="rounded-xl border border-line bg-canvas p-2.5 space-y-1">
              <div className="flex justify-between font-semibold text-ink">
                <span>Reflux Ratio</span>
                <span className="font-mono text-brand">{controls.refluxRatio.toFixed(1)}</span>
              </div>
              <input type="range" min={0.5} max={5.5} step={0.1} value={controls.refluxRatio} onChange={(e) => updateControl("refluxRatio", Number(e.target.value))} className="w-full accent-[#007EA7]" />
            </label>

            <label className="rounded-xl border border-line bg-canvas p-2.5 space-y-1">
              <div className="flex justify-between font-semibold text-ink">
                <span>Reboiler Duty</span>
                <span className="font-mono text-brand">{controls.reboilerDutyKw} kW</span>
              </div>
              <input type="range" min={60} max={380} step={5} value={controls.reboilerDutyKw} onChange={(e) => updateControl("reboilerDutyKw", Number(e.target.value))} className="w-full accent-[#007EA7]" />
            </label>

            <label className="rounded-xl border border-line bg-canvas p-2.5 space-y-1 sm:col-span-2">
              <div className="flex justify-between font-semibold text-ink">
                <span>Pressure Relief (PSV-201)</span>
                <span className="font-mono text-brand">{controls.reliefValvePct}%</span>
              </div>
              <input type="range" min={0} max={100} step={1} value={controls.reliefValvePct} onChange={(e) => updateControl("reliefValvePct", Number(e.target.value))} className="w-full accent-[#007EA7]" />
            </label>
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            QC Batch Samples
            {spec ? ` (Assay ≥ ${spec.specAssayMin}% · H₂O ≤ ${spec.specMoistureMax}% · Imp ≤ ${spec.specImpurityMax} ppm)` : ""}
          </h3>
          {qcRule && <p className="text-[11px] leading-relaxed text-ink-2">{qcRule} Decisions are graded when you submit.</p>}
          <div className="space-y-2">
            {batchSamples.map((b) => {
              const current = controls.batchDecisions[b.batchId];
              return (
                <div key={b.batchId} className="rounded-xl border border-line bg-canvas p-2.5 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-ink">{b.batchId}</span>
                    <div className="flex items-center gap-2 font-mono text-[11px] text-ink-2">
                      <span>{b.assayPct}%</span>
                      <span>·</span>
                      <span>{b.moisturePct}% H₂O</span>
                      <span>·</span>
                      <span>{b.impurityPpm} ppm</span>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {(["RELEASE", "REWORK", "QUARANTINE"] as const).map((dec) => (
                      <button
                        key={dec}
                        type="button"
                        onClick={() =>
                          updateControl("batchDecisions", {
                            ...controls.batchDecisions,
                            [b.batchId]: dec,
                          })
                        }
                        className={clsx(
                          "flex-1 rounded-lg border py-1.5 text-[11px] font-bold transition-colors cursor-pointer",
                          current === dec
                            ? "border-[#007EA7] bg-[#007EA7] text-white"
                            : "border-line bg-white text-ink-2 hover:bg-slate-50",
                        )}
                      >
                        {dec}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Target Checks */}
      {(simOut || simError) && (
        <div className="border-t border-line bg-slate-50 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-ink">Target Conditions</span>
            {simOut && (
              <span className="font-semibold text-ink-2">
                {simOut.assertionResults.filter((a) => a.passed).length}/{simOut.assertionResults.length} Met
              </span>
            )}
          </div>
          {simError && <p className="text-xs font-semibold text-rose-700">{simError}</p>}
          {simOut && (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {simOut.assertionResults.map((a) => (
                <div
                  key={a.id}
                  className={clsx(
                    "rounded-xl border p-2 text-xs",
                    a.passed ? "border-emerald-200 bg-emerald-50/70" : "border-rose-200 bg-rose-50/70",
                  )}
                >
                  <div className="flex items-center justify-between gap-1 font-semibold">
                    <span className="truncate text-ink">{a.title}</span>
                    <span className={a.passed ? "text-emerald-700" : "text-rose-700"}>{a.passed ? "✓" : "✕"}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-2">
                    <strong>{a.actual}</strong> / {a.expected}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
