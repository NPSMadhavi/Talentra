import { useCallback, useState } from "react";
import { api, tp } from "@/lib/api";

export interface DetectedLocation {
  city: string;
  state: string;
  country: string;
  postalCode: string;
  addressLine: string;
}

/**
 * Asks the browser for the candidate's current position (they see the browser's permission
 * prompt) and turns it into an address via the server. Nothing is stored until they save.
 */
export function useCurrentLocation(tenantSlug: string) {
  const [location, setLocation] = useState<DetectedLocation | null>(null);
  const [status, setStatus] = useState<"idle" | "locating" | "done" | "denied" | "failed">("idle");

  const detect = useCallback((): Promise<DetectedLocation | null> => {
    if (!("geolocation" in navigator)) {
      setStatus("failed");
      return Promise.resolve(null);
    }
    setStatus("locating");
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const q = new URLSearchParams({ lat: String(pos.coords.latitude), lon: String(pos.coords.longitude) });
            const loc = await api<DetectedLocation>(tp(tenantSlug, `/profile/location?${q}`));
            setLocation(loc);
            setStatus("done");
            resolve(loc);
          } catch {
            setStatus("failed");
            resolve(null);
          }
        },
        (err) => {
          setStatus(err.code === err.PERMISSION_DENIED ? "denied" : "failed");
          resolve(null);
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60 * 1000 },
      );
    });
  }, [tenantSlug]);

  return { location, status, detect };
}
