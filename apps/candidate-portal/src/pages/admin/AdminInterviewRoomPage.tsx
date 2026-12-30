import { useInterviewFullscreen } from "@/hooks/useInterviewFullscreen";
import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import {
  LiveKitRoom as Room,
  RoomAudioRenderer,
  VideoTrack,
  isTrackReference,
  useLocalParticipant,
  useRoomContext,
  useTracks,
  type LocalUserChoices,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { RoomEvent, Track } from "livekit-client";
import type { JoinTokenDto } from "@verity/shared";
import { api, tp } from "@/lib/api";
import { Alert, Check, Monitor, Shield, User, Video, X } from "@/components/ui/icons";

interface ProctorAlertItem {
  id: string;
  eventType: string;
  description: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "INFO";
  timestamp: string;
  actor: "Candidate" | "Interviewer" | "System";
}

function CustomInterviewerStage({
  candidateName,
  interviewerName,
  onLeave,
  micMuted,
  camOff,
  onToggleMic,
  onToggleCam,
  hardwareStatus,
  auditLogs,
  taskSubmitted,
  onCompleteInterview,
  completedSaved,
  completing,
  notes,
  onChangeNotes,
  onRoomAlert,
  onBothJoinedChange,
}: {
  candidateName: string;
  interviewerName: string;
  onLeave: () => void;
  micMuted: boolean;
  camOff: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  hardwareStatus: { displaysCount: number; usbCount: number };
  auditLogs: ProctorAlertItem[];
  taskSubmitted: boolean;
  onCompleteInterview: () => void;
  completedSaved: boolean;
  completing: boolean;
  notes: string;
  onChangeNotes: (v: string) => void;
  onRoomAlert?: (item: ProctorAlertItem) => void;
  onBothJoinedChange?: (joined: boolean) => void;
}) {
  const { localParticipant, isScreenShareEnabled } = useLocalParticipant();
  const room = useRoomContext();

  useEffect(() => {
    if (!room) return;
    const syncRemote = () => {
      onBothJoinedChange?.(room.remoteParticipants.size > 0);
    };
    const nowTs = () =>
      new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const onParticipantConnected = (p: { name?: string; identity?: string }) => {
      syncRemote();
      onRoomAlert?.({
        id: `pjoin-${Date.now()}`,
        eventType: "CANDIDATE_JOINED",
        description: `${p.name || candidateName} joined the live interview call`,
        severity: "INFO",
        timestamp: nowTs(),
        actor: "Candidate",
      });
    };
    const onParticipantDisconnected = (p: { name?: string; identity?: string }) => {
      syncRemote();
      onRoomAlert?.({
        id: `pleft-${Date.now()}`,
        eventType: "CANDIDATE_LEFT",
        description: `${p.name || candidateName} disconnected from the call`,
        severity: "MEDIUM",
        timestamp: nowTs(),
        actor: "Candidate",
      });
    };
    syncRemote();
    room.on(RoomEvent.ParticipantConnected, onParticipantConnected);
    room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
    room.on(RoomEvent.Connected, syncRemote);
    return () => {
      room.off(RoomEvent.ParticipantConnected, onParticipantConnected);
      room.off(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
      room.off(RoomEvent.Connected, syncRemote);
      onBothJoinedChange?.(false);
    };
  }, [room, candidateName, onRoomAlert, onBothJoinedChange]);

  useEffect(() => {
    if (!localParticipant) return;
    localParticipant.setMicrophoneEnabled(!micMuted).catch(() => { });
  }, [localParticipant, micMuted]);

  useEffect(() => {
    if (!localParticipant) return;
    localParticipant.setCameraEnabled(!camOff).catch(() => { });
  }, [localParticipant, camOff]);

  const screenTracks = useTracks([{ source: Track.Source.ScreenShare, withPlaceholder: false }]);
  const cameraTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: false }]);

  const activeScreen =
    screenTracks.filter(isTrackReference).find((t) => !t.participant.isLocal) ??
    screenTracks.filter(isTrackReference).find((t) => t.participant.isLocal);
  const candidateScreen = screenTracks.filter(isTrackReference).find((t) => !t.participant.isLocal);
  const candidateCam = cameraTracks.filter(isTrackReference).find((t) => !t.participant.isLocal);
  const interviewerCam = cameraTracks.filter(isTrackReference).find((t) => t.participant.isLocal);
  const toggleScreen = () => {
    void localParticipant.setScreenShareEnabled(!isScreenShareEnabled);
  };

  const flagCount = auditLogs.filter((l) => l.severity === "CRITICAL" || l.severity === "HIGH").length;
  const candidateInitials = candidateName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="admin-portal flex-1 min-h-0 flex flex-col gap-3 p-3 bg-[#F4F8FC]">
      {/* Main PiP Video Stage — matches Candidate view */}
      <div className="flex-1 min-h-0 rounded-2xl border border-[#e3e8ef] bg-[#0f1b3d] overflow-hidden relative flex items-center justify-center shadow-xs">
        {activeScreen ? (
          <>
            <VideoTrack trackRef={activeScreen} className="w-full h-full object-contain bg-black" />
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
              <Monitor size={13} />
              {activeScreen.participant.isLocal ? "You are sharing your screen" : `${candidateName}'s screen`}
            </span>
          </>
        ) : candidateCam ? (
          <>
            <VideoTrack trackRef={candidateCam} className="w-full h-full object-cover" />
            <span className="absolute bottom-3 left-3 rounded-lg bg-black/65 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs">
              {candidateName}
            </span>
          </>
        ) : (
          <div className="text-center space-y-2.5 px-6 text-white/90">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-white/15 text-2xl font-bold text-white">
              {candidateInitials || "C"}
            </div>
            <p className="text-sm font-medium text-white/80">
              Waiting for {candidateName} to join…
            </p>
          </div>
        )}

        {/* Interviewer Own Camera PiP in top-right corner */}
        <div className="absolute right-3 top-3 z-20 h-28 w-44 sm:h-32 sm:w-52 overflow-hidden rounded-xl border-2 border-white/80 bg-[#1a2647] shadow-xl flex items-center justify-center">
          {!camOff && interviewerCam ? (
            <VideoTrack trackRef={interviewerCam} className="w-full h-full object-cover scale-x-[-1]" />
          ) : (
            <div className="flex flex-col items-center gap-1 text-[11px] text-white/70">
              <Video size={18} />
              <span>Camera off</span>
            </div>
          )}
          <span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
            You
          </span>
        </div>

        {/* When screen share is active, show candidate camera thumbnail right below local PiP */}
        {activeScreen && candidateCam && (
          <div className="absolute right-3 top-36 sm:top-40 z-20 h-24 w-40 sm:h-28 sm:w-44 overflow-hidden rounded-xl border-2 border-white/70 bg-[#1a2647] shadow-xl">
            <VideoTrack trackRef={candidateCam} className="w-full h-full object-cover" />
            <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {candidateName}
            </span>
          </div>
        )}
      </div>

      {/* Unified Control Bar (same controls as candidate + Admin notes/complete) */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#e3e8ef] bg-white px-4 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            title={micMuted ? "Unmute" : "Mute"}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${micMuted
              ? "border-rose-300 bg-rose-50 text-rose-700"
              : "border-[#d3dae5] bg-white hover:bg-[#f4f8fc] text-[#0f1b3d]"
              }`}
          >
            <span>{micMuted ? "Unmute" : "Mute"}</span>
          </button>
          <button
            type="button"
            onClick={onToggleCam}
            title={camOff ? "Camera on" : "Camera off"}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${camOff
              ? "border-rose-300 bg-rose-50 text-rose-700"
              : "border-[#d3dae5] bg-white hover:bg-[#f4f8fc] text-[#0f1b3d]"
              }`}
          >
            <Video size={14} />
            <span>{camOff ? "Start camera" : "Stop camera"}</span>
          </button>
          <button
            type="button"
            onClick={toggleScreen}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${isScreenShareEnabled
              ? "border-[#007EA7] bg-[#e6f4f8] text-[#007EA7]"
              : "border-[#d3dae5] bg-white hover:bg-[#f4f8fc] text-[#0f1b3d]"
              }`}
          >
            <Monitor size={14} />
            <span>{isScreenShareEnabled ? "Stop sharing" : "Share screen"}</span>
          </button>
        </div>

        <input
          type="text"
          value={notes}
          onChange={(e) => onChangeNotes(e.target.value)}
          placeholder="Quick evaluation notes..."
          className="min-w-[200px] flex-1 max-w-sm rounded-xl border border-[#d3dae5] bg-[#f4f8fc] px-3 py-1.5 text-xs text-[#0f1b3d] focus:border-[#007EA7] focus:bg-white focus:outline-none"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCompleteInterview}
            disabled={completedSaved || completing}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#007EA7] hover:opacity-95 disabled:opacity-60 text-white px-4 py-2 text-xs font-bold cursor-pointer"
          >
            <Check size={14} />
            <span>{completedSaved ? "Completed ✓" : completing ? "Saving..." : "Complete Interview"}</span>
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3.5 py-2 text-xs font-bold text-rose-700 cursor-pointer"
          >
            Leave
          </button>
        </div>
      </div>

      {/* Compact Proctoring & Audit Log Strip */}
      <div className="h-32 shrink-0 rounded-2xl border border-[#e3e8ef] bg-white flex flex-col overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 mr-1">
              <Shield size={14} className="text-slate-600" />
              Proctoring
            </span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
              Screen: {candidateScreen ? "Active" : "Waiting"}
            </span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
              Face: {candidateCam ? "Verified" : "Waiting"}
            </span>
            <span
              className={`rounded-lg px-2.5 py-0.5 text-[11px] font-semibold ${hardwareStatus.displaysCount > 1 || hardwareStatus.usbCount > 0
                ? "bg-rose-100 text-rose-800"
                : "bg-emerald-50 text-emerald-700"
                }`}
            >
              Displays: {hardwareStatus.displaysCount > 1 ? `${hardwareStatus.displaysCount} (External)` : "One"}
              {hardwareStatus.usbCount > 0 ? ` • USB: ${hardwareStatus.usbCount}` : ""}
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700">
              Audit log · {auditLogs.length}
            </span>
            <span
              className={`rounded-lg border px-2 py-0.5 font-semibold ${flagCount > 0
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
            >
              Flags · {flagCount}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-4">
          {auditLogs.map((log) => (
            <div key={log.id} className="py-1.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-[11px] font-mono text-slate-400 shrink-0">{log.timestamp}</span>
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${log.severity === "CRITICAL" || log.severity === "HIGH"
                    ? "bg-rose-500"
                    : log.severity === "MEDIUM"
                      ? "bg-amber-400"
                      : "bg-slate-400"
                    }`}
                />
                <span className="text-slate-700 truncate">{log.description}</span>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 shrink-0">
                {log.actor}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminInterviewRoomPage() {
  const { enterFullscreen, exitFullscreen } = useInterviewFullscreen();
  const { tenant } = useParams();
  const [searchParams] = useSearchParams();

  const tenantSlug = searchParams.get("tenant") || tenant || "demo";
  const roomName = searchParams.get("roomName") || "bh-interview-room";
  const candidateId = searchParams.get("candidateId") || "";
  const candidateName = searchParams.get("candidateName") || "Candidate";
  const jobTitle = searchParams.get("jobTitle") || "";
  const roundName = searchParams.get("roundName") || "Round 2 · Live Task";
  const interviewerName = searchParams.get("interviewerName") || "Interviewer";
  const interviewerEmail = searchParams.get("interviewerEmail") || "";
  const slotId = searchParams.get("slotId") || "";
  const interviewId = searchParams.get("interviewId") || "";

  const [choices, setChoices] = useState<LocalUserChoices | null>(null);
  const [conn, setConn] = useState<JoinTokenDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [notes, setNotes] = useState(() => {
    try {
      return localStorage.getItem(`bh_interview_notes_${roomName}`) || "";
    } catch {
      return "";
    }
  });
  const handleNotesChange = (val: string) => {
    setNotes(val);
    try {
      localStorage.setItem(`bh_interview_notes_${roomName}`, val);
    } catch { }
  };
  const [completedSaved, setCompletedSaved] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bothJoined, setBothJoined] = useState(false);
  const [alerts, setAlerts] = useState<ProctorAlertItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<ProctorAlertItem[]>(() => [
    {
      id: `init-${Date.now()}`,
      eventType: "SESSION_READY",
      description: `${interviewerName} opened the interview room`,
      severity: "INFO",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      actor: "Interviewer",
    },
  ]);
  const [hardwareStatus, setHardwareStatus] = useState<{ displaysCount: number; usbCount: number }>({
    displaysCount: 1,
    usbCount: 0,
  });

  const seenAlertKeys = useMemo(() => new Set<string>(), []);

  const pushAlert = (item: ProctorAlertItem) => {
    const dedupKey = `${item.eventType}:${item.description}`;
    if (seenAlertKeys.has(dedupKey)) return;
    seenAlertKeys.add(dedupKey);
    setAuditLogs((prev) => [item, ...prev].slice(0, 40));
    if (
      item.severity === "CRITICAL" ||
      item.severity === "HIGH" ||
      item.severity === "MEDIUM" ||
      item.eventType === "CANDIDATE_JOINED" ||
      item.eventType === "INTERVIEWER_JOINED"
    ) {
      setAlerts((prev) => [item, ...prev].slice(0, 5));
    }
  };

  useEffect(() => {
    if (!conn || !bothJoined) return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [conn, bothJoined]);

  // Poll backend proctoring telemetry + listen for live BroadcastChannel alerts
  useEffect(() => {
    const channel = new BroadcastChannel("bh_proctor_alerts");
    channel.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg) return;
      if (candidateId && msg.candidateId && msg.candidateId !== candidateId) return;
      if (typeof msg.displaysCount === "number" || typeof msg.usbCount === "number") {
        setHardwareStatus((prev) => ({
          displaysCount: msg.displaysCount ?? prev.displaysCount,
          usbCount: msg.usbCount ?? prev.usbCount,
        }));
      }
      if (msg.eventType && msg.description) {
        pushAlert({
          id: `bc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          eventType: msg.eventType,
          description: msg.description,
          severity: msg.severity || "CRITICAL",
          timestamp: msg.timestamp || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          actor: "Candidate",
        });
      }
    };

    const pollTelemetry = async () => {
      if (!candidateId) return;
      try {
        const res = await fetch(`/api/t/${tenantSlug}/proctoring/telemetry/${encodeURIComponent(candidateId)}`, {
          credentials: "include",
        });
        if (!res.ok) return;
        const json = await res.json();
        const data = json?.data;
        if (data?.hardwareSnapshot) {
          const dCount = data.hardwareSnapshot.displaysCount ?? 1;
          const uCount = data.hardwareSnapshot.usbCount ?? 0;
          setHardwareStatus({ displaysCount: dCount, usbCount: uCount });
          if (dCount > 1) {
            pushAlert({
              id: `disp-${Date.now()}`,
              eventType: "EXTERNAL_SCREEN_CONNECTED",
              description: `External screen connected (${dCount} displays detected).`,
              severity: "CRITICAL",
              timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
              actor: "Candidate",
            });
          }
          if (uCount > 0) {
            pushAlert({
              id: `usb-${Date.now()}`,
              eventType: "PORT_DETECTED",
              description: `External USB / data port detected (${uCount} device).`,
              severity: "CRITICAL",
              timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
              actor: "Candidate",
            });
          }
        }
        if (Array.isArray(data?.reports)) {
          for (const r of data.reports) {
            pushAlert({
              id: r.id || `rep-${r.eventType}-${r.timestamp}`,
              eventType: r.eventType || "PROCTOR_ALERT",
              description: r.description || r.eventType,
              severity: r.severity || "HIGH",
              timestamp: r.timestamp || new Date().toLocaleTimeString(),
              actor: "Candidate",
            });
          }
        }
      } catch { }
    };

    void pollTelemetry();
    const timer = window.setInterval(pollTelemetry, 3000);
    return () => {
      window.clearInterval(timer);
      channel.close();
    };
  }, [tenantSlug, candidateId]);

  const [leftCall, setLeftCall] = useState(false);
  useEffect(() => { if (leftCall) exitFullscreen(); }, [leftCall, exitFullscreen]);

  const handleJoin = async (userChoices: LocalUserChoices) => {
    enterFullscreen();
    setLeftCall(false);
    setError(null);
    setJoining(true);
    try {
      const data = await api<JoinTokenDto>(tp(tenantSlug, "/interview-room-token"), {
        method: "POST",
        portal: "admin",
        json: {
          roomName,
          participantName: interviewerName,
          participantIdentity: `admin:${interviewerEmail}`,
          isHost: true,
        },
      });
      setConn(data);
      setChoices(userChoices);
      setMicMuted(!userChoices.audioEnabled);
      setCamOff(!userChoices.videoEnabled);
      pushAlert({
        id: `join-${Date.now()}`,
        eventType: "INTERVIEWER_JOINED",
        description: `${interviewerName} joined the call`,
        severity: "INFO",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        actor: "Interviewer",
      });
    } catch (err: unknown) {
      exitFullscreen();
      setError(err instanceof Error ? err.message : "Could not connect to LiveKit server.");
    } finally {
      setJoining(false);
    }
  };


  const handleComplete = async () => {
    if (completing || completedSaved) return;
    setCompleting(true);
    try {
      if (interviewId && !interviewId.startsWith("int-")) {
        await api(tp(tenantSlug, `/admin/interviews/${encodeURIComponent(interviewId)}/complete?notify=false`), {
          method: "POST",
          json: notes.trim() ? { notes: notes.trim() } : {},
        });
      } else if (interviewId.startsWith("int-")) {
        const stored = JSON.parse(localStorage.getItem("bh_admin_interviews") || "[]") as Array<Record<string, unknown>>;
        if (!Array.isArray(stored) || !stored.some((item) => item.id === interviewId)) throw new Error("Interview not found in local storage.");
        localStorage.setItem("bh_admin_interviews", JSON.stringify(stored.map((item) => item.id === interviewId ? { ...item, status: "COMPLETED", interviewerName, updatedOn: "Completed just now" } : item)));
      } else if (!slotId) {
        throw new Error("Cannot save completion without an interview ID. Reopen the room from the interview list.");
      }
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not save interview completion.");
      setCompleting(false);
      return;
    }
    try {
      if (slotId) {
        const raw = localStorage.getItem("bh_interview_slots_all");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const updated = parsed.map((s: Record<string, unknown>) =>
              s.id === slotId
                ? {
                  ...s,
                  status: "COMPLETED",
                  interviewerName,
                  interviewerEmail,
                  conductedByName: interviewerName,
                  conductedByEmail: interviewerEmail,
                  notes: notes || s.notes,
                }
                : s
            );
            localStorage.setItem("bh_interview_slots_all", JSON.stringify(updated));
          }
        }
      }
    } catch { }
    setCompletedSaved(true);
    setCompleting(false);
  };

  const hrs = Math.floor(elapsedSec / 3600);
  const mm = String(Math.floor((elapsedSec % 3600) / 60)).padStart(2, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");
  const elapsedLabel = hrs > 0 ? `${String(hrs).padStart(2, "0")}:${mm}:${ss}` : `${mm}:${ss}`;

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#F6F8F7] text-slate-900 flex flex-col">
      {/* Top Bar matching Image 4 */}
      <header className="shrink-0 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-2.5">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#007EA7] text-xs font-extrabold text-white">
            T
          </span>
          <div className="leading-tight">
            <h1 className="text-xs font-bold text-slate-900">{roundName}</h1>
            <p className="text-[11px] text-slate-500">
              {jobTitle ? `${jobTitle} • ${candidateName}` : candidateName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Live
          </span>
          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono font-bold text-slate-800">
            {bothJoined ? elapsedLabel : "00:00"}
          </span>
          {conn && (
            <button
              type="button"
              onClick={() => {
                setLeftCall(true);
                setChoices(null);
                setConn(null);
              }}
              className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1 text-xs font-bold text-white cursor-pointer"
            >
              Leave
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {!choices || !conn ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E2F5EF] text-[#007EA7]">
              <Video size={22} />
            </div>
            {leftCall ? (
              <>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-slate-900">Left Interview Room</h2>
                  <p className="text-xs text-slate-500">
                    You have disconnected from {candidateName}&apos;s session.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      void handleJoin({
                        username: interviewerName,
                        videoEnabled: true,
                        audioEnabled: true,
                        videoDeviceId: "",
                        audioDeviceId: "",
                      })
                    }
                    className="rounded-xl bg-[#007EA7] hover:opacity-90 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Rejoin Call
                  </button>
                  <button
                    type="button"
                    onClick={() => window.close()}
                    className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Close Tab
                  </button>
                </div>
              </>
            ) : error ? (
              <>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-slate-900">Unable to Connect</h2>
                  <p className="text-xs text-slate-500">{error}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleJoin({
                      username: interviewerName,
                      videoEnabled: true,
                      audioEnabled: true,
                      videoDeviceId: "",
                      audioDeviceId: "",
                    })
                  }
                  className="rounded-xl bg-[#007EA7] hover:opacity-90 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Retry Connection
                </button>
              </>
            ) : (
              <div className="space-y-3"><h2 className="text-base font-bold text-slate-900">{joining ? "Joining Interview Room..." : "Ready to join"}</h2><p className="text-xs text-slate-500">{interviewerName} with {candidateName}</p>{!joining && <button type="button" onClick={() => void handleJoin({ username: interviewerName, videoEnabled: true, audioEnabled: true, videoDeviceId: "", audioDeviceId: "" })} className="rounded-xl bg-[#007EA7] px-4 py-2 text-xs font-bold text-white hover:opacity-90">Join Interview</button>}</div>
            )}
          </div>
        </div>
      ) : (
        <Room
          serverUrl={conn.url}
          token={conn.token}
          connect
          video={choices.videoEnabled ? (choices.videoDeviceId ? { deviceId: choices.videoDeviceId } : true) : false}
          audio={choices.audioEnabled ? (choices.audioDeviceId ? { deviceId: choices.audioDeviceId } : true) : false}
          onDisconnected={() => {
            setLeftCall(true);
            setChoices(null);
            setConn(null);
          }}
          onError={(e) => setError(String(e))}
          className="flex-1 min-h-0 flex flex-col"
        >
          <CustomInterviewerStage
            candidateName={candidateName}
            interviewerName={interviewerName}
            onBothJoinedChange={setBothJoined}
            onLeave={() => {
              setLeftCall(true);
              setChoices(null);
              setConn(null);
            }}
            micMuted={micMuted}
            camOff={camOff}
            onToggleMic={() => setMicMuted((m) => !m)}
            onToggleCam={() => setCamOff((c) => !c)}
            hardwareStatus={hardwareStatus}
            auditLogs={auditLogs}
            taskSubmitted={completedSaved}
            onCompleteInterview={handleComplete}
            completedSaved={completedSaved}
            completing={completing}
            notes={notes}
            onChangeNotes={handleNotesChange}
            onRoomAlert={pushAlert}
          />
          <RoomAudioRenderer />
        </Room>
      )}

      {/* Bottom-Right External Screen & Port Detection Alert Stack */}
      {alerts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 w-96 max-w-[calc(100vw-2.5rem)] space-y-2.5">
          {alerts.map((a) => {
            const isInfo = a.severity === "INFO";
            const isMed = a.severity === "MEDIUM";
            return (
              <div
                key={a.id}
                className={`rounded-xl border bg-white p-3.5 shadow-2xl flex items-start gap-3 ${isInfo ? "border-emerald-300" : isMed ? "border-amber-300" : "border-rose-300"
                  }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${isInfo
                    ? "bg-emerald-100 text-emerald-700"
                    : isMed
                      ? "bg-amber-100 text-amber-700"
                      : "bg-rose-100 text-rose-600"
                    }`}
                >
                  <Alert size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-extrabold uppercase tracking-wide ${isInfo ? "text-emerald-700" : isMed ? "text-amber-700" : "text-rose-700"
                        }`}
                    >
                      {a.eventType.replace(/_/g, " ")}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{a.timestamp}</span>
                  </div>
                  <p className="text-xs text-slate-800 mt-0.5 leading-snug">{a.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAlerts((prev) => prev.filter((item) => item.id !== a.id))}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Dismiss"
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
