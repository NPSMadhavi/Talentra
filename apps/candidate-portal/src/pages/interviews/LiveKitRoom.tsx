import { useEffect, useState } from "react";
import { LiveKitRoom as Room, RoomAudioRenderer, VideoConference, useRoomContext, type LocalUserChoices } from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import type { JoinTokenDto } from "@verity/shared";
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
    <div className="pointer-events-none absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 font-mono text-xs font-bold text-white backdrop-blur-xs">
      <span className={`h-2 w-2 rounded-full ${bothJoined ? "bg-rose-500 animate-pulse" : "bg-amber-400"}`} />
      <span>{bothJoined ? label : "00:00"}</span>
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
    <div data-lk-theme="default" className="talentra-interview-room relative h-[min(78vh,760px)] overflow-hidden rounded-3xl">
      <Room
        serverUrl={conn.url}
        token={conn.token}
        connect
        video={choices.videoEnabled ? { deviceId: choices.videoDeviceId } : false}
        audio={choices.audioEnabled ? { deviceId: choices.audioDeviceId } : false}
        onDisconnected={onLeave}
        onError={onError}
        className="relative h-full"
      >
        <LiveElapsedTimer />
        <VideoConference />
        <RoomAudioRenderer />
      </Room>
    </div>
  );
}
