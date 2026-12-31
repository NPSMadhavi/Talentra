import pino from "pino";
import { env } from "../config/env.js";

/** Replace query parameter values with [REDACTED] so auth codes/tokens never appear in HTTP logs. */
export function redactUrlQuery(url: string | undefined): string | undefined {
  if (!url) return url;
  const qIdx = url.indexOf("?");
  if (qIdx === -1) return url;
  const path = url.slice(0, qIdx);
  const query = url.slice(qIdx + 1);
  if (!query) return path;
  const redacted = query
    .split("&")
    .filter(Boolean)
    .map((part) => {
      const eqIdx = part.indexOf("=");
      return eqIdx === -1 ? part : `${part.slice(0, eqIdx)}=[REDACTED]`;
    })
    .join("&");
  return redacted ? `${path}?${redacted}` : path;
}

export const logger = pino({
  level: env.NODE_ENV === "production" ? "info" : "debug",
  redact: [
    "req.headers.cookie",
    "req.headers.authorization",
    "req.query.code",
    "req.query.token",
    "req.query.state",
    "req.query.t",
    "*.code",
    "*.token",
  ],
  transport: env.NODE_ENV === "development" ? { target: "pino-pretty" } : undefined,
});
