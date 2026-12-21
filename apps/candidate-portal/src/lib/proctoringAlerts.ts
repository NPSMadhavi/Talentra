/** Client for the server-side proctoring alert log (POST /proctoring/telemetry). */
export type AlertSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface ServerAlert {
  incidentNumber: number;
  eventType: string;
  description: string;
  severity: AlertSeverity;
  source: string;
  at: string;
}

export interface ServerAlertResult {
  ok: boolean;
  recorded: boolean;
  maxAllowed: number;
  alertCount: number;
  terminated: boolean;
  alerts: ServerAlert[];
}

export async function postProctoringAlert(
  tenantSlug: string,
  body: {
    applicationId: string;
    attemptId?: string;
    eventType: string;
    description: string;
    severity: AlertSeverity;
    source: string;
  },
): Promise<ServerAlertResult | null> {
  try {
    const res = await fetch(`/api/t/${encodeURIComponent(tenantSlug)}/proctoring/telemetry`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as ServerAlertResult | null;
    return res.ok && data?.ok ? data : null;
  } catch {
    return null;
  }
}

export const formatAlertTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
