import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { clsx } from "clsx";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { Alert, File, Shield, Sparkle } from "@/components/ui/icons";
import type { useProctoring } from "@/hooks/useProctoring";
import { useProctoringLab } from "@/hooks/useProctoringLab";
import { useClientVisionProctor } from "@/hooks/useClientVisionProctor";
import { usePortMonitorGuard } from "@/hooks/usePortMonitor";
import { shouldAcceptViolation } from "@/lib/proctoringRules";
import { formatAlertTime, postProctoringAlert } from "@/lib/proctoringAlerts";
import { GazeCalibrationModal } from "@/components/proctoring/ProctoringLabPanel";
import { ProctoringAlertDock, useProctoringToasts } from "@/components/proctoring/ProctoringAlertDock";
import type { ProctoringViolationReport } from "./AssessmentRunner";
import { ChemicalSandboxWorkspace, type ChemicalBatchSampleDto, type ChemicalControlState, type ChemicalGuideDto } from "./ChemicalSandboxWorkspace";
import { ItSandboxWorkspace, type CodeLanguage, type CodingChallengeDto } from "./ItSandboxWorkspace";
import { LiveTaskDiagram, buildClientFallbackDiagram, type LiveTaskDiagramSpec } from "@/components/assessment/LiveTaskDiagram";

export interface Round2TestResultDto {
  id: string;
  title: string;
  category: string;
  hidden: boolean;
  passed: boolean;
  status: string;
  expected?: string;
  actual?: string;
  timeMs?: number;
}

export interface Round2ResultDto {
  passedRound2?: boolean;
  outcome?: "PASSED" | "REJECTED" | "ON_HOLD";
  aiReport?: {
    overallScore: number;
    passPercentage: number;
    passed: boolean;
    summary: string;
    testSummary: { passed: number; total: number; visiblePassed: number; visibleTotal: number; hiddenPassed: number; hiddenTotal: number };
    testResults: Round2TestResultDto[];
  };
}

export interface Round2LiveQuestionProgressDto {
  total: number;
  currentIndex: number;
  answeredCount: number;
  completed: boolean;
  currentQuestion: {
    id: string;
    title: string;
    prompt: string;
    skillTag: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    expectedFocus: string[];
  } | null;
  currentAnswer: string;
}

export interface AssignedLiveQuestionDto {
  id: string;
  title: string;
  prompt: string;
  skillTag: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  expectedFocus: string[];
  diagram?: LiveTaskDiagramSpec | null;
}

export interface Round2TaskSpecDto {
  domain?: "IT" | "CHEMICAL";
  codingChallenge?: CodingChallengeDto;
  liveQuestionProgress?: Round2LiveQuestionProgressDto;
  assignedLiveQuestion?: AssignedLiveQuestionDto;
  chemicalSandbox?: {
    scenarioType: string;
    initialControls: Omit<ChemicalControlState, "batchDecisions"> & { batchDecisions?: Record<string, "RELEASE" | "QUARANTINE" | "REWORK"> };
    batchSamples: ChemicalBatchSampleDto[];
    targetAssertions: Array<{ id: string; title: string; metric: string; op: string; target: number | string; targetMax?: number; unit?: string }>;
    qcRule?: string;
    hiddenCheckCount?: number;
    robustnessCheckCount?: number;
    passPercentage?: number;
    guide?: ChemicalGuideDto;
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
  testCases: Array<{ id: string; title: string; input: string; expectedBehavior: string; hidden?: boolean }>;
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
  jobTitle: string;
  proctor: ReturnType<typeof useProctoring>;
  portMonitorOnline: boolean;
  labSessionId?: string | null;
  labCalibrated?: boolean;
  onSubmitted: (result: Round2ResultDto) => void;
}) {
  const tenant = useTenantCtx();
  const spec = project.taskSpec;
  const isChemicalDomain = spec.domain === "CHEMICAL" && Boolean(spec.chemicalSandbox);
  const challenge = spec.codingChallenge;
  const draftKey = `bh_r2_draft_${appId}_${project.id}`;
  const readDraft = (): Record<string, any> => {
    try {
      return JSON.parse(localStorage.getItem(draftKey) || "{}") || {};
    } catch {
      return {};
    }
  };

  const [language, setLanguage] = useState<CodeLanguage>(() => {
    const saved = readDraft().language;
    return challenge?.languages.includes(saved) ? saved : challenge?.defaultLanguage ?? "python";
  });
  const [codeByLanguage, setCodeByLanguage] = useState<Record<string, string>>(() => ({
    ...(challenge?.starterCode ?? {}),
    ...(readDraft().codeByLanguage ?? {}),
  }));
  const code = codeByLanguage[language] ?? "";

  const [chemicalControls, setChemicalControls] = useState<ChemicalControlState>(() => {
    const saved = readDraft().chemicalControls;
    if (saved) return saved;
    const init = spec.chemicalSandbox?.initialControls;
    return {
      feedFlowLpm: init?.feedFlowLpm ?? 55,
      feedTempC: init?.feedTempC ?? 45,
      coolantValvePct: init?.coolantValvePct ?? 40,
      agitatorRpm: init?.agitatorRpm ?? 220,
      catalystDoseGpm: init?.catalystDoseGpm ?? 18,
      refluxRatio: init?.refluxRatio ?? 2.2,
      reboilerDutyKw: init?.reboilerDutyKw ?? 210,
      batchDecisions: init?.batchDecisions || {},
    };
  });

  const [architectureNotes, setArchitectureNotes] = useState<string>(() => String(readDraft().architectureNotes ?? ""));
  const [liveProgress, setLiveProgress] = useState<Round2LiveQuestionProgressDto | null>(
    () => spec.liveQuestionProgress ?? null,
  );
  const camCardRef = useRef<HTMLElement | null>(null);
  const [camPos, setCamPos] = useState<{ x: number; y: number }>(() => ({
    x: typeof window !== "undefined" ? Math.max(12, window.innerWidth - 212) : 1000,
    y: 80,
  }));
  const camDragRef = useRef<{ offsetX: number; offsetY: number; curX: number; curY: number } | null>(null);

  useEffect(() => {
    const clampCam = () => {
      const el = camCardRef.current;
      const w = el?.offsetWidth || 196;
      const h = el?.offsetHeight || 140;
      setCamPos((prev) => ({
        x: Math.max(8, Math.min(window.innerWidth - w - 8, prev.x)),
        y: Math.max(8, Math.min(window.innerHeight - h - 8, prev.y)),
      }));
    };
    window.addEventListener("resize", clampCam);
    return () => window.removeEventListener("resize", clampCam);
  }, []);
  const [liveAnswer, setLiveAnswer] = useState<string>(() => {
    const qId = spec.liveQuestionProgress?.currentQuestion?.id;
    const saved = qId ? readDraft().liveAnswers?.[qId] : undefined;
    return typeof saved === "string" ? saved : spec.liveQuestionProgress?.currentAnswer ?? "";
  });
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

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
  const alertCountRef = useRef(0);
  const postQueueRef = useRef<Promise<void>>(Promise.resolve());
  const lastCategoryAlertAtRef = useRef<Record<string, number>>({});
  const [violationReports, setViolationReports] = useState<ProctoringViolationReport[]>([]);
  const [isDisqualified, setIsDisqualified] = useState(false);
  const toasts = useProctoringToasts();
  const { showToast, showSoftBanner } = toasts;

  // Autosave a local draft so a refresh does not lose work.
  useEffect(() => {
    try {
      const prev = readDraft();
      const qId = liveProgress?.currentQuestion?.id;
      const liveAnswers = {
        ...(prev.liveAnswers ?? {}),
        ...(qId ? { [qId]: liveAnswer } : {}),
      };
      localStorage.setItem(draftKey, JSON.stringify({ language, codeByLanguage, chemicalControls, architectureNotes, liveAnswers }));
    } catch {}
  }, [draftKey, language, codeByLanguage, chemicalControls, architectureNotes, liveProgress?.currentQuestion?.id, liveAnswer]);

  const handleSaveNextQuestion = async () => {
    const currentQ = liveProgress?.currentQuestion;
    if (!currentQ || savingQuestion) return;
    if (!liveAnswer.trim()) {
      setQuestionError("Write your answer before moving to the next question.");
      return;
    }
    setSavingQuestion(true);
    setQuestionError(null);
    try {
      const res = await fetch(`/api/t/${tenant.slug}/workflow/applications/${appId}/round2/question-answer`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({ questionId: currentQ.id, answer: liveAnswer.trim(), advance: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.liveQuestionProgress) {
        throw new Error(data?.error?.message || "Could not save your answer. Please try again.");
      }
      const next = data.liveQuestionProgress as Round2LiveQuestionProgressDto;
      setLiveProgress(next);
      setLiveAnswer(next.currentAnswer || "");
    } catch (err) {
      setQuestionError(err instanceof Error ? err.message : "Could not save your answer. Please try again.");
    } finally {
      setSavingQuestion(false);
    }
  };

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
      if (!shouldAcceptViolation(lastCategoryAlertAtRef.current, eventType, now)) return;

      const normType = eventType.toUpperCase();
      if (normType.includes("GAZE")) {
        const key = `bh_r2_gaze_warns_${appId}`;
        const cnt = Number(sessionStorage.getItem(key) || "0") + 1;
        if (cnt < 5) {
          sessionStorage.setItem(key, String(cnt));
          const msg = `Eye gaze warning ${cnt}/5: keep your eyes on the task screen.`;
          showSoftBanner(msg);
          showToast("Eye gaze warning", `${description} ${msg}`, "MEDIUM");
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
          const msg = `Head movement warning ${cnt}/5: keep facing the task screen.`;
          showSoftBanner(msg);
          showToast("Head movement warning", `${description} ${msg}`, "MEDIUM");
          return;
        }
        sessionStorage.setItem(key, "0");
        description = `Repeated Head Movement (5 warnings bundled): ${description}`;
        severity = "CRITICAL";
      }

      // Count and act immediately; the 5th alert stops the task without waiting for the network.
      alertCountRef.current += 1;
      const n = alertCountRef.current;
      setViolationReports((prev) => [
        ...prev,
        {
          id: `local-${n}-${now}`,
          incidentNumber: n,
          eventType,
          description,
          timestamp: formatAlertTime(new Date(now).toISOString()),
          severity,
          source,
        },
      ]);
      showToast(`Proctoring alert ${Math.min(n, 5)}/5 · ${eventType.replaceAll("_", " ")}`, description, n >= 5 ? "CRITICAL" : severity);
      if (n >= 5) {
        finishedRef.current = true;
        setIsDisqualified(true);
      }

      postQueueRef.current = postQueueRef.current.then(async () => {
        const data = await postProctoringAlert(tenant.slug, { applicationId: appId, eventType, description, severity, source });
        if (!data) return;
        if (data.alertCount >= alertCountRef.current && data.alerts.length > 0) {
          alertCountRef.current = data.alertCount;
          setViolationReports(
            data.alerts.map((a) => ({
              id: `alert-${a.incidentNumber}`,
              incidentNumber: a.incidentNumber,
              eventType: a.eventType,
              description: a.description,
              timestamp: formatAlertTime(a.at),
              severity: a.severity,
              source: a.source,
            })),
          );
        }
        if (data.terminated) {
          finishedRef.current = true;
          setIsDisqualified(true);
        }
      });
    },
    [appId, tenant.slug, showSoftBanner, showToast],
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
    if (!isDisqualified) return;
    finishedRef.current = true;
    void proctoringLab.stop();
    void proctor.stop();
  }, [isDisqualified]);

  // Camera, microphone and screen-share health are alerts in Round 2 as well.
  useEffect(() => {
    if (isDisqualified) return;
    const offs: Array<() => void> = [];
    const watch = (track: MediaStreamTrack | undefined, eventType: string, label: string) => {
      if (!track) return;
      const onEnded = () => recordViolation(eventType, `${label} was turned off or disconnected.`, "CRITICAL", "DEVICE_MONITOR");
      const onMute = () => recordViolation(eventType, `${label} stopped sending data (muted, covered or blocked).`, "HIGH", "DEVICE_MONITOR");
      track.addEventListener("ended", onEnded);
      track.addEventListener("mute", onMute);
      offs.push(() => {
        track.removeEventListener("ended", onEnded);
        track.removeEventListener("mute", onMute);
      });
    };
    watch(proctor.camera?.getVideoTracks()[0], "camera_disconnected", "Camera");
    watch(proctor.camera?.getAudioTracks()[0], "microphone_disconnected", "Microphone");
    watch(proctor.screen?.getVideoTracks()[0], "screen_capture_stopped", "Screen sharing");
    return () => offs.forEach((off) => off());
  }, [isDisqualified, proctor.camera, proctor.screen, recordViolation]);

  // Browser proctoring, same as Round 1: tab switches, window focus loss, leaving full screen and
  // copy/paste outside the code editor are alerts.
  useEffect(() => {
    if (isDisqualified) return;
    const onBlur = () => recordViolation("window_blur", "The live task window lost focus (another window or app was selected).", "HIGH", "BROWSER_FOCUS");
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        recordViolation("tab_hidden", "The live task tab was hidden (tab switched or window minimised).", "HIGH", "BROWSER_FOCUS");
      }
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) recordViolation("fullscreen_exit", "Left full-screen mode during the live task.", "CRITICAL", "BROWSER_FOCUS");
    };
    // The code editor handles its own clipboard events; anything reaching the document is outside it.
    const onClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      recordViolation(e.type, `Clipboard ${e.type} outside the code editor was blocked.`, "MEDIUM", "BROWSER_FOCUS");
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("copy", onClipboard);
    document.addEventListener("cut", onClipboard);
    document.addEventListener("paste", onClipboard);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("copy", onClipboard);
      document.removeEventListener("cut", onClipboard);
      document.removeEventListener("paste", onClipboard);
    };
  }, [isDisqualified, recordViolation]);

  // Hardware ports (local Port Monitor on 127.0.0.1:4899, or the browser's multi-screen signal).
  usePortMonitorGuard({ enabled: !isDisqualified, onViolation: recordViolation });

  // Full screen is required, as in Round 1: an overlay asks the candidate to return to it.
  const fullscreenSupported = typeof document !== "undefined" && Boolean(document.fullscreenEnabled);
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  // Exam mode: hide the portal header/footer while the live task runs.
  useEffect(() => {
    document.body.classList.add("exam-mode");
    return () => document.body.classList.remove("exam-mode");
  }, []);

  const activeAssignedQuestion = spec.assignedLiveQuestion ?? null;
  const activeAssignedDiagram = activeAssignedQuestion ? buildClientFallbackDiagram(activeAssignedQuestion) : null;

  const handleSubmitProject = async (force = false) => {
    if (!force && finishedRef.current) return;
    finishedRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const answerPayload = activeAssignedQuestion
        ? { liveQuestionAnswer: { questionId: activeAssignedQuestion.id, answer: liveAnswer.trim() || architectureNotes.trim() } }
        : liveProgress?.currentQuestion && liveAnswer.trim()
          ? { liveQuestionAnswer: { questionId: liveProgress.currentQuestion.id, answer: liveAnswer.trim() } }
          : {};
      const res = await fetch(`/api/t/${tenant.slug}/workflow/applications/${appId}/round2/submit`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({
          ...(activeAssignedQuestion
            ? { architectureNotes: liveAnswer.trim() || architectureNotes.trim() }
            : isChemicalDomain
              ? { chemicalState: chemicalControls, architectureNotes }
              : { language, code, architectureNotes }),
          ...answerPayload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errObj = data?.error;
        const codeStr = typeof errObj === "object" && errObj !== null ? errObj.code || errObj.message : errObj;
        throw new Error(
          codeStr === "already_submitted"
            ? "This live task has already been submitted."
            : codeStr === "live_task_not_in_progress"
              ? "This live task is not currently active."
              : typeof errObj === "object" && errObj !== null && typeof errObj.message === "string" && !/^[a-z0-9_:-]+$/i.test(errObj.message.trim())
                ? errObj.message
                : "We couldn't submit your task right now. Please try again in a moment.",
        );
      }
      await proctoringLab.stop();
      proctor.stop();
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      localStorage.removeItem(draftKey);
      sessionStorage.removeItem(`bh_r2_gaze_warns_${appId}`);
      sessionStorage.removeItem(`bh_r2_head_warns_${appId}`);
      onSubmitted(data as Round2ResultDto);
    } catch (err) {
      finishedRef.current = false;
      setSubmitError(err instanceof Error ? err.message : "Submission failed. Please retry.");
      setConfirmSubmit(true);
    } finally {
      setSubmitting(false);
    }
  };

  // Time is up: submit whatever is there.
  useEffect(() => {
    if (leftSeconds === 0 && !finishedRef.current && !isDisqualified) void handleSubmitProject();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leftSeconds, isDisqualified]);

  if (isDisqualified) {
    const alertCount = Math.max(5, violationReports.length);
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 animate-in fade-in duration-300">
        <div className="w-full max-w-xl flex flex-col items-center text-center gap-5 py-10 px-6">
          {/* Shield + Badge Icon */}
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-cyan-50/80 ring-8 ring-cyan-50/40">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-11 w-11 text-[#0d2366]"
              aria-hidden="true"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <line x1="12" y1="8" x2="12" y2="12.5" />
              <circle cx="12" cy="15.5" r="0.6" fill="currentColor" />
            </svg>
            <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#10b5b5] text-white text-xs font-extrabold shadow-sm">
              {alertCount}
            </span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0d2366] tracking-tight">
              Live Task On Hold
            </h1>
            <p className="text-slate-600 text-sm sm:text-base max-w-md mx-auto leading-relaxed">
              Your live task has been paused due to {alertCount} warning alerts for policy violations. Please contact the
              recruitment team for further assistance.
            </p>
          </div>

          <div className="w-full max-w-md border-t border-slate-200/90 my-1" />

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              loading={submitting}
              onClick={() => void handleSubmitProject(true)}
              className="rounded-full bg-[#0d2366] hover:bg-[#091a4d] text-white font-semibold px-7 py-3 text-sm shadow-sm"
            >
              Record &amp; Exit Session
            </Button>
            <Link
              to={`/${tenant.slug}/applications/${appId}`}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0d2366] font-semibold px-7 py-3 text-sm shadow-sm no-underline transition-colors"
            >
              <span>Return to Portal</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const undecidedBatches = isChemicalDomain
    ? (spec.chemicalSandbox?.batchSamples ?? []).filter((b) => !chemicalControls.batchDecisions[b.batchId]).map((b) => b.batchId)
    : [];
  const guide = spec.chemicalSandbox?.guide;
  const mm = String(Math.floor(leftSeconds / 60)).padStart(2, "0");
  const ss = String(Math.floor(leftSeconds % 60)).padStart(2, "0");

  return (
    <div className="flex flex-col gap-4 pb-10">
      {fullscreenSupported && !isFullscreen && !submitting &&
        createPortal(
          <div className="fixed inset-0 z-[9997] flex items-center justify-center bg-[#0f1b3d]/85 p-6 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl space-y-3">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                <Alert size={20} />
              </span>
              <h2 className="text-lg font-bold text-ink">Full screen is required</h2>
              <p className="text-sm text-ink-muted">
                Leaving full screen is recorded as a proctoring alert. Return to full screen to continue your live task. Your work is saved.
              </p>
              <Button className="w-full" onClick={() => void document.documentElement.requestFullscreen().catch(() => undefined)}>
                Return to full screen
              </Button>
            </div>
          </div>,
          document.body,
        )}
      <ProctoringAlertDock
        toast={toasts.toast}
        softBanner={toasts.softBanner}
        noPersonAlert={clientVision.noPersonAlert}
        alertCount={violationReports.length}
        maxAlerts={5}
        consequence="the live task is paused for review by the hiring team"
        onDismiss={toasts.dismiss}
      />
      {/* Compact Top Bar */}
      <header className="card flex flex-wrap items-center justify-between gap-4 px-5 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
              Round 2 · {activeAssignedQuestion ? activeAssignedQuestion.skillTag : isChemicalDomain ? "Process & QC Lab" : "Coding Task"}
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
              {isChemicalDomain && " Your current control settings and QC classifications are graded exactly as they are now."}
            </p>
            {undecidedBatches.length > 0 && (
              <p className="mt-1 text-xs font-semibold text-amber-800">
                {undecidedBatches.length} QC batch{undecidedBatches.length === 1 ? " has" : "es have"} no classification yet ({undecidedBatches.join(", ")}); a blank batch scores zero.
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => setConfirmSubmit(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button loading={submitting} onClick={() => void handleSubmitProject()}>
              Confirm Submit
            </Button>
          </div>
          {submitError && <p className="w-full text-xs text-rose-700 font-semibold">{submitError}</p>}
        </div>
      )}

      {/* Draggable Candidate Camera PIP (portaled to body for smooth clipping-free dragging) */}
      {createPortal(
        <aside
          ref={camCardRef}
          style={{
            left: 0,
            top: 0,
            transform: `translate3d(${camPos.x}px, ${camPos.y}px, 0)`,
            willChange: "transform",
          }}
          onPointerDown={(e) => {
            const el = camCardRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            camDragRef.current = {
              offsetX: e.clientX - rect.left,
              offsetY: e.clientY - rect.top,
              curX: rect.left,
              curY: rect.top,
            };
            el.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const drag = camDragRef.current;
            const el = camCardRef.current;
            if (!drag || !el) return;
            const cardW = el.offsetWidth || 196;
            const cardH = el.offsetHeight || 140;
            const x = Math.max(8, Math.min(window.innerWidth - cardW - 8, e.clientX - drag.offsetX));
            const y = Math.max(8, Math.min(window.innerHeight - cardH - 8, e.clientY - drag.offsetY));
            drag.curX = x;
            drag.curY = y;
            el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
          }}
          onPointerUp={(e) => {
            const drag = camDragRef.current;
            if (!drag) return;
            camDragRef.current = null;
            e.currentTarget.releasePointerCapture(e.pointerId);
            setCamPos({ x: drag.curX, y: drag.curY });
          }}
          onPointerCancel={() => {
            camDragRef.current = null;
          }}
          className="fixed z-[9995] w-[196px] overflow-hidden rounded-xl border border-line bg-white shadow-lg cursor-grab active:cursor-grabbing select-none touch-none"
        >
          <div className="flex items-center justify-between px-2.5 py-1 text-[10px] font-bold">
            <span className="inline-flex items-center gap-1 text-ink">
              <span className={clsx("h-1.5 w-1.5 rounded-full", proctor.camera ? "bg-emerald-500 animate-pulse" : "bg-amber-400")} />
              Camera · Drag
            </span>
            <span className={clsx(violationReports.length ? "text-amber-700" : "text-emerald-700")}>
              {violationReports.length}/5 alerts
            </span>
          </div>
          <div className="relative aspect-video w-full bg-slate-950 pointer-events-none">
            <video ref={camPreviewRef} autoPlay muted playsInline className="h-full w-full object-cover" />
            {!proctor.camera && (
              <div className="absolute inset-0 flex items-center justify-center text-[10px] text-slate-300">Camera starting…</div>
            )}
          </div>
        </aside>,
        document.body,
      )}

      {/* Split-Screen Workspace: Fits viewport with independent scrolling for Task and Questions/Lab */}
      <div className="grid gap-4 lg:h-[calc(100vh-128px)] lg:grid-cols-12 lg:overflow-hidden items-stretch">
        {/* Left pane: task, samples, notes (independently scrollable) */}
        <div className="lg:col-span-4 space-y-4 lg:h-full lg:overflow-y-auto lg:pr-1 pb-6">
          <section className="card p-5 space-y-3.5">
            <h2 className="text-sm font-bold text-ink">Task</h2>
            <p className="whitespace-pre-line text-xs leading-relaxed text-ink-2">{spec.problemStatement || spec.description}</p>

            {challenge && (
              <>
                <div className="space-y-1">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Input</h3>
                  <p className="whitespace-pre-line text-xs text-ink-2">{challenge.inputFormat}</p>
                </div>
                <div className="space-y-1">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Output</h3>
                  <p className="whitespace-pre-line text-xs text-ink-2">{challenge.outputFormat}</p>
                </div>
                {challenge.constraints.length > 0 && (
                  <div className="space-y-1">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Constraints</h3>
                    <ul className="list-disc space-y-0.5 pl-4 text-xs text-ink-2">
                      {challenge.constraints.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Examples</h3>
                  {challenge.samples.map((smp, idx) => (
                    <div key={smp.id} className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <p className="mb-0.5 font-semibold text-ink-muted">Input {idx + 1}</p>
                        <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-canvas p-2 font-mono">{smp.input}</pre>
                      </div>
                      <div>
                        <p className="mb-0.5 font-semibold text-ink-muted">Output {idx + 1}</p>
                        <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-canvas p-2 font-mono">{smp.output}</pre>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-[11px] font-medium text-ink-2">
                  Submit runs all {challenge.totalTests} test cases ({challenge.hiddenTestCount} hidden). You pass with at least {challenge.passPercentage}%.
                </p>
              </>
            )}

            {isChemicalDomain && spec.chemicalSandbox && (
              <>
                <div className="space-y-1.5">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Plant targets</h3>
                  <ul className="list-disc space-y-0.5 pl-4 text-xs text-ink-2">
                    {spec.testCases.map((tc) => (
                      <li key={tc.id}>{tc.title}</li>
                    ))}
                  </ul>
                </div>
                {guide ? (
                  <div className="space-y-1.5 text-xs text-ink-2">
                    <details open className="rounded-lg border border-brand/30 bg-brand-soft/40 px-3 py-2">
                      <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-ink">Scoring &amp; pass rule</summary>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed">
                        {guide.scoring.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </details>
                    <details className="rounded-lg border border-line px-3 py-2">
                      <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-ink">Exercise &amp; process</summary>
                      <p className="mt-1.5 text-[11.5px] leading-relaxed">{guide.exerciseContext}</p>
                      <p className="mt-1.5 text-[11.5px] leading-relaxed">{guide.processDescription}</p>
                    </details>
                    <details className="rounded-lg border border-line px-3 py-2">
                      <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-ink">How the controls behave</summary>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed">
                        {guide.operatingGuide.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </details>
                    <details className="rounded-lg border border-line px-3 py-2">
                      <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-ink">Definitions &amp; model notes</summary>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed">
                        {[...guide.metricDefinitions, ...guide.modelNotes].map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </details>
                    <details className="rounded-lg border border-line px-3 py-2">
                      <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-ink">Hidden disturbance checks</summary>
                      <p className="mt-1.5 text-[11.5px] leading-relaxed">{guide.disturbanceEnvelope}</p>
                    </details>
                  </div>
                ) : (
                  <p className="rounded-lg bg-brand-soft/50 px-3 py-2 text-[11px] font-medium text-ink-2">
                    Feed temperature is fixed at {spec.chemicalSandbox.initialControls.feedTempC} °C. On submit, {spec.chemicalSandbox.hiddenCheckCount ?? 0} hidden checks (QC decisions and feed disturbances) are added. You pass with at least {spec.chemicalSandbox.passPercentage ?? 70}% of all checks and no critical alarm.
                  </p>
                )}
              </>
            )}
          </section>

          <section className="card p-4 space-y-1">
            <label htmlFor="r2-notes" className="text-xs font-bold text-ink">
              {isChemicalDomain ? "Engineering notes (optional, read by the hiring team, not auto-scored)" : "Notes (optional)"}
            </label>
            {isChemicalDomain && guide?.notesGuidance && <p className="text-[11px] leading-relaxed text-ink-muted">{guide.notesGuidance}</p>}
            <textarea
              id="r2-notes"
              rows={3}
              value={architectureNotes}
              onChange={(e) => setArchitectureNotes(e.target.value)}
              placeholder={isChemicalDomain ? "Prediction → observation → why these final settings; QC reasoning; what you would escalate..." : "Approach, complexity, edge cases..."}
              className="w-full rounded-xl border border-line-2 p-2.5 text-xs leading-relaxed focus:border-brand focus:outline-none"
            />
          </section>

        </div>

        {/* Right pane: live-task workspace (assigned scenario task, code editor, or live plant simulation) */}
        <div className="lg:col-span-8 min-w-0 space-y-4 lg:h-full lg:overflow-y-auto lg:pr-1 pb-6 lg:pt-0">
          {activeAssignedQuestion && activeAssignedDiagram ? (
            <div className="space-y-4">
              <LiveTaskDiagram spec={activeAssignedDiagram} />

              <section className="card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#EBF6FA] px-2.5 py-0.5 text-[11px] font-bold text-[#007EA7]">
                      {activeAssignedQuestion.skillTag}
                    </span>
                    <span
                      className={clsx(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                        activeAssignedQuestion.difficulty === "HARD"
                          ? "bg-rose-50 text-rose-700"
                          : activeAssignedQuestion.difficulty === "MEDIUM"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-emerald-50 text-emerald-700",
                      )}
                    >
                      {activeAssignedQuestion.difficulty}
                    </span>
                  </div>
                  <span className="text-[11px] text-ink-muted">
                    {liveAnswer.trim().length} characters written
                  </span>
                </div>

                {activeAssignedQuestion.expectedFocus?.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
                      Key Areas to Cover
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {activeAssignedQuestion.expectedFocus.map((pt, i) => (
                        <span
                          key={i}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-ink-2"
                        >
                          {pt}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="assigned-live-answer" className="text-xs font-bold text-ink">
                    Your Solution
                  </label>
                  <p className="text-[11px] text-ink-muted">
                    Explain your diagnosis, design, formulas/calculations, assumptions, and verification steps clearly.
                  </p>
                  <textarea
                    id="assigned-live-answer"
                    rows={12}
                    value={liveAnswer}
                    onChange={(e) => setLiveAnswer(e.target.value)}
                    placeholder="Write your complete step-by-step solution here..."
                    className="w-full rounded-xl border border-line-2 bg-white p-3.5 text-sm leading-relaxed text-ink focus:border-[#007EA7] focus:outline-none focus:ring-2 focus:ring-[#007EA7]/15"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
                  <span className="text-[11px] text-ink-muted">
                    Pass mark: 70% against the task rubric
                  </span>
                  <Button onClick={() => setConfirmSubmit(true)}>
                    Review &amp; Submit Solution
                  </Button>
                </div>
              </section>
            </div>
          ) : isChemicalDomain && spec.chemicalSandbox ? (
            <ChemicalSandboxWorkspace
              tenantSlug={tenant.slug}
              appId={appId}
              controls={chemicalControls}
              batchSamples={spec.chemicalSandbox.batchSamples}
              qcRule={spec.chemicalSandbox.qcRule}
              guide={spec.chemicalSandbox.guide}
              onChangeControls={setChemicalControls}
            />
          ) : challenge ? (
            <ItSandboxWorkspace
              tenantSlug={tenant.slug}
              appId={appId}
              challenge={challenge}
              language={language}
              code={code}
              onChangeLanguage={setLanguage}
              onChangeCode={(next) => setCodeByLanguage((prev) => ({ ...prev, [language]: next }))}
              onClipboardViolation={(kind, detail) => recordViolation(kind, detail, "MEDIUM", "BROWSER_FOCUS")}
            />
          ) : (
            <div className="card p-6 text-sm text-ink-muted">This live task is still being prepared. Please reload in a minute.</div>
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
