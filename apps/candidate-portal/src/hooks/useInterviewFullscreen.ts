import { useCallback, useEffect, useRef } from "react";

export function useInterviewFullscreen() {
    const owned = useRef(false);
    const pending = useRef<Promise<void> | null>(null);
    const exitFullscreen = useCallback(() => {
        const leave = () => { if (owned.current && document.fullscreenElement === document.documentElement) { owned.current = false; void document.exitFullscreen().catch(() => undefined); } };
        if (pending.current) void pending.current.then(leave, () => undefined); else leave();
    }, []);
    const enterFullscreen = useCallback(() => { if (document.fullscreenElement || !document.fullscreenEnabled || pending.current) return; try { const request = document.documentElement.requestFullscreen(); pending.current = request; void request.then(() => { owned.current = document.fullscreenElement === document.documentElement; }, () => undefined).finally(() => { if (pending.current === request) pending.current = null; }); } catch { /* Fullscreen may be unavailable. */ } }, []);
    useEffect(() => { const onChange = () => { if (!document.fullscreenElement) owned.current = false; }; document.addEventListener("fullscreenchange", onChange); return () => { document.removeEventListener("fullscreenchange", onChange); exitFullscreen(); }; }, [exitFullscreen]);
    return { enterFullscreen, exitFullscreen };

}