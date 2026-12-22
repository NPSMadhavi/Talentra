import { useEffect, useRef, useState } from "react";

/**
 * Integration with the optional local Port Monitor (Talentra/port_monitor, http://127.0.0.1:4899).
 *
 * Policy:
 *  - Before the exam: an external display or removable storage blocks the start. Ordinary USB devices
 *    (a laptop's built-in webcam, keyboard, touchpad, Bluetooth, a mouse) do NOT — every laptop has them.
 *  - During the exam: anything that appears AFTER the exam started (new USB device, new removable drive,
 *    new Thunderbolt/USB4 device, an external display) is a hardware alert. The state at the start is the
 *    baseline, so devices that were already there are never flagged.
 *  - If the monitor was running at the start and stops answering, that is flagged once.
 *  - Without the monitor, the browser's own multi-screen signal (screen.isExtended) is used.
 */

const MONITOR_URL = "http://127.0.0.1:4899/status";

export interface PortItem {
  category: "USB" | "DISPLAY" | "STORAGE" | "HIGH_SPEED_BUS" | "ETHERNET" | "POWER_USBC";
  id: string;
  label: string;
}

export interface PortSnapshot {
  online: boolean;
  items: PortItem[];
  /** Items that must be removed before the exam can start. */
  blocking: PortItem[];
  usbCount: number;
  displaysCount: number;
  power: string;
}

const isBlocking = (i: PortItem) => i.category === "DISPLAY" || i.category === "STORAGE";

/** Normalise the monitor's /status payload into a flat list of connected external items. */
export function parsePortMonitorStatus(data: any): PortSnapshot {
  const items: PortItem[] = [];
  for (const d of Array.isArray(data?.usb?.devices) ? data.usb.devices : []) {
    items.push({ category: "USB", id: `usb:${d.id ?? d.label}`, label: String(d.label || "USB device") });
  }
  for (const d of Array.isArray(data?.displays?.externalDisplays) ? data.displays.externalDisplays : []) {
    items.push({ category: "DISPLAY", id: `display:${d.instance ?? d.type}`, label: `External display (${d.type || "monitor"})` });
  }
  const storage = data?.removableStorage && typeof data.removableStorage === "object" ? data.removableStorage : {};
  for (const [k, v] of Object.entries(storage)) {
    items.push({ category: "STORAGE", id: `storage:${k}`, label: `Removable storage ${k} (${String(v)})` });
  }
  const bus = data?.highSpeedBus && typeof data.highSpeedBus === "object" ? data.highSpeedBus : {};
  for (const [k, v] of Object.entries(bus)) {
    items.push({ category: "HIGH_SPEED_BUS", id: `bus:${k}`, label: `Thunderbolt / USB4 device (${String(v)})` });
  }
  return {
    online: data?.status === "ONLINE",
    items,
    blocking: items.filter(isBlocking),
    usbCount: Number(data?.usb?.count ?? 0),
    displaysCount: Number(data?.displays?.count ?? 0),
    power: String(data?.power?.label ?? "Unknown"),
  };
}

async function fetchSnapshot(): Promise<PortSnapshot | null> {
  try {
    const res = await fetch(MONITOR_URL, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return null;
    const parsed = parsePortMonitorStatus(await res.json());
    return parsed.online ? parsed : null;
  } catch {
    return null;
  }
}

function browserSnapshot(): PortSnapshot {
  const extended = Boolean((window.screen as any)?.isExtended);
  const items: PortItem[] = extended
    ? [{ category: "DISPLAY", id: "display:browser-extended", label: "Extended / secondary display" }]
    : [];
  return { online: false, items, blocking: items, usbCount: 0, displaysCount: extended ? 2 : 1, power: "Browser check" };
}

/** Pre-exam status for the system check (polls while mounted). */
export function usePortMonitorStatus(): PortSnapshot & { connected: boolean } {
  const [snap, setSnap] = useState<PortSnapshot>(() => browserSnapshot());
  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let misses = 0;
    let everOnline = false;
    const poll = async () => {
      const s = await fetchSnapshot();
      if (!active) return;
      if (s) {
        everOnline = true;
        misses = 0;
        setSnap(s);
        return;
      }
      misses++;
      setSnap(browserSnapshot());
      // Monitor not installed: stop knocking on localhost (keeps the console clean).
      if (!everOnline && misses >= 2 && timer !== undefined) {
        window.clearInterval(timer);
        timer = window.setInterval(() => active && setSnap(browserSnapshot()), 3000);
      }
    };
    void poll();
    timer = window.setInterval(() => void poll(), 2500);
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);
  return { ...snap, connected: snap.online };
}

export interface HardwareState {
  isOnline: boolean;
  usbCount: number;
  displaysCount: number;
  power: string;
}

/** In-exam guard: raises an alert for every external item that appears after the start. */
export function usePortMonitorGuard({
  enabled,
  onViolation,
}: {
  enabled: boolean;
  onViolation: (eventType: string, description: string, severity: "HIGH" | "CRITICAL", source: "PORT_MONITOR" | "DISPLAY_GUARD") => void;
}): HardwareState {
  const [hw, setHw] = useState<HardwareState>({ isOnline: false, usbCount: 0, displaysCount: 1, power: "Unknown" });
  const onViolationRef = useRef(onViolation);
  onViolationRef.current = onViolation;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let timer: number | undefined;
    let baseline: Set<string> | null = null;
    const flagged = new Set<string>();
    let monitorSeen = false;
    let monitorLostFlagged = false;
    let misses = 0;
    let lastDisplayAlertAt = 0;

    const flag = (item: PortItem) => {
      if (flagged.has(item.id)) return;
      flagged.add(item.id);
      if (item.category === "DISPLAY") {
        onViolationRef.current(
          "multi_display_detected",
          `Hardware alert: ${item.label} connected. Disconnect external monitors.`,
          "CRITICAL",
          "DISPLAY_GUARD",
        );
      } else {
        onViolationRef.current(
          item.category === "STORAGE" ? "removable_storage_connected" : "external_device_connected",
          `Hardware alert: ${item.label} was connected during the assessment.`,
          "CRITICAL",
          "PORT_MONITOR",
        );
      }
    };

    const poll = async () => {
      // Monitor not installed: stop knocking on localhost after two tries and use the browser check.
      const snap = monitorSeen || misses < 2 ? await fetchSnapshot() : null;
      if (!active) return;
      if (snap) {
        monitorSeen = true;
        misses = 0;
        monitorLostFlagged = false;
        setHw({ isOnline: true, usbCount: snap.usbCount, displaysCount: snap.displaysCount + 1, power: snap.power });
        if (!baseline) {
          // Already-connected devices are the baseline; displays/storage were blocked by the system check.
          baseline = new Set(snap.items.filter((i) => !isBlocking(i)).map((i) => i.id));
        }
        for (const item of snap.items) {
          if (isBlocking(item) || !baseline.has(item.id)) flag(item);
        }
        // An item that went away may come back later: allow it to be flagged again.
        const present = new Set(snap.items.map((i) => i.id));
        for (const id of [...flagged]) if (!present.has(id)) flagged.delete(id);
        return;
      }

      misses++;
      if (monitorSeen && misses >= 2 && !monitorLostFlagged) {
        monitorLostFlagged = true;
        onViolationRef.current(
          "port_monitor_stopped",
          "The hardware port monitor stopped responding during the assessment.",
          "HIGH",
          "PORT_MONITOR",
        );
      }
      const b = browserSnapshot();
      setHw((prev) => ({ ...prev, isOnline: false, displaysCount: b.displaysCount }));
      const now = Date.now();
      if (b.blocking.length > 0 && now - lastDisplayAlertAt > 15_000) {
        lastDisplayAlertAt = now;
        onViolationRef.current(
          "multi_display_detected",
          "Hardware alert: an extended / secondary display is connected. Disconnect external monitors.",
          "CRITICAL",
          "DISPLAY_GUARD",
        );
      }
    };

    void poll();
    timer = window.setInterval(() => void poll(), 2000);
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [enabled]);

  return hw;
}
