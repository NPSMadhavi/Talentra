import type { AdminCompanyChoice, ApiErrorBody } from "@verity/shared";
import { API_BASE_URL, buildApiUrl } from "@/config/apiConfig";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public fields?: Record<string, string[] | undefined>,
    public companies?: AdminCompanyChoice[],
    /** Human-readable explanation from the server, when it sent one. */
    public serverMessage?: string,
  ) {
    super(code);
  }
}

export type PortalMode = "super-admin" | "admin" | "candidate";

export function detectPortal(): PortalMode {
  if (typeof window === "undefined") return "candidate";
  const p = window.location.pathname;
  if (p.startsWith("/super-admin")) return "super-admin";
  if (p === "/admin" || p.startsWith("/admin/") || p === "/dashboard" || /^\/[^/]+\/(admin|dashboard)(\/|$)/.test(p)) {
    return "admin";
  }
  return "candidate";
}

type AuthExpiredListener = (portal: PortalMode, code: string) => void;
const authExpiredListeners = new Set<AuthExpiredListener>();

export function onPortalAuthExpired(listener: AuthExpiredListener): () => void {
  authExpiredListeners.add(listener);
  return () => {
    authExpiredListeners.delete(listener);
  };
}

export function notifyPortalAuthExpired(portal: PortalMode, code: string) {
  for (const listener of authExpiredListeners) {
    try {
      listener(portal, code);
    } catch {
      // ignore listener errors
    }
  }
}

function isLoginOrLogoutPath(path: string): boolean {
  return (
    path.startsWith("/auth/password/login") ||
    path.startsWith("/auth/password/reset") ||
    path.startsWith("/auth/email/request") ||
    path.startsWith("/auth/email/verify") ||
    path.startsWith("/auth/logout") ||
    path.startsWith("/auth/intents/")
  );
}

type Options = {
  method?: string;
  json?: unknown;
  form?: FormData;
  body?: BodyInit;
  contentType?: string;
  signal?: AbortSignal;
  portal?: "admin" | "candidate";
};

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const method = opts.method ?? (opts.json !== undefined || opts.form || opts.body ? "POST" : "GET");
  const portal: "admin" | "candidate" = opts.portal ?? (detectPortal() === "admin" ? "admin" : "candidate");
  const headers: Record<string, string> = {
    accept: "application/json",
    "x-talentra-portal": portal,
  };
  if (typeof window !== "undefined" && path.startsWith("/auth")) {
    const slugMatch = window.location.pathname.match(/^\/([^/]+)\/(admin|dashboard)(\/|$)/);
    const urlSlug = slugMatch?.[1];
    if (urlSlug && urlSlug !== "admin" && urlSlug !== "super-admin" && urlSlug !== "auth") {
      headers["x-tenant-slug"] = decodeURIComponent(urlSlug);
    }
  }
  if (method !== "GET") headers["x-verity-csrf"] = "1";
  let body: BodyInit | undefined;
  if (opts.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.form) {
    body = opts.form;
  } else if (opts.body) {
    body = opts.body;
    if (opts.contentType) headers["content-type"] = opts.contentType;
  }
  let res: Response;
  try {
    res = await fetch(buildApiUrl(path), {
      method,
      headers,
      body,
      credentials: "include",
      signal: opts.signal,
      ...(path.startsWith("/auth") ? { cache: "no-store" as const } : {}),
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "network");
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = undefined;
    }
  }
  if (!res.ok) {
    const body = data && typeof data === "object" ? (data as Partial<ApiErrorBody>) : undefined;
    const code = body?.error?.code ?? (res.status === 503 ? "service_unavailable" : "generic");
    if (res.status === 401 && !isLoginOrLogoutPath(path)) {
      notifyPortalAuthExpired(portal, code);
    }
    const companies = Array.isArray(body?.companies)
      ? body.companies.filter((company) => company && typeof company.id === "string" && typeof company.name === "string" && typeof company.slug === "string")
      : undefined;
    const message = typeof body?.error?.message === "string" && body.error.message !== code ? body.error.message : undefined;
    throw new ApiError(res.status, code, body?.error?.fields, companies, message);
  }
  if (text && data === undefined) throw new ApiError(res.status, "invalid_response");
  return data as T;
}

/** Tenant-scoped API path. */
export const tp = (slug: string, path = "") => `/t/${encodeURIComponent(slug)}${path}`;

export const fileUrl = (id: string) => `${API_BASE_URL}/files/${encodeURIComponent(id)}`;
export const oidcStartUrl = (provider: string, returnTo: string, link = false) =>
  `${API_BASE_URL}/auth/oidc/${provider.toLowerCase()}/start?${new URLSearchParams({ returnTo, ...(link ? { link: "1" } : {}) })}`;
export const icsUrl = (slug: string, roundId: string) => `${API_BASE_URL}${tp(slug, `/interviews/${roundId}/calendar.ics`)}`;
