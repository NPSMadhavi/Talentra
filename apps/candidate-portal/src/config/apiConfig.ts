/**
 * Single source of truth for the API base URL and application origin across the entire frontend
 * (Candidate Portal, Admin Dashboard, Super Admin, Proctoring, Offer Letters, and Career API).
 *
 * To point the entire app at a different domain/backend:
 *   - Set `VITE_API_BASE` in `.env` (e.g. `https://api.yourdomain.com/api`), OR
 *   - Update `DEFAULT_API_BASE_URL` below.
 */
const DEFAULT_API_BASE_URL = "/api";

export const API_BASE_URL: string = (
  (import.meta.env.VITE_API_BASE as string | undefined)?.trim() || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

export const APP_ORIGIN: string = /^https?:\/\//i.test(API_BASE_URL)
  ? new URL(API_BASE_URL).origin
  : typeof window !== "undefined"
    ? window.location.origin
    : "";

/** Build a full API URL from any path (e.g. `/auth/me` or `/api/super-admin/companies`). */
export function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized =
    path === "/api"
      ? ""
      : path.startsWith("/api/")
        ? path.slice(4)
        : path.startsWith("/")
          ? path
          : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

let fetchPatched = false;

/**
 * Installs a lightweight fetch wrapper once at startup so any `fetch("/api/...")` call
 * automatically routes through `API_BASE_URL` when a custom domain/base URL is configured.
 */
export function installGlobalApiFetch(): void {
  if (fetchPatched || typeof window === "undefined") return;
  fetchPatched = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === "string" && (input === "/api" || input.startsWith("/api/"))) {
      return nativeFetch(buildApiUrl(input), init);
    }
    if (input instanceof Request) {
      const originPrefix = `${window.location.origin}/api`;
      if (input.url === originPrefix || input.url.startsWith(`${originPrefix}/`)) {
        const rel = input.url.slice(window.location.origin.length);
        return nativeFetch(new Request(buildApiUrl(rel), input), init);
      }
    }
    return nativeFetch(input, init);
  };
}
