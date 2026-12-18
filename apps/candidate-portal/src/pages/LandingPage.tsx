import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

/**
 * Official Talentra AI public landing page.
 * Renders the self-contained landing bundle in an isolated full-viewport frame
 * so all original styles, embedded assets, and animations are preserved with
 * zero CSS conflicts against the rest of the application.
 */
export function LandingPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const prevTitle = document.title;
    document.title = "Talentra AI — hiring platform";

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: unknown; to?: unknown } | null;
      if (data?.type === "talentra:navigate" && typeof data.to === "string" && data.to.startsWith("/")) {
        navigate(data.to);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      document.title = prevTitle;
    };
  }, [navigate]);

  return (
    <iframe
      src="/talentra-landing.html"
      title="Talentra AI — hiring platform"
      className="fixed inset-0 h-full w-full border-0 bg-[#f6f8fc]"
    />
  );
}
