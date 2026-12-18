import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { clsx } from "clsx";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { Alert, File, Shield, Sparkle } from "@/components/ui/icons";
import type { useProctoring } from "@/hooks/useProctoring";
import { useProctoringLab } from "@/hooks/useProctoringLab";
import { useClientVisionProctor } from "@/hooks/useClientVisionProctor";
import { shouldAcceptViolation } from "@/lib/proctoringRules";
import { GazeCalibrationModal } from "@/components/proctoring/ProctoringLabPanel";
import type { ProctoringViolationReport } from "./AssessmentRunner";
import { ChemicalSandboxWorkspace, type ChemicalBatchSampleDto, type ChemicalControlState } from "./ChemicalSandboxWorkspace";
import { ItSandboxWorkspace, type ItRuntime } from "./ItSandboxWorkspace";

export interface Round2TaskSpecDto {
  domain?: "IT" | "CHEMICAL";
  orchestratorProfile?: {
    domain: "IT" | "CHEMICAL";
    sandboxEngine: "IT_SANDBOX" | "CHEMICAL_SANDBOX";
    seniority: string;
    stackOrUnitOps: string[];
    runtime?: ItRuntime;
  };
  itSandbox?: {
    runtime: ItRuntime;
    runnerMode: string;
    entryFile: string;
  };
  chemicalSandbox?: {
    scenarioType: string;
    initialControls: Omit<ChemicalControlState, "batchDecisions"> & { batchDecisions?: Record<string, "RELEASE" | "QUARANTINE" | "REWORK"> };
    batchSamples: ChemicalBatchSampleDto[];
    targetAssertions: Array<{ id: string; title: string; metric: string; op: string; target: number | string; targetMax?: number; unit?: string }>;
  };
  title: string;
  description: string;
  problemStatement: string;
  objectives: string[];
  functionalRequirements: string[];
  technicalRequirements: string[];
  requiredTechnologies: string[];
  expectedDeliverables: string[];
  implementationInstructions: string[];
  evaluationCriteria: Array<{ id: string; name: string; description: string; maxMarks: number }>;
  testCases: Array<{ id: string; title: string; input: string; expectedBehavior: string }>;
  starterFiles: Array<{ filename: string; language: string; content: string }>;
  durationMinutes: number;
  totalMarks: number;
  difficulty: string;
}

export interface Round2ProjectDto {
  id: string;
  applicationId: string;
  status: string;
  taskSpec: Round2TaskSpecDto;
  durationMinutes: number;
  totalMarks: number;
  scheduledSlotStart?: string | null;
  scheduledSlotEnd?: string | null;
  dueAt?: string | null;
  startedAt?: string | null;
  submittedAt?: string | null;
}

export function Round2ProjectWorkspace({
  project,
  appId,
  candidateName,
  candidateEmail,
  jobTitle,
  proctor,
  portMonitorOnline,
  labSessionId = null,
  labCalibrated = false,
  onSubmitted,
}: {
  project: Round2ProjectDto;
  appId: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  proctor: ReturnType<typeof useProctoring>;
  portMonitorOnline: boolean;
  labSessionId?: string | null;
  labCalibrated?: boolean;
  onSubmitted: (result: { aiReport?: any }) => void;
}) {
  const tenant = useTenantCtx();
  const spec = project.taskSpec;
  const isChemicalDomain =
    spec.domain === "CHEMICAL" ||
    Boolean(spec.chemicalSandbox) ||
    /\b(chemical|chemist|process\s+engineer|reactor|distillation|petrochemical|pharma)\b/i.test(`${jobTitle} ${spec.title}`);

  const [files, setFiles] = useState<Array<{ filename: string; language: string; content: string }>>(() => {
    try {
      const draft = localStorage.getItem(`bh_r2_draft_${appId}`);
      if (draft) {
        const parsed = JSON.parse(draft);
        if (Array.isArray(parsed.files) && parsed.files.length > 0) return parsed.files;
      }
    } catch {}
    return spec.starterFiles?.length
      ? spec.starterFiles
      : [{ filename: "src/index.ts", language: "typescript", content: "// External IDE implementation\n" }];
  });

  const [chemicalControls, setChemicalControls] = useState<ChemicalControlState>(() => {
    try {
      const draft = localStorage.getItem(`bh_r2_draft_${appId}`);
      if (draft) {
        const parsed = JSON.parse(draft);
        if (parsed.chemicalControls) return parsed.chemicalControls;
      }
    } catch {}
    const init = spec.chemicalSandbox?.initialControls;
    return {
      feedFlowLpm: init?.feedFlowLpm ?? 55,
      feedTempC: init?.feedTempC ?? 45,
      coolantValvePct: init?.coolantValvePct ?? 40,
      agitatorRpm: init?.agitatorRpm ?? 220,
      catalystDoseGpm: init?.catalystDoseGpm ?? 18,
      refluxRatio: init?.refluxRatio ?? 2.2,
      reboilerDutyKw: init?.reboilerDutyKw ?? 210,
      reliefValvePct: init?.reliefValvePct ?? 10,
      batchDecisions: init?.batchDecisions || {},
    };
  });

  const [architectureNotes, setArchitectureNotes] = useState<string>(() => {
    try {
      const draft = localStorage.getItem(`bh_r2_draft_${appId}`);
      if (draft) {
        const parsed = JSON.parse(draft);
        if (typeof parsed.architectureNotes === "string") return parsed.architectureNotes;
      }
    } catch {}
    return "";
  });
  const [repoUrl, setRepoUrl] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [hrOutputConfirmed, setHrOutputConfirmed] = useState(false);
  const hrEmail = "chandra2001ks@gmail.com";

  // Timer based on startedAt + durationMinutes
  const [leftSeconds, setLeftSeconds] = useState(() => {
    const durSec = (project.durationMinutes || spec.durationMinutes || 90) * 60;
    if (project.startedAt) {
      const elapsed = Math.floor((Date.now() - new Date(project.startedAt).getTime()) / 1000);
      return Math.max(0, durSec - elapsed);
    }
    return durSec;
  });

  const finishedRef = useRef(false);
  const lastViolationTime = useRef(0);
  const lastCategoryAlertAtRef = useRef<Record<string, number>>({});
  const [violationReports, setViolationReports] = useState<ProctoringViolationReport[]>([]);
  const [isDisqualified, setIsDisqualified] = useState(false);
  const [hardwareState, setHardwareState] = useState({
    power: "AC Power Connected",
    usbCount: 0,
    displaysCount: 1,
    isOnline: portMonitorOnline,
  });

  // Autosave draft locally
  useEffect(() => {
    try {
      localStorage.setItem(`bh_r2_draft_${appId}`, JSON.stringify({ files, chemicalControls, architectureNotes, repoUrl }));
    } catch {}
  }, [appId, files, chemicalControls, architectureNotes, repoUrl]);

  // Countdown timer
  useEffect(() => {
    const id = window.setInterval(() => {
      setLeftSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const recordViolation = useCallback(
    (
      eventType: string,
      description: string,
      severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" = "HIGH",
      source: ProctoringViolationReport["source"] = "BROWSER_FOCUS",
    ) => {
      if (finishedRef.current) return;
      const now = Date.now();
      if (now - lastViolationTime.current < 1200) return;
      if (!shouldAcceptViolation(lastCategoryAlertAtRef.current, eventType, now)) return;
      lastViolationTime.current = now;

      const normType = eventType.toUpperCase();
      if (normType.includes("GAZE")) {
        const key = `bh_r2_gaze_warns_${appId}`;
        const cnt = Number(sessionStorage.getItem(key) || "0") + 1;
        if (cnt < 5) {
          sessionStorage.setItem(key, String(cnt));
          return;
        }
        sessionStorage.setItem(key, "0");
        description = `Repeated Eye Gaze Deviation (5 warnings bundled): ${description}`;
        severity = "CRITICAL";
      }
      if (normType.includes("HEAD")) {
        const key = `bh_r2_head_warns_${appId}`;
        const cnt = Number(sessionStorage.getItem(key) || "0") + 1;
        if (cnt < 5) {
          sessionStorage.setItem(key, String(cnt));
          return;
        }
        sessionStorage.setItem(key, "0");
        description = `Repeated Head Movement (5 warnings bundled): ${description}`;
        severity = "CRITICAL";
      }

      setViolationReports((prev) => {
        if (prev.length >= 5) return prev;
        const num = prev.length + 1;
        const nextReport: ProctoringViolationReport = {
          id: `r2-rep-${num}-${Date.now()}`,
          incidentNumber: num,
          eventType,
          description,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          severity: num >= 5 ? "CRITICAL" : severity,
          source,
        };
        const updated = [...prev, nextReport];

        try {
          localStorage.setItem(`bh_proctoring_reports_${appId}`, JSON.stringify(updated));
          const rawSess = localStorage.getItem("bh_assessment_sessions");
          const sessions = rawSess ? JSON.parse(rawSess) : [];
          const arr = Array.isArray(sessions) ? sessions : [];
          const existingIdx = arr.findIndex((s: any) => s.candidateId === appId && s.roundNumber === 2);
          const auditEvent = {
            id: nextReport.id,
            type: nextReport.eventType,
            description: nextReport.description,
            severity: nextReport.severity,
            source: nextReport.source,
            timestamp: nextReport.timestamp,
          };
          if (existingIdx >= 0) {
            arr[existingIdx] = {
              ...arr[existingIdx],
              riskScore: Math.min(100, updated.length * 20),
              riskLevel: updated.length >= 3 ? "HIGH" : "LOW",
              status: updated.length >= 5 ? "FLAGGED_REVIEW" : arr[existingIdx].status,
              auditTrail: [...(arr[existingIdx].auditTrail || []), auditEvent],
            };
          } else {
            arr.unshift({
              id: `sess-r2-${appId}`,
              candidateId: appId,
              candidateName,
              candidateEmail,
              assessmentTitle: `Round 2: ${spec.title}`,
              roundNumber: 2,
              mode: "STANDARD_WEB",
              status: updated.length >= 3 ? "FLAGGED_REVIEW" : "IN_PROGRESS",
              aiSignals: {
                faceVisibilityPct: Math.max(50, 95 - updated.length * 9),
                extraPersonsCount: 0,
                phoneDetected: eventType.includes("phone"),
                monitorCount: hardwareState.displaysCount,
                focusLossCount: 0,
                interruptionsCount: updated.length,
              },
              riskScore: Math.min(100, updated.length * 20),
              riskLevel: updated.length >= 3 ? "HIGH" : "LOW",
              auditTrail: [auditEvent],
            });
          }
          localStorage.setItem("bh_assessment_sessions", JSON.stringify(arr));
        } catch {}

        fetch(`/api/t/${tenant.slug}/proctoring/telemetry`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
          body: JSON.stringify({
            candidateId: appId,
            candidateName,
            candidateEmail,
            jobTitle,
            eventType,
            description,
            severity: nextReport.severity,
            violationCount: updated.length,
            hardwareSnapshot: hardwareState,
            evidenceData: { incidentNumber: num, source, round: 2, timestamp: nextReport.timestamp },
          }),
        }).catch(() => {});

        if (updated.length >= 5) {
          setIsDisqualified(true);
        }
        return updated;
      });
    },
    [appId, candidateEmail, candidateName, jobTitle, tenant.slug],
  );

  // Unified Client Vision AI + Optional Lab Session Telemetry
  const proctoringLab = useProctoringLab({
    roundLabel: "Round 2 (Coding)",
    candidateName,
    initialSessionId: labSessionId,
    initialCalibrated: labCalibrated,
  });

  const clientVision = useClientVisionProctor({
    enabled: Boolean(proctor.camera) && !isDisqualified,
    stream: proctor.camera,
    tenantSlug: tenant.slug,
    onViolation: recordViolation,
  });

  const camPreviewRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (camPreviewRef.current && proctor.camera) {
      camPreviewRef.current.srcObject = proctor.camera;
    }
  }, [proctor.camera]);

  useEffect(() => {
    if (proctor.camera && !finishedRef.current && !isDisqualified) {
      void proctoringLab.start(proctor.camera);
    }
    return () => {
      void proctoringLab.stop();
    };
  }, [proctor.camera, isDisqualified]);

  useEffect(() => {
    if (isDisqualified || violationReports.length >= 5) {
      finishedRef.current = true;
      try {
        localStorage.setItem(`bh_assessment_disqualified_${appId}`, "1");
        const rawApps = localStorage.getItem("bh_admin_applications");
        if (rawApps) {
          const apps = JSON.parse(rawApps);
          if (Array.isArray(apps)) {
            const updated = apps.map((a: any) =>
              a.id === appId
                ? {
                    ...a,
                    stage: "ON_HOLD",
                    holdReason: "Round 2 assessment paused & placed on hold after 5 proctoring integrity alerts (pending HR review).",
                    assessmentTerminated: true,
                  }
                : a
            );
            localStorage.setItem("bh_admin_applications", JSON.stringify(updated));
          }
        }
      } catch {}
      void proctoringLab.stop();
      void proctor.stop();
    }
  }, [isDisqualified, violationReports.length, appId]);
  // Tab-switch & window-blur are intentionally disabled in Round 2 so candidates can use external IDEs.
  // Full-screen share ("monitor"), Proctoring-Lab Vision AI, and Port Monitor 4899 remain active.

  // Port Monitor 4899 polling (localhost only, stops on failure)
  useEffect(() => {
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return;
    let id: number | undefined;
    const poll = async () => {
      try {
        const res = await fetch("http://127.0.0.1:4899/status");
        const data = await res.json();
        if (data?.status === "ONLINE") {
          setHardwareState({
            power: data.power?.label || "AC Power Connected",
            usbCount: data.usb?.count || 0,
            displaysCount: data.displays?.count || 1,
            isOnline: true,
          });
          if (data.displays?.count > 1) {
            recordViolation("MULTI_DISPLAY", `External display detected (${data.displays.count} monitors).`, "HIGH", "DISPLAY_GUARD");
          }
          if (data.usb?.hasDataPort || (Array.isArray(data.usb?.devices) && data.usb.devices.some((d: any) => d.dataCapable !== false))) {
            recordViolation("EXTERNAL_DATA_PORT", "External data-transfer port/device detected by Port Monitor.", "CRITICAL", "PORT_MONITOR");
          }
        }
      } catch {
        if (id !== undefined) {
          window.clearInterval(id);
          id = undefined;
        }
      }
    };
    void poll();
    id = window.setInterval(() => void poll(), 3000);
    return () => {
      if (id !== undefined) window.clearInterval(id);
    };
  }, [recordViolation]);

  const handleSubmitProject = async (forcedDisqualified = false) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch(`/api/t/${tenant.slug}/workflow/applications/${appId}/round2/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({
          submissionFiles: files,
          architectureNotes,
          repoUrl,
          chemicalState: isChemicalDomain ? chemicalControls : undefined,
          proctoringReports: violationReports,
          disqualified: forcedDisqualified || isDisqualified,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const errObj = data?.error;
        const msg =
          (typeof errObj === "object" && errObj !== null ? errObj.message || errObj.code : undefined) ||
          data?.message ||
          (typeof errObj === "string" ? errObj : undefined) ||
          `Failed to submit Round 2 project (HTTP ${res.status}).`;
        throw new Error(msg);
      }
      await proctoringLab.stop();
      proctor.stop();
      localStorage.removeItem(`bh_r2_draft_${appId}`);
      onSubmitted({ aiReport: data.aiReport });
    } catch (err: any) {
      finishedRef.current = false;
      setSubmitError(err?.message || "Submission failed. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  if (isDisqualified) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="card border-amber-200 bg-amber-50/70 p-8 text-center space-y-4">
          <Alert size={36} className="mx-auto text-amber-600" />
          <h2 className="text-xl font-bold text-amber-950">Assessment Placed On Hold — Under Review</h2>
          <p className="text-sm text-amber-900">
            Your session has been paused and placed on hold for review. Your current deliverables will be logged with the session report, and our team will contact you shortly.
          </p>
          <div className="flex justify-center gap-3">
            <Button loading={submitting} onClick={() => void handleSubmitProject(true)}>
              Record & Exit Session
            </Button>
            <Link to={`/${tenant.slug}/applications/${appId}`} className="inline-flex items-center px-4 py-2 text-sm font-semibold text-ink">
              Return to Overview
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const mm = String(Math.floor(leftSeconds / 60)).padStart(2, "0");
  const ss = String(Math.floor(leftSeconds % 60)).padStart(2, "0");

  return (
    <div className="flex flex-col gap-4 pb-10">
      {/* Compact Top Bar */}
      {clientVision.noPersonAlert && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800 flex items-center gap-2 shadow-xs">
          <Alert size={15} className="text-rose-600 shrink-0" />
          <span>{clientVision.noPersonAlert}</span>
        </div>
      )}
      <header className="card flex flex-wrap items-center justify-between gap-4 px-5 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
              Round 2 · {isChemicalDomain ? "Process & QC Lab" : "Coding Task"}
            </span>
            <span className="text-xs text-ink-muted">{jobTitle}</span>
          </div>
          <h1 className="mt-0.5 truncate text-base font-bold text-ink">{spec.title}</h1>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {proctor.camera ? "Camera On" : "Camera Pending"}
          </span>
          <div
            className={clsx(
              "rounded-xl border px-3 py-1.5 font-mono text-sm font-bold",
              leftSeconds < 300 ? "border-rose-300 bg-rose-50 text-rose-700" : "border-line bg-canvas text-ink",
            )}
          >
            {mm}:{ss}
          </div>
          <Button onClick={() => setConfirmSubmit(true)}>Submit</Button>
        </div>
      </header>

      {confirmSubmit && (
        <div className="card border-brand/30 bg-brand-soft/40 p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-bold text-ink text-sm">Submit your Round 2 solution?</p>
            <p className="text-xs text-ink-muted mt-0.5">
              You won&apos;t be able to edit after submitting.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => setConfirmSubmit(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button loading={submitting} onClick={() => void handleSubmitProject(false)}>
              Confirm Submit
            </Button>
          </div>
          {submitError && <p className="w-full text-xs text-rose-700 font-semibold">{submitError}</p>}
        </div>
      )}

      {/* Split-Screen Workspace: Left = Task + Notes + Camera | Right = Compiler OR Live Chemical Lab */}
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        {/* Left Pane: Task & Notes */}
        <div className="lg:col-span-4 space-y-4">
          <section className="card p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink">Task</h2>
              <span className="text-[11px] font-semibold text-ink-muted">{spec.totalMarks || 100} pts</span>
            </div>
            <p className="text-xs text-ink-2 leading-relaxed">{spec.problemStatement || spec.description}</p>

            {spec.functionalRequirements?.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Requirements</h3>
                <ul className="space-y-1 text-xs text-ink-2 list-disc pl-4">
                  {spec.functionalRequirements.map((fr, idx) => (
                    <li key={idx}>{fr}</li>
                  ))}
                </ul>
              </div>
            )}

            {spec.testCases?.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {isChemicalDomain ? "Target Specs" : "Sample Cases"}
                </h3>
                <div className="space-y-1.5">
                  {spec.testCases.slice(0, 4).map((tc) => (
                    <div key={tc.id} className="rounded-lg border border-line bg-canvas px-2.5 py-2 text-[11px]">
                      <p className="font-semibold text-ink">{tc.title}</p>
                      <p className="text-emerald-700 mt-0.5">{tc.expectedBehavior}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="card p-4 space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-ink">Notes</label>
              <textarea
                rows={3}
                value={architectureNotes}
                onChange={(e) => setArchitectureNotes(e.target.value)}
                placeholder={isChemicalDomain ? "Summarize your process adjustments & QC reasoning..." : "Brief approach or edge-case notes..."}
                className="w-full rounded-xl border border-line-2 p-2.5 text-xs leading-relaxed focus:border-brand focus:outline-none"
              />
            </div>
            {!isChemicalDomain && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-ink">Repo / Link (Optional)</label>
                <input
                  type="url"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  className="h-9 w-full rounded-xl border border-line-2 px-3 text-xs focus:border-brand focus:outline-none"
                />
              </div>
            )}
          </section>

          <section className="card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-ink">Proctoring Feed</span>
              <span className="text-[11px] font-medium text-emerald-700">
                {proctor.checks.screen === "ok" ? "Screen Shared" : "Active"}
              </span>
            </div>
            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-950 border border-line">
              <video ref={camPreviewRef} autoPlay muted playsInline className="h-full w-full object-cover" />
              {!proctor.camera && (
                <div className="absolute inset-0 flex items-center justify-center text-[11px] text-slate-300">
                  Camera initializing...
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Pane: Compiler Workspace OR Live Chemical Process & QC Lab */}
        <div className="lg:col-span-8 min-w-0">
          {isChemicalDomain ? (
            <ChemicalSandboxWorkspace
              tenantSlug={tenant.slug}
              appId={appId}
              controls={chemicalControls}
              batchSamples={
                spec.chemicalSandbox?.batchSamples || [
                  { batchId: "BATCH-2401", product: "API-Solvent Grade A", assayPct: 99.4, moisturePct: 0.12, impurityPpm: 45, specAssayMin: 99.0, specMoistureMax: 0.25, specImpurityMax: 100 },
                  { batchId: "BATCH-2402", product: "API-Solvent Grade A", assayPct: 97.6, moisturePct: 0.42, impurityPpm: 135, specAssayMin: 99.0, specMoistureMax: 0.25, specImpurityMax: 100 },
                  { batchId: "BATCH-2403", product: "API-Solvent Grade A", assayPct: 94.1, moisturePct: 0.95, impurityPpm: 680, specAssayMin: 99.0, specMoistureMax: 0.25, specImpurityMax: 100 },
                ]
              }
              onChangeControls={setChemicalControls}
            />
          ) : (
            <ItSandboxWorkspace
              tenantSlug={tenant.slug}
              appId={appId}
              initialRuntime={spec.itSandbox?.runtime || spec.orchestratorProfile?.runtime || "node"}
              files={files}
              onChangeFiles={setFiles}
            />
          )}
        </div>
      </div>

      <GazeCalibrationModal
        open={proctoringLab.calibrating}
        stream={proctor.camera}
        target={proctoringLab.calibrationTarget}
        step={proctoringLab.calibrationStep}
        total={proctoringLab.calibrationTotal}
        error={proctoringLab.calibrationError}
        onCaptureDot={() => proctor.camera && void proctoringLab.submitCalibrationDot(proctor.camera)}
        onCancel={proctoringLab.cancelCalibration}
      />
    </div>
  );
}
