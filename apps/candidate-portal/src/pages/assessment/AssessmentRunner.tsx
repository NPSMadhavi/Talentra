import { saveAnswers, useSubmitAttempt } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { InlineError, Notice } from "@/components/ui/feedback";
import { Alert, Check, ChevronLeft, Shield } from "@/components/ui/icons";
import type { useProctoring } from "@/hooks/useProctoring";
import { useProctoringLab } from "@/hooks/useProctoringLab";
import { useClientVisionProctor } from "@/hooks/useClientVisionProctor";
import { shouldAcceptViolation } from "@/lib/proctoringRules";
import { GazeCalibrationModal } from "@/components/proctoring/ProctoringLabPanel";
import { sendEmailNotification } from "@/lib/emailService";
import { pushSharedAdminState } from "@/lib/sharedStateSync";
import type { AttemptDto } from "@verity/shared";
import { clsx } from "clsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export interface ProctoringViolationReport {
  id: string;
  incidentNumber: number;
  eventType: string;
  description: string;
  timestamp: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  source: "PORT_MONITOR" | "BROWSER_FOCUS" | "VISION_AI" | "DISPLAY_GUARD";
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

/** The timed, proctored question runner with live 5-violation auto-rejection rule. */
export function AssessmentRunner({
  attempt,
  onDone,
  proctor,
  candidateId = "cmwssnj7e0003vnvsanhlfhqg",
  candidateName = "praveen Nobi",
  candidateEmail = "netopsysai@gmail.com",
  jobTitle = "Ai Ml",
  portMonitorOnline = false,
  labSessionId = null,
  labCalibrated = false,
}: {
  attempt: AttemptDto;
  onDone: (result?: Round1SubmissionResult) => void;
  proctor: ReturnType<typeof useProctoring>;
  candidateId?: string;
  candidateName?: string;
  candidateEmail?: string;
  jobTitle?: string;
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
  const [violationReports, setViolationReports] = useState<ProctoringViolationReport[]>(() => {
    try {
      const saved = localStorage.getItem(`bh_proctoring_reports_${candidateId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });
  const [isDisqualified, setIsDisqualified] = useState(() => violationReports.length >= 5);
  const [hardwareState, setHardwareState] = useState<{
    power: string;
    usbCount: number;
    displaysCount: number;
    isOnline: boolean;
  }>({
    power: "AC Power Connected",
    usbCount: 0,
    displaysCount: 1,
    isOnline: portMonitorOnline,
  });

  const lastViolationTime = useRef<number>(0);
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

  // Core Violation Recorder & 5-Major-Alert Termination Rule
  const recordViolation = useCallback(
    async (
      eventType: string,
      description: string,
      severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" = "HIGH",
      source: ProctoringViolationReport["source"] = "BROWSER_FOCUS"
    ) => {
      if (finished.current) return;

      // Enforce per-category episode cooldowns across both client Vision AI & backend Proctoring Lab
      const now = Date.now();
      if (now - lastViolationTime.current < 1200) return;
      if (!shouldAcceptViolation(lastCategoryAlertAtRef.current, eventType, now)) return;
      lastViolationTime.current = now;

      const normType = eventType.toUpperCase();
      // Rule 7: Bundle 5 eye gaze warnings into 1 main alert (and reset counter)
      if (normType.includes("GAZE")) {
        gazeWarnCountRef.current += 1;
        if (gazeWarnCountRef.current < 5) {
          const msg = `Eye Gaze Warning ${gazeWarnCountRef.current}/5: Keep your eyes on the exam screen.`;
          setSoftWarningBanner(msg);
          showWarningToast("Gaze Warning", msg, "MEDIUM");
          window.setTimeout(() => setSoftWarningBanner(null), 4000);
          return;
        }
        gazeWarnCountRef.current = 0;
        description = `Repeated Eye Gaze Deviation (5 warnings bundled): ${description}`;
        severity = "CRITICAL";
      }

      // Rule 8: Bundle 5 head movement warnings into 1 main alert (and reset counter)
      if (normType.includes("HEAD")) {
        headWarnCountRef.current += 1;
        if (headWarnCountRef.current < 5) {
          const msg = `Head Movement Warning ${headWarnCountRef.current}/5: Keep your head centered.`;
          setSoftWarningBanner(msg);
          showWarningToast("Head Movement Warning", msg, "MEDIUM");
          window.setTimeout(() => setSoftWarningBanner(null), 4000);
          return;
        }
        headWarnCountRef.current = 0;
        description = `Repeated Head Movement (5 warnings bundled): ${description}`;
        severity = "CRITICAL";
      }

      setViolationReports((prev) => {
        if (prev.length >= 5) return prev;
        const newIncidentNum = prev.length + 1;
        showWarningToast(
          `Proctoring Alert ${newIncidentNum}/5 (${eventType.replaceAll("_", " ")})`,
          description,
          newIncidentNum >= 5 ? "CRITICAL" : severity,
        );
        const newReport: ProctoringViolationReport = {
          id: `rep-${newIncidentNum}-${Date.now()}`,
          incidentNumber: newIncidentNum,
          eventType,
          description,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          severity: newIncidentNum >= 5 ? "CRITICAL" : severity,
          source,
        };

        const updated = [...prev, newReport];
        localStorage.setItem(`bh_proctoring_reports_${candidateId}`, JSON.stringify(updated));

        // Sync with interviewer's assessment queue session in localStorage
        try {
          const raw = localStorage.getItem("bh_assessment_sessions");
          let sessions: any[] = raw ? JSON.parse(raw) : [];
          let target = sessions.find((s) => s.candidateId === candidateId || s.candidateName === candidateName);
          const auditEvent = {
            time: newReport.timestamp,
            event: `[Talentra Assess AI Alert #${newIncidentNum}] ${description} (${source})`,
            tone: (newIncidentNum >= 5 ? "danger" : "warn") as any,
          };
          if (target) {
            target.auditTrail = [...(target.auditTrail || []), auditEvent];
            target.riskScore = Math.min(100, (target.riskScore || 10) + 18);
            target.riskLevel = newIncidentNum >= 3 ? "HIGH" : "LOW";
            if (newIncidentNum >= 5) {
              target.status = "FLAGGED_REVIEW";
              target.adjudication = "FAIL";
            }
          } else {
            sessions.unshift({
              id: `assess-${Date.now()}`,
              candidateId,
              candidateName,
              jobTitle,
              assessmentTitle: "Technical Assessment (Proctored)",
              mode: "HIGHER_ASSURANCE",
              invitedAt: "Just now",
              expiresIn: "48 hours remaining",
              systemTest: { consent: true, webcam: true, screenShare: true, audio: true, networkLatency: "24ms" },
              durationMins: 45,
              autosaveCheckpoints: 1,
              status: newIncidentNum >= 5 ? "FLAGGED_REVIEW" : "IN_PROGRESS",
              adjudication: newIncidentNum >= 5 ? "FAIL" : undefined,
              aiSignals: {
                faceVisibilityPct: Math.max(50, 95 - newIncidentNum * 9),
                extraPersonsCount: 0,
                phoneDetected: false,
                monitorCount: 1,
                focusLossCount: newIncidentNum,
                interruptionsCount: newIncidentNum,
              },
              riskScore: Math.min(100, newIncidentNum * 20),
              riskLevel: newIncidentNum >= 3 ? "HIGH" : "LOW",
              auditTrail: [auditEvent],
            });
          }
          localStorage.setItem("bh_assessment_sessions", JSON.stringify(sessions));
        } catch (e) {
          console.warn("Session sync note:", e);
        }

        // Post telemetry to backend
        void fetch(`/api/t/${tenant.slug}/proctoring/telemetry`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
          body: JSON.stringify({
            candidateId,
            candidateName,
            candidateEmail,
            jobTitle,
            eventType,
            description,
            severity: newIncidentNum >= 5 ? "CRITICAL" : severity,
            violationCount: newIncidentNum,
            hardwareSnapshot: hardwareState,
            evidenceData: { incidentNumber: newIncidentNum, source, timestamp: newReport.timestamp },
          }),
        }).catch(() => undefined);

        // Terminate exam on 5th major proctoring alert
        if (newIncidentNum >= 5) {
          setIsDisqualified(true);
        }

        return updated;
      });
    },
    [candidateEmail, candidateId, candidateName, hardwareState, jobTitle, tenant.slug]
  );

  const proctoringLab = useProctoringLab({
    roundLabel: "Round 1 (MCQ)",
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

  useEffect(() => {
    if (isDisqualified || violationReports.length >= 5) {
      finished.current = true;
      const holdReasonMsg = `Assessment automatically placed ON HOLD after 5 proctoring alerts: ${violationReports.map((v) => v.description).join(" | ")}`;
      try {
        localStorage.setItem(`bh_assessment_disqualified_${candidateId}`, "1");
        const rawApps = localStorage.getItem("bh_admin_applications");
        if (rawApps) {
          const apps = JSON.parse(rawApps);
          if (Array.isArray(apps)) {
            const updated = apps.map((a: any) =>
              a.id === candidateId
                ? {
                    ...a,
                    stage: "ON_HOLD",
                    holdReason: holdReasonMsg,
                    proctoringReports: violationReports,
                    assessmentTerminated: true,
                  }
                : a
            );
            localStorage.setItem("bh_admin_applications", JSON.stringify(updated));
            void pushSharedAdminState(tenant.slug, { bh_admin_applications: updated });
          }
        }
      } catch { }
      void proctoringLab.stop();
      void proctor.stop();
      void fetch(`/api/t/${tenant.slug}/workflow/applications/${candidateId}/round1/hold`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        credentials: "include",
        body: JSON.stringify({
          holdReason: holdReasonMsg,
          proctoringReports: violationReports,
        }),
      }).catch(() => undefined);
    }
  }, [isDisqualified, violationReports, candidateId, tenant.slug]);

  // Poll Python Port Monitor on Port 4899
  const lastHwAlertAtRef = useRef<number>(0);
  useEffect(() => {
    let active = true;
    let interval: ReturnType<typeof setInterval> | undefined;
    const checkPortMonitor = async () => {
      try {
        const res = await fetch("http://127.0.0.1:4899/status", { signal: AbortSignal.timeout(1500) });
        if (res.ok && active) {
          const data = await res.json();
          setHardwareState({
            power: data.power?.label || "AC Power Connected",
            usbCount: data.usb?.count || 0,
            displaysCount: data.displays?.count || 1,
            isOnline: true,
          });

          const externalPorts: Array<{ category: string; label: string }> = Array.isArray(data.externalDataPorts)
            ? data.externalDataPorts
            : [];
          const hasDataPort =
            data.portsClear === false ||
            externalPorts.length > 0 ||
            (data.usb?.count || 0) > 0 ||
            Boolean(data.power?.dataCapable) ||
            Boolean(data.displays?.multiDisplayDetected);

          if (hasDataPort && Date.now() - lastHwAlertAtRef.current > 15000) {
            lastHwAlertAtRef.current = Date.now();
            const firstLabel =
              externalPorts[0]?.label ||
              (data.power?.dataCapable
                ? "USB Type-C data-capable power cable detected"
                : data.displays?.multiDisplayDetected
                  ? "Secondary display / HDMI connection detected by OS port monitor"
                  : `External USB / data port detected (${data.usb?.count || 1} device)`);
            const eventType = data.power?.dataCapable
              ? "usbc_data_power_cable_detected"
              : data.displays?.multiDisplayDetected
                ? "multi_display_detected"
                : "external_data_port_detected";
            void recordViolation(
              eventType,
              `Hardware Port Alert: ${firstLabel}. Remove all external data-transfer ports immediately.`,
              "CRITICAL",
              "PORT_MONITOR"
            );
          }
          return;
        }
      } catch {
        // Stop polling localhost:4899 once connection is refused to avoid console spam
        if (interval !== undefined) {
          clearInterval(interval);
          interval = undefined;
        }
        // Fall through to browser-native display/USB port check
      }

      if (!active) return;
      const extendedDisplay = Boolean((window.screen as any)?.isExtended);
      let browserUsbCount = 0;
      try {
        const usbDevices = (navigator as any).usb?.getDevices ? await (navigator as any).usb.getDevices() : [];
        const hidDevices = (navigator as any).hid?.getDevices ? await (navigator as any).hid.getDevices() : [];
        const serialPorts = (navigator as any).serial?.getPorts ? await (navigator as any).serial.getPorts() : [];
        browserUsbCount = (usbDevices?.length || 0) + (hidDevices?.length || 0) + (serialPorts?.length || 0);
      } catch {}

      setHardwareState((prev) => ({
        ...prev,
        isOnline: false,
        displaysCount: extendedDisplay ? 2 : 1,
        usbCount: browserUsbCount,
      }));

      if ((extendedDisplay || browserUsbCount > 0) && Date.now() - lastHwAlertAtRef.current > 15000) {
        lastHwAlertAtRef.current = Date.now();
        void recordViolation(
          extendedDisplay ? "multi_display_detected" : "external_data_port_detected",
          extendedDisplay
            ? "Hardware Port Alert: Extended / secondary display detected. Disconnect external monitors immediately."
            : `Hardware Port Alert: ${browserUsbCount} external USB/Serial device(s) detected.`,
          "CRITICAL",
          extendedDisplay ? "DISPLAY_GUARD" : "PORT_MONITOR",
        );
      }
    };

    checkPortMonitor();
    interval = setInterval(checkPortMonitor, 3000);
    return () => {
      active = false;
      if (interval !== undefined) clearInterval(interval);
    };
  }, [recordViolation]);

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

    window.addEventListener("blur", handleBlur);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("visibilitychange", handleVisibility);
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
      const res = await fetch(`/api/t/${tenant.slug}/workflow/applications/${candidateId}/round1/submit`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify({
          attemptId: attempt.id,
          answers,
          proctoringReports: violationReports,
          disqualified: isDisqualified,
        }),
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
  }, [answers, attempt.questions, candidateId, flushAnswers, isDisqualified, onDone, proctor, proctoringLab, tenant.slug, violationReports]);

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
  if (isDisqualified || violationReports.length >= 5) {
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
            to={`/${tenant.slug}/applications/${candidateId}`}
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
      {clientVision.noPersonAlert && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800 flex items-center gap-2 shadow-xs">
          <Alert size={15} className="text-rose-600 shrink-0" />
          <span>{clientVision.noPersonAlert}</span>
        </div>
      )}
      {softWarningBanner && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 flex items-center gap-2 shadow-xs">
          <Alert size={15} className="text-amber-600 shrink-0" />
          <span>{softWarningBanner}</span>
        </div>
      )}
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

      {!document.fullscreenElement && (
        <Button
          variant="ghost"
          className="self-start text-xs"
          onClick={() => void document.documentElement.requestFullscreen().catch(() => undefined)}
        >
          {t("assessment.returnFullscreen")}
        </Button>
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

      {activeWarningToast && (
        <div
          role="alert"
          className="fixed bottom-5 right-5 z-[9998] w-full max-w-sm rounded-2xl border border-rose-300 bg-white p-4 shadow-2xl animate-in fade-in slide-in-from-bottom-4"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <Alert size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wide text-rose-800">{activeWarningToast.title}</p>
              <p className="mt-0.5 text-xs text-ink-2 leading-relaxed">{activeWarningToast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveWarningToast(null)}
              className="text-xs font-semibold text-ink-muted hover:text-ink"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}