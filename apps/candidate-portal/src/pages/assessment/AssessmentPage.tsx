import { invalidateApplication, useAssessment, useStartAttempt } from "@/api/hooks";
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
import { Round2ProjectWorkspace, type Round2ProjectDto } from "./Round2ProjectWorkspace";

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
  const { appId: rawAppId = "", inviteId: rawInviteId = "" } = useParams();
  const inviteId = rawInviteId || "assess-1";
  const isRound2 = useMemo(() => {
    return (
      rawInviteId.includes("round-2") ||
      rawInviteId.includes("r2") ||
      (typeof window !== "undefined" && window.location.search.includes("round=2"))
    );
  }, [rawInviteId]);

  const appId =
    rawAppId ||
    (rawInviteId.startsWith("r1-") ? rawInviteId.split("-")[1] : "") ||
    (rawInviteId.startsWith("invite-") ? rawInviteId.replace(/^invite-/, "").replace(/-round-.*$/, "") : "") ||
    (() => {
      try {
        const raw = localStorage.getItem("bh_admin_applications");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed[0]?.id) return parsed[0].id;
        }
      } catch { }
      return "cmwssnj7e0003vnvsanhlfhqg";
    })();

  const candidateApp = useMemo(() => {
    try {
      const raw = localStorage.getItem("bh_admin_applications");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.find((a: any) => a.id === appId) || null;
        }
      }
    } catch { }
    return null;
  }, [appId]);

  const q = useAssessment(tenant.slug, inviteId);
  const start = useStartAttempt(tenant.slug, inviteId);
  const proctor = useProctoring(tenant.slug);
  const precheckLab = useProctoringLab({
    roundLabel: isRound2 ? "Round 2 (Coding)" : "Round 1 (MCQ)",
    candidateName: candidateApp?.candidateName || "Candidate",
    manageStopOnUnmount: false,
  });
  const [attempt, setAttempt] = useState<AttemptDto | null>(null);
  const [round2Project, setRound2Project] = useState<Round2ProjectDto | null>(null);
  const [round2Started, setRound2Started] = useState(false);
  const [round2LinkExpired, setRound2LinkExpired] = useState(false);
  const [round2AiReport, setRound2AiReport] = useState<any>(null);
  const [round1ReviewResult, setRound1ReviewResult] = useState<Round1SubmissionResult | null>(null);
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [done, setDone] = useState(false);
  const [systemVerified, setSystemVerified] = useState(false);
  const [adminAdmitted, setAdminAdmitted] = useState(false);

  useEffect(() => {
    const checkAdmitted = () => {
      const cid = candidateApp?.id || appId;
      try {
        if (localStorage.getItem(`bh_exam_admitted_${cid}`) === "1" || candidateApp?.examAdmitted) {
          setAdminAdmitted(true);
          return;
        }
        const rawMap = localStorage.getItem("bh_exam_admitted_map");
        if (rawMap) {
          const map = JSON.parse(rawMap);
          const emailKey = (candidateApp?.email || "").toLowerCase();
          const nameKey = (candidateApp?.candidateName || "").toLowerCase();
          if ((emailKey && map[emailKey]) || (nameKey && map[nameKey])) {
            setAdminAdmitted(true);
            return;
          }
        }
        const rawInts = localStorage.getItem("bh_admin_interviews");
        if (rawInts) {
          const parsed = JSON.parse(rawInts);
          if (Array.isArray(parsed)) {
            const match = parsed.find(
              (it: any) =>
                it.status === "IN_PROGRESS" &&
                (it.candidateId === cid ||
                  (candidateApp?.email && it.candidateEmail?.toLowerCase() === candidateApp.email.toLowerCase()) ||
                  (candidateApp?.candidateName && it.candidateName?.toLowerCase() === candidateApp.candidateName.toLowerCase()))
            );
            if (match) {
              setAdminAdmitted(true);
              return;
            }
          }
        }
      } catch { }
      setAdminAdmitted(false);
    };
    checkAdmitted();
    window.addEventListener("storage", checkAdmitted);
    window.addEventListener("bh_application_updated", checkAdmitted);
    const id = window.setInterval(checkAdmitted, 2000);
    return () => {
      window.removeEventListener("storage", checkAdmitted);
      window.removeEventListener("bh_application_updated", checkAdmitted);
      window.clearInterval(id);
    };
  }, [appId, candidateApp]);

  useEffect(() => {
    const cid = candidateApp?.id || appId;
    let terminated = false;
    try {
      if (localStorage.getItem(`bh_assessment_disqualified_${cid}`) === "1") terminated = true;
      const saved = localStorage.getItem(`bh_proctoring_reports_${cid}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length >= 5) terminated = true;
      }
      if (candidateApp?.assessmentTerminated || candidateApp?.stage === "REJECTED") terminated = true;
    } catch { }
    if (adminAdmitted || terminated) return;
    const roundLabel = isRound2 ? "Round 2: Live Coding" : "Round 1: Technical MCQ";
    try {
      const raw = localStorage.getItem("bh_interview_lobby_notifications");
      const list = raw ? JSON.parse(raw) : [];
      const arr = Array.isArray(list) ? list : [];
      const exists = arr.some((n: any) => n.candidateId === cid && n.roundLabel === roundLabel && !n.admitted);
      if (!exists) {
        const next = [
          {
            id: `lobby-${cid}-${Date.now()}`,
            candidateId: cid,
            candidateName: candidateApp?.candidateName || "Candidate",
            candidateEmail: candidateApp?.email || "",
            jobTitle: candidateApp?.jobTitle || "Assessment",
            roundLabel,
            joinedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            read: false,
            admitted: false,
          },
          ...arr.slice(0, 29),
        ];
        localStorage.setItem("bh_interview_lobby_notifications", JSON.stringify(next));
        window.dispatchEvent(new Event("storage"));
        window.dispatchEvent(new Event("bh_interview_notifications_updated"));
      }
    } catch { }
  }, [adminAdmitted, appId, candidateApp, isRound2]);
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
            if (data.project.status === "SUBMITTED" || data.project.status === "AI_EVALUATION_COMPLETED" || data.project.status === "PASSED" || data.project.status === "REJECTED") {
              setRound2AiReport(data.project.aiReport || null);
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
  }, [appId, isRound2, tenant.slug]);

  useEffect(() => {
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return;
    let active = true;
    let timer: number | undefined;
    const pollPorts = () => {
      fetch("http://127.0.0.1:4899/status")
        .then((r) => r.json())
        .then((data) => {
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
        })
        .catch(() => {
          // Stop polling if the optional local port-monitor agent is not running
          if (timer !== undefined) {
            window.clearInterval(timer);
            timer = undefined;
          }
        });
    };
    pollPorts();
    timer = window.setInterval(pollPorts, 2000);
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (video.current) video.current.srcObject = proctor.camera;
  }, [proctor.camera]);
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
    id: inviteId || (isRound2 ? "assess-round-2" : "assess-1"),
    title: isRound2 && round2Project
      ? `Round 2: ${round2Project.taskSpec.title}`
      : "Assessment",
    description:
      isRound2 && round2Project
        ? round2Project.taskSpec.description
        : "",
    durationMinutes:
      isRound2 && round2Project
        ? round2Project.durationMinutes
        : 45,
    proctored: true,
    topics:
      isRound2 && round2Project
        ? round2Project.taskSpec.requiredTechnologies
        : [],
    questionCount:
      isRound2 && round2Project
        ? round2Project.taskSpec.functionalRequirements?.length || 4
        : 0,
    dueAt:
      (isRound2 && round2Project?.dueAt) ||
      new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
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
    candidateApp?.stage === "ON_HOLD" ||
    candidateApp?.stage === "REJECTED";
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

  const round2UnlockedByAdmin = Boolean(
    isRound2 &&
    (candidateApp?.round2Unlocked ||
      candidateApp?.round2SlotsSent ||
      candidateApp?.round1Passed ||
      candidateApp?.stage === "INTERVIEW")
  );

  if (isRound2 && round2Started && round2Project) {
    return (
      <Round2ProjectWorkspace
        project={round2Project}
        appId={appId}
        candidateName={candidateApp?.candidateName || "Candidate"}
        candidateEmail={candidateApp?.email || ""}
        jobTitle={candidateApp?.jobTitle || "Software Developer"}
        proctor={proctor}
        portMonitorOnline={portMonitorStatus.connected}
        labSessionId={precheckLab.sessionId}
        labCalibrated={precheckLab.calibrated}
        onSubmitted={(res) => {
          setRound2AiReport(res.aiReport || null);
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
        candidateId={candidateApp?.id || appId}
        candidateName={candidateApp?.candidateName || "Candidate"}
        candidateEmail={candidateApp?.email || ""}
        jobTitle={candidateApp?.jobTitle || "Software Developer"}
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
        if (res.ok) {
          const data = await res.json();
          if (data?.project) setRound2Project(data.project);
        }
      } catch { }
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
    <div className="w-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          {back}
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-ink">{inv.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 font-medium text-ink">
              <Clipboard size={13} className="text-ink-muted" />
              {inv.questionCount} questions
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 font-medium text-ink">
              <Clock size={13} className="text-ink-muted" />
              {inv.durationMinutes} min
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 font-medium text-ink">
              <Shield size={13} className="text-ink-muted" />
              {inv.proctored ? "Proctored" : "Standard"}
            </span>
          </div>
        </div>

        {!open && (
          <Pill tone="gray" dot className="px-3 py-1.5 text-xs">
            {t(`assessment.status.${inv.status}`)}
          </Pill>
        )}
      </div>

      {/* 4-Step Horizontal Stepper */}
      {open && (
        <div className="flex items-center justify-between max-w-2xl mx-auto py-1 px-2">
          {[
            { num: 1, label: "Camera", done: cameraOn },
            { num: 2, label: "Screen", done: screenShared },
            { num: 3, label: "Look check", done: lookDone },
            { num: 4, label: "Start", done: false },
          ].map((s, idx, arr) => {
            const isCurrent = activeWizardStep === s.num;
            return (
              <div key={s.num} className="flex items-center flex-1 last:flex-none">
                <div className="flex flex-col items-center gap-1.5">
                  <span
                    className={clsx(
                      "flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold border transition-all",
                      s.done
                        ? "bg-[#007EA7] border-[#007EA7] text-white"
                        : isCurrent
                          ? "bg-white border-2 border-[#007EA7] text-[#007EA7]"
                          : "bg-white border-line text-ink-muted"
                    )}
                  >
                    {s.done ? <Check size={14} /> : s.num}
                  </span>
                  <span
                    className={clsx(
                      "text-[11px]",
                      isCurrent || s.done ? "font-bold text-ink" : "font-medium text-ink-muted"
                    )}
                  >
                    {s.label}
                  </span>
                </div>
                {idx < arr.length - 1 && (
                  <div
                    className={clsx(
                      "h-[2px] flex-1 mx-2 -mt-5 transition-colors",
                      s.done ? "bg-[#007EA7]" : "bg-line"
                    )}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {open && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Main Step Card */}
          <section className="lg:col-span-8 card bg-white border border-line rounded-2xl p-4 sm:p-5 space-y-3.5">
            {inv.proctored && (
              <div className="relative aspect-video md:aspect-[1.95/1] max-h-[440px] w-full overflow-hidden rounded-[20px] bg-[#0f1b3d] border border-[#e3e8ef] flex items-center justify-center">
                {cameraOn ? (
                  <>
                    <video
                      ref={video}
                      autoPlay
                      muted
                      playsInline
                      className="h-full w-full object-cover scale-x-[-1]"
                    />
                    <span className="absolute top-3 left-3 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-bold text-rose-400">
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
                  <div className="text-center space-y-2 text-slate-400">
                    <Video size={26} className="mx-auto text-slate-500" />
                    <p className="text-xs font-medium">Camera is off</p>
                  </div>
                )}
              </div>
            )}

            {/* Step Instructions & Primary Action */}
            {activeWizardStep === 1 && inv.proctored && (
              <div className="space-y-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                    STEP 1 OF 4
                  </span>
                  <p className="text-sm text-ink mt-0.5">
                    Sit facing a light, with your face and shoulders in the frame.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleTurnOnCamera()}
                  className="w-full rounded-xl bg-[#007EA7] hover:opacity-95 text-white font-bold py-3 text-xs flex items-center justify-center gap-2 transition-opacity cursor-pointer"
                >
                  <Video size={15} />
                  <span>Turn on camera</span>
                </button>
              </div>
            )}

            {activeWizardStep === 2 && inv.proctored && (
              <div className="space-y-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                    STEP 2 OF 4
                  </span>
                  <p className="text-sm text-ink mt-0.5">
                    When asked, pick &ldquo;Entire screen&rdquo;. Only this test should be open.
                  </p>
                </div>
                {proctor.screenWarning && <Notice tone="warn">{t("assessment.shareWholeScreen")}</Notice>}
                <button
                  type="button"
                  onClick={() => void handleShareEntireScreen()}
                  className="w-full rounded-xl bg-[#007EA7] hover:opacity-95 text-white font-bold py-3 text-xs flex items-center justify-center gap-2 transition-opacity cursor-pointer"
                >
                  <Monitor size={15} />
                  <span>Share entire screen</span>
                </button>
              </div>
            )}

            {activeWizardStep === 3 && inv.proctored && (
              <div className="space-y-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#146592] block">
                    STEP 3 OF 4 · LOOK CHECK
                  </span>
                  <h2 className="font-display text-lg font-bold text-[#0f1b3d] mt-0.5">
                    Follow the dot with your eyes
                  </h2>
                  <p className="text-sm text-[#5d6985] mt-0.5">
                    This confirms it&apos;s really you taking the test. About 15 seconds.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center rounded-2xl border border-[#e3e8ef] bg-[#f5f7f9] p-4">
                  <svg viewBox="0 0 280 170" className="w-full h-auto rounded-xl bg-white border border-[#e3e8ef]" role="img" aria-label="Dots appear in the centre, then top left, top right, bottom right and bottom left">
                    <path d="M140 85 L30 28 L250 28 L250 142 L30 142" fill="none" stroke="#8b95ad" strokeWidth="2" strokeDasharray="6 6" />
                    {([[140, 85], [30, 28], [250, 28], [250, 142], [30, 142]] as const).map(([cx, cy], idx) => (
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
                <button
                  type="button"
                  onClick={() => void precheckLab.startCalibration()}
                  className="w-full rounded-full bg-gradient-to-r from-[#1a77a7] to-[#146592] hover:opacity-95 text-white font-bold py-3 text-xs flex items-center justify-center gap-2 shadow-[0_6px_16px_rgba(26,119,167,0.28)] transition-opacity cursor-pointer"
                >
                  <span>Start look check</span>
                </button>
              </div>
            )}

            {(activeWizardStep === 4 || !inv.proctored) && (
              <div className="space-y-3.5">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                    STEP 4 OF 4
                  </span>
                  <p className="text-sm text-ink mt-0.5">
                    You&apos;re set. Keep your face in view until you submit.
                  </p>
                </div>

                {inv.proctored && (
                  <Checkbox
                    label="I agree to camera and screen recording during the test, and I'll complete it on my own."
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                  />
                )}

                {inv.proctored && isRound2 && !adminAdmitted && !round2UnlockedByAdmin && (
                  <Notice tone="warn">
                    Waiting for Admin / Examiner to enter &amp; admit you from the Interviews module before you can start the assessment.
                  </Notice>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={
                      !online ||
                      start.isPending ||
                      (inv.proctored &&
                        (!ready ||
                          !agreed ||
                          !singleDisplay ||
                          (isRound2 && !adminAdmitted && !round2UnlockedByAdmin)))
                    }
                    onClick={() => void begin()}
                    className="rounded-xl bg-[#007EA7] hover:opacity-95 disabled:opacity-50 text-white font-bold px-6 py-3 text-xs flex items-center gap-2 transition-opacity cursor-pointer"
                  >
                    <span>→ {inv.status === "IN_PROGRESS" ? t("assessment.resume") : "Start assessment"}</span>
                  </button>
                  <span className="text-xs text-ink-muted">The timer starts now and can&apos;t be paused.</span>
                </div>
              </div>
            )}

            {portMonitorStatus.connected && !portMonitorStatus.portsClear && (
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

          {/* Right Sidebar */}
          <aside className="lg:col-span-4 space-y-4">
            <section className="card bg-white border border-line rounded-2xl p-5 space-y-3.5">
              <h2 className="text-sm font-bold text-ink">System check</h2>
              <div className="space-y-2.5 text-xs">
                {[
                  { label: "Camera on", ok: cameraOn, icon: <Video size={14} /> },
                  { label: "Face in frame", ok: faceOk, icon: <Check size={14} /> },
                  { label: "Entire screen shared", ok: screenShared, icon: <Monitor size={14} /> },
                  { label: "One display", ok: singleDisplay, icon: <Monitor size={14} /> },
                  { label: "Look check", ok: lookDone, icon: <Check size={14} /> },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 text-ink">
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-canvas text-ink-muted">
                        {row.icon}
                      </span>
                      <span className="font-medium">{row.label}</span>
                    </div>
                    <span
                      className={clsx(
                        "flex h-4 w-4 items-center justify-center rounded-full text-[10px]",
                        row.ok ? "bg-[#007EA7] text-white" : "bg-line text-transparent"
                      )}
                    >
                      ✓
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
