import { useEffect, useState } from "react";
import {
  LiveKitRoom as Room,
  RoomAudioRenderer,
  VideoTrack,
  isTrackReference,
  useChat,
  useLocalParticipant,
  useRoomContext,
  useTracks,
  type LocalUserChoices,
} from "@livekit/components-react";
import { RoomEvent, Track } from "livekit-client";
import type { JoinTokenDto } from "@verity/shared";
import { Monitor, Video } from "@/components/ui/icons";
import "./LiveKitRoom.css";

function LiveElapsedTimer() {
  const room = useRoomContext();
  const [bothJoined, setBothJoined] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!room) return;
    const sync = () => setBothJoined(room.remoteParticipants.size > 0);
    sync();
    room.on(RoomEvent.ParticipantConnected, sync);
    room.on(RoomEvent.ParticipantDisconnected, sync);
    room.on(RoomEvent.Connected, sync);
    return () => {
      room.off(RoomEvent.ParticipantConnected, sync);
      room.off(RoomEvent.ParticipantDisconnected, sync);
      room.off(RoomEvent.Connected, sync);
    };
  }, [room]);

  useEffect(() => {
    if (!bothJoined) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [bothJoined]);

  const hrs = Math.floor(elapsedSec / 3600);
  const mm = String(Math.floor((elapsedSec % 3600) / 60)).padStart(2, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");
  const label = hrs > 0 ? `${String(hrs).padStart(2, "0")}:${mm}:${ss}` : `${mm}:${ss}`;

  return (
    <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 font-mono text-xs font-bold text-white backdrop-blur-xs">
      <span className={`h-2 w-2 rounded-full ${bothJoined ? "bg-rose-500 animate-pulse" : "bg-amber-400"}`} />
      <span>{bothJoined ? label : "00:00"}</span>
    </div>
  );
}

function CandidatePipStage({ onLeave }: { onLeave: () => void }) {
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const { chatMessages, send, isSending } = useChat();
  const [chatOpen, setChatOpen] = useState(false);
  const [draft, setDraft] = useState("");

  const screenTracks = useTracks([{ source: Track.Source.ScreenShare, withPlaceholder: false }]);
  const cameraTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: false }]);

  const activeScreen =
    screenTracks.filter(isTrackReference).find((t) => !t.participant.isLocal) ??
    screenTracks.filter(isTrackReference).find((t) => t.participant.isLocal);
  const remoteCam = cameraTracks.filter(isTrackReference).find((t) => !t.participant.isLocal);
  const localCam = cameraTracks.filter(isTrackReference).find((t) => t.participant.isLocal);
  const remoteName = remoteCam?.participant?.name || "Interviewer";
  const remoteInitials = remoteName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const toggleMic = () => {
    void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
  };
  const toggleCam = () => {
    void localParticipant.setCameraEnabled(!isCameraEnabled);
  };
  const toggleScreen = () => {
    void localParticipant.setScreenShareEnabled(!isScreenShareEnabled);
  };
  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    void send(text);
  };

  return (
    <div className="relative flex h-full w-full flex-col bg-[#F4F8FC]">
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Main full-screen stage: screen share takes priority, otherwise remote participant */}
        <div className="relative flex h-full flex-1 items-center justify-center bg-[#0f1b3d]">
          <LiveElapsedTimer />

          {activeScreen ? (
            <>
              <VideoTrack trackRef={activeScreen} className="h-full w-full bg-black object-contain" />
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                <Monitor size={13} />
                {activeScreen.participant.isLocal ? "You are sharing your screen" : `${activeScreen.participant.name || "Interviewer"}'s screen`}
              </span>
            </>
          ) : remoteCam ? (
            <>
              <VideoTrack trackRef={remoteCam} className="h-full w-full object-cover" />
              <span className="absolute bottom-3 left-3 rounded-lg bg-black/65 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                {remoteName}
              </span>
            </>
          ) : (
            <div className="flex flex-col items-center gap-3 text-center text-white/90">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/15 text-2xl font-bold">
                {remoteInitials || "I"}
              </div>
              <p className="text-sm font-medium text-white/80">Waiting for interviewer to join…</p>
            </div>
          )}

          {/* Local PiP in top-right corner */}
          <div className="absolute right-3 top-3 z-20 h-28 w-44 overflow-hidden rounded-xl border-2 border-white/80 bg-[#1a2647] shadow-xl sm:h-32 sm:w-52">
            {isCameraEnabled && localCam ? (
              <VideoTrack trackRef={localCam} className="h-full w-full scale-x-[-1] object-cover" />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] text-white/70">
                <Video size={18} />
                <span>Camera off</span>
              </div>
            )}
            <span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
              You
            </span>
          </div>

          {/* When screen share is active, show remote camera thumbnail right below local PiP */}
          {activeScreen && remoteCam && (
            <div className="absolute right-3 top-36 z-20 h-24 w-40 overflow-hidden rounded-xl border-2 border-white/70 bg-[#1a2647] shadow-xl sm:top-40 sm:h-28 sm:w-44">
              <VideoTrack trackRef={remoteCam} className="h-full w-full object-cover" />
              <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {remoteName}
              </span>
            </div>
          )}
        </div>

        {/* Optional Chat Drawer */}
        {chatOpen && (
          <aside className="flex w-72 shrink-0 flex-col border-l border-[#e3e8ef] bg-white">
            <div className="border-b border-[#e3e8ef] px-4 py-2.5 text-xs font-bold text-[#0f1b3d]">
              Messages
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
              {chatMessages.length === 0 ? (
                <p className="text-center text-[#5d6985]">No messages yet.</p>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id} className="rounded-xl bg-[#f4f8fc] px-3 py-2">
                    <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px] text-[#5d6985]">
                      <span className="font-bold text-[#0f1b3d]">{m.from?.name || "Participant"}</span>
                      <span>{new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    <p className="text-[#0f1b3d] break-words">{m.message}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={submitChat} className="flex items-center gap-2 border-t border-[#e3e8ef] p-2.5">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Enter a message..."
                className="min-w-0 flex-1 rounded-lg border border-[#d3dae5] bg-white px-2.5 py-1.5 text-xs text-[#0f1b3d] focus:border-[#007EA7] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSending || !draft.trim()}
                className="rounded-lg bg-[#007EA7] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Send
              </button>
            </form>
          </aside>
        )}
      </div>

      {/* Bottom control bar */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-[#e3e8ef] bg-white px-4 py-3">
        <button
          type="button"
          onClick={toggleMic}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            isMicrophoneEnabled
              ? "border-[#d3dae5] bg-white text-[#0f1b3d] hover:bg-[#f4f8fc]"
              : "border-rose-300 bg-rose-50 text-rose-700"
          }`}
        >
          <span>{isMicrophoneEnabled ? "Mute" : "Unmute"}</span>
        </button>
        <button
          type="button"
          onClick={toggleCam}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            isCameraEnabled
              ? "border-[#d3dae5] bg-white text-[#0f1b3d] hover:bg-[#f4f8fc]"
              : "border-rose-300 bg-rose-50 text-rose-700"
          }`}
        >
          <Video size={14} />
          <span>{isCameraEnabled ? "Stop camera" : "Start camera"}</span>
        </button>
        <button
          type="button"
          onClick={toggleScreen}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            isScreenShareEnabled
              ? "border-[#007EA7] bg-[#e6f4f8] text-[#007EA7]"
              : "border-[#d3dae5] bg-white text-[#0f1b3d] hover:bg-[#f4f8fc]"
          }`}
        >
          <Monitor size={14} />
          <span>{isScreenShareEnabled ? "Stop sharing" : "Share screen"}</span>
        </button>
        <button
          type="button"
          onClick={() => setChatOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            chatOpen
              ? "border-[#007EA7] bg-[#e6f4f8] text-[#007EA7]"
              : "border-[#d3dae5] bg-white text-[#0f1b3d] hover:bg-[#f4f8fc]"
          }`}
        >
          <span>Chat</span>
        </button>
        <button
          type="button"
          onClick={onLeave}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
        >
          Leave
        </button>
      </div>
    </div>
  );
}

/** The live interview: connects to LiveKit with a server-minted token and the devices chosen in the lobby. */
export function LiveKitRoom({
  conn,
  choices,
  onLeave,
  onError,
}: {
  conn: JoinTokenDto;
  choices: LocalUserChoices;
  onLeave: () => void;
  onError: (e: unknown) => void;
}) {
  return (
    <div data-lk-theme="default" className="talentra-interview-room relative h-[min(78vh,760px)] overflow-hidden rounded-3xl border border-[#e3e8ef] shadow-xs">
      <Room
        serverUrl={conn.url}
        token={conn.token}
        connect
        video={choices.videoEnabled ? (choices.videoDeviceId ? { deviceId: choices.videoDeviceId } : true) : false}
        audio={choices.audioEnabled ? (choices.audioDeviceId ? { deviceId: choices.audioDeviceId } : true) : false}
        onDisconnected={onLeave}
        onError={onError}
        className="relative h-full"
      >
        <CandidatePipStage onLeave={onLeave} />
        <RoomAudioRenderer />
      </Room>
    </div>
  );
}
