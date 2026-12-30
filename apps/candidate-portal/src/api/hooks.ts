import { claimBrowserStorage } from "@/lib/storageScope";
import {
  useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient,
} from "@tanstack/react-query";
import type {
  AcceptOfferInput, ApplicationDraftDto, ApplicationListItem, ApplicationOverview, AssessmentInviteDto, AttemptDto,
  AuthProviderKey, CandidateRegisterInput, DeclineOfferInput, DraftUpdate, InterviewRoundDto, JobPublic, JoinTokenDto, LinkIntentDto, NotificationDto,
  OfferDto, OnboardingDto, Paginated, ProctoringEventsInput, ProfileDto, ProfileInput, ResumeSummary, SessionUser,
  SubmitApplicationInput, TenantPublic,
} from "@verity/shared";
import { api, detectPortal, tp } from "@/lib/api";

export const qk = {
  me: (portal: "admin" | "candidate" = "candidate") => ["me", portal] as const,
  providers: ["providers"] as const,
  tenant: (s: string) => ["tenant", s] as const,
  job: (s: string, ref: string) => ["job", s, ref] as const,
  profile: (s: string) => ["profile", s] as const,
  apps: (s: string) => ["apps", s] as const,
  overview: (s: string, id: string) => ["overview", s, id] as const,
  draft: (s: string, id: string) => ["draft", s, id] as const,
  assessments: (s: string, appId: string) => ["assessments", s, appId] as const,
  assessment: (s: string, id: string) => ["assessment", s, id] as const,
  interviews: (s: string, appId: string) => ["interviews", s, appId] as const,
  interview: (s: string, id: string) => ["interview", s, id] as const,
  offer: (s: string, appId: string) => ["offer", s, appId] as const,
  onboarding: (s: string, appId: string) => ["onboarding", s, appId] as const,
  notifications: (s: string) => ["notifications", s] as const,
  intent: (id: string) => ["intent", id] as const,
};

/** Refresh everything that depends on an application's state. */
export function invalidateApplication(qc: QueryClient, slug: string, appId?: string) {
  void qc.invalidateQueries({ queryKey: qk.apps(slug), refetchType: "all" });
  void qc.invalidateQueries({ queryKey: qk.notifications(slug), refetchType: "all" });
  if (appId) {
    for (const key of [qk.overview(slug, appId), qk.assessments(slug, appId), qk.interviews(slug, appId), qk.offer(slug, appId), qk.onboarding(slug, appId), qk.draft(slug, appId)]) {
      void qc.invalidateQueries({ queryKey: key, refetchType: "all" });
    }
    void qc.invalidateQueries({ queryKey: ["interview", slug], refetchType: "all" });
    void qc.invalidateQueries({ queryKey: ["assessment", slug], refetchType: "all" });
  }
}

// ── Session & auth ─────────────────────────

export const useMe = (portal?: "admin" | "candidate") => {
  const resolvedPortal: "admin" | "candidate" = portal ?? (detectPortal() === "admin" ? "admin" : "candidate");
  return useQuery({
    queryKey: qk.me(resolvedPortal),
    queryFn: () =>
      api<{ user: SessionUser | null }>(`/auth/me?portal=${resolvedPortal}`, { portal: resolvedPortal }).then((r) => {
        claimBrowserStorage(resolvedPortal, r.user?.id ?? null);
        return r.user;
      }),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
};

export function useUpdateTimezone(portal?: "admin" | "candidate") {
  const qc = useQueryClient();
  const resolvedPortal: "admin" | "candidate" = portal ?? (detectPortal() === "admin" ? "admin" : "candidate");
  return useMutation({
    mutationFn: (timezone: string) =>
      api<{ timezone: string }>(`/auth/me/timezone?portal=${resolvedPortal}`, {
        method: "PATCH",
        json: { timezone },
        portal: resolvedPortal,
      }),
    onSuccess: (res) => {
      qc.setQueryData<SessionUser | null>(qk.me(resolvedPortal), (prev) =>
        prev ? { ...prev, timezone: res.timezone } : prev,
      );
    },
  });
}

export const useProviders = () =>
  useQuery({ queryKey: qk.providers, queryFn: () => api<{ providers: AuthProviderKey[] }>("/auth/providers").then((r) => r.providers), staleTime: Infinity });

export function useLogout(portal?: "admin" | "candidate") {
  const qc = useQueryClient();
  const resolvedPortal: "admin" | "candidate" = portal ?? (detectPortal() === "admin" ? "admin" : "candidate");
  return useMutation({
    mutationFn: () => api<void>(`/auth/logout?portal=${resolvedPortal}`, { method: "POST", portal: resolvedPortal }),
    onSuccess: () => {
      claimBrowserStorage(resolvedPortal, null);
      qc.clear();
      qc.setQueryData(qk.me(resolvedPortal), null);
    },
  });
}

export const useRequestCode = () =>
  useMutation({ mutationFn: (v: { email: string; tenant?: string }) => api<{ ok: true }>("/auth/email/request", { json: v, portal: "candidate" }) });

export function useAdminPasswordLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { email: string; password: string; tenantSlug?: string; companyId?: string }) =>
      api<{ ok: true; tenantSlug?: string; companyName?: string }>("/auth/password/login", { json: v, portal: "admin" }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk.me("admin") });
      await qc.refetchQueries({ queryKey: qk.me("admin") });
    },
  });
}

export const useRequestAdminPasswordReset = () =>
  useMutation({
    mutationFn: (v: { email: string; tenantSlug?: string }) =>
      api<{ ok: true }>("/auth/password/reset/request", { json: v, portal: "admin" }),
  });

export const useResetAdminPassword = () =>
  useMutation({
    mutationFn: (v: { token: string; password: string; companyId?: string; tenantSlug?: string }) =>
      api<{ ok: true }>("/auth/password/reset", { json: v, portal: "admin" }),
  });

/** Candidate username + password sign-in (username or email). */
export function useCandidateLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { identifier: string; password: string; tenant?: string }) =>
      api<{ ok: true; returnTo: string | null }>("/auth/candidate/login", { json: v, portal: "candidate" }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk.me("candidate") });
      await qc.refetchQueries({ queryKey: qk.me("candidate") });
    },
  });
}

/** Registration step 1: checks the username/email are free and emails a 6-digit verification code. */
export const useCandidateRegisterCode = () =>
  useMutation({
    mutationFn: (v: { firstName: string; username: string; email: string; tenant?: string }) =>
      api<{ ok: true; email: string; expiresInMinutes: number }>("/auth/candidate/register/code", { json: v, portal: "candidate" }),
  });

/** Registration step 2: creates the account with the emailed code and signs the candidate in. */
export function useCandidateRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: CandidateRegisterInput & { tenant?: string }) =>
      api<{ ok: true; username: string }>("/auth/candidate/register", { json: v, portal: "candidate" }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk.me("candidate") });
      await qc.refetchQueries({ queryKey: qk.me("candidate") });
    },
  });
}

export const useCandidateForgotPassword = () =>
  useMutation({
    mutationFn: (v: { identifier: string; tenant?: string }) =>
      api<{ ok: true }>("/auth/candidate/password/forgot", { json: v, portal: "candidate" }),
  });

export const useCandidateResetPassword = () =>
  useMutation({
    mutationFn: (v: { token: string; password: string; tenantSlug?: string }) =>
      api<{ ok: true; username: string | null }>("/auth/candidate/password/reset", { json: v, portal: "candidate" }),
  });

export function useVerifyCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { email: string; code: string; intentId?: string }) =>
      api<{ ok: true; returnTo: string | null }>("/auth/email/verify", { json: v, portal: "candidate" }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk.me("candidate") });
      await qc.refetchQueries({ queryKey: qk.me("candidate") });
    },
  });
}

export type IntentDto = LinkIntentDto & { kind: "LINK_EXISTING" | "VERIFY_EMAIL"; returnTo: string; tenantSlug: string | null };
export const useIntent = (id: string) => useQuery({ queryKey: qk.intent(id), queryFn: () => api<IntentDto>(`/auth/intents/${id}`), retry: false });
export const useConfirmIntent = (id: string) =>
  useMutation({ mutationFn: () => api<{ ok: true; returnTo: string }>(`/auth/intents/${id}/confirm`, { method: "POST" }) });

export function useUnlink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (provider: AuthProviderKey) => api<void>(`/auth/identities/${provider.toLowerCase()}`, { method: "DELETE", portal: "candidate" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.me("candidate") }),
  });
}

// ── Tenant & job ─────────────────────────

export const useTenant = (slug: string) =>
  useQuery({ queryKey: qk.tenant(slug), queryFn: () => api<TenantPublic>(tp(slug)), enabled: Boolean(slug), staleTime: 5 * 60_000, retry: false });

export const useJob = (slug: string, ref: string) =>
  useQuery({
    queryKey: qk.job(slug, ref),
    queryFn: () => api<JobPublic>(tp(slug, `/jobs/${encodeURIComponent(ref)}`)),
    enabled: Boolean(slug && ref),
    retry: false,
  });

export const useJobs = (slug: string) =>
  useQuery({
    queryKey: ["jobs", slug],
    queryFn: () => api<JobPublic[]>(tp(slug, "/jobs")),
    enabled: Boolean(slug),
    staleTime: 30_000,
  });

// ── Profile ─────────────────────────

export interface ProfileResumeDto {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
  url: string;
  /** "profile": kept on the profile; "application": the one sent with the latest application. */
  source?: "profile" | "application";
}

export const useProfile = (slug: string) =>
  useQuery({
    queryKey: qk.profile(slug),
    queryFn: () =>
      api<{
        profile: ProfileDto | null;
        email: string;
        displayName: string | null;
        username?: string | null;
        latestResume?: ProfileResumeDto | null;
      }>(tp(slug, "/profile")),
    enabled: Boolean(slug),
  });

/** Upload (or replace) the resume kept on the profile. */
export function useUploadProfileResume(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.set("file", file);
      return api<{ latestResume: ProfileResumeDto }>(tp(slug, "/profile/resume"), { form });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.profile(slug) }),
  });
}

export function useRemoveProfileResume(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>(tp(slug, "/profile/resume"), { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.profile(slug) }),
  });
}

export function useSaveProfile(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: ProfileInput) => api<{ profile: ProfileDto }>(tp(slug, "/profile"), { method: "PUT", json: v }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.profile(slug) });
      void qc.invalidateQueries({ queryKey: qk.me("candidate") });
      void qc.invalidateQueries({ queryKey: ["draft", slug] });
    },
  });
}

// ── Applications ─────────────────────────

export const useStartApplication = (slug: string) =>
  useMutation({
    mutationFn: (jobRef: string) =>
      api<{ id: string; stage: string }>(tp(slug, `/jobs/${encodeURIComponent(jobRef)}/applications`), { method: "POST" }),
  });

export const useApplications = (slug: string) =>
  useQuery({
    queryKey: qk.apps(slug),
    queryFn: () => api<{ items: ApplicationListItem[] }>(tp(slug, "/applications")).then((r) => r.items),
    enabled: Boolean(slug),
  });

export const useOverview = (slug: string, id: string) =>
  useQuery({
    queryKey: qk.overview(slug, id),
    queryFn: () => api<ApplicationOverview>(tp(slug, `/applications/${id}`)),
    enabled: Boolean(slug && id),
    // Right after submitting, the automatic check runs for about a minute: follow it without a refresh.
    refetchInterval: (q) => {
      const d = q.state.data;
      if (d?.screening === "CHECKING") return 3000;
      // The live task is being generated: show its button as soon as it is ready.
      if (d?.nextAction.type === "TAKE_LIVE_TASK" && !d.nextAction.ready) return 5000;
      // Keep status current while the page stays open.
      return 30_000;
    },
  });

export const useDraft = (slug: string, id: string) =>
  useQuery({
    queryKey: qk.draft(slug, id),
    queryFn: () => api<ApplicationDraftDto>(tp(slug, `/applications/${id}/draft`)),
    enabled: Boolean(slug && id),
    retry: false,
    refetchInterval: (q) => (q.state.data?.resumeReadStatus === "READING" ? 2500 : false),
  });

function useDraftMutation<V>(slug: string, id: string, fn: (v: V) => Promise<ApplicationDraftDto>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: (d) => qc.setQueryData(qk.draft(slug, id), d) });
}

export const useUpdateDraft = (slug: string, id: string) =>
  useDraftMutation<DraftUpdate>(slug, id, (v) => api(tp(slug, `/applications/${id}/draft`), { method: "PATCH", json: v }));

export const useUploadResume = (slug: string, id: string) =>
  useDraftMutation<File>(slug, id, (file) => {
    const form = new FormData();
    form.set("file", file);
    return api(tp(slug, `/applications/${id}/resume`), { form });
  });

export const useSaveResumeSummary = (slug: string, id: string) =>
  useDraftMutation<ResumeSummary>(slug, id, (v) => api(tp(slug, `/applications/${id}/resume-summary`), { method: "PUT", json: v }));

export const useUploadCoverLetter = (slug: string, id: string) =>
  useDraftMutation<File>(slug, id, (file) => {
    const form = new FormData();
    form.set("file", file);
    return api(tp(slug, `/applications/${id}/cover-letter`), { form });
  });

export const useRemoveCoverLetter = (slug: string, id: string) =>
  useDraftMutation<void>(slug, id, () => api(tp(slug, `/applications/${id}/cover-letter`), { method: "DELETE" }));

export function useSubmitApplication(slug: string, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: SubmitApplicationInput) => api<ApplicationOverview>(tp(slug, `/applications/${id}/submit`), { json: v }),
    onSuccess: (o) => {
      qc.setQueryData(qk.overview(slug, id), o);
      qc.removeQueries({ queryKey: qk.draft(slug, id) });
      void qc.invalidateQueries({ queryKey: qk.apps(slug) });
    },
  });
}

export function useWithdraw(slug: string, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<ApplicationOverview>(tp(slug, `/applications/${id}/withdraw`), { method: "POST" }),
    onSuccess: (o) => {
      qc.setQueryData(qk.overview(slug, id), o);
      invalidateApplication(qc, slug, id);
    },
  });
}

// ── Assessments ─────────────────────────

export const useAssessments = (slug: string, appId: string, enabled = true) =>
  useQuery({
    queryKey: qk.assessments(slug, appId),
    enabled,
    queryFn: () => api<{ items: AssessmentInviteDto[] }>(tp(slug, `/applications/${appId}/assessments`)).then((r) => r.items),
  });

export const useAssessment = (slug: string, id: string, enabled = true) =>
  useQuery({
    queryKey: qk.assessment(slug, id),
    enabled: Boolean(slug && id) && enabled,
    queryFn: () => api<AssessmentInviteDto>(tp(slug, `/assessments/${id}`)),
  });

export const useStartAttempt = (slug: string, inviteId: string) =>
  useMutation({ mutationFn: () => api<AttemptDto>(tp(slug, `/assessments/${inviteId}/start`), { method: "POST" }) });

export const saveAnswers = (slug: string, attemptId: string, answers: Record<string, number[] | string>) =>
  api<void>(tp(slug, `/attempts/${attemptId}/answers`), { method: "PUT", json: { answers } });

export const sendProctoringEvents = (slug: string, attemptId: string, events: ProctoringEventsInput["events"]) =>
  api<void>(tp(slug, `/attempts/${attemptId}/proctoring-events`), { json: { events } });

export const uploadRecordingChunk = (slug: string, attemptId: string, kind: "camera" | "screen", seq: number, blob: Blob) =>
  api<void>(tp(slug, `/attempts/${attemptId}/recordings/${kind}/${seq}`), { method: "POST", body: blob, contentType: "video/webm" });

export const useSubmitAttempt = (slug: string, attemptId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ ok: true }>(tp(slug, `/attempts/${attemptId}/submit`), { method: "POST" }),
    onSuccess: () => invalidateApplication(qc, slug),
  });
};

// ── Interviews ─────────────────────────

export const useInterviews = (slug: string, appId: string) =>
  useQuery({
    queryKey: qk.interviews(slug, appId),
    queryFn: () => api<{ items: InterviewRoundDto[] }>(tp(slug, `/applications/${appId}/interviews`)).then((r) => r.items),
    enabled: Boolean(slug && appId),
    refetchInterval: 30_000,
  });

export const useInterview = (slug: string, id: string) =>
  useQuery({
    queryKey: qk.interview(slug, id),
    queryFn: () => api<InterviewRoundDto>(tp(slug, `/interviews/${id}`)),
    enabled: Boolean(slug && id),
    refetchInterval: 30_000,
  });

export function useBookSlot(slug: string, roundId: string, appId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (slotId: string) => api<InterviewRoundDto>(tp(slug, `/interviews/${roundId}/book`), { json: { slotId } }),
    onSuccess: (r) => {
      qc.setQueryData(qk.interview(slug, roundId), r);
      invalidateApplication(qc, slug, appId);
    },
  });
}

export const useRescheduleRequest = (slug: string, roundId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (message: string) => api<{ ok: true }>(tp(slug, `/interviews/${roundId}/reschedule-request`), { json: { message } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.interview(slug, roundId) }),
  });
};

export const fetchJoinToken = (slug: string, roundId: string) =>
  api<JoinTokenDto>(tp(slug, `/interviews/${roundId}/join-token`), { method: "POST" });

// ── Offer & onboarding ─────────────────────────

export const useOffer = (slug: string, appId: string) =>
  useQuery({
    queryKey: qk.offer(slug, appId),
    queryFn: () => api<OfferDto>(tp(slug, `/applications/${appId}/offer`)),
    enabled: Boolean(slug && appId),
    retry: false,
    refetchInterval: 30_000,
  });

export function useAcceptOffer(slug: string, appId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: AcceptOfferInput) => api<{ ok: true }>(tp(slug, `/applications/${appId}/offer/accept`), { json: v }),
    onSuccess: () => invalidateApplication(qc, slug, appId),
  });
}

export function useDeclineOffer(slug: string, appId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: DeclineOfferInput) => api<{ ok: true }>(tp(slug, `/applications/${appId}/offer/decline`), { json: v }),
    onSuccess: () => invalidateApplication(qc, slug, appId),
  });
}

export const useOnboarding = (slug: string, appId: string) =>
  useQuery({
    queryKey: qk.onboarding(slug, appId),
    queryFn: () => api<OnboardingDto>(tp(slug, `/applications/${appId}/onboarding`)),
    enabled: Boolean(slug && appId),
    retry: false,
    refetchInterval: 30_000,
  });

export function useUploadOnboardingFile(slug: string, appId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, file }: { taskId: string; file: File }) => {
      const form = new FormData();
      form.set("file", file);
      return api<{ ok: true }>(tp(slug, `/onboarding-tasks/${taskId}/file`), { form });
    },
    onSuccess: () => invalidateApplication(qc, slug, appId),
  });
}

// ── Notifications ─────────────────────────

type NotificationPage = Paginated<NotificationDto> & { unread: number };

export const useNotifications = (slug: string, enabled = true) =>
  useInfiniteQuery({
    queryKey: qk.notifications(slug),
    enabled: Boolean(slug && enabled),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      api<NotificationPage>(tp(slug, `/notifications${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`)),
    getNextPageParam: (last) => last.nextCursor,
  });

export function useMarkRead(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(tp(slug, `/notifications/${id}/read`), { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications(slug) }),
  });
}

export function useMarkAllRead(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>(tp(slug, "/notifications/read-all"), { method: "POST" }),
    onSuccess: () => {
      const now = new Date().toISOString();
      qc.setQueryData<{ pages: NotificationPage[]; pageParams: unknown[] }>(qk.notifications(slug), (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((p) => ({
            ...p,
            unread: 0,
            items: p.items.map((it) => (it.readAt ? it : { ...it, readAt: now })),
          })),
        };
      });
      return qc.invalidateQueries({ queryKey: qk.notifications(slug) });
    },
  });
}

export function useClearNotifications(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>(tp(slug, "/notifications"), { method: "DELETE" }),
    onSuccess: () => {
      qc.setQueryData<{ pages: NotificationPage[]; pageParams: unknown[] }>(qk.notifications(slug), (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: [{ items: [], nextCursor: null, unread: 0 }],
          pageParams: [null],
        };
      });
      return qc.invalidateQueries({ queryKey: qk.notifications(slug) });
    },
  });
}

/** Signed-in candidate and the application being viewed, from the server (never from local storage). */
export function useCandidateContext(slug: string, appId: string) {
  const me = useMe("candidate");
  const overview = useOverview(slug, appId);
  return {
    name: me.data?.displayName || me.data?.email || "",
    email: me.data?.email || "",
    jobTitle: overview.data?.job.title || "",
    stage: overview.data?.stage,
    overview: overview.data,
  };
}
