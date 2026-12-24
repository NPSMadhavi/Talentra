import { useTranslation } from "react-i18next";
import { ApiError } from "./api";

const RAW_CODE_RE = /^[a-z0-9_:-]+$/i;

function friendlyByStatus(status: number): string | null {
  if (status === 0) return "We couldn't connect right now. Please check your internet connection and try again.";
  if (status === 401) return "Please sign in to continue.";
  if (status === 403) return "You don't have access to view this right now.";
  if (status === 404) return "We couldn't find what you're looking for. It may have been moved or removed.";
  if (status === 408) return "This took too long to load. Please try again.";
  if (status === 410) return "This link is no longer available or has expired.";
  if (status === 429) return "Too many attempts right now. Please wait a moment and try again.";
  if (status >= 500) return "This is temporarily unavailable. Please try again in a moment.";
  return null;
}

/** Map an API error to clear, human-friendly text — never exposing raw error codes. */
export function useErrorText() {
  const { t, i18n } = useTranslation();
  return (err: unknown) => {
    if (err instanceof ApiError) {
      const key = `errors.${err.code}`;
      if (i18n.exists(key)) return t(key);
      if (err.serverMessage && !RAW_CODE_RE.test(err.serverMessage.trim())) {
        return err.serverMessage;
      }
      const byStatus = friendlyByStatus(err.status);
      if (byStatus) return byStatus;
    }
    return t("errors.generic", "Something went wrong. Please try again in a moment.");
  };
}
