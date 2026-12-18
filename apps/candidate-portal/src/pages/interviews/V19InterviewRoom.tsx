import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, ChevronLeft, Monitor, Shield, Video, X } from "@/components/ui/icons";

type CheckState = "todo" | "ok" | "no";

const VIRTUAL_CAM_RE = /virtual|obs|manycam|snap camera|droidcam|camo|epoccam|xsplit|splitcam|iriun|ndi|vcam/i;

function fmtElapsed(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export function V19InterviewRoom({
  tenantSlug,
  appId,
  roundId,
  roundTitle,
  interviewerName = "Hiring Team",
  canJoinLiveKit = false,
}: {
  tenantSlug: string;
  appId: string;
  roundId: string;
  roundTitle: string;
  interviewerName?: string;
  canJoinLiveKit?: boolean;
}) {
  const navigate = useNavigate();
  const [checks, setChecks] = useState<{
    cam: CheckState;
    mic: CheckState;
    vcam: CheckState;
    scr: CheckState;
    one: CheckState;
  }>({ cam: "todo", mic: "todo", vcam: "todo", scr: "todo", one: "todo" });
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [camStream, setCamStream] = useState<MediaStream | null>(null);
  const [scrStream, setScrStream] = useState<MediaStream | null>(null);
  const [joined, setJoined] = useState(false);
  const [leftCall, setLeftCall] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMsgs, setChatMsgs] = useState<Array<{ who: string; text: string }>>([]);
  const [warnText, setWarnText] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const preVideoRef = useRef<HTMLVideoElement | null>(null);
  const selfVideoRef = useRef<HTMLVideoElement | null>(null);

  const stopStreams = () => {
    camStream?.getTracks().forEach((t) => t.stop());
    scrStream?.getTracks().forEach((t) => t.stop());
    setCamStream(null);
    setScrStream(null);
  };

  useEffect(() => {
    return () => {
      camStream?.getTracks().forEach((t) => t.stop());
      scrStream?.getTracks().forEach((t) => t.stop());
    };
  }, [camStream, scrStream]);

  useEffect(() => {
    if (preVideoRef.current && camStream && !joined) {
      preVideoRef.current.srcObject = camStream;
    }
    if (selfVideoRef.current && camStream && joined && camOn) {
      selfVideoRef.current.srcObject = camStream;
    }
  }, [camStream, joined, camOn]);

  useEffect(() => {
    if (!joined || leftCall) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [joined, leftCall]);

  const checkCamMic = async () => {
    try {
      camStream?.getTracks().forEach((t) => t.stop());
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
      }
      setCamStream(stream);
      const hasMic = stream.getAudioTracks().length > 0;
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const videoDevs = devices.filter((d) => d.kind === "videoinput");
      const vTrack = stream.getVideoTracks()[0];
      const badCams = videoDevs.filter((d) => VIRTUAL_CAM_RE.test(d.label)).map((d) => d.label);
      if (vTrack && VIRTUAL_CAM_RE.test(vTrack.label) && !badCams.includes(vTrack.label)) {
        badCams.push(vTrack.label);
      }

      setChecks((prev) => ({
        ...prev,
        cam: "ok",
        mic: hasMic ? "ok" : "no",
        vcam: badCams.length > 0 ? "no" : "ok",
      }));
      setMessages((prev) => ({
        ...prev,
        cam: "Camera is on.",
        mic: hasMic ? "Microphone is on." : "We couldn't find a microphone. Plug one in, then try again.",
        vcam:
          badCams.length > 0
            ? `Virtual camera found: ${badCams[0]}. Turn it off, then re-check.`
            : "No virtual camera software found.",
      }));
      setMicOn(true);
      setCamOn(true);
    } catch {
      setChecks((prev) => ({ ...prev, cam: "no" }));
      setMessages((prev) => ({
        ...prev,
        cam: "We couldn't open your camera or mic. Allow access in your browser, then try again.",
      }));
    }
  };

  const shareScreen = async () => {
    try {
      scrStream?.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = stream.getVideoTracks()[0];
      const surface = track?.getSettings?.().displaySurface;
      if (track) {
        track.onended = () => {
          setScrStream(null);
          setChecks((prev) => ({ ...prev, scr: "no", one: "todo" }));
          setMessages((prev) => ({ ...prev, scr: "Screen sharing stopped. Share your entire screen again." }));
          if (joined && !leftCall) {
            setWarnText("Screen sharing stopped. Share your entire screen again to continue.");
          }
        };
      }
      if (surface && surface !== "monitor") {
        stream.getTracks().forEach((t) => t.stop());
        setScrStream(null);
        setChecks((prev) => ({ ...prev, scr: "no" }));
        setMessages((prev) => ({ ...prev, scr: "You shared a window or tab. Share your entire screen instead." }));
        return;
      }
      if ((window.screen as any).isExtended === true) {
        stream.getTracks().forEach((t) => t.stop());
        setScrStream(null);
        setChecks((prev) => ({ ...prev, scr: "ok", one: "no" }));
        setMessages((prev) => ({
          ...prev,
          scr: "Entire screen shared.",
          one: "We can see a second display. Disconnect it, then share again.",
        }));
        return;
      }
      setScrStream(stream);
      setWarnText("");
      setChecks((prev) => ({ ...prev, scr: "ok", one: "ok" }));
      setMessages((prev) => ({
        ...prev,
        scr: "Entire screen shared.",
        one: "One display detected.",
      }));
    } catch {
      setChecks((prev) => ({ ...prev, scr: "no" }));
      setMessages((prev) => ({
        ...prev,
        scr: "Screen sharing didn't start. Allow screen sharing in your browser, then try again.",
      }));
    }
  };

  const allPassed =
    checks.cam === "ok" &&
    checks.mic === "ok" &&
    checks.vcam === "ok" &&
    checks.scr === "ok" &&
    checks.one === "ok";

  const handleJoin = () => {
    if (canJoinLiveKit) {
      stopStreams();
      navigate(`/${tenantSlug}/applications/${appId}/interviews/${roundId}/join`);
      return;
    }
    document.documentElement.requestFullscreen?.().catch(() => undefined);
    setElapsedSec(0);
    setJoined(true);
    setLeftCall(false);
  };

  const handleLeaveCall = () => {
    stopStreams();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    setConfirmLeave(false);
    setLeftCall(true);
  };

  if (leftCall) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <section className="v19-card text-center">
          <div className="v19-hd">
            <span className="v19-pill wait">
              <i />
              Call ended
            </span>
            <h2 className="mx-auto">You left the interview</h2>
            <p className="v19-lead mx-auto">
              Camera, mic and screen sharing have stopped. You can rejoin from here.
            </p>
          </div>
          <div className="v19-ab">
            <div className="l" />
            <div className="r">
              <Link to={`/${tenantSlug}/applications/${appId}`} className="v19-btn g">
                <ChevronLeft size={16} />
                Back to my application
              </Link>
              <button
                type="button"
                className="v19-btn p"
                onClick={() => {
                  setLeftCall(false);
                  setJoined(false);
                }}
              >
                <Video size={16} />
                Rejoin interview
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (joined) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-[#0b1430] text-white">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5">
          <div>
            <b className="block font-display text-base font-bold text-white">{roundTitle}</b>
            <span className="text-xs text-[#aebbd6]">with {interviewerName} · Hiring team</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold">
              <i className="h-2 w-2 rounded-full bg-[#5ee0b0]" />
              {fmtElapsed(elapsedSec)}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold">
              <i className="h-2 w-2 rounded-full bg-[#ff6b63] animate-pulse" />
              Screen shared
            </span>
          </div>
        </div>

        {warnText && (
          <div className="mx-5 mb-2 flex items-center gap-3 rounded-xl bg-[#fff3cd] px-3.5 py-2.5 text-xs font-semibold text-[#5c4400]">
            <Shield size={16} />
            <span>{warnText}</span>
            <button
              type="button"
              className="ml-auto rounded-full bg-white px-3 py-1 text-[#0f1b3d]"
              onClick={() => void shareScreen()}
            >
              Share again
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1 gap-3.5 px-5 pb-3">
          <div className="relative grid flex-1 place-items-center overflow-hidden rounded-[22px] bg-gradient-to-br from-[#14264f] to-[#0f1b3d]">
            <div className="grid place-items-center gap-3 text-center text-[#cfe0ee]">
              <div className="grid h-28 w-28 place-items-center rounded-full bg-gradient-to-br from-[#1a77a7] to-[#1b9ab8] font-display text-4xl font-extrabold text-white">
                {interviewerName.slice(0, 2).toUpperCase()}
              </div>
              <p className="text-sm">Waiting for {interviewerName} to join…</p>
            </div>

            <div className="absolute bottom-4 right-4 aspect-[16/10] w-56 overflow-hidden rounded-2xl border-2 border-white/30 bg-[#1b2b52] shadow-2xl">
              {camOn && camStream ? (
                <video ref={selfVideoRef} autoPlay muted playsInline className="h-full w-full object-cover scale-x-[-1]" />
              ) : (
                <div className="grid h-full place-items-center text-xs text-[#cfe0ee]">Camera off</div>
              )}
              <span className="absolute bottom-2 left-2 rounded-full bg-[#0f1b3d]/80 px-2.5 py-0.5 text-[11px] font-semibold">
                You{micOn ? "" : " · Muted"}
              </span>
            </div>
          </div>

          {chatOpen && (
            <aside className="flex w-80 flex-col overflow-hidden rounded-[22px] bg-white text-[#1d2a4a]">
              <header className="flex items-center justify-between border-b border-[#e3e8ef] px-4 py-3.5 font-bold text-[#0f1b3d]">
                <span>Chat</span>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  className="grid h-8 w-8 place-items-center rounded-lg bg-[#f5f7f9]"
                >
                  <X size={16} />
                </button>
              </header>
              <div className="flex-1 space-y-2.5 overflow-auto p-3.5">
                {chatMsgs.map((m, idx) => (
                  <div
                    key={idx}
                    className={`max-w-[88%] rounded-xl px-3 py-2 text-xs ${
                      m.who === "You" ? "ml-auto bg-[#1a77a7] text-white" : "bg-[#f5f7f9] text-[#1d2a4a]"
                    }`}
                  >
                    <small className="block text-[10px] font-semibold opacity-75">{m.who}</small>
                    {m.text}
                  </div>
                ))}
              </div>
              <form
                className="flex gap-2 border-t border-[#e3e8ef] p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = chatInput.trim();
                  if (!v) return;
                  setChatMsgs((prev) => [...prev, { who: "You", text: v }]);
                  setChatInput("");
                }}
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Type a message"
                  className="h-10 flex-1 rounded-xl border border-[#d3dae5] px-3 text-xs text-[#0f1b3d] outline-none focus:border-[#1a77a7]"
                />
                <button type="submit" className="rounded-xl bg-[#1a77a7] px-3 text-xs font-bold text-white">
                  Send
                </button>
              </form>
            </aside>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 px-4 pb-5 pt-2">
          <button
            type="button"
            onClick={() => {
              const next = !micOn;
              setMicOn(next);
              camStream?.getAudioTracks().forEach((t) => (t.enabled = next));
            }}
            className={`min-w-[84px] rounded-2xl px-4 py-2.5 text-xs font-semibold ${
              micOn ? "bg-white/15 text-white" : "bg-white text-[#0f1b3d]"
            }`}
          >
            {micOn ? "Mute" : "Unmute"}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !camOn;
              setCamOn(next);
              camStream?.getVideoTracks().forEach((t) => (t.enabled = next));
            }}
            className={`min-w-[84px] rounded-2xl px-4 py-2.5 text-xs font-semibold ${
              camOn ? "bg-white/15 text-white" : "bg-white text-[#0f1b3d]"
            }`}
          >
            {camOn ? "Stop video" : "Start video"}
          </button>
          <div className="min-w-[96px] rounded-2xl bg-[#5ee0b0]/15 px-4 py-2.5 text-center text-xs font-semibold text-[#9af0cd]">
            Screen shared
          </div>
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            className={`min-w-[78px] rounded-2xl px-4 py-2.5 text-xs font-semibold ${
              chatOpen ? "bg-white text-[#0f1b3d]" : "bg-white/15 text-white"
            }`}
          >
            Chat
          </button>
          <button
            type="button"
            onClick={() => {
              if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
              else document.documentElement.requestFullscreen?.().catch(() => undefined);
            }}
            className="min-w-[88px] rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white"
          >
            Full screen
          </button>
          <button
            type="button"
            onClick={() => setConfirmLeave(true)}
            className="min-w-[78px] rounded-2xl bg-[#d9382f] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#c22d25]"
          >
            Leave
          </button>
        </div>

        {confirmLeave && (
          <div className="fixed inset-0 z-10 grid place-items-center bg-[#070c1e]/75 p-5">
            <div className="max-w-sm rounded-[22px] bg-white p-6 text-center text-[#1d2a4a]">
              <h3 className="font-display text-lg font-bold text-[#0f1b3d]">Leave the interview?</h3>
              <p className="mt-1.5 text-sm text-[#5d6985]">
                {interviewerName} will see that you left. You can rejoin from this page.
              </p>
              <div className="mt-5 flex justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmLeave(false)}
                  className="v19-btn g s"
                >
                  Stay in call
                </button>
                <button
                  type="button"
                  onClick={handleLeaveCall}
                  className="rounded-full bg-[#c2362f] px-4 py-2 text-xs font-semibold text-white"
                >
                  Leave call
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const deviceRows = [
    { key: "cam", title: "Camera on", def: "Sit facing a light, with your face in frame." },
    { key: "mic", title: "Microphone working", def: "We check that a microphone is connected." },
    { key: "vcam", title: "No virtual camera", def: "We look for virtual or extra camera software." },
    { key: "scr", title: "Entire screen shared", def: "When asked, pick “Entire screen”." },
    { key: "one", title: "One display only", def: "Disconnect any external monitor or projector." },
  ] as const;

  return (
    <div className="mx-auto max-w-[1040px] space-y-5 py-4">
      <Link
        to={`/${tenantSlug}/applications/${appId}`}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#146592] no-underline"
      >
        <ChevronLeft size={16} />
        Back to my application
      </Link>

      <div>
        <h1 className="font-display text-[26px] font-extrabold text-[#0f1b3d]">{roundTitle}</h1>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <span className="rounded-full border border-[#e3e8ef] bg-white px-3 py-1 text-[13px] font-medium">60 min</span>
          <span className="rounded-full border border-[#e3e8ef] bg-white px-3 py-1 text-[13px] font-medium">Video call</span>
          <span className="rounded-full border border-[#e3e8ef] bg-white px-3 py-1 text-[13px] font-medium">
            with {interviewerName}
          </span>
          <span className="rounded-full border border-[#e3e8ef] bg-white px-3 py-1 text-[13px] font-medium">
            Camera, mic and screen are checked before you join
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
        <section className="space-y-4">
          <div className="relative grid aspect-[4/3] max-h-[420px] w-full place-items-center overflow-hidden rounded-[20px] bg-gradient-to-br from-[#0f1b3d] to-[#14264f] text-[#cfe0ee]">
            {camStream ? (
              <>
                <video ref={preVideoRef} autoPlay muted playsInline className="h-full w-full object-contain scale-x-[-1]" />
                <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-[#0f1b3d]/85 px-3 py-1 text-xs font-semibold text-white">
                  <span className="h-2 w-2 rounded-full bg-[#ff6b63]" />
                  Live
                </span>
              </>
            ) : (
              <div className="space-y-2 text-center">
                <Video size={28} className="mx-auto text-[#8b95ad]" />
                <p className="text-sm">Camera is off</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void checkCamMic()}
              className={`v19-btn ${checks.cam === "ok" ? "g s" : "p"}`}
            >
              <Video size={16} />
              {checks.cam === "ok" ? "Re-check camera and mic" : "Turn on camera and mic"}
            </button>
            <button
              type="button"
              onClick={() => void shareScreen()}
              className={`v19-btn ${checks.scr === "ok" && checks.one === "ok" ? "g s" : "p"}`}
            >
              <Monitor size={16} />
              {checks.scr === "ok" && checks.one === "ok" ? "Share screen again" : "Share entire screen"}
            </button>
          </div>
        </section>

        <aside className="rounded-[20px] border border-[#e3e8ef] bg-white p-5">
          <h3 className="mb-3 font-display text-base font-bold text-[#0f1b3d]">Device check</h3>
          <ul className="divide-y divide-[#e3e8ef]">
            {deviceRows.map((row) => {
              const st = checks[row.key];
              return (
                <li key={row.key} className="grid grid-cols-[34px_1fr_auto] items-center gap-3 py-3">
                  <span
                    className={`grid h-[34px] w-[34px] place-items-center rounded-[11px] ${
                      st === "ok"
                        ? "bg-[#e6f7f1] text-[#0f7a55]"
                        : st === "no"
                          ? "bg-[#fdeeed] text-[#c2362f]"
                          : "bg-[#f5f7f9] text-[#5d6985]"
                    }`}
                  >
                    {st === "ok" ? <Check size={16} /> : st === "no" ? <X size={16} /> : <Shield size={16} />}
                  </span>
                  <div className="min-w-0">
                    <b className="block text-[14px] text-[#0f1b3d]">{row.title}</b>
                    <small className={`block text-[12.5px] leading-snug ${st === "no" ? "text-[#c2362f]" : "text-[#5d6985]"}`}>
                      {st === "todo" ? row.def : messages[row.key] || row.def}
                    </small>
                  </div>
                  <em
                    className={`text-[12px] font-bold not-italic ${
                      st === "ok" ? "text-[#0f7a55]" : st === "no" ? "text-[#c2362f]" : "text-[#8b95ad]"
                    }`}
                  >
                    {st === "ok" ? "Passed" : st === "no" ? "Failed" : "Pending"}
                  </em>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>

      <div className="sticky bottom-3.5 flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-[#e3e8ef] bg-white px-5 py-4 shadow-[0_14px_34px_rgba(15,27,61,0.1)]">
        <span className="text-[14.5px] text-[#5d6985]">
          {allPassed ? <b className="text-[#0f1b3d]">All checks passed.</b> : "Finish the checks to join."}
        </span>
        <button
          type="button"
          disabled={!allPassed}
          onClick={handleJoin}
          className="v19-btn p"
        >
          <Video size={16} />
          Join interview
        </button>
      </div>
    </div>
  );
}
