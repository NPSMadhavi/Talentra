const STORAGE_KEY = "talentra.tz";

const COMMON_ZONES = [
  "UTC",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Dubai",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Australia/Sydney",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
];

export function isValidTimeZone(tz: string | null | undefined): tz is string {
  if (!tz || typeof tz !== "string") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function browserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(tz) ? tz : "UTC";
  } catch {
    return "UTC";
  }
}

export function resolveTimeZone(...candidates: Array<string | null | undefined>): string {
  for (const c of candidates) {
    if (isValidTimeZone(c)) return c;
  }
  return browserTimeZone();
}

export function getStoredTimeZone(): string | null {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return isValidTimeZone(v) ? v : null;
  } catch {
    return null;
  }
}

export function setStoredTimeZone(tz: string): void {
  try {
    if (isValidTimeZone(tz)) window.localStorage.setItem(STORAGE_KEY, tz);
  } catch {
    // ignore storage quota / privacy errors
  }
}

/** DST-aware short timezone abbreviation (e.g. IST, SGT, GMT, BST, EST, EDT, UTC) for a specific instant. */
export function tzShortName(timeZone: string, at: Date | string = new Date()): string {
  const date = typeof at === "string" ? new Date(at) : at;
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    }).formatToParts(safeDate);
    return parts.find((p) => p.type === "timeZoneName")?.value || timeZone;
  } catch {
    return timeZone;
  }
}

export function timezoneOptions(extra: Array<string | null | undefined> = []): string[] {
  const supported =
    typeof Intl !== "undefined" && "supportedValuesOf" in Intl
      ? ((Intl as unknown as { supportedValuesOf: (key: string) => string[] }).supportedValuesOf("timeZone") ?? [])
      : [];
  const ordered = new Set<string>();
  for (const z of [...extra, browserTimeZone(), ...COMMON_ZONES, ...supported]) {
    if (isValidTimeZone(z)) ordered.add(z);
  }
  return [...ordered];
}
