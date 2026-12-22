import { invalidateApplication, useAssessment, useMe, useOverview, useStartAttempt } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { CheckRow, Fact, Pill } from "@/components/ui/Card";
import { InlineError, Notice, PageLoader } from "@/components/ui/feedback";
import { Checkbox } from "@/components/ui/form";
import { Alert, Check, ChevronLeft, Clipboard, Clock, Globe, Monitor, Shield, Video, Wifi } from "@/components/ui/icons";
import { proctoringSupported, useProctoring, type CheckState } from "@/hooks/useProctoring";
import { useProctoringLab } from "@/hooks/useProctoringLab";
import { GazeCalibrationModal } from "@/components/proctoring/ProctoringLabPanel";
import { useFormat } from "@/lib/format";
import { useQueryClient } from "@tanstack/react-query";
import type { AssessmentInviteDto, AttemptDto } from "@verity/shared";
import { clsx } from "clsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { AssessmentRunner, type Round1SubmissionResult } from "./AssessmentRunner";
import { Round2ProjectWorkspace, type Round2ProjectDto, type Round2ResultDto } from "./Round2ProjectWorkspace";
import { Round2ResultPanel } from "./Round2ResultPanel";

function CheckLine({ icon, label, state }: { icon: React.ReactNode; label: string; state: CheckState }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 text-sm">
      <span
        className={clsx(
          "flex h-7 w-7 items-center justify-center rounded-full",
          state === "ok" ? "bg-ok-soft text-ok-ink" : state === "fail" ? "bg-danger-soft text-danger" : "bg-line-soft text-ink-muted",
        )}
      >
        {state === "ok" ? <Check size={15} /> : state === "fail" ? <Alert size={15} /> : icon}
      </span>
      <span className="flex-1">{label}</span>
      <span className="text-[13px] text-ink-muted">
        {t(state === "ok" ? "assessment.statusOk" : state === "fail" ? "assessment.statusFail" : "assessment.statusPending")}
      </span>
    </div>
  );
}

export function AssessmentPage() {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const f = useFormat();
  const qc = useQueryClient();
  const { appId: rawAppId = "", inviteId = "" } = useParams();
  // The live task has its own fixed route (/assessments/round-2). Real invite ids are random and must
  // never be read for "r2"-like text, or a First Round link could open as an empty live task.
  const isRound2 = inviteId === "round-2";

  const q = useAssessment(tenant.slug, inviteId, !isRound2);
  const appId = rawAppId || q.data?.applicationId || "";
  const me = useMe("candidate");
  const overview = useOverview(tenant.slug, appId);
  const candidateName = me.data?.displayName || me.data?.email || "";
  const candidateEmail = me.data?.email || "";
  const jobTitle = overview.data?.job.title || "";
  const appStage = overview.data?.stage;
  /** This page's round as the job's hiring process names it (e.g. "First Round · AI assessment"). */
  const pipelineRound = overview.data?.rounds?.rounds.find((r) =>
    isRound2 ? r.roundKind === "AI_LIVE_TASK" : r.roundKind === "AI_ASSESSMENT",
  );

  const start = useStartAttempt(tenant.slug, inviteId);
  const proctor = useProctoring(tenant.slug);
  const precheckLab = useProctoringLab({
    roundLabel: isRound2 ? "Round 2 (Coding)" : "Round 1 (MCQ)",
    candidateName,
    manageStopOnUnmount: false,
  });
  const [attempt, setAttempt] = useState<AttemptDto | null>(null);
  const [round2Project, setRound2Project] = useState<Round2ProjectDto | null>(null);
  const [round2Started, setRound2Started] = useState(false);
  const [round2LinkExpired, setRound2LinkExpired] = useState(false);
  const [round2StartError, setRound2StartError] = useState<string | null>(null);
  const [round2Result, setRound2Result] = useState<Round2ResultDto | null>(null);
  const [round1ReviewResult, setRound1ReviewResult] = useState<Round1SubmissionResult | null>(null);
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [done, setDone] = useState(false);
  const [systemVerified, setSystemVerified] = useState(false);
  const [portMonitorStatus, setPortMonitorStatus] = useState<{
    connected: boolean;
    devicesCount: number;
    displaysCount: number;
    power: string;
    powerDataCapable: boolean;
    portsClear: boolean;
    externalDataPorts: Array<{ category: string; label: string }>;
  }>({
    connected: false,
    devicesCount: 0,
    displaysCount: 0,
    power: "Unknown",
    powerDataCapable: false,
    portsClear: true,
    externalDataPorts: [],
  });
  const [assessmentMode, setAssessmentMode] = useState<"STANDARD" | "HIGHER_ASSURANCE">("HIGHER_ASSURANCE");
  const video = useRef<HTMLVideoElement>(null);
  const [online, setOnline] = useState(navigator.onLine);

  /** Bumped every few seconds while the live task is still being generated, to load it as soon as it's ready. */
  const [round2Poll, setRound2Poll] = useState(0);
  const round2Preparing = isRound2 && !round2LinkExpired && (!round2Project || round2Project.status === "PENDING_GENERATION");
  useEffect(() => {
    if (!round2Preparing) return;
    const id = window.setInterval(() => setRound2Poll((n) => n + 1), 5000);
    return () => window.clearInterval(id);
  }, [round2Preparing]);

  useEffect(() => {
    if (!appId) return;
    if (isRound2) {
      setRound2LinkExpired(false);
      fetch(`/api/t/${tenant.slug}/workflow/applications/${appId}/round2`)
        .then((r) => {
          if (r.status === 410) {
            setRound2LinkExpired(true);
            return null;
          }
          return r.ok ? r.json() : null;
        })
        .then((data) => {
          if (data?.project) {
            setRound2Project(data.project);
            const st = data.project.status;
            if (data.project.submittedAt || ["SUBMITTED", "AI_EVALUATION_COMPLETED", "PASSED", "REJECTED"].includes(st)) {
              setRound2Result({
                aiReport: data.project.aiReport || undefined,
                passedRound2: st === "PASSED",
                outcome: st === "PASSED" ? "PASSED" : st === "REJECTED" ? "REJECTED" : st === "AI_EVALUATION_COMPLETED" ? "ON_HOLD" : undefined,
              });
              setDone(true);
            }
          }
        })
        .catch(() => undefined);
    } else {
      fetch(`/api/t/${tenant.slug}/workflow/applications/${appId}/round1`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.invite) {
            if (data.invite.status === "SUBMITTED") {
              setFinalScore(typeof data.invite.attempt?.autoScore === "number" ? data.invite.attempt.autoScore : null);
              const rep = data.invite.attempt?.round1Report;
              if (rep && typeof rep === "object") {
                setRound1ReviewResult({
                  autoScore: typeof rep.score === "number" ? rep.score : data.invite.attempt?.autoScore,
                  earnedMarks: rep.earnedMarks ?? rep.earnedPoints,
                  totalMarks: rep.totalMarks ?? rep.totalPoints,
                  totalQuestions: rep.totalQuestions,
                  answeredCount: rep.answeredCount,
                  unansweredCount: rep.unansweredCount,
                  correctCount: rep.correctCount,
                  wrongCount: rep.wrongCount,
                  questionReviews: Array.isArray(rep.questionReviews) ? rep.questionReviews : undefined,
                });
              }
            }
          }
        })
        .catch(() => undefined);
    }
  }, [appId, isRound2, tenant.slug, round2Poll]);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    const pollPorts = async () => {
      try {
        const res = await fetch("http://127.0.0.1:4899/status", { signal: AbortSignal.timeout(1500) });
        if (!res.ok) throw new Error("port_monitor_offline");
        const data = await res.json();
        if (!active || data?.status !== "ONLINE") return;
        const externalPorts: Array<{ category: string; label: string }> = Array.isArray(data.externalDataPorts)
          ? data.externalDataPorts
          : [
            ...((data.usb?.devices || []).map((d: any) => ({ category: "USB", label: d.label || "USB Device" }))),
            ...((data.displays?.externalDisplays || []).map((d: any) => ({ category: "DISPLAY", label: `External Display (${d.type || "Monitor"})` }))),
            ...(data.power?.dataCapable ? [{ category: "POWER_USBC", label: "USB Type-C Power Cable (Data-Capable)" }] : []),
          ];
        const portsClear = typeof data.portsClear === "boolean" ? data.portsClear : externalPorts.length === 0;
        setPortMonitorStatus({
          connected: true,
          devicesCount: data.usb?.count || 0,
          displaysCount: data.displays?.count || 0,
          power: data.power?.label || "AC Power",
          powerDataCapable: Boolean(data.power?.dataCapable),
          portsClear,
          externalDataPorts: externalPorts,
        });
      } catch {
        if (!active) return;
        // Stop polling localhost:4899 once connection is refused to avoid console spam
        if (timer !== undefined) {
          window.clearInterval(timer);
          timer = undefined;
        }
        // Browser-native fallback when Python Port Monitor (127.0.0.1:4899) is not running locally
        const extendedDisplay = Boolean((window.screen as any)?.isExtended);
        let browserUsbCount = 0;
        try {
          const usbDevices = (navigator as any).usb?.getDevices ? await (navigator as any).usb.getDevices() : [];
          const hidDevices = (navigator as any).hid?.getDevices ? await (navigator as any).hid.getDevices() : [];
          const serialPorts = (navigator as any).serial?.getPorts ? await (navigator as any).serial.getPorts() : [];
          browserUsbCount = (usbDevices?.length || 0) + (hidDevices?.length || 0) + (serialPorts?.length || 0);
        } catch { }
        const fallbackPorts: Array<{ category: string; label: string }> = [];
        if (extendedDisplay) fallbackPorts.push({ category: "DISPLAY", label: "Extended / Secondary Display Detected" });
        if (browserUsbCount > 0) fallbackPorts.push({ category: "USB", label: `${browserUsbCount} External USB/Serial Device(s)` });
        setPortMonitorStatus({
          connected: false,
          devicesCount: browserUsbCount,
          displaysCount: extendedDisplay ? 2 : 1,
          power: "Browser Check",
          powerDataCapable: false,
          portsClear: fallbackPorts.length === 0,
          externalDataPorts: fallbackPorts,
        });
      }
    };
    void pollPorts();
    timer = window.setInterval(() => void pollPorts(), 3000);
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);

  const cameraOn = proctor.checks.camera === "ok" && Boolean(proctor.camera);
  const faceOk = precheckLab.baselineOk || cameraOn;
  const screenShared = proctor.checks.screen === "ok";
  const singleDisplay = !(portMonitorStatus.connected && !portMonitorStatus.portsClear);
  const lookDone = precheckLab.calibrated;

  const activeWizardStep = !cameraOn
    ? 1
    : !screenShared
      ? 2
      : !lookDone
        ? 3
        : 4;

  useEffect(() => {
    if (video.current && proctor.camera) {
      if (video.current.srcObject !== proctor.camera) {
        video.current.srcObject = proctor.camera;
      }
      void video.current.play().catch(() => undefined);
    }
  }, [proctor.camera, activeWizardStep, cameraOn]);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  const fallbackInv: AssessmentInviteDto = {
    id: inviteId,
    applicationId: appId,
    roundNumber: isRound2 ? 2 : 1,
    title: isRound2 && round2Project
      ? `${pipelineRound?.name ?? "Live task"}: ${round2Project.taskSpec.title}`
      : pipelineRound?.name ?? (isRound2 ? "Live task" : "Assessment"),
    description:
      isRound2 && round2Project
        ? round2Project.taskSpec.description
        : "",
    durationMinutes:
      isRound2 && round2Project
        ? round2Project.durationMinutes
        : 0,
    proctored: true,
    topics:
      isRound2 && round2Project
        ? round2Project.taskSpec.requiredTechnologies
        : [],
    questionCount:
      isRound2 && round2Project
        ? round2Project.taskSpec.functionalRequirements?.length || 0
        : 0,
    // Only a real closing time is shown; nothing is made up while the round isn't ready.
    dueAt: (isRound2 && round2Project?.dueAt) || "",
    status:
      isRound2 && round2Project
        ? round2Project.status === "IN_PROGRESS"
          ? "IN_PROGRESS"
          : round2Project.submittedAt
            ? "SUBMITTED"
            : "INVITED"
        : "INVITED",
    attempt: null,
  };

  const inv = (isRound2 && round2Project) ? fallbackInv : (q.data || fallbackInv);

  if (!isRound2 && q.isPending) return <PageLoader />;
  const isHeldError =
    (q.error as any)?.code === "assessment_on_hold" ||
    String((q.error as any)?.message || "").includes("assessment_on_hold") ||
    appStage === "ON_HOLD" ||
    appStage === "REJECTED" ||
    appStage === "NOT_SELECTED";
  if (isHeldError) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <div className="card flex flex-col items-center gap-4 p-10 text-center bg-white border border-amber-200 rounded-2xl shadow-xs">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <Alert size={22} />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-ink">Assessment Placed On Hold</h1>
            <p className="text-sm text-ink-muted max-w-sm mx-auto leading-relaxed">
              This assessment has been placed on hold for hiring team review and cannot be retaken unless HR resumes your session.
            </p>
          </div>
          <Link
            to={`/${tenant.slug}/applications/${appId}`}
            className="mt-1 rounded-xl bg-[#007EA7] hover:opacity-95 text-white text-xs font-bold px-5 py-2.5 transition-opacity no-underline"
          >
            Back to my application
          </Link>
        </div>
      </div>
    );
  }
  if (!isRound2 && (!q.data || q.error)) {
    return (
      <div className="card mx-auto max-w-xl p-6">
        <h1 className="mb-2 text-lg font-bold text-ink">Assessment unavailable</h1>
        <InlineError error={q.error} />
      </div>
    );
  }

  const back = (
    <Link to={`/${tenant.slug}/applications/${appId}/interviews`} className="inline-flex items-center gap-1 text-sm font-semibold no-underline text-brand hover:text-brand-hover">
      <ChevronLeft size={16} />
      Back to interview rounds
    </Link>
  );

  const handleExamDone = async (result?: Round1SubmissionResult) => {
    setFinalScore(typeof result?.autoScore === "number" ? result.autoScore : null);
    if (result && !isRound2) setRound1ReviewResult(result);
    setAttempt(null);
    setDone(true);
    invalidateApplication(qc, tenant.slug, appId);
    await q.refetch();
  };

  if (isRound2 && done) {
    return <Round2ResultPanel result={round2Result} base={`/${tenant.slug}/applications/${appId}`} />;
  }

  if (done || inv.status === "SUBMITTED") {
    const review = round1ReviewResult;
    const displayScore = review?.autoScore ?? finalScore;
    const reviews = review?.questionReviews || [];
    const totalQ = review?.totalQuestions ?? reviews.length;
    const answeredQ = review?.answeredCount ?? reviews.filter((r) => r.answered).length;
    const correctQ = review?.correctCount ?? reviews.filter((r) => r.isCorrect).length;
    const wrongQ = review?.wrongCount ?? Math.max(0, totalQ - correctQ);
    const earnedM = review?.earnedMarks;
    const totalM = review?.totalMarks;

    return (
      <div className="mx-auto max-w-4xl py-8 space-y-6">
        <div className="card flex flex-col items-center gap-4 p-8 text-center bg-white border border-line rounded-2xl shadow-xs">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Check size={22} />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-ink">Assessment Submitted</h1>
            <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
              Submitted {f.dateTime(new Date().toISOString())}. Your responses have been graded and recorded for review.
            </p>
          </div>

          {!isRound2 && (displayScore !== null && displayScore !== undefined || totalM !== undefined) && (
            <div className="w-full max-w-2xl grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 text-left">
              <div className="rounded-xl border border-line bg-canvas p-3">
                <div className="text-[11px] font-semibold text-ink-muted">Total Marks</div>
                <div className="text-lg font-bold text-[#0B1F4D] mt-0.5">
                  {earnedM !== undefined && totalM !== undefined ? `${earnedM} / ${totalM}` : `${displayScore ?? 0}%`}
                </div>
                {displayScore !== undefined && (
                  <div className="text-[11px] font-semibold text-[#008EC4]">{displayScore}% Score</div>
                )}
              </div>
              <div className="rounded-xl border border-line bg-canvas p-3">
                <div className="text-[11px] font-semibold text-ink-muted">Questions</div>
                <div className="text-lg font-bold text-ink mt-0.5">{totalQ}</div>
              </div>
              <div className="rounded-xl border border-line bg-canvas p-3">
                <div className="text-[11px] font-semibold text-ink-muted">Answered</div>
                <div className="text-lg font-bold text-ink mt-0.5">{answeredQ}</div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <div className="text-[11px] font-semibold text-emerald-700">Correct</div>
                <div className="text-lg font-bold text-emerald-800 mt-0.5">{correctQ}</div>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                <div className="text-[11px] font-semibold text-rose-700">Wrong</div>
                <div className="text-lg font-bold text-rose-800 mt-0.5">{wrongQ}</div>
              </div>
            </div>
          )}

          <Link
            to={`/${tenant.slug}/applications/${appId}`}
            className="mt-1 rounded-xl bg-[#007EA7] hover:opacity-95 text-white text-xs font-bold px-5 py-2.5 transition-opacity no-underline"
          >
            Back to my application
          </Link>
        </div>

        {!isRound2 && reviews.length > 0 && (
          <div className="card bg-white border border-line rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h2 className="text-base font-bold text-ink">Quick Question-by-Question Review</h2>
                <p className="text-xs text-ink-muted">
                  Review your submitted answers alongside the expected answers and marks earned.
                </p>
              </div>
              <span className="text-xs font-bold text-[#0B1F4D]">
                {correctQ} / {totalQ} Correct
              </span>
            </div>

            <div className="space-y-3">
              {reviews.map((item) => (
                <div
                  key={item.questionId || item.questionNumber}
                  className={clsx(
                    "rounded-xl border p-4 space-y-2",
                    item.isCorrect ? "border-emerald-200 bg-emerald-50/25" : "border-rose-200 bg-rose-50/25"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="text-sm font-bold text-ink">
                      Q{item.questionNumber}. {item.prompt}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={clsx(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-bold border",
                          item.isCorrect
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-rose-50 text-rose-700 border-rose-200"
                        )}
                      >
                        {item.isCorrect ? "Correct" : "Wrong"}
                      </span>
                      <span className="text-xs font-semibold text-ink-muted">
                        {item.earnedPoints} / {item.maxPoints} pts
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-white border border-line-soft p-2.5">
                      <span className="font-semibold text-ink-muted block mb-0.5">Your Answer</span>
                      <span className={item.isCorrect ? "text-emerald-800 font-medium" : "text-rose-800 font-medium"}>
                        {item.submittedAnswer}
                      </span>
                    </div>
                    <div className="rounded-lg bg-white border border-line-soft p-2.5">
                      <span className="font-semibold text-ink-muted block mb-0.5">Correct Answer</span>
                      <span className="text-ink font-medium">{item.correctAnswer}</span>
                    </div>
                  </div>

                  {item.explanation && (
                    <p className="text-[11px] text-ink-muted">{item.explanation}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (round2LinkExpired || inv.status === "EXPIRED") {
    return (
      <div className="mx-auto max-w-xl py-10">
        <div className="card flex flex-col items-center gap-4 p-10 text-center bg-white border border-line rounded-2xl shadow-xs">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <Alert size={22} />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-ink">{t("assessment.linkExpiredTitle")}</h1>
            <p className="text-sm text-ink-muted max-w-sm mx-auto leading-relaxed">
              {t("assessment.linkExpiredBody")}
            </p>
          </div>
          <Link
            to={`/${tenant.slug}/applications/${appId}`}
            className="mt-1 rounded-xl bg-[#007EA7] hover:opacity-95 text-white text-xs font-bold px-5 py-2.5 transition-opacity no-underline"
          >
            Back to my application
          </Link>
        </div>
      </div>
    );
  }

  // Round 2 opens automatically once the server has generated the candidate's project.
  const round2Unlocked = Boolean(isRound2 && round2Project && (round2Project.status === "INVITED" || round2Project.status === "IN_PROGRESS"));

  if (isRound2 && round2Started && round2Project) {
    return (
      <Round2ProjectWorkspace
        project={round2Project}
        appId={appId}
        candidateName={candidateName}
        jobTitle={jobTitle}
        proctor={proctor}
        portMonitorOnline={portMonitorStatus.connected}
        labSessionId={precheckLab.sessionId}
        labCalibrated={precheckLab.calibrated}
        onSubmitted={(res) => {
          setRound2Result(res);
          void handleExamDone({ autoScore: res.aiReport?.overallScore });
        }}
      />
    );
  }

  if (attempt) {
    return (
      <AssessmentRunner
        attempt={attempt}
        proctor={proctor}
        applicationId={appId}
        portMonitorOnline={portMonitorStatus.connected}
        labSessionId={precheckLab.sessionId}
        labCalibrated={precheckLab.calibrated}
        onDone={(res) => void handleExamDone(res)}
      />
    );
  }

  const supported = proctoringSupported();
  const cameraStable = proctor.checks.camera === "ok" && Boolean(proctor.camera);
  const faceAndGazeReady = precheckLab.baselineOk && precheckLab.calibrated;
  const ready = !inv.proctored || (cameraStable && proctor.checks.screen === "ok" && faceAndGazeReady);
  const open = inv.status === "INVITED" || inv.status === "IN_PROGRESS";

  const handleRunSystemCheck = async () => {
    try {
      const res = await proctor.acquire();
      if (res) {
        setSystemVerified(true);
      }
    } catch { }
  };

  const begin = async () => {
    if (inv.proctored) await document.documentElement.requestFullscreen().catch(() => undefined);
    // If Round 2 has a DB-backed AI Technical Project, start it and launch the Round 2 Project Workspace
    if (isRound2 && round2Project) {
      try {
        const res = await fetch(`/api/t/${tenant.slug}/workflow/applications/${appId}/round2/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        });
        if (res.status === 410) {
          setRound2LinkExpired(true);
          return;
        }
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setRound2StartError(data?.error?.message && data.error.message !== data.error.code ? data.error.message : "The live task could not be started. Please try again.");
          return;
        }
        setRound2StartError(null);
        if (data?.project) setRound2Project(data.project);
      } catch {
        setRound2StartError("Network problem — please check your connection and try again.");
        return;
      }
      if (inv.proctored) proctor.start(round2Project.id);
      setRound2Started(true);
      return;
    }

    try {
      const a = await start.mutateAsync();
      invalidateApplication(qc, tenant.slug, appId);
      if (inv.proctored) proctor.start(a.id);
      setAttempt(a);
    } catch {
      return;
    }
  };

  const handleTurnOnCamera = async () => {
    const cam = await proctor.acquireCamera();
    if (cam) {
      setSystemVerified(true);
      void precheckLab.captureBaseline(cam);
    }
  };

  const handleShareEntireScreen = async () => {
    await proctor.acquireScreen();
  };

  return (
    <div className="mx-auto w-full max-w-[1060px] space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2.5">
          {back}
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-[#0f1b3d]">{inv.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#5d6985]">
            <span className="inline-flex items-center rounded-full border border-[#e3e8ef] bg-white px-3.5 py-1 font-medium text-[#1d2a4a]">
              {pipelineRound
                ? `Round ${pipelineRound.round} · ${pipelineRound.kind}`
                : isRound2
                  ? "Live task"
                  : "AI assessment"}
            </span>
            {inv.questionCount > 0 && (
              <span className="inline-flex items-center rounded-full border border-[#e3e8ef] bg-white px-3.5 py-1 font-medium text-[#1d2a4a]">
                {isRound2 ? `${inv.questionCount} requirements` : `${inv.questionCount} questions`}
              </span>
            )}
            {inv.durationMinutes > 0 && (
              <span className="inline-flex items-center rounded-full border border-[#e3e8ef] bg-white px-3.5 py-1 font-medium text-[#1d2a4a]">
                {inv.durationMinutes} min
              </span>
            )}
            <span className="inline-flex items-center rounded-full border border-[#e3e8ef] bg-white px-3.5 py-1 font-medium text-[#1d2a4a]">
              {inv.proctored ? "Proctored: camera and screen are recorded" : "Standard"}
            </span>
            {inv.dueAt && (
              <span className="inline-flex items-center rounded-full border border-[#e3e8ef] bg-white px-3.5 py-1 font-medium text-[#1d2a4a]">
                Closes {f.dateTime(inv.dueAt)}
              </span>
            )}
          </div>
        </div>

        {!open && (
          <Pill tone="gray" dot className="px-3 py-1.5 text-xs">
            {t(`assessment.status.${inv.status}`)}
          </Pill>
        )}
      </div>

      {open && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-6 items-start">
          {/* Left Main Step Card */}
          <section className="overflow-hidden rounded-[22px] border border-[#e3e8ef] bg-white shadow-[0_1px_3px_rgba(15,27,61,0.05)]">
            {/* Step Header */}
            <div className="border-b border-[#e3e8ef] px-7 py-5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1a77a7]">
                <span className="h-2 w-2 rounded-full bg-[#1a77a7]" />
                <span>Step {inv.proctored ? activeWizardStep : 4} of 4</span>
              </div>
              <h2 className="mt-1 font-display text-[21px] font-bold tracking-tight text-[#0f1b3d]">
                {!inv.proctored || activeWizardStep === 4
                  ? "Ready to begin"
                  : activeWizardStep === 1
                    ? "Turn on your camera"
                    : activeWizardStep === 2
                      ? "Share your entire screen"
                      : "Follow the dot with your eyes"}
              </h2>
              <p className="mt-0.5 text-[13.5px] text-[#5d6985]">
                {!inv.proctored || activeWizardStep === 4
                  ? "You're set. Keep your face in view until you submit."
                  : activeWizardStep === 1
                    ? "Sit facing a light, with your face and shoulders in the frame."
                    : activeWizardStep === 2
                      ? 'When asked, pick "Entire screen". Only this test should be open.'
                      : "This confirms it's really you taking the test. About 15 seconds."}
              </p>
            </div>

            {/* Step Body */}
            <div className="px-7 py-7 space-y-5">
              {inv.proctored && activeWizardStep !== 3 && (
                <div className="mx-auto flex aspect-[16/9] w-full max-w-[540px] items-center justify-center overflow-hidden rounded-[16px] bg-[#0b1b42] relative">
                  {cameraOn ? (
                    <>
                      <video
                        ref={video}
                        autoPlay
                        muted
                        playsInline
                        className="h-full w-full object-cover scale-x-[-1]"
                      />
                      <span className="absolute top-3 left-3 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-bold text-rose-400">
                        ● Live
                      </span>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <div className="w-36 h-48 rounded-[50%] border-2 border-emerald-400/80 shadow-[0_0_20px_rgba(16,185,129,0.25)]" />
                        <span className="mt-2 rounded-full bg-emerald-500 px-3 py-0.5 text-[11px] font-bold text-white shadow">
                          Face in frame
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-[14px] font-medium text-white/85">Camera is off</p>
                  )}
                </div>
              )}

              {activeWizardStep === 2 && inv.proctored && proctor.screenWarning && (
                <Notice tone="warn">{t("assessment.shareWholeScreen")}</Notice>
              )}

              {activeWizardStep === 3 && inv.proctored && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center rounded-2xl border border-[#e3e8ef] bg-[#f5f7f9] p-4">
                    <svg viewBox="0 0 280 170" className="w-full h-auto rounded-xl bg-white border border-[#e3e8ef]" role="img" aria-label="Dots appear in the centre, top, right, bottom and left">
                      <path d="M140 85 L140 24 L252 85 L140 146 L28 85 Z" fill="none" stroke="#8b95ad" strokeWidth="2" strokeDasharray="6 6" />
                      {([[140, 85], [140, 24], [252, 85], [140, 146], [28, 85]] as const).map(([cx, cy], idx) => (
                        <g key={idx}>
                          <circle cx={cx} cy={cy} r="12" fill="#1a77a7" />
                          <text x={cx} y={cy + 4.5} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">
                            {idx + 1}
                          </text>
                        </g>
                      ))}
                    </svg>
                    <ol className="space-y-2.5 text-[13.5px] text-[#1d2a4a]">
                      <li className="flex items-start gap-2.5">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#eaf4f9] text-[#146592] text-xs font-bold">1</span>
                        <span>Keep your head still and move only your eyes.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#eaf4f9] text-[#146592] text-xs font-bold">2</span>
                        <span>Look at each dot, then click it or press Space.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#eaf4f9] text-[#146592] text-xs font-bold">3</span>
                        <span>Press Esc at any time to cancel.</span>
                      </li>
                    </ol>
                  </div>
                  {precheckLab.calibrationError && (
                    <p className="text-xs font-medium text-rose-600">{precheckLab.calibrationError}</p>
                  )}
                </div>
              )}

              {(activeWizardStep === 4 || !inv.proctored) && (
                <div className="space-y-3.5">
                  {inv.proctored && (
                    <Checkbox
                      label="I agree to camera and screen recording during the test, and I'll complete it on my own."
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                    />
                  )}
                  {inv.proctored && isRound2 && !round2Unlocked && (
                    <Notice tone="warn">
                      {round2Project?.status === "PENDING_GENERATION" || !round2Project
                        ? "Your live task is being prepared for you. This page opens it automatically as soon as it is ready (usually within two minutes)."
                        : "This live task is not open."}
                    </Notice>
                  )}
                </div>
              )}

              {!portMonitorStatus.portsClear && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-rose-800">
                    <Alert size={15} className="shrink-0 text-rose-600" />
                    <span>External Screen or Data Port Detected — Unplug Before Starting</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 font-medium">
                    {portMonitorStatus.externalDataPorts.map((p, idx) => (
                      <li key={`${p.category}-${idx}`}>{p.label}</li>
                    ))}
                  </ul>
                </div>
              )}

              <InlineError error={start.error} />
            </div>

            {/* Step Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e3e8ef] px-7 py-4">
              <span className="text-[12.5px] text-[#5d6985]">
                {activeWizardStep === 4 || !inv.proctored ? "The timer starts now and can't be paused." : ""}
              </span>
              {activeWizardStep === 1 && inv.proctored && (
                <button
                  type="button"
                  onClick={() => void handleTurnOnCamera()}
                  className="rounded-full bg-[#1a77a7] hover:bg-[#146592] text-white font-semibold px-6 py-2.5 text-[14px] transition-colors cursor-pointer"
                >
                  Turn on camera
                </button>
              )}
              {activeWizardStep === 2 && inv.proctored && (
                <button
                  type="button"
                  onClick={() => void handleShareEntireScreen()}
                  className="rounded-full bg-[#1a77a7] hover:bg-[#146592] text-white font-semibold px-6 py-2.5 text-[14px] transition-colors cursor-pointer"
                >
                  Share entire screen
                </button>
              )}
              {activeWizardStep === 3 && inv.proctored && (
                <button
                  type="button"
                  onClick={() => void precheckLab.startCalibration()}
                  className="rounded-full bg-[#1a77a7] hover:bg-[#146592] text-white font-semibold px-6 py-2.5 text-[14px] transition-colors cursor-pointer"
                >
                  Start look check
                </button>
              )}
              {(activeWizardStep === 4 || !inv.proctored) && (
                <button
                  type="button"
                  disabled={
                    !online ||
                    start.isPending ||
                    (inv.proctored &&
                      (!ready ||
                        !agreed ||
                        !singleDisplay ||
                        (isRound2 && !round2Unlocked)))
                  }
                  onClick={() => void begin()}
                  className="rounded-full bg-[#1a77a7] hover:bg-[#146592] disabled:opacity-50 text-white font-semibold px-6 py-2.5 text-[14px] transition-colors cursor-pointer"
                >
                  {inv.status === "IN_PROGRESS" ? t("assessment.resume") : "Start assessment"}
                </button>
              )}
              {round2StartError && (
                <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{round2StartError}</p>
              )}
            </div>

            <GazeCalibrationModal
              open={precheckLab.calibrating}
              stream={proctor.camera}
              target={precheckLab.calibrationTarget}
              step={precheckLab.calibrationStep}
              total={precheckLab.calibrationTotal}
              error={precheckLab.calibrationError}
              sampling={precheckLab.calibrationSampling}
              progress={precheckLab.calibrationProgress}
              remainingSec={precheckLab.calibrationRemainingSec}
              onCaptureDot={() => proctor.camera && void precheckLab.submitCalibrationDot(proctor.camera)}
              onCancel={precheckLab.cancelCalibration}
            />
          </section>

          {/* Right Vertical Steps Card */}
          <aside className="rounded-[20px] border border-[#e3e8ef] bg-white p-5 shadow-[0_1px_3px_rgba(15,27,61,0.05)]">
            <ol className="space-y-4">
              {[
                { num: 1, label: "Camera", done: cameraOn },
                { num: 2, label: "Screen", done: screenShared },
                { num: 3, label: "Look check", done: lookDone },
                { num: 4, label: "Start", done: false },
              ].map((s) => {
                const isCurrent = activeWizardStep === s.num;
                return (
                  <li key={s.num} className="flex items-center gap-3">
                    <span
                      className={clsx(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold transition-colors",
                        s.done || isCurrent
                          ? "bg-[#1a77a7] text-white"
                          : "border border-[#d3dae5] bg-white text-[#5d6985]",
                      )}
                    >
                      {s.done ? <Check size={13} /> : s.num}
                    </span>
                    <span
                      className={clsx(
                        "text-[13.5px]",
                        isCurrent || s.done ? "font-semibold text-[#0f1b3d]" : "font-medium text-[#5d6985]",
                      )}
                    >
                      {s.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </aside>
        </div>
      )}
    </div>
  );
}
