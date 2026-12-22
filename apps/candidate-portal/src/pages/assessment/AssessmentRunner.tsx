import { saveAnswers, useSubmitAttempt } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { InlineError, Notice } from "@/components/ui/feedback";
import { Alert, Check, ChevronLeft, Shield } from "@/components/ui/icons";
import type { useProctoring } from "@/hooks/useProctoring";
import { useProctoringLab } from "@/hooks/useProctoringLab";
import { useClientVisionProctor } from "@/hooks/useClientVisionProctor";
import { usePortMonitorGuard } from "@/hooks/usePortMonitor";
import { shouldAcceptViolation } from "@/lib/proctoringRules";
import { GazeCalibrationModal } from "@/components/proctoring/ProctoringLabPanel";
import type { AttemptDto } from "@verity/shared";
import { clsx } from "clsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export interface ProctoringViolationReport {
  id: string;
  incidentNumber: number;
  eventType: string;
  description: string;
  timestamp: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  source: string;
}

/** Shape returned by POST /proctoring/telemetry. */
interface ServerAlertResult {
  ok: boolean;
  recorded: boolean;
  maxAllowed: number;
  alertCount: number;
  terminated: boolean;
  alerts: Array<{ incidentNumber: number; eventType: string; description: string; severity: ProctoringViolationReport["severity"]; source: string; at: string }>;
}

export interface QuestionReviewItem {
  questionId: string;
  questionNumber: number;
  prompt: string;
  type: string;
  answered: boolean;
  submittedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  earnedPoints: number;
  maxPoints: number;
  explanation?: string;
}

export interface Round1SubmissionResult {
  autoScore?: number;
  earnedMarks?: number;
  totalMarks?: number;
  totalQuestions?: number;
  answeredCount?: number;
  unansweredCount?: number;
  correctCount?: number;
  wrongCount?: number;
  passedRound1?: boolean;
  requiredScore?: number;
  stage?: string;
  holdReason?: string | null;
  questionReviews?: QuestionReviewItem[];
  disqualified?: boolean;
}

const MAX_ALERTS = 5;

/**
 * The timed, proctored question runner. Every alert (tab switch, camera/mic/screen off, person or
 * object detection, ports) is recorded on the server; after MAX_ALERTS the server stops the
 * assessment and sends it to HR review.
 */
export function AssessmentRunner({
  attempt,
  onDone,
  proctor,
  applicationId,
  portMonitorOnline = false,
  labSessionId = null,
  labCalibrated = false,
}: {
  attempt: AttemptDto;
  onDone: (result?: Round1SubmissionResult) => void;
  proctor: ReturnType<typeof useProctoring>;
  applicationId: string;
  portMonitorOnline?: boolean;
  labSessionId?: string | null;
  labCalibrated?: boolean;
}) {
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const submit = useSubmitAttempt(tenant.slug, attempt.id);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState(attempt.answers);
  const [saving, setSaving] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [visitedIds, setVisitedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Calculate remaining seconds reliably:
  // attempt.serverNow might be missing or out of sync; compare deadline to Date.now()
  // Ensure default duration of at least 45 minutes if deadline is invalid or past
  const [left, setLeft] = useState(() => {
    try {
      const now = Date.now();
      const dl = attempt.deadlineAt ? new Date(attempt.deadlineAt).getTime() : NaN;
      if (!isNaN(dl) && dl > now) {
        return Math.max(0, Math.floor((dl - now) / 1000));
      }
    } catch { }
    return 45 * 60; // 45 minutes default in seconds
  });
  const pending = useRef<Record<string, number[] | string>>({});
  const saveTimer = useRef<number>();
  const finished = useRef(false);

  // Proctoring Telemetry State
  const [violationReports, setViolationReports] = useState<ProctoringViolationReport[]>([]);
  const [isDisqualified, setIsDisqualified] = useState(false);
  /** Major alerts counted so far (optimistic: updated before the server answers). */
  const alertCountRef = useRef(0);
  /** Server posts run one at a time so the server's count and order match the screen. */
  const postQueueRef = useRef<Promise<void>>(Promise.resolve());
  const lastCategoryAlertAtRef = useRef<Record<string, number>>({});
  const gazeWarnCountRef = useRef<number>(0);
  const headWarnCountRef = useRef<number>(0);
  const [softWarningBanner, setSoftWarningBanner] = useState<string | null>(null);
  const [activeWarningToast, setActiveWarningToast] = useState<{
    id: string;
    title: string;
    message: string;
    severity: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showWarningToast = useCallback((title: string, message: string, severity = "HIGH") => {
    setActiveWarningToast({ id: `${Date.now()}`, title, message, severity });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setActiveWarningToast(null), 6000);
  }, []);

  /** Stop the assessment right now (camera/screen released, runner locked); the server confirms. */
  const lockForAlerts = useCallback(() => {
    finished.current = true;
    setIsDisqualified(true);
  }, []);

  // Core violation recorder & 5-major-alert stop rule.
  const recordViolation = useCallback(
    (
      eventType: string,
      description: string,
      severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" = "HIGH",
      source: ProctoringViolationReport["source"] = "BROWSER_FOCUS"
    ) => {
      if (finished.current) return;

      // One alert per episode per category (e.g. a held phone is one alert, not one per frame).
      const now = Date.now();
      if (!shouldAcceptViolation(lastCategoryAlertAtRef.current, eventType, now)) return;

      const normType = eventType.toUpperCase();
      // Gaze / head: 4 on-screen warnings first; the 5th within the exam becomes one major alert.
      if (normType.includes("GAZE") || normType.includes("HEAD")) {
        const ref = normType.includes("GAZE") ? gazeWarnCountRef : headWarnCountRef;
        const label = normType.includes("GAZE") ? "Eye gaze" : "Head movement";
        ref.current += 1;
        if (ref.current < 5) {
          const msg = `${label} warning ${ref.current}/5: keep your eyes on the exam screen.`;
          setSoftWarningBanner(msg);
          showWarningToast(`${label} warning`, `${description} ${msg}`, "MEDIUM");
          window.setTimeout(() => setSoftWarningBanner(null), 5000);
          return;
        }
        ref.current = 0;
        description = `Repeated ${label.toLowerCase()} away from the screen (5 warnings): ${description}`;
        severity = "CRITICAL";
      }

      // Count it and act immediately — never wait for the network to stop the exam.
      alertCountRef.current += 1;
      const n = alertCountRef.current;
      const at = new Date();
      setViolationReports((prev) => [
        ...prev,
        {
          id: `local-${n}-${at.getTime()}`,
          incidentNumber: n,
          eventType,
          description,
          timestamp: at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          severity,
          source,
        },
      ]);
      showWarningToast(
        `Proctoring alert ${Math.min(n, MAX_ALERTS)}/${MAX_ALERTS} · ${eventType.replaceAll("_", " ")}`,
        description,
        n >= MAX_ALERTS ? "CRITICAL" : severity,
      );
      if (n >= MAX_ALERTS) lockForAlerts();

      // Persist on the server (it records the hold, emails HR and is the source of truth on reload).
      postQueueRef.current = postQueueRef.current.then(async () => {
        try {
          const res = await fetch(`/api/t/${tenant.slug}/proctoring/telemetry`, {
            method: "POST",
            credentials: "include",
            keepalive: true,
            headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
            body: JSON.stringify({ applicationId, attemptId: attempt.id, eventType, description, severity, source }),
          });
          const data = (await res.json().catch(() => null)) as ServerAlertResult | null;
          if (!res.ok || !data?.ok) return;
          if (data.alertCount >= alertCountRef.current && data.alerts.length > 0) {
            alertCountRef.current = data.alertCount;
            setViolationReports(
              data.alerts.map((a) => ({
                id: `alert-${a.incidentNumber}`,
                incidentNumber: a.incidentNumber,
                eventType: a.eventType,
                description: a.description,
                timestamp: new Date(a.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
                severity: a.severity,
                source: a.source,
              })),
            );
          }
          if (data.terminated) lockForAlerts();
        } catch {
          // offline: the local count above still enforces the stop rule
        }
      });
    },
    [applicationId, attempt.id, lockForAlerts, showWarningToast, tenant.slug]
  );

  const proctoringLab = useProctoringLab({
    roundLabel: "Round 1 (MCQ)",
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
    if (proctor.camera && !finished.current && !isDisqualified) {
      void proctoringLab.start(proctor.camera);
    }
    return () => {
      void proctoringLab.stop();
    };
  }, [proctor.camera, isDisqualified]);

  // 5-second No-Person / Face Absence monitor (repeats every 5s until resolved or 5 alerts terminate)
  const absenceStartRef = useRef<number | null>(null);
  const lastAbsenceAlertAtRef = useRef<number>(0);
  useEffect(() => {
    if (finished.current || isDisqualified) return;
    const timer = window.setInterval(() => {
      if (finished.current || isDisqualified) return;
      const track = proctor.camera?.getVideoTracks()?.[0];
      const trackDead = !proctor.camera || !track || track.readyState !== "live" || track.muted;
      const noFace = clientVision.ready && clientVision.faceCount === 0;
      const now = Date.now();
      if (trackDead || noFace) {
        if (!absenceStartRef.current) absenceStartRef.current = now;
        const elapsed = now - absenceStartRef.current;
        if (elapsed >= 5000 && now - lastAbsenceAlertAtRef.current >= 5000) {
          lastAbsenceAlertAtRef.current = now;
          void recordViolation(
            "face_absence",
            `No person visible in camera frame for ${Math.round(elapsed / 1000)}s.`,
            "CRITICAL",
            "VISION_AI",
          );
        }
      } else {
        absenceStartRef.current = null;
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isDisqualified, proctor.camera, clientVision.ready, clientVision.faceCount, recordViolation]);

  // Server stopped the assessment: release camera/screen and lock the runner.
  useEffect(() => {
    if (!isDisqualified) return;
    finished.current = true;
    void proctoringLab.stop();
    void proctor.stop();
  }, [isDisqualified]);

  // Camera, microphone and screen-share health: turning any of them off is an alert.
  useEffect(() => {
    if (isDisqualified) return;
    const offs: Array<() => void> = [];
    const watch = (track: MediaStreamTrack | undefined, eventType: string, label: string) => {
      if (!track) return;
      const onEnded = () =>
        void recordViolation(eventType, `${label} was turned off or disconnected during the assessment.`, "CRITICAL", "DEVICE_MONITOR");
      const onMute = () =>
        void recordViolation(eventType, `${label} stopped sending data (muted, covered or blocked).`, "HIGH", "DEVICE_MONITOR");
      track.addEventListener("ended", onEnded);
      track.addEventListener("mute", onMute);
      offs.push(() => {
        track.removeEventListener("ended", onEnded);
        track.removeEventListener("mute", onMute);
      });
    };
    const cam = proctor.camera;
    watch(cam?.getVideoTracks()[0], "camera_disconnected", "Camera");
    watch(cam?.getAudioTracks()[0], "microphone_disconnected", "Microphone");
    watch(proctor.screen?.getVideoTracks()[0], "screen_capture_stopped", "Screen sharing");
    if (cam && cam.getAudioTracks().length === 0) {
      void recordViolation("microphone_disconnected", "No microphone is active for this assessment.", "HIGH", "DEVICE_MONITOR");
    }
    return () => offs.forEach((off) => off());
  }, [isDisqualified, proctor.camera, proctor.screen, recordViolation]);

  // Hardware ports (local Port Monitor on 127.0.0.1:4899, or the browser's multi-screen signal).
  usePortMonitorGuard({
    enabled: !isDisqualified,
    onViolation: (eventType, description, severity, source) => recordViolation(eventType, description, severity, source),
  });

  // Exam mode: hide the portal header/footer while the assessment runs.
  useEffect(() => {
    document.body.classList.add("exam-mode");
    return () => document.body.classList.remove("exam-mode");
  }, []);

  // Full screen is required for the whole assessment (where the browser supports it).
  const fullscreenSupported = typeof document !== "undefined" && Boolean(document.fullscreenEnabled);
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  // Window Focus & Browser Tab Tracking
  useEffect(() => {
    const handleBlur = () => {
      if (!finished.current && !isDisqualified) {
        void recordViolation(
          "window_blur",
          "Window focus lost: Candidate switched to another application or window",
          "HIGH",
          "BROWSER_FOCUS"
        );
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden" && !finished.current && !isDisqualified) {
        void recordViolation(
          "tab_hidden",
          "Browser tab hidden: Candidate switched browser tab or minimized examination window",
          "HIGH",
          "BROWSER_FOCUS"
        );
      }
    };

    const handleFullscreen = () => {
      if (!document.fullscreenElement && !finished.current && !isDisqualified) {
        recordViolation("fullscreen_exit", "Left full-screen mode during the assessment.", "CRITICAL", "BROWSER_FOCUS");
      }
    };
    const handleClipboard = (e: ClipboardEvent) => {
      if (finished.current || isDisqualified) return;
      e.preventDefault();
      void recordViolation(e.type, `Clipboard ${e.type} was attempted during the assessment.`, "MEDIUM", "BROWSER_FOCUS");
    };

    window.addEventListener("blur", handleBlur);
    document.addEventListener("visibilitychange", handleVisibility);
    document.addEventListener("fullscreenchange", handleFullscreen);
    document.addEventListener("copy", handleClipboard);
    document.addEventListener("paste", handleClipboard);
    return () => {
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("visibilitychange", handleVisibility);
      document.removeEventListener("fullscreenchange", handleFullscreen);
      document.removeEventListener("copy", handleClipboard);
      document.removeEventListener("paste", handleClipboard);
    };
  }, [isDisqualified, recordViolation]);

  const flushAnswers = useCallback(async () => {
    const batch = pending.current;
    pending.current = {};
    if (Object.keys(batch).length === 0) return;
    setSaving(true);
    await saveAnswers(tenant.slug, attempt.id, batch).catch(() => Object.assign(pending.current, batch));
    setSaving(false);
  }, [attempt.id, tenant.slug]);

  const finish = useCallback(async () => {
    if (finished.current) return;
    finished.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      await flushAnswers();
      const res = await fetch(`/api/t/${tenant.slug}/workflow/applications/${applicationId}/round1/submit`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({ attemptId: attempt.id, answers }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        const errObj = data?.error;
        const msg =
          (typeof errObj === "object" && errObj !== null ? errObj.message || errObj.code : undefined) ||
          data?.message ||
          (typeof errObj === "string" ? errObj : undefined) ||
          `Assessment submission failed (HTTP ${res.status}). Your answers are preserved — please retry.`;
        setSubmitError(msg);
        setReviewMode(true);
        finished.current = false;
        setSubmitting(false);
        return;
      }

      const resultPayload: Round1SubmissionResult = {
        autoScore: typeof data.autoScore === "number" ? data.autoScore : undefined,
        earnedMarks: typeof data.earnedMarks === "number" ? data.earnedMarks : data.earnedPoints,
        totalMarks: typeof data.totalMarks === "number" ? data.totalMarks : data.totalPoints,
        totalQuestions: typeof data.totalQuestions === "number" ? data.totalQuestions : attempt.questions.length,
        answeredCount: typeof data.answeredCount === "number" ? data.answeredCount : undefined,
        unansweredCount: typeof data.unansweredCount === "number" ? data.unansweredCount : undefined,
        correctCount: typeof data.correctCount === "number" ? data.correctCount : undefined,
        wrongCount: typeof data.wrongCount === "number" ? data.wrongCount : undefined,
        passedRound1: typeof data.passedRound1 === "boolean" ? data.passedRound1 : undefined,
        requiredScore: typeof data.requiredScore === "number" ? data.requiredScore : undefined,
        stage: typeof data.stage === "string" ? data.stage : undefined,
        holdReason: typeof data.holdReason === "string" ? data.holdReason : null,
        questionReviews: Array.isArray(data.questionReviews) ? data.questionReviews : undefined,
        disqualified: isDisqualified,
      };

      await proctoringLab.stop();
      await proctor.stop();
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setSubmitting(false);
      onDone(resultPayload);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? `Submission error: ${err.message}. Your answers are preserved — please retry.`
          : "Network error while submitting assessment. Your answers are preserved — please retry.";
      setSubmitError(msg);
      setReviewMode(true);
      finished.current = false;
      setSubmitting(false);
    }
  }, [answers, applicationId, attempt.id, attempt.questions, flushAnswers, isDisqualified, onDone, proctor, proctoringLab, tenant.slug]);

  const finishRef = useRef(finish);
  finishRef.current = finish;

  useEffect(() => {
    if (isDisqualified) return;
    const id = window.setInterval(() => {
      setLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          void finishRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isDisqualified]);

  const set = (qid: string, v: number[] | string) => {
    if (isDisqualified) return;
    setAnswers((a) => ({ ...a, [qid]: v }));
    pending.current[qid] = v;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void flushAnswers(), 800);
  };

  const toggleFlag = (qid: string) => {
    setFlaggedIds((prev) => (prev.includes(qid) ? prev.filter((id) => id !== qid) : [...prev, qid]));
  };

  const formatAnswerPreview = (question: AttemptDto["questions"][number], val: number[] | string | undefined) => {
    if (question.type === "TEXT") {
      const text = typeof val === "string" ? val.trim() : "";
      return text ? (text.length > 120 ? `${text.slice(0, 120)}...` : text) : "Unanswered";
    }
    if (Array.isArray(val) && val.length > 0) {
      return val.map((idx) => question.options[idx] ?? `Option ${idx + 1}`).join(", ");
    }
    return "Unanswered";
  };

  // DISQUALIFICATION / ON HOLD VIEW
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
              Assessment On Hold
            </h1>
            <p className="text-slate-600 text-sm sm:text-base max-w-md mx-auto leading-relaxed">
              Your assessment has been paused due to {alertCount} warning alerts for policy violations. Please contact the
              recruitment team for further assistance.
            </p>
          </div>

          <div className="w-full max-w-md border-t border-slate-200/90 my-1" />

          <Link
            to={`/${tenant.slug}/applications/${applicationId}`}
            className="inline-flex items-center gap-2 rounded-full bg-[#0d2366] hover:bg-[#091a4d] text-white font-semibold px-7 py-3 text-sm shadow-sm no-underline transition-colors"
          >
            <ChevronLeft size={16} />
            <span>Return to Portal</span>
          </Link>
        </div>
      </div>
    );
  }

  const q = attempt.questions[i]!;
  const isQuestionAnswered = (question: AttemptDto["questions"][number]) => {
    const v = answers[question.id];
    return question.type === "TEXT"
      ? typeof v === "string" && v.trim().length > 0
      : Array.isArray(v) && v.length > 0;
  };
  const findNextUnansweredIndex = (fromIndex: number): number => {
    const total = attempt.questions.length;
    for (let idx = fromIndex + 1; idx < total; idx++) {
      const candidateQ = attempt.questions[idx];
      if (candidateQ && !isQuestionAnswered(candidateQ)) return idx;
    }
    for (let idx = 0; idx < fromIndex; idx++) {
      const candidateQ = attempt.questions[idx];
      if (candidateQ && !isQuestionAnswered(candidateQ)) return idx;
    }
    return -1;
  };
  const nextUnansweredIdx = findNextUnansweredIndex(i);
  const unanswered = attempt.questions.filter((x) => !isQuestionAnswered(x)).length;
  const mm = Math.max(0, Math.floor(left / 60));
  const ss = Math.max(0, Math.floor(left % 60));
  const value = answers[q.id];

  return (
    <div className="flex flex-col gap-5">
      {/* Sticky Proctoring & Timer Header Bar */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink px-5 py-3 text-white shadow-md">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#E5484D]" />
            <span className="font-semibold">Proctoring Telemetry Active</span>
          </span>
          <span className="text-white/40">|</span>
          <span className="text-xs text-white/80">{saving ? t("assessment.saving") : t("assessment.saved")}</span>
        </div>

        {/* Live Violation Meter Banner */}
        <div className="flex items-center gap-3">
          <div
            className={clsx(
              "flex items-center gap-2 px-3 py-1 rounded-xl text-xs font-bold transition-all",
              violationReports.length === 0
                ? "bg-teal-500/20 text-teal-300 border border-teal-500/40"
                : violationReports.length >= 4
                  ? "bg-rose-500/30 text-rose-200 border border-rose-500 animate-pulse"
                  : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
            )}
          >
            <Shield size={14} />
            <span>
              {violationReports.length === 0
                ? "Integrity: Clean (0 / 5 Reports)"
                : `Warning: ${violationReports.length} / 5 Incident Reports`}
            </span>
          </div>

          <span
            className="font-display text-xl font-bold tabular-nums text-white"
            aria-live="off"
            aria-label={t("assessment.timeLeft")}
          >
            {`${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`}
          </span>
        </div>
      </div>

      {fullscreenSupported && !isFullscreen && !submitting &&
        createPortal(
          <div className="fixed inset-0 z-[9997] flex items-center justify-center bg-[#0f1b3d]/85 p-6 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl space-y-3">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                <Alert size={20} />
              </span>
              <h2 className="text-lg font-bold text-ink">Full screen is required</h2>
              <p className="text-sm text-ink-muted">
                Leaving full screen is recorded as a proctoring alert. Return to full screen to continue your assessment.
              </p>
              <Button
                className="w-full"
                onClick={() => void document.documentElement.requestFullscreen().catch(() => undefined)}
              >
                {t("assessment.returnFullscreen")}
              </Button>
            </div>
          </div>,
          document.body,
        )}

      {proctor.screenWarning && <Notice tone="warn">{t("assessment.shareWholeScreen")}</Notice>}

      <div className="flex flex-wrap items-start gap-6">
        {/* Main Question / Review Panel */}
        <section className="card flex min-w-0 flex-[999_1_560px] flex-col gap-5 md:p-8" aria-labelledby="q-h">
          {reviewMode ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft pb-3">
                <div>
                  <span className="label-caps">Final Review</span>
                  <h2 id="q-h" className="mt-1 text-xl font-bold text-ink">
                    Review Your Answers Before Submitting
                  </h2>
                </div>
                <Button variant="ghost" disabled={submitting} onClick={() => setReviewMode(false)}>
                  Back to Questions
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-line bg-canvas p-3">
                  <div className="text-[11px] font-semibold text-ink-muted">Total Questions</div>
                  <div className="mt-0.5 text-lg font-bold text-ink">{attempt.questions.length}</div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <div className="text-[11px] font-semibold text-emerald-700">Answered</div>
                  <div className="mt-0.5 text-lg font-bold text-emerald-800">
                    {attempt.questions.length - unanswered}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <div className="text-[11px] font-semibold text-amber-800">Unanswered</div>
                  <div className="mt-0.5 text-lg font-bold text-amber-900">{unanswered}</div>
                </div>
                <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
                  <div className="text-[11px] font-semibold text-[#007EA7]">Flagged</div>
                  <div className="mt-0.5 text-lg font-bold text-[#0B1B48]">{flaggedIds.length}</div>
                </div>
              </div>

              {unanswered > 0 && (
                <Notice tone="warn">
                  {t("assessment.unanswered", { count: unanswered })} Click any unanswered question below to jump back and
                  complete it, or submit as-is if you are ready.
                </Notice>
              )}

              <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                {attempt.questions.map((item, idx) => {
                  const ansVal = answers[item.id];
                  const isAnswered =
                    ansVal !== undefined && (Array.isArray(ansVal) ? ansVal.length > 0 : ansVal.trim() !== "");
                  const isFlagged = flaggedIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setI(idx);
                        setReviewMode(false);
                      }}
                      className={clsx(
                        "w-full rounded-xl border p-3.5 text-left transition hover:border-brand",
                        !isAnswered
                          ? "border-amber-200 bg-amber-50/40"
                          : isFlagged
                            ? "border-sky-200 bg-sky-50/30"
                            : "border-line bg-white",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-ink">Question {idx + 1}</span>
                        <div className="flex items-center gap-2">
                          {isFlagged && (
                            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-[#007EA7]">
                              Flagged
                            </span>
                          )}
                          <span
                            className={clsx(
                              "rounded-full px-2 py-0.5 text-[10px] font-bold",
                              isAnswered ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800",
                            )}
                          >
                            {isAnswered ? "Answered" : "Unanswered"}
                          </span>
                          <span className="text-[11px] font-semibold text-brand">Edit →</span>
                        </div>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs font-medium text-ink">{item.prompt}</p>
                      <p className="mt-1 text-[11px] text-ink-muted">
                        Selected: <strong className="text-ink-2">{formatAnswerPreview(item, ansVal)}</strong>
                      </p>
                    </button>
                  );
                })}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  {submitError}
                </div>
              )}
              <InlineError error={submit.error} />

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-5">
                <Button variant="ghost" disabled={submitting} onClick={() => setReviewMode(false)}>
                  Back to Questions
                </Button>
                <Button
                  loading={submitting || submit.isPending}
                  disabled={submitting || submit.isPending}
                  onClick={() => void finish()}
                >
                  {submitError ? "Retry Submit Assessment" : "Submit Assessment"}
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-line-soft pb-3">
                <span className="label-caps">
                  {t("assessment.questionN", { n: i + 1, total: attempt.questions.length })}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggleFlag(q.id)}
                    className={clsx(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition",
                      flaggedIds.includes(q.id)
                        ? "border-sky-300 bg-sky-50 text-[#007EA7]"
                        : "border-line bg-white text-ink-muted hover:text-ink",
                    )}
                  >
                    {flaggedIds.includes(q.id) ? "Flagged for Review" : "Flag for Review"}
                  </button>
                  <span className="text-xs text-ink-muted">Single Answer Required</span>
                </div>
              </div>

              <h2 id="q-h" className="whitespace-pre-line font-sans text-lg font-semibold leading-relaxed tracking-normal">
                {q.prompt}
              </h2>

              {q.type === "TEXT" ? (
                <textarea
                  aria-labelledby="q-h"
                  rows={8}
                  className="rounded-xl border border-line-2 p-3.5 text-[15px] leading-relaxed focus:border-brand focus:outline-none"
                  placeholder={t("assessment.typeAnswer")}
                  value={typeof value === "string" ? value : ""}
                  onChange={(e) => set(q.id, e.target.value)}
                />
              ) : (
                <fieldset className="flex flex-col gap-2.5">
                  <legend className="mb-1 text-[13px] text-ink-muted">
                    {q.type === "SINGLE_CHOICE" ? t("assessment.chooseOne") : t("assessment.chooseMany")}
                  </legend>
                  {q.options.map((opt, idx) => {
                    const chosen = Array.isArray(value) && value.includes(idx);
                    const letter = String.fromCharCode(65 + idx);
                    return (
                      <label
                        key={idx}
                        className={clsx(
                          "flex min-h-[58px] cursor-pointer items-center gap-3.5 rounded-[18px] border-[1.5px] px-4 py-3 text-[15px] transition-all hover:-translate-y-0.5 hover:border-[#1a77a7]",
                          chosen
                            ? "border-[#1a77a7] bg-[#eaf4f9] shadow-[0_0_0_3px_#d3e8f2]"
                            : "border-[#d3dae5] bg-white"
                        )}
                      >
                        <input
                          type={q.type === "SINGLE_CHOICE" ? "radio" : "checkbox"}
                          name={q.id}
                          className="sr-only"
                          checked={chosen}
                          onChange={() => {
                            const cur = Array.isArray(value) ? value : [];
                            set(q.id, q.type === "SINGLE_CHOICE" ? [idx] : chosen ? cur.filter((x) => x !== idx) : [...cur, idx]);
                          }}
                        />
                        <span
                          className={clsx(
                            "grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[12px] text-[13px] font-extrabold",
                            chosen ? "bg-[#1a77a7] text-white" : "bg-[#eaf4f9] text-[#146592]",
                          )}
                        >
                          {letter}
                        </span>
                        <span className="font-medium leading-snug text-[#0f1b3d]">{opt}</span>
                      </label>
                    );
                  })}
                </fieldset>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-5">
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    disabled={i === 0}
                    onClick={() => {
                      if (q.id) setVisitedIds((prev) => (prev.includes(q.id) ? prev : [...prev, q.id]));
                      setI(i - 1);
                    }}
                  >
                    {t("assessment.prev")}
                  </Button>
                  <button
                    type="button"
                    onClick={() => set(q.id, q.type === "TEXT" ? "" : [])}
                    className="text-xs font-semibold text-[#5d6985] underline underline-offset-4 hover:text-[#0f1b3d] px-2 py-1 cursor-pointer"
                  >
                    Clear response
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (q.id) setVisitedIds((prev) => (prev.includes(q.id) ? prev : [...prev, q.id]));
                      if (flaggedIds.includes(q.id)) {
                        setFlaggedIds((prev) => prev.filter((id) => id !== q.id));
                      } else {
                        setFlaggedIds((prev) => [...prev, q.id]);
                        if (i < attempt.questions.length - 1) setI(i + 1);
                        else setReviewMode(true);
                      }
                    }}
                  >
                    {flaggedIds.includes(q.id) ? "Unmark" : "Mark for review & next"}
                  </Button>
                  {nextUnansweredIdx !== -1 || i < attempt.questions.length - 1 ? (
                    <Button
                      onClick={() => {
                        if (q.id) setVisitedIds((prev) => (prev.includes(q.id) ? prev : [...prev, q.id]));
                        if (nextUnansweredIdx !== -1) {
                          setI(nextUnansweredIdx);
                        } else {
                          setI(i + 1);
                        }
                      }}
                    >
                      Save &amp; next
                    </Button>
                  ) : (
                    <Button
                      onClick={() => {
                        if (q.id) setVisitedIds((prev) => (prev.includes(q.id) ? prev : [...prev, q.id]));
                        setReviewMode(true);
                      }}
                    >
                      Save &amp; preview
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </section>

        {/* Sidebar: Navigation + Talentra Assess AI Real-Time Telemetry */}
        <aside className="flex flex-[1_1_280px] flex-col gap-4">
          {/* Camera & screen card (v19 .camc) */}
          <section className="card flex flex-col gap-3 p-3.5 rounded-[20px]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold text-[13.5px] text-[#0f1b3d]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1b9ab8]" />
                <span>Camera &amp; screen</span>
              </span>
              <span className="rounded-full bg-[#eaf4f9] text-[#146592] text-[12px] font-bold px-2.5 py-0.5">
                {proctor.checks.screen === "ok" ? "Shared" : "Active"}
              </span>
            </div>

            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[12px] bg-[#0f1b3d]">
              <video ref={camPreviewRef} autoPlay muted playsInline className="h-full w-full object-cover scale-x-[-1]" />
              {!proctor.camera && (
                <div className="absolute inset-0 flex items-center justify-center text-[11px] text-slate-300">
                  Camera feed initializing...
                </div>
              )}
              <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#0f1b3d]/85 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-[#ff6b63]" />
                Live
              </span>
            </div>
          </section>

          <nav className="card flex flex-col gap-3 rounded-[22px]" aria-label={t("assessment.questionNav")}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm text-[#0f1b3d]">Your questions</span>
              <span className="text-xs text-[#5d6985]">
                <b className="text-[#0f1b3d]">{attempt.questions.length - unanswered} of {attempt.questions.length}</b> answered
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[#e3e8ef] overflow-hidden">
              <div
                className="h-full bg-[#0f7a55] transition-all duration-300"
                style={{ width: `${attempt.questions.length > 0 ? Math.round(((attempt.questions.length - unanswered) / attempt.questions.length) * 100) : 0}%` }}
              />
            </div>
            <div className="grid grid-cols-5 gap-2 pt-1">
              {attempt.questions.map((x, idx) => {
                const a = answers[x.id];
                const done = a !== undefined && (Array.isArray(a) ? a.length > 0 : a !== "");
                const isFlagged = flaggedIds.includes(x.id);
                const isCurrent = !reviewMode && idx === i;
                const isVisited = visitedIds.includes(x.id);
                const statusCls = isFlagged
                  ? done
                    ? "am"
                    : "m"
                  : done
                    ? "a"
                    : isVisited && !isCurrent
                      ? "s"
                      : "";
                return (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => {
                      const curId = attempt.questions[i]?.id;
                      if (curId) setVisitedIds((prev) => (prev.includes(curId) ? prev : [...prev, curId]));
                      setI(idx);
                      setReviewMode(false);
                    }}
                    aria-current={isCurrent ? "step" : undefined}
                    className={clsx("v19-qd", statusCls, isCurrent && "cur")}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            {(() => {
              let aCnt = 0;
              let sCnt = 0;
              let mCnt = 0;
              let amCnt = 0;
              attempt.questions.forEach((x, idx) => {
                const a = answers[x.id];
                const done = a !== undefined && (Array.isArray(a) ? a.length > 0 : a !== "");
                const isFlagged = flaggedIds.includes(x.id);
                const isCurrent = !reviewMode && idx === i;
                if (isFlagged && done) amCnt++;
                else if (isFlagged) mCnt++;
                else if (done) aCnt++;
                else if (visitedIds.includes(x.id) && !isCurrent) sCnt++;
              });
              return (
                <ul className="grid grid-cols-2 gap-2 border-t border-[#e3e8ef] pt-3 text-[12px] text-[#5d6985]">
                  <li className="flex items-center gap-2"><span className="v19-qd a !w-7 !h-7 !text-[11px]">{aCnt}</span>Answered</li>
                  <li className="flex items-center gap-2"><span className="v19-qd s !w-7 !h-7 !text-[11px]">{sCnt}</span>Skipped</li>
                  <li className="flex items-center gap-2"><span className="v19-qd m !w-7 !h-7 !text-[11px]">{mCnt}</span>Marked</li>
                  <li className="flex items-center gap-2"><span className="v19-qd am !w-7 !h-7 !text-[11px]">{amCnt}</span>Answered &amp; marked</li>
                </ul>
              );
            })()}
            <Button
              variant="primary"
              onClick={() => setReviewMode(true)}
              className="w-full text-xs font-bold mt-1"
            >
              Preview &amp; submit ({attempt.questions.length - unanswered}/{attempt.questions.length})
            </Button>
          </nav>
        </aside>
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

      {(activeWarningToast || softWarningBanner || clientVision.noPersonAlert) &&
        createPortal(
          <div
            role="alert"
            aria-live="assertive"
            className="fixed bottom-4 left-4 z-[9998] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2"
          >
            {clientVision.noPersonAlert && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 shadow-lg">
                <Alert size={15} className="shrink-0 text-rose-600" />
                <span>{clientVision.noPersonAlert}</span>
              </div>
            )}
            {softWarningBanner && !activeWarningToast && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 shadow-lg">
                <Alert size={15} className="shrink-0 text-amber-600" />
                <span>{softWarningBanner}</span>
              </div>
            )}
            {activeWarningToast && (
              <div
                className={clsx(
                  "rounded-2xl border bg-white p-4 shadow-2xl animate-in fade-in slide-in-from-bottom-4",
                  activeWarningToast.severity === "MEDIUM" ? "border-amber-300" : "border-rose-300",
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={clsx(
                      "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                      activeWarningToast.severity === "MEDIUM" ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700",
                    )}
                  >
                    <Alert size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={clsx(
                        "text-xs font-bold uppercase tracking-wide",
                        activeWarningToast.severity === "MEDIUM" ? "text-amber-800" : "text-rose-800",
                      )}
                    >
                      {activeWarningToast.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-2">{activeWarningToast.message}</p>
                    <p className="mt-1.5 text-[11px] font-semibold text-ink-muted">
                      Alerts: {Math.min(violationReports.length, MAX_ALERTS)}/{MAX_ALERTS} — the assessment stops at {MAX_ALERTS}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveWarningToast(null)}
                    className="text-xs font-semibold text-ink-muted hover:text-ink"
                    aria-label="Dismiss"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}