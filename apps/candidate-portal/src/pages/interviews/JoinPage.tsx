import { useInterviewFullscreen } from "@/hooks/useInterviewFullscreen";
import { fetchJoinToken, useInterview, useMe, useCandidateContext } from "@/api/hooks";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { ErrorState, InlineError, PageLoader } from "@/components/ui/feedback";
import { Check, ChevronLeft, Clock, Monitor, Shield, Video } from "@/components/ui/icons";
import { Avatar } from "@/components/ui/misc";
import { useProctoring } from "@/hooks/useProctoring";
import { useProctoringLab } from "@/hooks/useProctoringLab";
import { GazeCalibrationModal, ProctoringLabStatusCard } from "@/components/proctoring/ProctoringLabPanel";
import { sendEmailNotification } from "@/lib/emailService";
import { useFormat } from "@/lib/format";
import { PreJoin, type LocalUserChoices } from "@livekit/components-react";
import "@livekit/components-styles";
import type { JoinTokenDto } from "@verity/shared";
import { clsx } from "clsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { LiveKitRoom } from "./LiveKitRoom";
import "./LiveKitRoom.css";

export function JoinPage() {
  const { enterFullscreen, exitFullscreen } = useInterviewFullscreen();
  const tenant = useTenantCtx();
  const { t } = useTranslation();
  const f = useFormat();
  const navigate = useNavigate();
  const { appId: rawAppId = "", roundId = "round-1" } = useParams();
  const appId = rawAppId;

  const candidateInfo = useCandidateContext(tenant.slug, appId);

  const round = useInterview(tenant.slug, roundId);
  const me = useMe();
  const [choices, setChoices] = useState<LocalUserChoices | null>(null);
  const [conn, setConn] = useState<JoinTokenDto | null>(null);
  const [error, setError] = useState<unknown>(null);
  const sequence =
    roundId === "round-3"
      ? 3
      : roundId === "round-2"
        ? 2
        : roundId === "round-1"
          ? 1
          : (round.data?.sequence ?? 3);
  const isRound1 = roundId === "round-1" || round.data?.sequence === 1;
  const isRound2 = roundId === "round-2" || round.data?.sequence === 2;
  const isRound3 = sequence >= 3 && !isRound1 && !isRound2;

  const [left, setLeft] = useState(false);
  useEffect(() => { if (left) exitFullscreen(); }, [left, exitFullscreen]);
  useEffect(() => {
    const inLiveCall = Boolean(choices && !left);
    if (inLiveCall) document.body.classList.add("exam-mode");
    else document.body.classList.remove("exam-mode");
    return () => document.body.classList.remove("exam-mode");
  }, [choices, left]);
  const [passingRound, setPassingRound] = useState(false);
  const proctor = useProctoring(tenant.slug);
  const [r3Violations, setR3Violations] = useState<Array<{ id: string; eventType: string; description: string; timestamp: string }>>([]);
  const [r3PortMonitor, setR3PortMonitor] = useState<{ connected: boolean; usbCount: number; displaysCount: number; power: string }>({
    connected: false,
    usbCount: 0,
    displaysCount: 1,
    power: "AC Power",
  });
  const [r3CamStream, setR3CamStream] = useState<MediaStream | null>(null);

  const proctoringLab = useProctoringLab({
    roundLabel: "Round 3 (Interview)",
    candidateName: me.data?.displayName || "Candidate",
    onViolation: (eventType, description, severity) => {
      setR3Violations((prev) => {
        const next = [
          ...prev.slice(-19),
          {
            id: `r3-ai-${Date.now()}`,
            eventType,
            description,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          },
        ];
        fetch(`/api/t/${tenant.slug}/workflow/applications/${appId}/round3/attendance`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
          body: JSON.stringify({
            action: "TELEMETRY",
            proctoringSummary: {
              mode: "PROCTORING_LAB_AI",
              violationCount: next.length,
              events: next,
              displaysCount: r3PortMonitor.displaysCount,
            },
          }),
        }).catch(() => { });
        return next;
      });
    },
  });

  useEffect(() => {
    if (!isRound3 || !choices || left || !choices.videoEnabled) return;
    let active = true;
    let localStream: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({
        video: choices.videoDeviceId
          ? { deviceId: choices.videoDeviceId, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((tr) => tr.stop());
          return;
        }
        localStream = s;
        setR3CamStream(s);
        void proctoringLab.start(s);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      void proctoringLab.stop();
      if (localStream) {
        localStream.getTracks().forEach((tr) => tr.stop());
      }
      setR3CamStream(null);
    };
  }, [isRound3, choices, left]);



  // Record Round 3 proctoring & attendance on join
  useEffect(() => {
    if (!isRound3 || !choices || left) return;
    fetch(`/api/t/${tenant.slug}/workflow/applications/${appId}/round3/attendance`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
      body: JSON.stringify({
        action: "JOIN",
        proctoringSummary: {
          mode: "WEB_PROCTORING",
          violationCount: r3Violations.length,
          events: r3Violations,
          portMonitorConnected: r3PortMonitor.connected,
        },
      }),
    }).catch(() => { });
  }, [isRound3, choices, left, tenant.slug, appId]);

  // Round 3 tab focus & Port Monitor 4899 proctoring
  useEffect(() => {
    if (!isRound3 || !choices || left) return;
    const logEvent = (eventType: string, description: string) => {
      setR3Violations((prev) => {
        const next = [
          ...prev.slice(-19),
          {
            id: `r3-v-${Date.now()}`,
            eventType,
            description,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          },
        ];
        fetch(`/api/t/${tenant.slug}/workflow/applications/${appId}/round3/attendance`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
          body: JSON.stringify({
            action: "TELEMETRY",
            proctoringSummary: {
              mode: r3PortMonitor.connected ? "PORT_MONITOR_4899" : "WEB_PROCTORING",
              violationCount: next.length,
              events: next,
              displaysCount: r3PortMonitor.displaysCount,
            },
          }),
        }).catch(() => { });
        return next;
      });
    };

    const onVis = () => {
      if (document.hidden) logEvent("TAB_SWITCH", "Candidate switched away from Round 3 interview tab.");
    };
    const onBlur = () => {
      logEvent("WINDOW_BLUR", "Round 3 interview window lost focus.");
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);

    const poll = window.setInterval(async () => {
      try {
        const res = await fetch("http://127.0.0.1:4899/status");
        if (res.ok) {
          const data = await res.json();
          const usbCount = data.usb?.count || 0;
          const displaysCount = data.displays?.count || 1;
          const hasDataPort =
            Boolean(data.usb?.hasDataPort) ||
            (Array.isArray(data.usb?.devices) && data.usb.devices.some((d: any) => d.dataCapable !== false));
          setR3PortMonitor({
            connected: true,
            usbCount,
            displaysCount,
            power: data.power?.label || "AC Power",
          });

          const broadcast = new BroadcastChannel("bh_proctor_alerts");
          broadcast.postMessage({
            candidateId: appId,
            displaysCount,
            usbCount,
          });

          if (displaysCount > 1) {
            const desc = `External display detected (${displaysCount} monitors).`;
            logEvent("MULTI_DISPLAY", desc);
            broadcast.postMessage({
              candidateId: appId,
              eventType: "EXTERNAL_SCREEN_CONNECTED",
              description: desc,
              severity: "CRITICAL",
              source: "DISPLAY_GUARD",
              displaysCount,
              usbCount,
            });
          }

          if (hasDataPort || usbCount > 0) {
            const desc = `External USB / data port detected (${usbCount || 1} device).`;
            logEvent("PORT_DETECTED", desc);
            broadcast.postMessage({
              candidateId: appId,
              eventType: "PORT_DETECTED",
              description: desc,
              severity: "CRITICAL",
              source: "PORT_MONITOR",
              displaysCount,
              usbCount,
            });
          }
          broadcast.close();
        }
      } catch { }
    }, 4000);

    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      window.clearInterval(poll);
    };
  }, [isRound3, choices, left, tenant.slug, appId, r3PortMonitor.connected, r3PortMonitor.displaysCount]);

  // Fallback video preview stream
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [activeTab, setActiveTab] = useState<"VIDEO" | "WHITEBOARD">("VIDEO");
  const [whiteboardCode, setWhiteboardCode] = useState(
    "// Interactive Live Technical Whiteboard\n// Candidate and Panel can collaborate live here:\n\nfunction calculateIdempotencyKey(payload: any): string {\n  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');\n}"
  );

  // Round 1 & Round 2 use the Technical Assessment page.
  useEffect(() => {
    if (isRound1 || isRound2) {
      const target = isRound2
        ? `/${tenant.slug}/applications/${appId}/assessments/round-2?round=2`
        : `/${tenant.slug}/applications/${appId}/assessments/invite-${appId}`;
      navigate(target, { replace: true });
    }
  }, [isRound1, isRound2, tenant.slug, appId, navigate]);

  useEffect(() => {
    if (isRound1 || isRound2 || !choices || conn || left) return;
    let active = true;
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: true })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((tr) => tr.stop());
          return;
        }
        stream = s;
        if (localVideoRef.current) localVideoRef.current.srcObject = s;
      })
      .catch(() => undefined);
    return () => {
      active = false;
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [isRound1, isRound2, choices, conn, left]);

  if (isRound1 || isRound2) {
    return (
      <div className="flex h-screen items-center justify-center">
        <PageLoader />
      </div>
    );
  }

  const roundTitle = isRound1
    ? "Round 1: Technical & Architecture Practical Assignment"
    : isRound2
      ? "Round 2: Live Technical & System Deep-Dive"
      : "Round 3: Leadership, Product Strategy & Culture Alignment";

  const panelName = (round.data?.panelists ?? []).map((p) => p.name).join(" & ") || "Hiring team";

  const r = round.data || {
    id: roundId,
    title: roundTitle,
    status: "SCHEDULED" as const,
    scheduledStart: new Date().toISOString(),
    scheduledEnd: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    panelists: [{ name: panelName }],
    joinEarlyMinutes: 5,
    joinLateMinutes: 30,
  };

  if (round.isPending && !round.data) return <PageLoader />;

  const join = async (c: LocalUserChoices) => {
    enterFullscreen();
    setError(null);
    try {
      const tokenDto = await fetchJoinToken(tenant.slug, roundId);
      setConn(tokenDto);
      setChoices(c);
      setLeft(false);
    } catch (e) {
      exitFullscreen();
      setError(e);
    }
  };

  const handleConcludeCall = async () => {
    setPassingRound(true);
    try {
      if (isRound3) {
        await fetch(`/api/t/${tenant.slug}/workflow/applications/${appId}/round3/attendance`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
          body: JSON.stringify({
            action: "LEAVE",
            proctoringSummary: {
              mode: r3PortMonitor.connected ? "PORT_MONITOR_4899" : "WEB_PROCTORING",
              violationCount: r3Violations.length,
              events: r3Violations,
              portMonitorConnected: r3PortMonitor.connected,
              completedAt: new Date().toISOString(),
            },
          }),
        }).catch(() => { });
      }
      setConn(null);
      setLeft(true);
    } finally {
      setPassingRound(false);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        <Link
          to={`/${tenant.slug}/applications/${appId}/interviews/${roundId}`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand no-underline"
        >
          <ChevronLeft size={16} />
          Back to Round Overview
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold text-ink leading-tight">{r.title}</h1>
            <p className="text-sm text-ink-muted mt-0.5">
              Panel: <strong className="text-ink">{panelName}</strong> · LiveRTC Secure Session
            </p>
          </div>
          <div className="flex items-center gap-2">
            {left ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                <span className="h-2 w-2 rounded-full bg-slate-400" />
                Interview Ended
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Interview Active
              </span>
            )}
          </div>
        </div>
      </div>

      {conn && choices && !left ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between rounded-2xl border border-line bg-white px-5 py-3 shadow-xs">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#007EA7] text-xs font-extrabold text-white">
                T
              </span>
              <div className="leading-tight">
                <strong className="text-xs font-bold text-ink block">
                  {isRound2 ? "Round 2 · Live Task" : isRound3 ? "Round 3 · Interview" : r.title}
                </strong>
                <span className="text-[11px] text-ink-muted">{candidateInfo.jobTitle}</span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-semibold text-ink">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                Live
              </span>
              <Button
                loading={passingRound}
                onClick={() => void handleConcludeCall()}
                className="bg-[#007EA7] hover:opacity-95 text-white font-bold text-xs"
              >
                {isRound3 ? "End & Submit" : "Submit & Advance →"}
              </Button>
            </div>
          </div>
          <LiveKitRoom conn={conn} choices={choices} onLeave={() => void handleConcludeCall()} onError={setError} />
        </div>
      ) : choices && !left ? (
        /* Interactive In-App WebRTC Video Conference Room */
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-[min(65vh,580px)]">
            {/* Candidate Stream */}
            <div className="relative rounded-3xl overflow-hidden bg-[#1B2638] border border-line flex items-center justify-center shadow-sm">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={clsx("w-full h-full object-cover", isVideoOff && "hidden")}
              />
              {isVideoOff && (
                <div className="flex flex-col items-center gap-2 text-white">
                  <Avatar name={candidateInfo.name} size={64} tone="teal" />
                  <span className="text-xs font-semibold">Camera Paused</span>
                </div>
              )}
              <div className="absolute bottom-4 left-4 bg-black/60 backdrop-blur-xs text-white text-xs px-3 py-1 rounded-full font-medium flex items-center gap-2">
                <span>{candidateInfo.name} (Candidate)</span>
                {isMuted && <span className="text-rose-400 font-bold">Muted</span>}
              </div>
            </div>

            {/* Remote Panelist Stream */}
            <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#0F172A] to-[#1E293B] border border-line flex flex-col items-center justify-center shadow-sm p-6 text-center">
              <div className="relative">
                <Avatar name={panelName} size={88} tone="blue" />
                <span className="absolute bottom-0 right-0 h-4 w-4 rounded-full bg-emerald-500 border-2 border-slate-900" />
              </div>
              <h3 className="text-white font-bold text-lg mt-3">{panelName}</h3>
              <p className="text-slate-300 text-xs">Connected via High-Fidelity Audio / WebRTC</p>

              {/* Animated Audio Meter */}
              <div className="flex items-center gap-1.5 mt-4">
                <span className="w-1 bg-emerald-400 h-4 rounded-full animate-pulse" />
                <span className="w-1 bg-emerald-400 h-8 rounded-full animate-pulse" />
                <span className="w-1 bg-emerald-400 h-6 rounded-full animate-pulse" />
                <span className="w-1 bg-emerald-400 h-10 rounded-full animate-pulse" />
                <span className="w-1 bg-emerald-400 h-5 rounded-full animate-pulse" />
              </div>

              <div className="absolute bottom-4 left-4 bg-black/60 backdrop-blur-xs text-white text-xs px-3 py-1 rounded-full font-medium">
                Panel: LiveRTC Stream
              </div>
            </div>
          </div>

          {/* In-Call Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-ink text-white">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                onClick={() => setIsMuted((v) => !v)}
                className={clsx(
                  "text-xs px-3 py-1.5 rounded-xl text-white border",
                  isMuted ? "bg-rose-600 border-rose-500" : "bg-white/10 border-white/20 hover:bg-white/20"
                )}
              >
                {isMuted ? "Unmute Mic" : "Mute Mic"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setIsVideoOff((v) => !v)}
                className={clsx(
                  "text-xs px-3 py-1.5 rounded-xl text-white border",
                  isVideoOff ? "bg-rose-600 border-rose-500" : "bg-white/10 border-white/20 hover:bg-white/20"
                )}
              >
                {isVideoOff ? "Start Video" : "Stop Video"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setIsScreenSharing((v) => !v)}
                className={clsx(
                  "text-xs px-3 py-1.5 rounded-xl text-white border",
                  isScreenSharing ? "bg-teal-600 border-teal-500" : "bg-white/10 border-white/20 hover:bg-white/20"
                )}
              >
                <Monitor size={14} className="mr-1 inline" />
                {isScreenSharing ? "Stop Screen Share" : "Share Screen"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setActiveTab((t) => (t === "VIDEO" ? "WHITEBOARD" : "VIDEO"))}
                className="text-xs px-3 py-1.5 rounded-xl text-white border bg-white/10 border-white/20 hover:bg-white/20"
              >
                {activeTab === "VIDEO" ? "Open Whiteboard" : "Back to Video"}
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                onClick={() => setLeft(true)}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-4 py-2 rounded-xl"
              >
                Leave Room
              </Button>
              <Button
                loading={passingRound}
                onClick={() => void handleConcludeCall()}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2 rounded-xl"
              >
                {isRound3 ? "End Interview & Submit Attendance" : "Conclude & Unlock Next Round →"}
              </Button>
            </div>
          </div>

          {/* Round 3 Proctoring Telemetry Bar (Consistent with Round 1) */}
          <div className="card p-4 bg-gradient-to-r from-white to-blue-50/40 border border-blue-100 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <Shield size={16} className="text-brand" />
              <div>
                <span className="text-xs font-bold text-ink block">Talentra Assess AI Round 3 Proctoring Active</span>
                <span className="text-[11px] text-ink-muted">
                  {r3PortMonitor.connected ? "Port Monitor 4899 Connected" : "Web Telemetry Active"} · {r3PortMonitor.displaysCount} Display · {r3PortMonitor.usbCount} USB Devices
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className={clsx("rounded-full px-3 py-1 text-xs font-bold", r3Violations.length > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800")}>
                {r3Violations.length} Focus / Integrity Events Logged
              </span>
            </div>
            <div className="w-full">
              <ProctoringLabStatusCard
                telemetry={proctoringLab.telemetry}
                calibrated={proctoringLab.calibrated}
                baselineOk={proctoringLab.baselineOk}
                onStartCalibration={() => void proctoringLab.startCalibration()}
              />
            </div>
          </div>
          <GazeCalibrationModal
            open={proctoringLab.calibrating}
            stream={r3CamStream}
            target={proctoringLab.calibrationTarget}
            step={proctoringLab.calibrationStep}
            total={proctoringLab.calibrationTotal}
            error={proctoringLab.calibrationError}
            onCaptureDot={() => r3CamStream && void proctoringLab.submitCalibrationDot(r3CamStream)}
            onCancel={proctoringLab.cancelCalibration}
          />

          {/* In-Call Live Whiteboard / Code Scratchpad */}
          {activeTab === "WHITEBOARD" && (
            <div className="card p-4 rounded-2xl border border-line flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-ink">Live Collaborative Scratchpad</span>
                <span className="text-xs text-ink-muted">Shared with {panelName}</span>
              </div>
              <textarea
                rows={8}
                value={whiteboardCode}
                onChange={(e) => setWhiteboardCode(e.target.value)}
                className="w-full rounded-xl border border-line-2 p-3 font-mono text-xs leading-relaxed bg-[#0E1525] text-emerald-400 focus:outline-none"
              />
            </div>
          )}
        </div>
      ) : left || round.data?.status === "COMPLETED" || round.data?.status === "CANCELLED" ? (
        <div className="card flex flex-col items-center gap-4 py-14 text-center">
          <p className="text-lg font-semibold">
            {round.data?.status === "COMPLETED" || left
              ? "Your interview has ended"
              : "This interview is no longer active"}
          </p>
          <p className="text-sm text-ink-muted max-w-sm">
            {round.data?.status === "COMPLETED" || left
              ? "Thank you for attending. The hiring team is reviewing your interview and will notify you with the next update."
              : "Please return to your application for the latest status."}
          </p>
          <Button
            onClick={() => navigate(`/${tenant.slug}/applications/${appId}`)}
            className="bg-brand text-white font-bold"
          >
            Back to my application
          </Button>
        </div>
      ) : isRound3 ? (
        <section className="card flex flex-col items-center gap-4 p-5 md:p-8">
          <div className="text-center">
            <h2 className="text-lg font-bold text-ink">Ready to join your interview?</h2>
            <p className="mt-1 text-xs text-ink-muted">Check your camera and microphone, then join the live call.</p>
          </div>
          {error ? <InlineError error={error} /> : null}
          <div
            data-lk-theme="default"
            className="talentra-interview-room w-full max-w-xl overflow-hidden rounded-2xl border border-[#e3e8ef] bg-[#F4F8FC] p-4 shadow-xs"
          >
            <PreJoin
              defaults={{
                username: candidateInfo.name || me.data?.displayName || "Candidate",
                videoEnabled: true,
                audioEnabled: true,
              }}
              joinLabel="Join Interview"
              onSubmit={(c) => void join(c)}
              onError={(err) => setError(err)}
            />
          </div>
        </section>
      ) : (() => {
        const camReady = proctor.checks.camera === "ok" && Boolean(proctor.camera);
        const screenReady = proctor.checks.screen === "ok";
        const gazeReady = proctoringLab.calibrated;
        const precheckStep = !camReady ? 1 : !screenReady ? 2 : !gazeReady ? 3 : 4;

        return (
          <section className="card flex flex-col gap-5 md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
              <div>
                <h2 className="text-base font-bold text-ink">Pre-Call Security &amp; Device Check</h2>
                <p className="text-xs text-ink-muted">
                  Complete camera, entire screen share, and eye gaze calibration before joining.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                {[
                  { n: 1, label: "Camera", done: camReady },
                  { n: 2, label: "Screen", done: screenReady },
                  { n: 3, label: "Gaze test", done: gazeReady },
                  { n: 4, label: "Join", done: false },
                ].map((s) => (
                  <span
                    key={s.n}
                    className={clsx(
                      "rounded-full px-2.5 py-0.5 text-[11px] border",
                      s.done
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : precheckStep === s.n
                          ? "bg-ink text-white border-ink"
                          : "bg-canvas border-line text-ink-muted"
                    )}
                  >
                    {s.done ? "✓ " : `${s.n}. `}
                    {s.label}
                  </span>
                ))}
              </div>
            </div>

            {precheckStep < 4 ? (
              <div className="rounded-2xl border border-line bg-canvas/50 p-6 space-y-4">
                {precheckStep === 1 && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-ink">
                      Step 1: Turn on your camera and center your face &amp; shoulders in frame.
                    </p>
                    <Button
                      onClick={async () => {
                        const cam = await proctor.acquireCamera();
                        if (cam) {
                          setR3CamStream(cam);
                          void proctoringLab.captureBaseline(cam);
                        }
                      }}
                      className="bg-[#007EA7] text-white font-bold text-xs"
                    >
                      <Video size={14} className="mr-1.5" />
                      Turn on Camera &amp; Verify Position
                    </Button>
                  </div>
                )}

                {precheckStep === 2 && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-ink">
                      Step 2: Share your entire screen so the interviewer can observe your work.
                    </p>
                    <Button
                      onClick={() => void proctor.acquireScreen()}
                      className="bg-[#007EA7] text-white font-bold text-xs"
                    >
                      <Monitor size={14} className="mr-1.5" />
                      Share Entire Screen
                    </Button>
                  </div>
                )}

                {precheckStep === 3 && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-ink">
                      Step 3: Complete the 5-point eye gaze test.
                    </p>
                    <Button
                      onClick={() => void proctoringLab.startCalibration()}
                      className="bg-[#007EA7] text-white font-bold text-xs"
                    >
                      Start Gaze Test
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div data-lk-theme="default" className="overflow-hidden rounded-2xl">
                  <PreJoin
                    defaults={{
                      username: me.data?.displayName ?? candidateInfo.name,
                      videoEnabled: true,
                      audioEnabled: true,
                    }}
                    onSubmit={(c) => void join(c)}
                    joinLabel={t("interviews.joinNow")}
                    micLabel={t("interviews.micLabel")}
                    camLabel={t("interviews.camLabel")}
                    userLabel={t("interviews.nameLabel")}
                    persistUserChoices
                  />
                </div>
                <InlineError error={error} />
              </>
            )}

            <GazeCalibrationModal
              open={proctoringLab.calibrating}
              stream={proctor.camera || r3CamStream}
              target={proctoringLab.calibrationTarget}
              step={proctoringLab.calibrationStep}
              total={proctoringLab.calibrationTotal}
              error={proctoringLab.calibrationError}
              sampling={proctoringLab.calibrationSampling}
              progress={proctoringLab.calibrationProgress}
              remainingSec={proctoringLab.calibrationRemainingSec}
              onCaptureDot={() => {
                const s = proctor.camera || r3CamStream;
                if (s) void proctoringLab.submitCalibrationDot(s);
              }}
              onCancel={proctoringLab.cancelCalibration}
            />
          </section>
        );
      })()}
    </>
  );
}
