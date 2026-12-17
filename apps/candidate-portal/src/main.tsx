import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./styles/index.css";
import { App } from "./App";
import { ToastProvider } from "./components/layout/Toasts";
import { installGlobalApiFetch } from "./config/apiConfig";
import { ApiError, onPortalAuthExpired } from "./lib/api";

installGlobalApiFetch();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 1,
    },
  },
});

let handlingAuthExpiry = false;
onPortalAuthExpired((portal) => {
  if (portal === "super-admin" || handlingAuthExpiry) return;
  handlingAuthExpiry = true;
  queryClient.setQueryData(["me", portal], null);
  void fetch(`/api/auth/logout?portal=${portal}`, {
    method: "POST",
    headers: { "x-verity-csrf": "1", "x-talentra-portal": portal },
    credentials: "include",
  })
    .catch(() => undefined)
    .finally(() => {
      handlingAuthExpiry = false;
    });
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
