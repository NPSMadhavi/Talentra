import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useTenantCtx } from "@/components/layout/TenantContext";
import { Button } from "@/components/ui/Button";
import { Card, Fact, Pill, SectionTitle } from "@/components/ui/Card";
import { ErrorState, Modal, PageLoader, Spinner } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { WordRichTextEditor } from "@/components/ui/WordRichTextEditor";
import {
  Alert,
  Arrow,
  Bell,
  Briefcase,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Dashboard,
  Download,
  ExternalLink,
  Eye,
  File,
  Filter,
  Globe,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Pin,
  Plus,
  Pencil,
  Search,
  Share,
  Shield,
  Sparkle,
  User,
  Users,
  Video,
  Wifi,
  X,
  Trash,
} from "@/components/ui/icons";
import { Avatar, ScoreBadge } from "@/components/ui/misc";
import { ResumeDocViewer } from "@/components/common/ResumeDocViewer";
import { applyBrand } from "@/lib/brand";
import { TalentraLogo } from "@/components/layout/BrandMark";
import { api, ApiError, tp } from "@/lib/api";
import { pushSharedAdminState } from "@/lib/sharedStateSync";
import { useLogout, useMe } from "@/api/hooks";
import { initials } from "@/lib/format";
import { JobDescriptionEditor } from "./JobDescriptionEditor";
import { BrutallyScoreModule, buildRoleScreeningQuestions, getScreeningCutoffThreshold, getScreeningDeadlineDays, getStandardGlobalScreeningQuestions } from "./BrutallyScoreModule";
import { AssessmentRoundsStudio, getSavedAssessmentRounds } from "./AssessmentRoundsStudio";
import { AdminCommandHeader, CountUp } from "./AdminPreviewWidgets";
import { InterviewsModule } from "./InterviewsModule";
import { OffersPipelineModule } from "./OffersPipelineModule";
import { OnboardingModule } from "./OnboardingModule";
import { DocumentChecklistModule } from "./DocumentChecklistModule";
import { PayrollModule } from "./PayrollModule";
import { CareerApiIntegrationPanel } from "./CareerApiIntegrationPanel";
import { CandidateCtcApprovalBox } from "./CandidateCtcApprovalBox";
import {
  CandidateRoundStatusesCard,
  CandidateStageCell,
  computeCandidateRoundStatuses,
  type RoundOutcomeStatus,
  type RoundSourceApp,
} from "./RoundStatusesCard";
import { CandidateActionMenu, candidateActions, type CandidateAction } from "./CandidateActionMenu";
import {
  sendEmailNotification,
  getSentEmails,
  type SentEmailRecord,
} from "@/lib/emailService";
import { AdminLoginPage } from "./AdminLoginPage";
import { CandidateEditPanel } from "./CandidateEditPanel";
import { CandidateProfileViewModal } from "./CandidateProfileViewModal";
import { RoundSlotsModule } from "./RoundSlotsModule";
import type { ProfileDto, RoundsOverviewDto } from "@verity/shared";

interface JobItem {
  id: string;
  externalRef: string;
  title: string;
  department: string;
  location: string;
  experience?: string;
  keywords?: string;
  compensationRange?: string; // Internal only — never exposed publicly
  mandatoryCertifications?: string;
  jdVersion?: number;
  publishedChannels?: string[];
  workplaceType: "REMOTE" | "HYBRID" | "ONSITE";
  employmentType?: string;
  status: "OPEN" | "DRAFT" | "CLOSED";
  isExternallyPublished?: boolean;
  description: string;
  applicantCount: number;
  requirements?: Array<{ label: string; kind: "HARD" | "PREFERRED"; keywords: string[]; weight: number }>;
  questions?: Array<{ prompt: string; helpText: string | null; type: "TEXT" | "SINGLE_CHOICE" | "NUMBER"; options: string[]; required: boolean }>;
}

interface AdminJobRecord {
  id: string;
  externalRef: string;
  title: string;
  department: string | null;
  location: string;
  employmentType: string;
  workplaceType: string | null;
  experienceText: string | null;
  summary: string;
  status: JobItem["status"];
  isExternallyPublished?: boolean;
  version: number;
  _count: { applications: number };
  requirements: NonNullable<JobItem["requirements"]>;
  questions: NonNullable<JobItem["questions"]>;
}

interface AssessmentQuestionReview {
  questionId: string;
  questionNumber: number;
  prompt: string;
  answered: boolean;
  submittedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  earnedPoints: number;
  maxPoints: number;
}

interface AdminApplicationRecord {
  id: string;
  stage: string;
  holdReason?: string | null;
  resumeFileId?: string | null;
  resumeFile?: { id: string; originalName: string; mimeType: string } | null;
  answers?: Array<{
    questionId: string;
    value: unknown;
    question?: { id: string; prompt: string; type: string; options?: string[] } | null;
  }>;
  submittedAt: string | null;
  createdAt: string;
  screeningResult: any;
  interviewRounds?: Array<{
    id: string;
    sequence: number;
    title: string;
    status: string;
    scheduledStart?: string | null;
    scheduledEnd?: string | null;
    hrDecision?: string | null;
    hrRecommendation?: string | null;
    hrScore?: number | null;
  }>;
  technicalProject?: {
    id: string;
    status: string;
    hrDecision?: string | null;
    taskSpec?: { title?: string; liveQuestions?: Array<{ id: string; title: string; prompt: string; skillTag?: string; difficulty?: string }> } | null;
    submissionMeta?: {
      liveQuestionSummary?: Array<{ id: string; title: string; prompt: string; skillTag?: string; difficulty?: string; answer?: string }>;
      proctoringAlerts?: Array<{ incidentNumber?: number; eventType?: string; description?: string; severity?: string; source?: string; at?: string }>;
    } | null;
    submittedAt?: string | null;
    aiReport?: { overallScore?: number } | null;
  } | null;
  events?: Array<{
    id: string;
    type: string;
    data?: Record<string, unknown> | null;
    createdAt: string;
  }>;
  assessmentInvites?: Array<{
    id: string;
    status: string;
    hrReviewStatus?: string | null;
    template?: {
      questions?: Array<{
        id: string;
        order?: number;
        type?: string;
        prompt: string;
        options?: string[];
        correct?: number[];
        points?: number;
      }>;
    } | null;
    attempt?: {
      id: string;
      startedAt?: string | null;
      submittedAt?: string | null;
      autoScore?: number | null;
      answers?: Record<string, unknown> | null;
      round1Report?: {
        questionReviews?: AssessmentQuestionReview[];
      } | null;
    } | null;
  }>;
  user: {
    email: string;
    displayName: string | null;
    candidates: Array<{ firstName: string | null; lastName: string | null; phone: string | null; city: string | null; experience: string | null }>;
  };
  job: { id: string; title: string; department: string | null };
  scores: Array<{ total: number }>;
  roundStatuses?: RoundsOverviewDto | null;
}

interface AdminStaffRecord {
  id: string;
  role: StaffItem["role"];
  title: string | null;
  user: { email: string; displayName: string | null };
}

function mapAdminJob(job: AdminJobRecord): JobItem {
  const workplaceType = job.workplaceType === "REMOTE" || job.workplaceType === "ONSITE" ? job.workplaceType : "HYBRID";
  return {
    id: job.id,
    externalRef: job.externalRef,
    title: job.title,
    department: job.department || "Technology",
    location: job.location,
    experience: job.experienceText || undefined,
    keywords: (job.requirements || []).flatMap((requirement) => requirement.keywords || []).join(", "),
    jdVersion: job.version,
    workplaceType,
    employmentType: job.employmentType,
    status: job.status,
    isExternallyPublished: Boolean(job.isExternallyPublished),
    description: job.summary,
    applicantCount: job._count?.applications ?? 0,
    requirements: job.requirements || [],
    questions: job.questions || [],
  };
}

function toAdminJobPayload(job: JobItem) {
  const keywords = (job.keywords || "")
    .split(",")
    .map((keyword) => keyword.trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 20);
  return {
    externalRef: job.externalRef.slice(0, 80),
    title: (job.title || "Untitled Role").slice(0, 200),
    department: job.department?.slice(0, 120) || undefined,
    location: (job.location || "Remote").slice(0, 200),
    employmentType: (job.employmentType || "FULL_TIME").slice(0, 80),
    workplaceType: job.workplaceType,
    experienceText: job.experience?.slice(0, 80) || undefined,
    summary: (job.description || job.title || "Job description").slice(0, 50000),
    status: job.status,
    requirements: job.requirements?.length
      ? job.requirements.map((r: any) => ({
          label: String(r.label || "Required skills").slice(0, 200),
          kind: r.kind,
          keywords: (r.keywords || []).map((k: string) => String(k).trim().slice(0, 60)).filter(Boolean).slice(0, 20),
          weight: Math.max(1, Math.min(10, Math.round(Number(r.weight) || 1))),
        })).filter((r: any) => r.keywords.length > 0)
      : keywords.length
        ? [{ label: "Required skills", kind: "HARD" as const, keywords, weight: 1 }]
        : [],
    // Screening questions are managed by the server (generated from the job description, with
    // scoring data). An empty list leaves the saved ones untouched; sending them back would replace them.
    questions: [],
  };
}

function adminErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  if (error.code === "job_has_applications") return "This job has applications and cannot be deleted. Close it to preserve applicant history.";
  if (error.status === 401 || error.status === 403) return "Your account is not authorized to make this change.";
  if (error.status === 0) return "The server could not be reached. Check the connection and retry.";
  return `${fallback} (server error: ${error.code})`;
}

function mapAdminApplication(application: AdminApplicationRecord): ApplicationItem {
  const profile = application.user.candidates?.[0];
  const score = application.scores[0]?.total ?? 0;
  const candidateName = application.user.displayName || [profile?.firstName, profile?.lastName].filter(Boolean).join(" ");
  const sr = application.screeningResult && typeof application.screeningResult === "object" ? application.screeningResult : null;
  const latestInvite =
    application.assessmentInvites?.find((i: any) => i.hrReviewStatus === "APPROVED") ??
    application.assessmentInvites?.find((i: any) => i.attempt?.submittedAt || i.attempt?.round1Report) ??
    application.assessmentInvites?.find((i: any) => i.roundNumber === 1) ??
    application.assessmentInvites?.[0];
  const isInProgress =
    application.stage === "ASSESSMENT" &&
    (latestInvite?.status === "IN_PROGRESS" || Boolean(latestInvite?.attempt && !latestInvite.attempt.submittedAt));
  const r1Score = typeof latestInvite?.attempt?.autoScore === "number" ? latestInvite.attempt.autoScore : undefined;
  const stagePassedR1 = ["INTERVIEW", "OFFER", "ONBOARDING", "HIRED"].includes(application.stage);
  const round1SelectedFromServer = application.roundStatuses?.rounds?.[0]?.status === "SELECTED";
  const round1Submitted = latestInvite?.status === "SUBMITTED" || stagePassedR1 || round1SelectedFromServer;
  const round1Passed = latestInvite?.hrReviewStatus === "APPROVED" || stagePassedR1 || round1SelectedFromServer;

  const mappedAnswers =
    Array.isArray(sr?.answers) && sr.answers.length > 0
      ? sr.answers
      : Array.isArray(application.answers) && application.answers.length > 0
        ? application.answers.map((a) => ({
            questionId: a.questionId,
            prompt: a.question?.prompt || "Screening Question",
            type: a.question?.type || "TEXT",
            answer: a.value === null || a.value === undefined ? "" : String(a.value),
            points: 20,
            earnedPoints: 20,
          }))
        : undefined;
  const resolvedScreeningScore =
    typeof sr?.score === "number"
      ? sr.score
      : typeof sr?.resumeAnalysis?.resumeScore === "number"
        ? sr.resumeAnalysis.resumeScore
        : score > 0
          ? score
          : undefined;
  // ?portal=admin: the file is read with the staff session even if a candidate is also signed in here.
  const resolvedResumeUrl = application.resumeFileId ? `/api/files/${application.resumeFileId}?portal=admin` : undefined;
  const resolvedResumeName = application.resumeFile?.originalName || undefined;

  const roundsList = Array.isArray(application.interviewRounds) ? application.interviewRounds : [];
  const r2Round = roundsList.find((r) => r.sequence === 2);
  const r3Round = roundsList.find((r) => r.sequence >= 3);
  const activeRoundSequence =
    r3Round && r3Round.status !== "CANCELLED"
      ? 3
      : r2Round && r2Round.status !== "COMPLETED" && r2Round.status !== "CANCELLED"
        ? 2
        : undefined;

  const techProj = application.technicalProject;
  const r2Score =
    typeof techProj?.aiReport?.overallScore === "number" ? techProj.aiReport.overallScore : null;

  return {
    id: application.id,
    candidateName: candidateName || application.user.email,
    email: application.user.email,
    jobId: application.job.id,
    phone: profile?.phone || undefined,
    city: profile?.city || undefined,
    experience: profile?.experience || undefined,
    jobTitle: application.job.title,
    department: application.job.department || undefined,
    stage: application.stage,
    activeRoundSequence,
    round2Completed: r2Round?.status === "COMPLETED",
    holdReason: application.holdReason || undefined,
    resumeName: resolvedResumeName,
    resumeUrl: resolvedResumeUrl,
    screeningTestSubmitted: Boolean(
      typeof resolvedScreeningScore === "number" ||
      (mappedAnswers && mappedAnswers.length > 0)
    ),
    screeningScore: resolvedScreeningScore,
    screeningAiReason:
      typeof sr?.reason === "string"
        ? sr.reason
        : Array.isArray(sr?.resumeAnalysis?.strengths) && sr.resumeAnalysis.strengths.length > 0
          ? sr.resumeAnalysis.strengths[0]
          : undefined,
    screeningAnswers: mappedAnswers,
    round1InProgress: isInProgress,
    round1Submitted,
    round1Passed,
    round1Score: r1Score,
    round1HrReviewStatus: latestInvite?.hrReviewStatus ?? null,
    round2Status: techProj?.status ?? r2Round?.status ?? null,
    round2HrDecision: techProj?.hrDecision ?? r2Round?.hrDecision ?? null,
    round2Score: r2Score,
    round2Submitted: Boolean(techProj?.submittedAt || r2Round?.status === "COMPLETED"),
    round2SubmittedAt: techProj?.submittedAt ?? undefined,
    round2TaskTitle: techProj?.taskSpec?.title ?? null,
    round2LiveQuestions: Array.isArray(techProj?.submissionMeta?.liveQuestionSummary) && techProj.submissionMeta.liveQuestionSummary.length > 0
      ? techProj.submissionMeta.liveQuestionSummary
      : Array.isArray(techProj?.taskSpec?.liveQuestions)
        ? techProj.taskSpec.liveQuestions
        : [],
    round2ProctoringAlerts: Array.isArray(techProj?.submissionMeta?.proctoringAlerts)
      ? techProj.submissionMeta.proctoringAlerts
      : [],
    round3Status: r3Round?.status ?? null,
    round3HrDecision: r3Round?.hrDecision ?? null,
    round3HrRecommendation: r3Round?.hrRecommendation ?? null,
    round3Score: typeof r3Round?.hrScore === "number" ? r3Round.hrScore : null,
    roundStatuses: application.roundStatuses ?? null,
    round1QuestionReviews:
      Array.isArray(latestInvite?.attempt?.round1Report?.questionReviews) &&
      latestInvite.attempt.round1Report.questionReviews.length > 0
        ? latestInvite.attempt.round1Report.questionReviews
        : Array.isArray(latestInvite?.template?.questions) && latestInvite.template.questions.length > 0
          ? latestInvite.template.questions.map((q: any, idx: number) => {
              const rawAns = latestInvite?.attempt?.answers?.[q.id];
              const opts = Array.isArray(q.options) ? q.options : [];
              const correctArr = Array.isArray(q.correct) ? q.correct : [];
              const selectedIdx = Array.isArray(rawAns) && typeof rawAns[0] === "number" ? rawAns[0] : -1;
              const answered = Array.isArray(rawAns)
                ? rawAns.length > 0
                : typeof rawAns === "string" && rawAns.trim().length > 0;
              const submittedAnswer = Array.isArray(rawAns)
                ? rawAns.map((i: number) => opts[i] ?? `Option ${i + 1}`).join(", ") || "Not answered"
                : typeof rawAns === "string" && rawAns.trim()
                  ? rawAns
                  : "Not answered";
              const correctAnswer =
                correctArr.map((i: number) => opts[i] ?? `Option ${i + 1}`).join(", ") || "—";
              const isCorrect =
                answered &&
                Array.isArray(rawAns) &&
                rawAns.length === correctArr.length &&
                rawAns.every((g: number) => correctArr.includes(g));
              const maxPoints = typeof q.points === "number" ? q.points : 10;
              return {
                questionId: q.id,
                questionNumber: q.order || idx + 1,
                prompt: q.prompt,
                type: q.type || "SINGLE_CHOICE",
                answered,
                submittedAnswer: selectedIdx >= 0 && opts[selectedIdx] ? opts[selectedIdx] : submittedAnswer,
                correctAnswer,
                isCorrect,
                earnedPoints: isCorrect ? maxPoints : 0,
                maxPoints,
              };
            })
          : undefined,
    assessmentStatus: latestInvite?.status || (application.stage === "ASSESSMENT" ? "INVITED" : undefined),
    proctoringReports: Array.isArray(sr?.proctoringReports) ? sr.proctoringReports : undefined,
    score,
    submittedAt: application.submittedAt || application.createdAt,
    hardScore: score,
    preferredScore: score,
  } as ApplicationItem;
}

interface ApplicationItem {
  id: string;
  jobId?: string;
  candidateName?: string;
  email: string;
  phone?: string;
  city?: string;
  experience?: string;
  jobTitle: string;
  department?: string;
  stage: string;
  score: number;
  submittedAt: string;
  notes?: string;
  hardScore: number;
  preferredScore: number;
  resumeName?: string;
  resumeUrl?: string;
  screeningDeadline?: string;
  rejectionReason?: string;
  holdReason?: string;
  currentCtc?: string;
  expectedCtc?: string;
  noticePeriod?: string;
  locationComfort?: string;
  resumeDataUrl?: string;
  round1Assigned?: boolean;
  round1Link?: string;
  round1Submitted?: boolean;
  round1Passed?: boolean;
  round1Selected?: boolean;
  round2Unlocked?: boolean;
  round2SlotsSent?: boolean;
  round2SlotBooked?: boolean;
  round2ScheduledStart?: string;
  round2ScheduledEnd?: string;
  round2Link?: string;
  round2AssessmentUrl?: string;
  round2Submitted?: boolean;
  round2Passed?: boolean;
  round2SubmittedAt?: string;
  round2TaskTitle?: string | null;
  round2LiveQuestions?: Array<{ id: string; title: string; prompt: string; skillTag?: string; difficulty?: string; answer?: string }>;
  round2ProctoringAlerts?: Array<{ incidentNumber?: number; eventType?: string; description?: string; severity?: string; source?: string; at?: string }>;
  round3Unlocked?: boolean;
  round3Completed?: boolean;
  round3Status?: string | null;
  assessmentTerminated?: boolean;
  round1Score?: number;
  round1QuestionReviews?: AssessmentQuestionReview[];
  finalCtc?: string;
  ctcInWords?: string;
  joiningDate?: string;
  workLocation?: string;
  testSubmittedAt?: string;
  assessmentUrl?: string;
  screeningTestSent?: boolean;
  screeningTestSubmitted?: boolean;
  screeningAiReason?: string;
  screeningSentAt?: string;
  screeningExpiresAt?: string;
  lastScreeningReminderAt?: string;
  screeningScore?: number;
  screeningAnswers?: Array<{
    questionId: string;
    prompt: string;
    type: string;
    category?: string;
    points: number;
    earnedPoints: number;
    answer: string;
    isCorrect?: boolean;
  }>;
  screeningSubmittedAt?: string;
  screeningExpired?: boolean;
  extensionRequested?: boolean;
  extensionReason?: string;
  extensionRequestedAt?: string;
  overrideReason?: string;
  overriddenAt?: string;
  outreachAttempts?: Array<{ id: string; channel: "CALL" | "WHATSAPP"; note: string; at: string }>;
  round1SlotsSent?: boolean;
  round1Slots?: Array<{ id: string; label: string; isoStart: string }>;
  round1BookedSlot?: { id: string; label: string; isoStart: string };
  roundStatuses?: RoundsOverviewDto | null;
}

interface AssessmentSessionItem {
  id: string;
  candidateId: string;
  candidateName: string;
  jobTitle: string;
  assessmentTitle: string;
  mode: "STANDARD" | "HIGHER_ASSURANCE";
  invitedAt: string;
  expiresIn: string;
  systemTest: {
    consent: boolean;
    webcam: boolean;
    screenShare: boolean;
    audio: boolean;
    networkLatency: string;
  };
  durationMins: number;
  autosaveCheckpoints: number;
  status: "INVITED" | "IN_PROGRESS" | "FLAGGED_REVIEW" | "ADJUDICATED";
  aiSignals: {
    faceVisibilityPct: number;
    extraPersonsCount: number;
    phoneDetected: boolean;
    monitorCount: number;
    focusLossCount: number;
    interruptionsCount: number;
  };
  riskScore: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  adjudication?: "PASS" | "RETRY" | "MANUAL_REVIEW" | "FAIL";
  adjudicationNote?: string;
  auditTrail: { time: string; event: string; tone: "ok" | "warn" | "danger" | "info" }[];
}

/** Map /workflow/applications rows to the admin assessment queue. Alerts are events typed "alert:<kind>". */
function sessionsFromWorkflow(apps: any[]): AssessmentSessionItem[] {
  return apps.flatMap((app) =>
    (Array.isArray(app.assessmentInvites) ? app.assessmentInvites : []).map((inv: any): AssessmentSessionItem => {
      const events: any[] = Array.isArray(inv.attempt?.events) ? inv.attempt.events : [];
      const alerts = events.filter((e) => String(e.type).startsWith("alert:"));
      const kinds = alerts.map((e) => String(e.type).slice("alert:".length));
      const countOf = (re: RegExp) => kinds.filter((k) => re.test(k)).length;
      const n = alerts.length;
      const status: AssessmentSessionItem["status"] =
        inv.hrReviewStatus === "ON_HOLD" || n >= 5
          ? "FLAGGED_REVIEW"
          : inv.status === "IN_PROGRESS"
            ? "IN_PROGRESS"
            : inv.status === "SUBMITTED"
              ? n > 0 ? "FLAGGED_REVIEW" : "ADJUDICATED"
              : "INVITED";
      return {
        id: inv.id,
        candidateId: app.id,
        candidateName: app.user?.displayName || app.user?.email || "",
        jobTitle: app.job?.title || "",
        assessmentTitle: inv.template?.title || `Round ${inv.roundNumber} assessment`,
        mode: inv.template?.proctored ? "HIGHER_ASSURANCE" : "STANDARD",
        invitedAt: new Date(inv.createdAt).toLocaleString(),
        expiresIn: `Due ${new Date(inv.dueAt).toLocaleString()}`,
        systemTest: {
          consent: Boolean(inv.attempt),
          webcam: !kinds.includes("camera_disconnected"),
          screenShare: !kinds.includes("screen_capture_stopped"),
          audio: !kinds.includes("microphone_disconnected"),
          networkLatency: "—",
        },
        durationMins: inv.template?.durationMinutes ?? 0,
        autosaveCheckpoints: 0,
        status,
        aiSignals: {
          faceVisibilityPct: Math.max(0, 100 - 10 * countOf(/face_abs|no_face|absence/)),
          extraPersonsCount: countOf(/person|multiple_faces/),
          phoneDetected: kinds.some((k) => /phone/.test(k)),
          monitorCount: kinds.some((k) => /display/.test(k)) ? 2 : 1,
          focusLossCount: countOf(/tab_hidden|window_blur|fullscreen/),
          interruptionsCount: n,
        },
        riskScore: Math.min(100, n * 20),
        riskLevel: n >= 3 ? "HIGH" : n >= 1 ? "MEDIUM" : "LOW",
        auditTrail: [...alerts].reverse().map((e) => ({
          time: new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          event: String(e.detail?.description || e.type),
          tone: e.detail?.severity === "CRITICAL" ? "danger" : "warn",
        })),
      };
    }),
  );
}

const REJECTION_REASONS = [
  { id: "SCORE_BELOW_POLICY", label: "BrutalEngine™ score did not meet policy cutoff" },
  { id: "SCREENING_DEADLINE_EXPIRED", label: "Screening questions 3-day deadline expired" },
  { id: "ASSESSMENT_FAILED", label: "Talentra Assess AI assessment failed / proctoring violations" },
  { id: "INTERVIEW_NOT_PASSED", label: "Interview rounds did not pass panel evaluation" },
  { id: "CANDIDATE_WITHDREW", label: "Candidate withdrew or accepted another offer" },
  { id: "HR_OVERRIDE", label: "HR administrative override / profile mismatch" },
];

const HOLD_REASONS = [
  { id: "AWAITING_SCREENING", label: "Awaiting candidate screening question responses" },
  { id: "BATCH_CAPACITY_REACHED", label: "Batch capacity reached — hold for subsequent wave" },
  { id: "PENDING_PANEL_AVAILABILITY", label: "Pending senior interviewer panel scheduling" },
  { id: "TALENT_POOL", label: "Retain in talent pool for future requisition match" },
];

interface InterviewItem {
  id: string;
  roundName: string;
  candidateName: string;
  jobTitle: string;
  scheduledAt: string;
  interviewerName: string;
}

interface StaffItem {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "RECRUITER" | "INTERVIEWER";
  title: string;
}

// Authentic candidate uploaded resume helper - points exclusively to real uploaded resume file
/** The resume the server holds for this application (never browser storage or another user's profile). */
function getCandidateUploadedResume(app: ApplicationItem | null) {
  const filename = app?.resumeName || (app?.candidateName ? `${app.candidateName.replace(/\s+/g, "_")}_Resume.pdf` : "Resume.pdf");
  return { url: app?.resumeUrl || "", filename };
}

function downloadCandidateResume(url: string, filename: string) {
  if (url.startsWith("data:")) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }
  fetch(url)
    .then((res) => res.blob())
    .then((blob) => {
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    })
    .catch(() => {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });
}

/** A person who registered a profile but has not applied to any job yet. */
function isProfileOnlyApp(app: { id?: string } | null | undefined): boolean {
  return String(app?.id ?? "").startsWith("cand_only_");
}

function RegisteredOnlyBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 whitespace-nowrap">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      Registered · not applied
    </span>
  );
}

function formatAppliedTime(value?: string): string {
  if (!value) return "Recently";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const diffMs = Date.now() - parsed.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dateStart = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
  const dayDiff = Math.round((todayStart - dateStart) / (24 * 3600 * 1000));
  if (dayDiff === 0) {
    const diffHours = Math.floor(diffMins / 60);
    return `${diffHours}h ago`;
  }
  if (dayDiff === 1) return "Yesterday";
  if (dayDiff > 1 && dayDiff < 7) return `${dayDiff}d ago`;
  return parsed.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function AdminSubPage({
  open,
  onClose,
  title,
  subtitle,
  headerActions,
  maxWidth = "w-full",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="rise space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            title="Go back"
            aria-label="Go back"
            className="inline-flex shrink-0 items-center justify-center p-1 text-ink-2 hover:text-brand transition-colors cursor-pointer"
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
          </button>
          <div className="min-w-0 space-y-1.5">
            {title && <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>}
            {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
          </div>
        </div>
        {headerActions && <div className="flex items-center gap-2 shrink-0">{headerActions}</div>}
      </div>
      <Card className={`${maxWidth} p-6 border-line`}>{children}</Card>
    </div>
  );
}

export function AdminDashboard() {
  const tenant = useTenantCtx();

  const navigate = useNavigate();
  const me = useMe("admin");
  const logout = useLogout("admin");
  // Common /admin URL: tenant is resolved from authenticated admin membership (master DB), not from URL.
  const staffMembership =
    me.data?.staffOf.find(
      (membership) =>
        membership.tenantSlug === tenant.slug ||
        (tenant.slug === "talentra" && membership.tenantSlug === "brutallyhired") ||
        (tenant.slug === "brutallyhired" && membership.tenantSlug === "talentra"),
    ) ??
    (me.data?.staffOf?.length === 1 ? me.data.staffOf[0] : null);
  const hasStaffAccess = Boolean(staffMembership);
  /** Only company admins see and manage the Team; recruiters and interviewers get everything else. */
  const canManageTeam = staffMembership?.role === "ADMIN";
  const adminHomePath = "/admin";
  const tenantSlug = staffMembership?.tenantSlug || tenant.slug; // resolved company slug (common /admin)

  const handleSignOut = () => {
    logout.mutate(undefined, {
      onSuccess: () => navigate(adminHomePath, { replace: true }),
    });
  };

  // Active navigation tab
  type AdminTabId =
    | "dashboard"
    | "candidates"
    | "jobs"
    | "assessments"
    | "interviews"
    | "interviewSlots"
    | "brutallyScore"
    | "offers"
    | "documents"
    | "onboarding"
    | "payroll"
    | "integrations"
    | "staff"
    | "settings";
  const validAdminTabs = new Set<AdminTabId>([
    "dashboard",
    "candidates",
    "jobs",
    "assessments",
    "interviews",
    "interviewSlots",
    "brutallyScore",
    "offers",
    "documents",
    "onboarding",
    "payroll",
    "integrations",
    "staff",
    "settings",
  ]);
  const readInitialAdminTab = (): AdminTabId => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("tab") as AdminTabId | null;
      if (fromUrl && validAdminTabs.has(fromUrl)) return fromUrl;
      const fromStorage = sessionStorage.getItem("talentra_admin_active_tab") as AdminTabId | null;
      if (fromStorage && validAdminTabs.has(fromStorage)) return fromStorage;
    } catch { }
    return "dashboard";
  };
  const [activeTab, setActiveTab] = useState<AdminTabId>(readInitialAdminTab);
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() => new Set([readInitialAdminTab()]));

  useEffect(() => {
    try {
      sessionStorage.setItem("talentra_admin_active_tab", activeTab);
      const url = new URL(window.location.href);
      if (activeTab === "dashboard") url.searchParams.delete("tab");
      else url.searchParams.set("tab", activeTab);
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    } catch { }
  }, [activeTab]);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [databaseLoading, setDatabaseLoading] = useState(true);
  const [databaseError, setDatabaseError] = useState<unknown>(null);

  const [candidateJobFilter, setCandidateJobFilter] = useState("ALL");
  const [candPage, setCandPage] = useState(1);
  const [jobsPage, setJobsPage] = useState(1);

  const [interviews, setInterviews] = useState<InterviewItem[]>(() => {
    const saved = localStorage.getItem("bh_admin_interviews");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      } catch { }
    }
    return [];
  });

  // Schedule Interview Modal state
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleTargetApp, setScheduleTargetApp] = useState<ApplicationItem | null>(null);
  const [scheduleRoundName, setScheduleRoundName] = useState("Round 1: System Architecture & Technical Deep-Dive");
  const [scheduleInterviewer, setScheduleInterviewer] = useState("");
  const [scheduleDateTime, setScheduleDateTime] = useState("Tomorrow at 10:00 AM");
  const [scheduleNotes, setScheduleNotes] = useState("");

  const handleConfirmScheduleInterview = async () => {
    if (!scheduleTargetApp) return;
    const newInterview: InterviewItem = {
      id: `int-${Date.now()}`,
      roundName: scheduleRoundName.trim() || "Technical Round",
      candidateName: scheduleTargetApp.candidateName || "Candidate",
      jobTitle: scheduleTargetApp.jobTitle,
      scheduledAt: scheduleDateTime.trim() || "Upcoming",
      interviewerName: scheduleInterviewer.trim() || "Technical Panel",
    };
    const updated = [newInterview, ...interviews];
    setInterviews(updated);
    localStorage.setItem("bh_admin_interviews", JSON.stringify(updated));

    // Advance candidate to INTERVIEW stage if behind
    await handleStageAdvance("INTERVIEW", scheduleTargetApp);
    setScheduleModalOpen(false);
  };

  // Round 1 Assignment Handler
  const recordCandidateStatusEvent = (app: ApplicationItem, targetStage: string) => {
    const stageTypeMap: Record<string, { type: string; data: Record<string, string> }> = {
      IN_REVIEW: { type: "review_started", data: {} },
      ASSESSMENT: {
        type: "assessment_invited",
        data: {
          title: "Round 1 Technical Assessment",
          dueAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
        },
      },
      SHORTLISTED: { type: "shortlisted", data: {} },
      INTERVIEW: { type: "interview_invited", data: { title: app.jobTitle || "Technical Interview" } },
      OFFER: { type: "offer_sent", data: { respondBy: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString() } },
      ONBOARDING: { type: "onboarding_started", data: {} },
      HIRED: { type: "hired", data: {} },
      ON_HOLD: { type: "on_hold", data: {} },
      REJECTED: { type: "application_rejected", data: {} },
    };
    const mapped = stageTypeMap[targetStage];
    if (!mapped) return;
    try {
      const raw = localStorage.getItem("bh_application_events");
      const list = raw ? JSON.parse(raw) : [];
      const next = [
        {
          appId: app.id,
          email: app.email,
          jobTitle: app.jobTitle,
          event: {
            id: `ev-${app.id}-${targetStage}-${Date.now()}`,
            type: mapped.type,
            createdAt: new Date().toISOString(),
            data: mapped.data,
          },
        },
        ...(Array.isArray(list) ? list : []),
      ];
      localStorage.setItem("bh_application_events", JSON.stringify(next));
    } catch { }
  };

  const handleSendRound1TimeSlots = async (app: ApplicationItem) => {
    let slots: Array<{ id: string; label: string; isoStart: string }> = [];
    try {
      const raw = localStorage.getItem("bh_interview_slots_all");
      if (raw) {
        const allSlots = JSON.parse(raw);
        if (Array.isArray(allSlots)) {
          const available = allSlots.filter((s: any) => s.status === "AVAILABLE");
          const r1ForJob = available.filter(
            (s: any) => Number(s.roundNumber) === 1 && (!s.jobTitle || s.jobTitle === app.jobTitle)
          );
          const r1Any = available.filter((s: any) => Number(s.roundNumber) === 1);
          const picked = r1ForJob.length > 0 ? r1ForJob : r1Any.length > 0 ? r1Any : available;

          slots = picked.map((s: any) => {
            const iso = `${s.date}T${s.startTime || "10:00"}:00`;
            const dt = new Date(iso);
            const dateStr = Number.isNaN(dt.getTime())
              ? s.date
              : dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
            const fmtTime = (t: string) => {
              const [hStr = "0", mStr = "00"] = (t || "").split(":");
              const h = parseInt(hStr, 10);
              const ampm = h >= 12 ? "PM" : "AM";
              const h12 = h % 12 || 12;
              return `${h12}:${mStr} ${ampm}`;
            };
            const timeLabel = s.endTime ? `${fmtTime(s.startTime)} - ${fmtTime(s.endTime)}` : fmtTime(s.startTime);
            return {
              id: s.id,
              label: `${dateStr} · ${timeLabel}`,
              isoStart: iso,
            };
          });
        }
      }
    } catch { }

    if (slots.length === 0) {
      showFeedback("No available slots in Interview Slots module. Please create Round 1 slots in Interview Slots first.", "error");
      return;
    }

    const updated = applications.map((a) =>
      a.id === app.id
        ? {
          ...a,
          round1SlotsSent: true,
          round1Slots: slots,
          round1BookedSlot: undefined,
          round1Assigned: false,
          notes: "Round 1 assessment time slots from Interview Slots dispatched to candidate.",
        }
        : a
    );
    setApplications(updated);
    localStorage.setItem("bh_admin_applications", JSON.stringify(updated));

    if (activeReviewApp && activeReviewApp.id === app.id) {
      setActiveReviewApp((prev) =>
        prev
          ? { ...prev, round1SlotsSent: true, round1Slots: slots, round1BookedSlot: undefined, round1Assigned: false }
          : null
      );
    }

    await sendEmailNotification({
      to: app.email,
      recipientName: app.candidateName || "Candidate",
      stage: "SHORTLISTED",
      jobTitle: app.jobTitle,
      portalPath: `/${tenantSlug}/applications/${app.id}`,
      tenantSlug: tenantSlug,
      customSubject: `Select Your Round 1 Time Slot — ${app.jobTitle}`,
      customHeading: `Choose Your Round 1 Slot`,
      customBody: `Dear ${app.candidateName || "Candidate"},\n\nPlease select your preferred Round 1 date and time from the available slots in your candidate portal:\n\n${slots.map((s) => `• ${s.label}`).join("\n")}\n\nYour Round 1 assessment button will enable 10 minutes before your scheduled time.`,
    });

    window.dispatchEvent(new Event("storage"));
    window.dispatchEvent(new CustomEvent("bh_application_updated", { detail: { appId: app.id, round1SlotsSent: true } }));
    showFeedback(`✓ ${slots.length} available slot(s) from Interview Slots sent to ${app.email} & Candidate Portal!`);
  };

  const handleSendScreeningTest = async (app: ApplicationItem) => {
    let questions = getStandardGlobalScreeningQuestions();
    try {
      const raw = localStorage.getItem("bh_global_screening_questions");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          questions = parsed;
        }
      }
    } catch { }

    const expiryDays = getScreeningDeadlineDays();
    const sentAtIso = new Date().toISOString();
    const expiresAtIso = new Date(Date.now() + expiryDays * 24 * 3600 * 1000).toISOString();
    const screeningUrl = `${window.location.origin}/${tenantSlug}/applications/${app.id}/screening`;
    const questionSummary = questions
      .map((q, idx) => `${idx + 1}. ${q.prompt}`)
      .join("\n");

    const updated = applications.map((a) =>
      a.id === app.id
        ? {
          ...a,
          screeningTestSent: true,
          screeningTestSubmitted: false,
          screeningSentAt: sentAtIso,
          screeningExpiresAt: expiresAtIso,
          lastScreeningReminderAt: sentAtIso,
          notes: `Screening test (${questions.length} Talentra Score questions, ${expiryDays}-day deadline) emailed to candidate.`,
        }
        : a
    );
    setApplications(updated);
    localStorage.setItem("bh_admin_applications", JSON.stringify(updated));

    if (activeReviewApp && activeReviewApp.id === app.id) {
      setActiveReviewApp((prev) =>
        prev
          ? {
            ...prev,
            screeningTestSent: true,
            screeningTestSubmitted: false,
            screeningSentAt: sentAtIso,
            screeningExpiresAt: expiresAtIso,
            lastScreeningReminderAt: sentAtIso,
          }
          : null
      );
    }

    try {
      const rawInvites = localStorage.getItem("bh_screening_invites");
      const invites = rawInvites ? JSON.parse(rawInvites) : [];
      const nextInvites = [
        {
          appId: app.id,
          email: app.email,
          candidateName: app.candidateName || "Candidate",
          jobTitle: app.jobTitle,
          questions,
          sentAt: sentAtIso,
          expiresAt: expiresAtIso,
          status: "PENDING",
        },
        ...(Array.isArray(invites) ? invites.filter((i: any) => i.appId !== app.id) : []),
      ];
      localStorage.setItem("bh_screening_invites", JSON.stringify(nextInvites));
    } catch { }

    recordCandidateStatusEvent(app, "SCREENING_TEST");

    await sendEmailNotification({
      to: app.email,
      recipientName: app.candidateName || "Candidate",
      stage: "ASSESSMENT",
      jobTitle: app.jobTitle,
      portalPath: `/${tenantSlug}/applications/${app.id}/screening`,
      tenantSlug: tenantSlug,
      customSubject: `Screening Test Questions (${expiryDays}-Day Link) — ${app.jobTitle}`,
      customHeading: `Complete Your Screening Test for ${app.jobTitle}`,
      customBody: `Hi ${app.candidateName || "Candidate"}, please complete the following screening questions in your candidate portal (${screeningUrl}) within ${expiryDays} days (expires ${new Date(expiresAtIso).toLocaleDateString()}):\n\n${questionSummary}`,
    });

    window.dispatchEvent(new Event("storage"));
    window.dispatchEvent(new CustomEvent("bh_application_updated", { detail: { appId: app.id, screeningTestSent: true } }));
    showFeedback(`✓ Screening test (${questions.length} questions, ${expiryDays}-day expiry) sent to ${app.email} and Candidate Portal!`);
  };

  // Automatic 24-hour screening reminder & 5-day expiry -> ON_HOLD check
  useEffect(() => {
    const checkScreeningDeadlines = () => {
      const now = Date.now();
      const expiryDays = getScreeningDeadlineDays();
      let changed = false;
      const nextApps = applications.map((a) => {
        if (a.stage !== "IN_REVIEW" || !a.screeningTestSent || a.screeningTestSubmitted) return a;
        const sentMs = a.screeningSentAt ? new Date(a.screeningSentAt).getTime() : now;
        const expiresMs = a.screeningExpiresAt
          ? new Date(a.screeningExpiresAt).getTime()
          : sentMs + expiryDays * 24 * 3600 * 1000;

        if (now >= expiresMs) {
          changed = true;
          const reason = `Screening Expired (not submitted within ${expiryDays * 24}h deadline — reviewable by HR)`;
          recordCandidateStatusEvent(a, "ON_HOLD");
          void sendEmailNotification({
            to: a.email,
            recipientName: a.candidateName || "Candidate",
            stage: "ON_HOLD",
            jobTitle: a.jobTitle,
            portalPath: `/${tenantSlug}/applications/${a.id}/screening`,
            tenantSlug: tenantSlug,
            customSubject: `Screening Deadline Expired — ${a.jobTitle}`,
            customHeading: `Screening Questionnaire Deadline Expired`,
            customBody: `Your ${expiryDays * 24}-hour screening deadline for ${a.jobTitle} has expired. Your application is marked as Screening Expired for HR review, and you can request an extension or accommodation in the portal.`,
          });
          return { ...a, stage: "ON_HOLD", screeningExpired: true, holdReason: reason };
        }

        const lastReminderMs = a.lastScreeningReminderAt ? new Date(a.lastScreeningReminderAt).getTime() : sentMs;
        if (now - lastReminderMs >= 24 * 3600 * 1000) {
          changed = true;
          const reminderIso = new Date(now).toISOString();
          try {
            const rawEv = localStorage.getItem("bh_application_events");
            const list = rawEv ? JSON.parse(rawEv) : [];
            localStorage.setItem(
              "bh_application_events",
              JSON.stringify([
                {
                  appId: a.id,
                  email: a.email,
                  jobTitle: a.jobTitle,
                  event: {
                    id: `ev-rem-${a.id}-${now}`,
                    type: "screening_reminder",
                    createdAt: reminderIso,
                    data: { days: String(expiryDays) },
                  },
                },
                ...(Array.isArray(list) ? list : []),
              ])
            );
          } catch { }
          void sendEmailNotification({
            to: a.email,
            recipientName: a.candidateName || "Candidate",
            stage: "ASSESSMENT",
            jobTitle: a.jobTitle,
            portalPath: `/${tenantSlug}/applications/${a.id}/screening`,
            tenantSlug: tenantSlug,
            customSubject: `Reminder: Complete Your Screening Test — ${a.jobTitle}`,
            customHeading: `24-Hour Reminder: Screening Test Pending`,
            customBody: `Hi ${a.candidateName || "Candidate"}, please complete your screening test for ${a.jobTitle} before the ${expiryDays}-day link expires.`,
          });
          return { ...a, lastScreeningReminderAt: reminderIso };
        }
        return a;
      });

      if (changed) {
        setApplications(nextApps);
        localStorage.setItem("bh_admin_applications", JSON.stringify(nextApps));
        window.dispatchEvent(new Event("storage"));
      }
    };

    checkScreeningDeadlines();
    const interval = setInterval(checkScreeningDeadlines, 60000);
    return () => clearInterval(interval);
  }, [applications, tenantSlug]);

  const handleAssignRoundOne = async (app: ApplicationItem) => {
    const examUrl = `${window.location.origin}/${tenantSlug}/applications/${app.id}/assessments/invite-${app.id}`;
    try {
      await api(tp(tenantSlug, `/admin/applications/${encodeURIComponent(app.id)}/stage`), {
        method: "POST",
        json: { stage: "ASSESSMENT", note: "Round 1 practical assessment assigned." },
      });
    } catch (error) {
      showFeedback(adminErrorMessage(error, "Unable to update the application stage. Please retry."), "error");
      return;
    }

    const updated = applications.map((a) =>
      a.id === app.id
        ? {
          ...a,
          stage: "ASSESSMENT",
          round1Assigned: true,
          round1Link: examUrl,
          notes: "Round 1 Practical Assessment assigned. Exam link dispatched to candidate.",
        }
        : a
    );
    setApplications(updated);
    localStorage.setItem("bh_admin_applications", JSON.stringify(updated));
    recordCandidateStatusEvent(app, "ASSESSMENT");

    // Sync to bh_assessment_sessions
    try {
      const raw = localStorage.getItem("bh_assessment_sessions");
      let sessions = raw ? JSON.parse(raw) : [];
      sessions.unshift({
        id: `assess-${Date.now()}`,
        candidateId: app.id,
        candidateName: app.candidateName || "Candidate",
        candidateEmail: app.email,
        jobTitle: app.jobTitle,
        assessmentTitle: "Round 1: Technical & Architecture Practical Assessment",
        mode: "STANDARD",
        invitedAt: "Just now",
        expiresIn: "72 hours remaining",
        systemTest: { consent: true, webcam: true, screenShare: true, audio: true, networkLatency: "20ms" },
        durationMins: 45,
        autosaveCheckpoints: 0,
        status: "INVITED",
        score: 0,
        aiSignals: { faceVisibilityPct: 100, extraPersonsCount: 0, phoneDetected: false, monitorCount: 1, focusLossCount: 0, interruptionsCount: 0 },
        riskScore: 0,
        riskLevel: "LOW",
        auditTrail: [
          { time: "00:00", event: `Practical Assessment assigned by HR and emailed to ${app.email}`, tone: "ok" },
        ],
      });
      localStorage.setItem("bh_assessment_sessions", JSON.stringify(sessions));
    } catch { }

    // Dispatch email to candidate
    await sendEmailNotification({
      to: app.email,
      recipientName: app.candidateName || "Candidate",
      stage: "ASSESSMENT",
      jobTitle: app.jobTitle,
      portalPath: `/${tenantSlug}/applications/${app.id}/assessments/invite-${app.id}`,
      tenantSlug: tenantSlug,
      customSubject: `Round 1 Practical Assessment Invitation — ${app.jobTitle}`,
      customHeading: `Your Round 1 Practical Assessment is Ready!`,
      customBody: `Congratulations ${app.candidateName || "Candidate"}! HR has assigned Round 1 (Technical & Architecture Practical Assessment) for the ${app.jobTitle} opening at Brutallyhired. Please open the candidate portal to complete your practical assessment before the deadline.`,
    });

    window.dispatchEvent(new Event("storage"));
    window.dispatchEvent(new CustomEvent("bh_application_updated", { detail: { stage: "ASSESSMENT", appId: app.id, round1Assigned: true } }));

    showFeedback(`✓ Round 1 assigned to ${app.candidateName || app.email} & test link emailed!`);
  };

  // Round 2 Slot Dispatch Modal state
  const [round2SlotModalOpen, setRound2SlotModalOpen] = useState(false);
  const [round2SlotTargetApp, setRound2SlotTargetApp] = useState<ApplicationItem | null>(null);
  const [round2OfferedSlots, setRound2OfferedSlots] = useState<string[]>([
    "Tomorrow at 10:00 AM - 11:00 AM",
    "Tomorrow at 11:30 AM - 12:30 PM",
    "Tomorrow at 02:00 PM - 03:00 PM",
    "Tomorrow at 04:00 PM - 05:00 PM",
  ]);
  const [round2InterviewerName, setRound2InterviewerName] = useState("");

  const handleConfirmSelectRound1AndSendSlots = async () => {
    const target = round2SlotTargetApp || activeReviewApp;
    if (!target) return;

    try {
      await api(tp(tenantSlug, `/admin/applications/${encodeURIComponent(target.id)}/stage`), {
        method: "POST",
        json: { stage: "INTERVIEW", note: "Candidate selected for Round 2." },
      });
    } catch (error) {
      showFeedback(adminErrorMessage(error, "Unable to advance this application. Please retry."), "error");
      return;
    }

    const updated = applications.map((a) =>
      a.id === target.id
        ? {
          ...a,
          stage: "INTERVIEW",
          round1Passed: true,
          round1Selected: true,
          round2Unlocked: true,
          round2SlotsSent: true,
          assessmentTerminated: false,
          rejectionReason: undefined,
          activeRound: 2,
          score: a.round1Score ?? a.score ?? 0,
          notes: "Candidate selected for Round 1 / overridden by Admin. Round 2 unlocked & emailed.",
        }
        : a
    );
    setApplications(updated);
    localStorage.setItem("bh_admin_applications", JSON.stringify(updated));

    // Clear any prior Round 1 disqualification/rejection flags so Round 2 can start cleanly
    try {
      localStorage.removeItem(`bh_assessment_disqualified_${target.id}`);
      localStorage.removeItem(`bh_proctoring_reports_${target.id}`);
      const rawRej = localStorage.getItem("bh_rejected_applications");
      if (rawRej) {
        const rejList = JSON.parse(rawRej);
        if (Array.isArray(rejList)) {
          localStorage.setItem(
            "bh_rejected_applications",
            JSON.stringify(rejList.filter((r: any) => r.id !== target.id))
          );
        }
      }
    } catch { }

    // Ensure backend Round 2 project is generated if backend workflow is active
    fetch(`/api/t/${tenantSlug}/workflow/applications/${target.id}/round2/generate`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "x-verity-csrf": "1", "x-talentra-portal": "admin" },
      body: JSON.stringify({}),
    }).catch(() => undefined);

    if (activeReviewApp && activeReviewApp.id === target.id) {
      setActiveReviewApp((prev) =>
        prev
          ? {
            ...prev,
            stage: "INTERVIEW",
            round1Passed: true,
            round1Selected: true,
            round2Unlocked: true,
            round2SlotsSent: true,
            assessmentTerminated: false,
            rejectionReason: undefined,
            activeRound: 2,
            notes: "Candidate selected for Round 1 / overridden by Admin. Round 2 unlocked & emailed.",
          }
          : null
      );
    }

    // Dispatch email to candidate
    await sendEmailNotification({
      to: target.email,
      recipientName: target.candidateName || "Candidate",
      stage: "INTERVIEW",
      jobTitle: target.jobTitle,
      roundNumber: 2,
      roundTitle: "Round 2: Live Technical & System Deep-Dive",
      portalPath: `/${tenantSlug}/applications/${target.id}/interviews`,
      tenantSlug: tenantSlug,
      customSubject: `Congratulations! Select your slot for Round 2: Technical Deep-Dive — ${target.jobTitle}`,
      customHeading: `You've Passed Round 1! Choose your Round 2 Interview Slot`,
      customBody: `Congratulations ${target.candidateName || "Candidate"}! You have successfully passed Round 1 (Technical & Architecture Practical Assessment) for the ${target.jobTitle} position at Brutallyhired. HR has reviewed your submission and selected you for Round 2 (Live Technical & System Deep-Dive with ${round2InterviewerName}). Please open the candidate portal interviews module to select your preferred interview time slot.`,
    });

    window.dispatchEvent(new Event("storage"));
    window.dispatchEvent(
      new CustomEvent("bh_application_updated", {
        detail: { stage: "INTERVIEW", appId: target.id, round1Passed: true, round2Unlocked: true },
      })
    );

    setRound2SlotModalOpen(false);
    showFeedback(`✓ Selected ${target.candidateName || target.email} for Round 1 & dispatched Round 2 time slots!`);
  };

  // Custom Formal Offer Modal state
  const [offerModalOpen, setOfferModalOpen] = useState(false);

  // Dashboard Overview Notification Panel state
  const [dashboardNotifOpen, setDashboardNotifOpen] = useState(false);
  const [readAdminNotifIds, setReadAdminNotifIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("bh_admin_read_notifs");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [lobbyNotifs, setLobbyNotifs] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem("bh_interview_lobby_notifications");
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const syncLobby = () => {
      try {
        const saved = localStorage.getItem("bh_interview_lobby_notifications");
        const parsed = saved ? JSON.parse(saved) : [];
        if (Array.isArray(parsed)) setLobbyNotifs(parsed);
      } catch { }
    };
    window.addEventListener("storage", syncLobby);
    window.addEventListener("bh_interview_notifications_updated", syncLobby);
    return () => {
      window.removeEventListener("storage", syncLobby);
      window.removeEventListener("bh_interview_notifications_updated", syncLobby);
    };
  }, []);

  const [dismissedAdminNotifIds, setDismissedAdminNotifIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("bh_admin_dismissed_notifs");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const shortAlertName = (raw?: string | null) => {
    const s = String(raw || "Candidate").trim();
    if (s.includes("@")) return s.split("@")[0] || "Candidate";
    const parts = s.split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return parts[0] || "Candidate";
    return `${parts[0]} ${parts[1]!.charAt(0).toUpperCase()}.`;
  };

  const shortRoundLabel = (raw?: string | null) => {
    const s = String(raw || "Interview").trim();
    if (/round\s*1/i.test(s)) return "Round 1 MCQ";
    if (/round\s*2/i.test(s)) return "Round 2";
    if (/round\s*3/i.test(s)) return "Round 3";
    return s.length > 18 ? `${s.slice(0, 16)}…` : s;
  };

  const dashboardNotifications = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      time: string;
      tone: "info" | "success" | "warn" | "danger";
      targetTab: "candidates" | "interviews" | "offers";
      appId?: string;
    }> = [];

    for (const ln of lobbyNotifs.slice(0, 8)) {
      const timeStr = ln.joinedAt || "Just now";
      items.push({
        id: `lobby-${ln.id}`,
        title: `${shortAlertName(ln.candidateName)} • ${shortRoundLabel(ln.roundLabel)}`,
        detail: `${ln.jobTitle || "Role"} • ${timeStr}`,
        time: timeStr,
        tone: ln.admitted ? "success" : "warn",
        targetTab: "interviews",
        appId: ln.candidateId,
      });
    }

    for (const app of applications.slice(0, 12)) {
      const timeStr = formatAppliedTime(app.submittedAt);
      const who = shortAlertName(app.candidateName || app.email);
      if (app.assessmentTerminated) {
        items.push({
          id: `term-${app.id}`,
          title: `${who} • Proctoring Hold`,
          detail: `${app.jobTitle} • 5 alerts • ${timeStr}`,
          time: timeStr,
          tone: "warn",
          targetTab: "candidates",
          appId: app.id,
        });
      } else if (app.round1Passed && app.stage === "INTERVIEW") {
        items.push({
          id: `r1pass-${app.id}`,
          title: `${who} • Interview Ready`,
          detail: `${app.jobTitle} • ${app.round1Score ?? app.score}/100 • ${timeStr}`,
          time: timeStr,
          tone: "success",
          targetTab: "interviews",
          appId: app.id,
        });
      } else if (app.stage === "OFFER" || app.stage === "HIRED") {
        items.push({
          id: `offer-${app.id}`,
          title: `${who} • ${app.stage === "HIRED" ? "Hired" : "Offer Stage"}`,
          detail: `${app.jobTitle}${app.finalCtc ? ` • S$${app.finalCtc}` : ""} • ${timeStr}`,
          time: timeStr,
          tone: "info",
          targetTab: "offers",
          appId: app.id,
        });
      } else if (app.stage === "SUBMITTED" || app.stage === "IN_REVIEW") {
        items.push({
          id: `newapp-${app.id}`,
          title: `${who} • New Application`,
          detail: `${app.jobTitle} • ${app.score}/100 • ${timeStr}`,
          time: timeStr,
          tone: "info",
          targetTab: "candidates",
          appId: app.id,
        });
      }
    }
    return items.filter((item) => !dismissedAdminNotifIds.includes(item.id));
  }, [applications, lobbyNotifs, dismissedAdminNotifIds]);

  const unreadNotifCount = useMemo(
    () => dashboardNotifications.filter((n) => !readAdminNotifIds.includes(n.id)).length,
    [dashboardNotifications, readAdminNotifIds]
  );

  const handleMarkAllAdminNotifsRead = () => {
    const allIds = Array.from(new Set([...readAdminNotifIds, ...dashboardNotifications.map((n) => n.id)]));
    setReadAdminNotifIds(allIds);
    try {
      localStorage.setItem("bh_admin_read_notifs", JSON.stringify(allIds));
    } catch { }
  };

  const handleClearAllAdminNotifs = () => {
    const ids = dashboardNotifications.map((n) => n.id);
    const nextDismissed = Array.from(new Set([...dismissedAdminNotifIds, ...ids]));
    const nextRead = Array.from(new Set([...readAdminNotifIds, ...ids]));
    setDismissedAdminNotifIds(nextDismissed);
    setReadAdminNotifIds(nextRead);
    setLobbyNotifs([]);
    setDashboardNotifOpen(false);
    try {
      localStorage.setItem("bh_admin_dismissed_notifs", JSON.stringify(nextDismissed));
      localStorage.setItem("bh_admin_read_notifs", JSON.stringify(nextRead));
      localStorage.setItem("bh_interview_lobby_notifications", JSON.stringify([]));
      window.dispatchEvent(new Event("bh_interview_notifications_updated"));
    } catch { }
  };
  const [offerApp, setOfferApp] = useState<ApplicationItem | null>(null);
  const [offerBaseSalary, setOfferBaseSalary] = useState("S$ 18,00,000 / year");
  const [offerBonus, setOfferBonus] = useState("S$ 2,00,000");
  const [offerEquity, setOfferEquity] = useState("5,000 RSUs (4-year vesting)");
  const [offerWorkplace, setOfferWorkplace] = useState("Visakhapatnam (Hybrid)");
  const [offerStartDate, setOfferStartDate] = useState("1st of next month");

  const handleConfirmSendOffer = async () => {
    if (!offerApp) return;
    const customTerms = {
      jobTitle: offerApp.jobTitle,
      baseSalary: offerBaseSalary,
      bonus: offerBonus,
      equity: offerEquity,
      location: offerWorkplace,
      startDate: offerStartDate,
      message: `We were thoroughly impressed by your performance in the assessment and technical rounds. We are delighted to extend this formal offer for the ${offerApp.jobTitle} position at Brutallyhired.`,
    };
    localStorage.setItem(`bh_offer_${offerApp.id}`, JSON.stringify(customTerms));
    await handleStageAdvance("OFFER", offerApp);
    setOfferModalOpen(false);
  };

  // Action Feedback Toast (Bottom-Right Global Notifications)
  const [actionFeedback, setActionFeedback] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const showFeedback = (msg: string, type: "success" | "error" = "success") => {
    setActionFeedback({ message: msg, type });
  };

  useEffect(() => {
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<{ message?: string; type?: "success" | "error" }>).detail;
      if (detail?.message) {
        showFeedback(detail.message, detail.type || "success");
      }
    };
    window.addEventListener("bh_admin_toast", onToast);
    return () => window.removeEventListener("bh_admin_toast", onToast);
  }, []);

  const extractMaxLpa = (compRange?: string): number | undefined => {
    if (!compRange) return undefined;
    const matches = compRange.match(/\d+(?:\.\d+)?/g);
    if (!matches || matches.length === 0) return undefined;
    const nums = matches.map(Number).filter((n) => !Number.isNaN(n) && n > 0 && n < 500);
    return nums.length > 0 ? Math.max(...nums) : undefined;
  };

  // Bottom-screen alert after creating a job to verify auto-generated screening questions in Talentra Score
  const [screeningAlertJob, setScreeningAlertJob] = useState<{ id: string; title: string; count: number } | null>(null);
  const autoGenerateScreeningQuestionsForJob = (job: JobItem) => {
    const merged = buildRoleScreeningQuestions(job);
    try {
      localStorage.setItem(`bh_role_screening_questions_${job.id}`, JSON.stringify(merged));
      localStorage.setItem("bh_global_screening_questions", JSON.stringify(merged));
    } catch { }
    setScreeningAlertJob({ id: job.id, title: job.title, count: merged.length });
  };

  // Universal Permission / Confirmation Dialog State
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    message: string;
    actionType: "create" | "update" | "delete";
    confirmLabel: string;
    /** Ask for a reason before confirming (saved with the change). */
    reason?: { required: boolean; label: string };
    onConfirm: (reason?: string) => void;
  } | null>(null);
  const [confirmReason, setConfirmReason] = useState("");
  useEffect(() => {
    if (confirmDialog?.open) setConfirmReason("");
  }, [confirmDialog]);

  const [staff, setStaff] = useState<StaffItem[]>([]);

  const reloadDatabaseData = useCallback(async (silent = false) => {
    if (!silent) setDatabaseLoading(true);
    setDatabaseError(null);
    try {
      const base = tp(tenantSlug, "/admin");
      const [jobRes, appRes, staffRes, interviewRes, candRes] = await Promise.allSettled([
        api<{ items: AdminJobRecord[] }>(`${base}/jobs`),
        api<{ items: AdminApplicationRecord[] }>(`${base}/applications`),
        api<{ items: AdminStaffRecord[] }>(`${base}/staff`),
        api<{ items: InterviewItem[] }>(`${base}/interviews`),
        api<{ items: Array<{ id: string; email: string; firstName: string | null; lastName: string | null; displayName: string | null; phone: string | null; city: string | null; experience: string | null; createdAt: string }> }>(`${base}/candidates`),
      ]);

      if (jobRes.status === "rejected" && appRes.status === "rejected") {
        throw appRes.reason || jobRes.reason;
      }
      if (appRes.status === "rejected" && !silent) {
        setDatabaseError(appRes.reason);
      }

      if (jobRes.status === "fulfilled") {
        setJobs(jobRes.value.items.map(mapAdminJob));
      }

      const mappedApps = appRes.status === "fulfilled" ? appRes.value.items.map(mapAdminApplication) : [];
      const appEmails = new Set(mappedApps.map((a) => a.email.toLowerCase()));
      const extraCandidates: ApplicationItem[] =
        candRes.status === "fulfilled"
          ? candRes.value.items
            .filter((c) => !appEmails.has(c.email.toLowerCase()))
            .map((c) => ({
              id: `cand_only_${c.id}`,
              reference: `CAND-${c.id.slice(-6).toUpperCase()}`,
              candidateName: c.displayName || [c.firstName, c.lastName].filter(Boolean).join(" ") || c.email.split("@")[0] || c.email,
              email: c.email,
              jobId: "",
              jobTitle: "Profile Registered (No Application Yet)",
              department: "General",
              stage: "DRAFT",
              submittedAt: c.createdAt,
              score: 0,
              hardScore: 0,
              preferredScore: 0,
              matchScore: 0,
              eligible: true,
              phone: c.phone || undefined,
              city: c.city || undefined,
              experience: c.experience || undefined,
            }))
          : [];
      if (appRes.status === "fulfilled") {
        const mergedApps = [...mappedApps, ...extraCandidates];
        setApplications(mergedApps);
        setActiveReviewApp((prev) => (prev ? mergedApps.find((a) => a.id === prev.id) || prev : null));
      }
      if (interviewRes.status === "fulfilled") {
        setInterviews(interviewRes.value.items);
      }
      if (staffRes.status === "fulfilled") {
        setStaff(
          staffRes.value.items.map((member) => ({
            id: member.id,
            name: member.user.displayName || member.user.email.split("@")[0] || member.user.email,
            email: member.user.email,
            role: member.role,
            title: member.title || "",
          })),
        );
      }
    } catch (error) {
      if (!silent) setDatabaseError(error);
    } finally {
      if (!silent) setDatabaseLoading(false);
    }
  }, [tenantSlug, staffMembership?.role]);

  useEffect(() => {
    if (!hasStaffAccess) return;
    void reloadDatabaseData(false);
    const onFocus = () => void reloadDatabaseData(true);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void reloadDatabaseData(true);
    };
    const onAppUpdated = () => void reloadDatabaseData(true);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("bh_application_updated", onAppUpdated);
    const pollId = window.setInterval(() => {
      if (document.visibilityState === "visible") void reloadDatabaseData(true);
    }, 8000);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("bh_application_updated", onAppUpdated);
      window.clearInterval(pollId);
    };
  }, [hasStaffAccess, reloadDatabaseData]);

  const loggedInAdmin = useMemo(() => {
    const email = me.data?.email || "";
    return {
      name: me.data?.displayName || email.split("@")[0] || "Admin",
      email,
      role: staffMembership?.role || "INTERVIEWER",
    };
  }, [me.data, staffMembership]);

  // Candidate CRUD States
  const [addCandOpen, setAddCandOpen] = useState(false);
  const [candName, setCandName] = useState("");
  const [candEmail, setCandEmail] = useState("");
  const [candPhone, setCandPhone] = useState("");
  const [candCity, setCandCity] = useState("");
  const [candJob, setCandJob] = useState("");
  const [candStage, setCandStage] = useState("SUBMITTED");
  const [candExp, setCandExp] = useState("Less than 2 years");
  const [candScore, setCandScore] = useState(85);

  const [editingCandidate, setEditingCandidate] = useState<ApplicationItem | null>(null);
  const [viewingProfileCandidate, setViewingProfileCandidate] = useState<ApplicationItem | null>(null);

  // Job CRUD States
  const [editingJob, setEditingJob] = useState<JobItem | null>(null);
  const [editJobTitle, setEditJobTitle] = useState("");
  const [editJobDept, setEditJobDept] = useState("");
  const [editJobLoc, setEditJobLoc] = useState("");
  const [editJobWorkplace, setEditJobWorkplace] = useState<"REMOTE" | "HYBRID" | "ONSITE">("HYBRID");
  const [editJobExp, setEditJobExp] = useState("");
  const [editJobStatus, setEditJobStatus] = useState<"OPEN" | "DRAFT" | "CLOSED">("OPEN");
  const [editJobDesc, setEditJobDesc] = useState("");
  const [editJobCompRange, setEditJobCompRange] = useState("");
  const [editJobCerts, setEditJobCerts] = useState("");
  const [overrideReasonInput, setOverrideReasonInput] = useState("");
  const [outreachChannel, setOutreachChannel] = useState<"CALL" | "WHATSAPP">("CALL");
  const [outreachNote, setOutreachNote] = useState("");

  // Team CRUD States
  const [editingStaff, setEditingStaff] = useState<StaffItem | null>(null);
  const [staffName, setStaffName] = useState("");
  const [staffTitle, setStaffTitle] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [editStaffName, setEditStaffName] = useState("");
  const [editStaffRole, setEditStaffRole] = useState<"ADMIN" | "RECRUITER" | "INTERVIEWER">("RECRUITER");
  const [editStaffTitle, setEditStaffTitle] = useState("");
  const [editStaffPassword, setEditStaffPassword] = useState("");

  // My Profile CRUD States
  const [profileName, setProfileName] = useState(me.data?.displayName || "");
  const [profileTitle, setProfileTitle] = useState("");
  const [profilePassword, setProfilePassword] = useState("");
  const [profileConfirmPassword, setProfileConfirmPassword] = useState("");
  const [showProfilePassword, setShowProfilePassword] = useState(false);
  const [showProfileConfirmPassword, setShowProfileConfirmPassword] = useState(false);
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [showEditStaffPassword, setShowEditStaffPassword] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);

  useEffect(() => {
    setProfileName(me.data?.displayName || loggedInAdmin.name || "");
    const myStaff = staff.find((s) => s.email.toLowerCase() === (me.data?.email || "").toLowerCase());
    if (myStaff) setProfileTitle(myStaff.title || "");
  }, [me.data?.displayName, me.data?.email, loggedInAdmin.name, staff]);

  // Modals & Controls
  const [viewJobModal, setViewJobModal] = useState<JobItem | null>(null);
  const [activeReviewApp, setActiveReviewApp] = useState<ApplicationItem | null>(null);
  const [round3CtcInput, setRound3CtcInput] = useState("120,000");
  const [round3CtcWordsInput, setRound3CtcWordsInput] = useState("One Hundred Twenty Thousand Singapore Dollars Only");
  const [round3JoiningDateInput, setRound3JoiningDateInput] = useState("1st of next month");
  const [round3WorkLocInput, setRound3WorkLocInput] = useState("Singapore (Hybrid)");

  const [reviewTalentraScoreOpen, setReviewTalentraScoreOpen] = useState(false);
  const [reviewRound1CardOpen, setReviewRound1CardOpen] = useState(false);
  const [reviewRound2CardOpen, setReviewRound2CardOpen] = useState(false);
  const [reviewRound3Open, setReviewRound3Open] = useState(false);

  useEffect(() => {
    setReviewTalentraScoreOpen(false);
    setReviewRound1CardOpen(false);
    setReviewRound2CardOpen(false);
    setReviewRound3Open(false);
    if (activeReviewApp) {
      setRound3CtcInput(activeReviewApp.finalCtc || activeReviewApp.expectedCtc?.replace(/[^\d,]/g, "") || "120,000");
      setRound3CtcWordsInput(activeReviewApp.ctcInWords || "One Hundred Twenty Thousand Singapore Dollars Only");
      setRound3JoiningDateInput(activeReviewApp.joiningDate || "1st of next month");
      setRound3WorkLocInput(activeReviewApp.workLocation || activeReviewApp.city || "Singapore (Hybrid)");
    }
  }, [activeReviewApp?.id]);
  const [viewingResumeApp, setViewingResumeApp] = useState<ApplicationItem | null>(null);
  const [aiAssessmentGenerating, setAiAssessmentGenerating] = useState(false);
  const [candidateAiExamUrl, setCandidateAiExamUrl] = useState<string | null>(null);
  const [copiedExamLink, setCopiedExamLink] = useState(false);
  const [stageNote, setStageNote] = useState("");
  const [newJobOpen, setNewJobOpen] = useState(false);
  const [newJobTitle, setNewJobTitle] = useState("");
  const [newJobDept, setNewJobDept] = useState("");
  const [newJobLoc, setNewJobLoc] = useState("");
  const [newJobExp, setNewJobExp] = useState("");
  const [newJobKeywords, setNewJobKeywords] = useState("");
  const [newJobCompRange, setNewJobCompRange] = useState("");
  const [newJobCerts, setNewJobCerts] = useState("");
  const [newJobChannels, setNewJobChannels] = useState<string[]>([
    "Talentra Portal",
    "LinkedIn",
    "Indeed",
  ]);
  const [newJobWorkplace, setNewJobWorkplace] = useState<"REMOTE" | "HYBRID" | "ONSITE">("HYBRID");
  const [newJobDesc, setNewJobDesc] = useState("");
  const [newJobDescHtml, setNewJobDescHtml] = useState("");
  const [isJdEditorOpen, setIsJdEditorOpen] = useState(false);
  const [hasDraftLoaded, setHasDraftLoaded] = useState(false);
  const [generateError, setGenerateError] = useState("");
  const [isGeneratingJd, setIsGeneratingJd] = useState(false);
  const [copiedJobId, setCopiedJobId] = useState<string | null>(null);
  const [shareJobModal, setShareJobModal] = useState<JobItem | null>(null);

  const getJobApplyUrl = (j: JobItem) => {
    return `${window.location.origin}/apply/${j.externalRef}`;
  };

  const handleCopyJobLink = (j: JobItem) => {
    const url = getJobApplyUrl(j);
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => { });
    }
    setCopiedJobId(j.id);
    setTimeout(() => {
      setCopiedJobId((prev) => (prev === j.id ? null : prev));
    }, 2000);
  };

  const handleShareJob = (j: JobItem) => {
    const url = getJobApplyUrl(j);
    if (navigator?.share) {
      navigator
        .share({
          title: `${j.title} at ${tenant.name}`,
          text: `Apply for ${j.title} (${j.department || "Technology"} • ${j.location || "Remote"}):`,
          url,
        })
        .catch((err) => {
          if (err?.name !== "AbortError") {
            setShareJobModal(j);
          }
        });
    } else {
      setShareJobModal(j);
    }
  };

  // Restore saved job draft from localStorage & backend on mount
  useEffect(() => {
    const localDraft = localStorage.getItem("bh_admin_job_draft");
    if (localDraft) {
      try {
        const parsed = JSON.parse(localDraft);
        if (parsed.title) setNewJobTitle(parsed.title);
        if (parsed.department) setNewJobDept(parsed.department);
        if (parsed.location) setNewJobLoc(parsed.location);
        if (parsed.experience) setNewJobExp(parsed.experience);
        if (parsed.keywords) setNewJobKeywords(parsed.keywords);
        if (parsed.workplaceType) setNewJobWorkplace(parsed.workplaceType);
        if (parsed.channels && Array.isArray(parsed.channels)) setNewJobChannels(parsed.channels);
        if (parsed.description) setNewJobDesc(parsed.description);
        if (parsed.descriptionHtml) setNewJobDescHtml(parsed.descriptionHtml);
        setHasDraftLoaded(true);
      } catch {
        // ignore
      }
    }

    // Also fetch latest draft from backend database (only when authenticated)
    if (!me.data || !staffMembership) return;
    api<{ draft?: { title?: string; department?: string; location?: string; experienceText?: string; workplaceType?: string; summary?: string } }>(
      `/t/${tenantSlug}/jobs-draft`,
      { portal: "admin" },
    )
      .then((data) => {
        if (data?.draft) {
          const d = data.draft;
          if (d.title && !newJobTitle) setNewJobTitle(d.title);
          if (d.department && !newJobDept) setNewJobDept(d.department);
          if (d.location && !newJobLoc) setNewJobLoc(d.location);
          if (d.experienceText && !newJobExp) setNewJobExp(d.experienceText);
          if (d.workplaceType && !newJobWorkplace) setNewJobWorkplace(d.workplaceType as any);
          if (d.summary && !newJobDesc) {
            setNewJobDesc(d.summary);
            setNewJobDescHtml(d.summary);
          }
          setHasDraftLoaded(true);
        }
      })
      .catch(() => undefined);
  }, [tenantSlug, me.data, staffMembership]);

  /** Asks the server's AI to write the description for this exact role (title, keywords, experience...). */
  const requestJobDescription = async (): Promise<string> => {
    const res = await api<{ html: string; source: "ai" | "template" }>(tp(tenantSlug, "/admin/jobs/generate-description"), {
      method: "POST",
      json: {
        title: newJobTitle.trim(),
        department: newJobDept.trim(),
        location: newJobLoc.trim(),
        experience: newJobExp.trim(),
        keywords: newJobKeywords.trim(),
        workplaceType: newJobWorkplace,
      },
    });
    return res.html;
  };

  const handleAutoGenerateDesc = async () => {
    setGenerateError("");
    if (!newJobTitle.trim()) {
      setGenerateError("Please enter a Job Title before generating the description.");
      return;
    }
    setIsGeneratingJd(true);
    try {
      const html = await requestJobDescription();
      setNewJobDesc(html);
      setNewJobDescHtml(html);
    } catch (error) {
      setGenerateError(adminErrorMessage(error, "Couldn\u2019t generate the description. Please try again."));
    } finally {
      setIsGeneratingJd(false);
    }
  };

  const handleSaveDraftJd = async (finalHtml: string) => {
    setNewJobDescHtml(finalHtml);
    setNewJobDesc(finalHtml);
    const draftPayload = {
      title: newJobTitle,
      department: newJobDept,
      location: newJobLoc,
      experience: newJobExp,
      keywords: newJobKeywords,
      workplaceType: newJobWorkplace,
      channels: newJobChannels,
      description: finalHtml,
      descriptionHtml: finalHtml,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem("bh_admin_job_draft", JSON.stringify(draftPayload));
    setHasDraftLoaded(true);

    try {
      await fetch(`/api/t/${tenantSlug}/jobs-draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-verity-csrf": "1" },
        body: JSON.stringify(draftPayload),
      });
    } catch {
      // offline fallback
    }
  };

  const handlePublishJd = async (finalHtml: string, channels: string[]) => {
    const finalDesc = finalHtml.trim() || `<p>${newJobTitle.trim()}</p>`;
    const slugBase =
      newJobTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60) || "job";
    const externalRef = `${slugBase}-${Date.now()}`;

    const newJobItem: JobItem = {
      id: "",
      externalRef,
      title: newJobTitle.trim() || "Untitled Role",
      department: newJobDept.trim() || "Technology",
      location: newJobLoc.trim() || "Remote",
      experience: newJobExp.trim() || undefined,
      keywords: newJobKeywords.trim() || undefined,
      compensationRange: newJobCompRange.trim() || undefined,
      publishedChannels: channels.length > 0 ? channels : ["Talentra Portal"],
      workplaceType: newJobWorkplace,
      status: "OPEN",
      employmentType: "FULL_TIME",
      description: finalDesc,
      applicantCount: 0,
      requirements: [],
      questions: [],
    };

    try {
      const created = await api<AdminJobRecord>(tp(tenantSlug, "/admin/jobs"), {
        method: "POST",
        json: toAdminJobPayload(newJobItem),
      });
      const savedJob = mapAdminJob(created);
      setJobs((current) => [savedJob, ...current]);
      localStorage.removeItem("bh_admin_job_draft");
      setHasDraftLoaded(false);
      autoGenerateScreeningQuestionsForJob(savedJob);
      await reloadDatabaseData();
      setActiveTab("jobs");
      showFeedback(`Role "${savedJob.title}" published to the database.`);
    } catch (error) {
      const msg = adminErrorMessage(error, "Unable to publish this job. Please retry.");
      showFeedback(msg, "error");
      throw new Error(msg);
    }

    setIsJdEditorOpen(false);
    setNewJobOpen(false);
    setNewJobTitle("");
    setNewJobDept("");
    setNewJobLoc("");
    setNewJobExp("");
    setNewJobKeywords("");
    setNewJobChannels(["Talentra Portal", "LinkedIn", "Indeed"]);
    setNewJobWorkplace("HYBRID");
    setNewJobDesc("");
    setNewJobDescHtml("");
    setNewJobCompRange("");
    setActiveTab("jobs");
    showFeedback(`Role "${newJobItem.title}" published successfully.`);
  };

  const handleRegenerateJd = async (): Promise<string> => {
    const html = await requestJobDescription();
    setNewJobDescHtml(html);
    setNewJobDesc(html);
    return html;
  };

  // Rejection & Hold modal state (Diagram 1)
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectActionType, setRejectActionType] = useState<"REJECTED" | "ON_HOLD">("ON_HOLD");
  const [selectedRejectReason, setSelectedRejectReason] = useState(REJECTION_REASONS[0]?.label || "");
  const [rejectCustomNote, setRejectCustomNote] = useState("");

  // Email Notification & Inspection states
  const [emailNotice, setEmailNotice] = useState<{
    recipient: string;
    subject: string;
    portalUrl: string;
    stage: string;
  } | null>(null);
  const [previewEmailModal, setPreviewEmailModal] = useState<SentEmailRecord | null>(null);

  const handleConfirmRejectOrHold = async () => {
    if (!activeReviewApp) return;
    const finalReason = selectedRejectReason + (rejectCustomNote.trim() ? ` — ${rejectCustomNote.trim()}` : "");
    try {
      await api(tp(tenantSlug, `/admin/applications/${encodeURIComponent(activeReviewApp.id)}/stage`), {
        method: "POST",
        json: { stage: rejectActionType, note: finalReason },
      });
    } catch (error) {
      showFeedback(adminErrorMessage(error, "Unable to update this application. Please retry."), "error");
      return;
    }

    const updated = applications.map((a) => {
      if (a.id === activeReviewApp.id) {
        return {
          ...a,
          stage: rejectActionType,
          rejectionReason: rejectActionType === "REJECTED" ? finalReason : undefined,
          holdReason: rejectActionType === "ON_HOLD" ? finalReason : undefined,
        };
      }
      return a;
    });
    setApplications(updated);
    localStorage.setItem("bh_admin_applications", JSON.stringify(updated));
    setActiveReviewApp((prev) =>
      prev
        ? {
          ...prev,
          stage: rejectActionType,
          rejectionReason: rejectActionType === "REJECTED" ? finalReason : undefined,
          holdReason: rejectActionType === "ON_HOLD" ? finalReason : undefined,
        }
        : null
    );

    // Dispatch automated email notification for Rejection / Hold
    void sendEmailNotification({
      to: activeReviewApp.email,
      recipientName: activeReviewApp.candidateName || "Candidate",
      stage: rejectActionType as any,
      jobTitle: activeReviewApp.jobTitle,
      portalPath: `/${tenantSlug}/applications/${activeReviewApp.id}`,
      tenantSlug: tenantSlug,
      customHeading:
        rejectActionType === "REJECTED"
          ? `Application Update: ${activeReviewApp.jobTitle}`
          : `Application Status: On Hold for ${activeReviewApp.jobTitle}`,
      customBody:
        rejectActionType === "REJECTED"
          ? `Thank you for taking the time to apply with Brutallyhired. While your background was reviewed carefully, we have decided not to advance your application for ${activeReviewApp.jobTitle} at this time (${finalReason}). We wish you all the best in your career pursuits.`
          : `Your application for ${activeReviewApp.jobTitle} has been placed on hold (${finalReason}). We are reviewing candidate batches and will follow up with further updates soon.`,
    });

    setRejectModalOpen(false);
    setRejectCustomNote("");
  };

  const handleRestoreCandidate = async () => {
    if (!activeReviewApp) return;
    try {
      await api(tp(tenantSlug, `/admin/applications/${encodeURIComponent(activeReviewApp.id)}/stage`), {
        method: "POST",
        json: { stage: "IN_REVIEW", note: "Application restored for review." },
      });
    } catch (error) {
      showFeedback(adminErrorMessage(error, "Unable to restore this application. Please retry."), "error");
      return;
    }

    const updated = applications.map((a) => {
      if (a.id === activeReviewApp.id) {
        return {
          ...a,
          stage: "IN_REVIEW",
          rejectionReason: undefined,
          holdReason: undefined,
        };
      }
      return a;
    });
    setApplications(updated);
    localStorage.setItem("bh_admin_applications", JSON.stringify(updated));
    setActiveReviewApp((prev) =>
      prev
        ? {
          ...prev,
          stage: "IN_REVIEW",
          rejectionReason: undefined,
          holdReason: undefined,
        }
        : null
    );
  };

  // Assessment & Secure Examination Architecture state (Figure 4)
  const [assessmentFilterMode, setAssessmentFilterMode] = useState<"ALL" | "STANDARD" | "HIGHER_ASSURANCE">("ALL");
  const [assessmentSubTab, setAssessmentSubTab] = useState<"ROUNDS" | "QUEUE" | "INVITES" | "TEMPLATES">("ROUNDS");
  const [assessmentRiskFilter, setAssessmentRiskFilter] = useState<"ALL" | "FLAGGED" | "CLEAN">("ALL");
  const [activeInspectSession, setActiveInspectSession] = useState<AssessmentSessionItem | null>(null);

  const [assessmentSessions, setAssessmentSessions] = useState<AssessmentSessionItem[]>([]);

  // Live assessment queue built from the server: invites, attempts and recorded proctoring alerts.
  // Only HR adjudication notes are kept locally on top of the server data.
  useEffect(() => {
    if (!staffMembership) return;
    let cancelled = false;
    const load = async () => {
      try {
        const data = await api<{ applications?: any[] }>(
          `/t/${encodeURIComponent(tenantSlug)}/workflow/applications`,
          { portal: "admin" },
        );
        const live = sessionsFromWorkflow(Array.isArray(data.applications) ? data.applications : []);
        let decisions: Record<string, Pick<AssessmentSessionItem, "adjudication" | "adjudicationNote" | "status">> = {};
        try {
          const saved = JSON.parse(localStorage.getItem("bh_assessment_sessions") || "[]");
          if (Array.isArray(saved)) {
            decisions = Object.fromEntries(
              saved
                .filter((x: any) => x?.id && x.adjudication)
                .map((x: any) => [x.id, { adjudication: x.adjudication, adjudicationNote: x.adjudicationNote, status: x.status }]),
            );
          }
        } catch { }
        if (!cancelled) setAssessmentSessions(live.map((s) => ({ ...s, ...(decisions[s.id] ?? {}) })));
      } catch { }
    };
    void load();
    const interval = setInterval(() => void load(), 10_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [tenantSlug, staffMembership]);

  const handleAdjudicate = (
    sessionId: string,
    decision: "PASS" | "RETRY" | "MANUAL_REVIEW" | "FAIL",
    note?: string
  ) => {
    const updatedSessions = assessmentSessions.map((s) => {
      if (s.id === sessionId) {
        return {
          ...s,
          status: decision === "RETRY" ? ("INVITED" as const) : ("ADJUDICATED" as const),
          adjudication: decision,
          adjudicationNote: note || `Adjudicated as ${decision} by HR Reviewer`,
        };
      }
      return s;
    });
    setAssessmentSessions(updatedSessions);
    localStorage.setItem("bh_assessment_sessions", JSON.stringify(updatedSessions));

    const targetSession = assessmentSessions.find((s) => s.id === sessionId);
    if (targetSession) {
      if (decision === "PASS") {
        const updatedApps = applications.map((a) =>
          a.id === targetSession.candidateId || a.candidateName === targetSession.candidateName
            ? { ...a, stage: "INTERVIEW" }
            : a
        );
        setApplications(updatedApps);
        localStorage.setItem("bh_admin_applications", JSON.stringify(updatedApps));
      } else if (decision === "FAIL") {
        const updatedApps = applications.map((a) =>
          a.id === targetSession.candidateId || a.candidateName === targetSession.candidateName
            ? {
              ...a,
              stage: "ON_HOLD",
              holdReason: "Proctoring audit review — placed on hold for HR decision",
            }
            : a
        );
        setApplications(updatedApps);
        localStorage.setItem("bh_admin_applications", JSON.stringify(updatedApps));
      }
    }
  };

  const [inviteStaffOpen, setInviteStaffOpen] = useState(false);
  const [staffRoleFilter, setStaffRoleFilter] = useState<"ALL" | "ADMIN" | "RECRUITER" | "HIRING_MANAGER" | "INTERVIEWER">("ALL");
  const [staffSearch, setStaffSearch] = useState("");
  const [dummyEditStaff, setDummyEditStaff] = useState<{
    id: string;
    name: string;
    email: string;
    role: string;
    title: string;
  } | null>(null);
  const [dummyEditShowPw, setDummyEditShowPw] = useState(false);
  const [dummyDeleteStaff, setDummyDeleteStaff] = useState<{ id: string; name: string; role: string } | null>(null);
  const [dummyInviteOpen, setDummyInviteOpen] = useState(false);
  const [dummyInviteShowPw, setDummyInviteShowPw] = useState(false);
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRole, setStaffRole] = useState<"ADMIN" | "RECRUITER" | "INTERVIEWER">("RECRUITER");

  // Settings State
  const [brandHex, setBrandHex] = useState(tenant.brandColor || "#007EA7");
  // Screening Cutoff Threshold dynamically read from Talentra Score module
  const [threshold, setThreshold] = useState<number>(() => getScreeningCutoffThreshold());
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Sync threshold whenever Talentra Score module updates or active job changes
  useEffect(() => {
    const activeJob = candidateJobFilter !== "ALL" ? jobs.find((j) => j.title === candidateJobFilter) : undefined;
    const updateThreshold = () => {
      setThreshold(getScreeningCutoffThreshold(activeJob?.id));
    };
    updateThreshold();
    window.addEventListener("storage", updateThreshold);
    return () => window.removeEventListener("storage", updateThreshold);
  }, [candidateJobFilter, activeTab, jobs]);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [roundFilter, setRoundFilter] = useState<string>("ALL");
  const [roundStatusFilter, setRoundStatusFilter] = useState<"ALL" | RoundOutcomeStatus>("ALL");
  const [savingRoundStatus, setSavingRoundStatus] = useState<number | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const filteredApps = applications.filter((app) => {
    const matchesSearch =
      (app.candidateName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      app.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      app.jobTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (app.city || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (app.department || "").toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (stageFilter !== "ALL") {
      if (stageFilter === "LOW_SCORE") {
        if (app.score >= threshold) return false;
      } else if (app.stage !== stageFilter) {
        return false;
      }
    }
    if (candidateJobFilter !== "ALL" && app.jobTitle !== candidateJobFilter) {
      return false;
    }
    if (roundFilter !== "ALL" || roundStatusFilter !== "ALL") {
      const overview = computeCandidateRoundStatuses(app as unknown as RoundSourceApp);
      if (roundFilter !== "ALL" && String(overview.currentRound) !== roundFilter) {
        return false;
      }
      if (roundStatusFilter !== "ALL") {
        const targetRound =
          roundFilter !== "ALL"
            ? overview.rounds.find((r) => String(r.round) === roundFilter)
            : overview.rounds.find((r) => r.isCurrent);
        if (!targetRound || targetRound.status !== roundStatusFilter) {
          return false;
        }
      }
    }
    return true;
  });

  const roundNameOf = (app: ApplicationItem, round: number) =>
    computeCandidateRoundStatuses(app as unknown as RoundSourceApp).rounds[round - 1]?.title ?? `Round ${round}`;
  const ROUND_STATUS_LABEL: Record<RoundOutcomeStatus, string> = {
    PENDING: "Pending",
    SELECTED: "Selected",
    ON_HOLD: "On Hold",
    REJECTED: "Rejected",
  };

  const saveRoundStatus = async (app: ApplicationItem, round: number, status: RoundOutcomeStatus, note?: string) => {
    setSavingRoundStatus(round);
    setActionBusyId(app.id);
    try {
      const res = await api<{
        changed: boolean;
        emailed: string | null;
        stage: string;
        holdReason: string | null;
        rounds: RoundsOverviewDto;
        warning?: string | null;
        offerError?: string | null;
      }>(tp(tenantSlug, `/admin/applications/${encodeURIComponent(app.id)}/round-status`), {
        method: "PATCH",
        json: { round, status, ...(note ? { note } : {}) },
      });
      const patchApp = (item: ApplicationItem): ApplicationItem => ({
        ...item,
        stage: res.stage,
        holdReason: res.holdReason ?? undefined,
        roundStatuses: res.rounds,
      });
      setApplications((prev) => prev.map((a) => (a.id === app.id ? patchApp(a) : a)));
      setActiveReviewApp((prev) => (prev && prev.id === app.id ? patchApp(prev) : prev));
      if (!res.changed) {
        showFeedback(`${roundNameOf(app, round)} is already ${ROUND_STATUS_LABEL[status]}.`);
      } else {
        const mailNote = res.emailed ? " The candidate has been emailed." : "";
        showFeedback(`${roundNameOf(app, round)} set to ${ROUND_STATUS_LABEL[status]}.${mailNote}`);
      }
      if (res.warning) showFeedback(res.warning, "error");
      if (res.offerError) showFeedback(`Offer letter could not be generated: ${res.offerError}`, "error");
      void reloadDatabaseData(true);
    } catch (error) {
      const msg = error instanceof ApiError && error.serverMessage ? error.serverMessage : adminErrorMessage(error, "Could not update round status.");
      showFeedback(msg, "error");
    } finally {
      setSavingRoundStatus(null);
      setActionBusyId(null);
    }
  };

  const handleUpdateRoundStatus = (app: ApplicationItem, round: number, status: RoundOutcomeStatus) => {
    const who = app.candidateName || app.email;
    const ov = computeCandidateRoundStatuses(app as unknown as RoundSourceApp);
    const isFinalRound = round === ov.rounds.length;
    const effect =
      status === "SELECTED"
        ? isFinalRound
          ? `The candidate is marked selected in the ${roundNameOf(app, round)} and moves on to the offer stage.`
          : `The candidate moves on to the ${roundNameOf(app, round + 1)}.`
        : status === "REJECTED"
          ? "The application will be closed and any upcoming rounds cancelled."
          : status === "ON_HOLD"
            ? "The application will be paused until you decide."
            : "The round goes back to pending review.";
    setConfirmDialog({
      open: true,
      title: `Set ${roundNameOf(app, round)} to ${ROUND_STATUS_LABEL[status]}?`,
      message: `${who}: ${effect}${status === "PENDING" ? "" : " An email about this decision is sent to the candidate automatically."}`,
      actionType: status === "REJECTED" ? "delete" : "update",
      confirmLabel: `Yes, set ${ROUND_STATUS_LABEL[status]}`,
      reason: status === "REJECTED" || status === "ON_HOLD" ? { required: true, label: "Reason" } : undefined,
      onConfirm: (reason) => void saveRoundStatus(app, round, status, reason),
    });
  };

  /** Moves the application to a stage through the server (screening steps, hold, reject, joined). */
  const applyStageAction = async (app: ApplicationItem, stage: string, note?: string) => {
    setActionBusyId(app.id);
    try {
      const updated = await api<{ stage: string; holdReason?: string | null }>(
        tp(tenantSlug, `/admin/applications/${encodeURIComponent(app.id)}/stage`),
        { method: "POST", json: { stage, ...(note ? { note } : {}) } },
      );
      const patch = (item: ApplicationItem): ApplicationItem => ({
        ...item,
        stage: updated.stage ?? stage,
        holdReason: updated.holdReason ?? undefined,
      });
      setApplications((prev) => prev.map((a) => (a.id === app.id ? patch(a) : a)));
      setActiveReviewApp((prev) => (prev && prev.id === app.id ? patch(prev) : prev));
      recordCandidateStatusEvent(app, updated.stage ?? stage);
      showFeedback(`${app.candidateName || app.email}: done.`);
      void reloadDatabaseData(true);
    } catch (error) {
      const msg = error instanceof ApiError && error.serverMessage ? error.serverMessage : adminErrorMessage(error, "Could not update the candidate.");
      showFeedback(msg, "error");
    } finally {
      setActionBusyId(null);
    }
  };

  const actionsFor = (app: ApplicationItem) =>
    candidateActions(app.stage, computeCandidateRoundStatuses(app as unknown as RoundSourceApp), {
      isAdmin: loggedInAdmin.role === "ADMIN",
      who: app.candidateName || app.email,
    });

  /** Confirm (with a reason for hold / reject), then run the chosen action. */
  const handleCandidateAction = (app: ApplicationItem, action: CandidateAction) => {
    const effect = action.effect;
    if (effect.type === "open") {
      if (effect.target === "offers") switchTab("offers");
      else setActiveReviewApp(app);
      return;
    }
    setConfirmDialog({
      open: true,
      title: action.confirmTitle,
      message: action.confirmMessage,
      actionType: action.tone === "danger" ? "delete" : "update",
      confirmLabel: action.label,
      reason: action.needsReason ? { required: true, label: "Reason" } : undefined,
      onConfirm: (reason) => {
        if (effect.type === "stage") void applyStageAction(app, effect.stage, reason);
        else void saveRoundStatus(app, effect.round, effect.status, reason);
      },
    });
  };

  const handleStageAdvance = async (targetStage: string, specificApp?: ApplicationItem) => {
    const app = specificApp || activeReviewApp;
    if (!app) return;
    try {
      await api(tp(tenantSlug, `/admin/applications/${encodeURIComponent(app.id)}/stage`), {
        method: "POST",
        json: { stage: targetStage },
      });
    } catch (error) {
      showFeedback(adminErrorMessage(error, "Unable to advance this application. Please retry."), "error");
      return;
    }

    const updated = applications.map((a) =>
      a.id === app.id
        ? {
          ...a,
          stage: targetStage,
          ...(targetStage === "SHORTLISTED" ? { round1Assigned: false } : {}),
        }
        : a
    );
    setApplications(updated);
    localStorage.setItem("bh_admin_applications", JSON.stringify(updated));
    recordCandidateStatusEvent(app, targetStage);
    window.dispatchEvent(new Event("storage"));
    window.dispatchEvent(new CustomEvent("bh_application_updated", { detail: { stage: targetStage, appId: app.id } }));
    if (activeReviewApp && activeReviewApp.id === app.id) {
      setActiveReviewApp((prev) =>
        prev
          ? {
            ...prev,
            stage: targetStage,
            ...(targetStage === "SHORTLISTED" ? { round1Assigned: false } : {}),
          }
          : null
      );
    }
    setStageNote("");

    // Automatically dispatch email notification for milestone stages
    if (["SHORTLISTED", "ASSESSMENT", "INTERVIEW", "OFFER", "HIRED"].includes(targetStage)) {
      let portalPath = "";
      if (targetStage === "ASSESSMENT") portalPath = `/${tenantSlug}/applications/${app.id}`;
      if (targetStage === "INTERVIEW") portalPath = `/${tenantSlug}/applications/${app.id}`;
      if (targetStage === "OFFER") portalPath = `/${tenantSlug}/applications/${app.id}/offer`;
      if (targetStage === "HIRED") portalPath = `/${tenantSlug}/applications/${app.id}/onboarding`;

      const sent = await sendEmailNotification({
        to: app.email,
        recipientName: app.candidateName || "Candidate",
        stage: targetStage as any,
        jobTitle: app.jobTitle,
        portalPath,
        tenantSlug: tenantSlug,
      });

      setEmailNotice({
        recipient: app.email,
        subject: sent.subject,
        portalUrl: sent.portalUrl,
        stage: targetStage,
      });

    }
  };

  const handleApproveAndSendAiAssessment = async (app: ApplicationItem) => {
    setAiAssessmentGenerating(true);
    try {
      let inviteId = `invite-${Date.now()}`;
      let examUrl = `${window.location.origin}/${tenantSlug}/applications/${app.id}/assessments/${inviteId}`;
      let templateTitle = `${app.jobTitle} AI Technical Assessment - ${app.candidateName || "Candidate"}`;

      // Call backend approve-assessment endpoint
      try {
        const res = await fetch(`/api/t/${tenantSlug}/admin/applications/${app.id}/approve-assessment`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", "x-verity-csrf": "1", "x-talentra-portal": "admin" },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.examUrl) examUrl = data.examUrl;
          if (data.inviteId) inviteId = data.inviteId;
          if (data.templateTitle) templateTitle = data.templateTitle;
        }
      } catch (err) {
        console.warn("Backend approve-assessment fallback note:", err);
      }

      // Dispatch real email with exam link
      const sent = await sendEmailNotification({
        to: app.email,
        recipientName: app.candidateName || "Candidate",
        stage: "ASSESSMENT",
        jobTitle: app.jobTitle,
        portalPath: `/${tenantSlug}/applications/${app.id}/assessments/${inviteId}`,
        tenantSlug: tenantSlug,
        customHeading: `AI Assessment Invitation: ${app.jobTitle}`,
        customBody: `You have been approved for the next stage of ${app.jobTitle} at Brutallyhired! Our AI has generated a customized technical MCQ assessment specifically calibrated to your skillset. Please click the exam link below to start your proctored assessment before the 72-hour deadline.`,
      });

      setCandidateAiExamUrl(examUrl);

      // Advance stage to ASSESSMENT in state and storage
      const updated = applications.map((a) =>
        a.id === app.id
          ? {
            ...a,
            stage: "ASSESSMENT",
            notes: `AI Assessment approved & dispatched. Exam URL generated and emailed to candidate.`,
          }
          : a
      );
      setApplications(updated);
      localStorage.setItem("bh_admin_applications", JSON.stringify(updated));
      window.dispatchEvent(new Event("storage"));
      window.dispatchEvent(new CustomEvent("bh_application_updated", { detail: { stage: "ASSESSMENT", appId: app.id } }));

      if (activeReviewApp && activeReviewApp.id === app.id) {
        setActiveReviewApp((prev) =>
          prev
            ? {
              ...prev,
              stage: "ASSESSMENT",
              notes: `AI Assessment approved & dispatched. Exam URL generated and emailed to candidate.`,
            }
            : null
        );
      }

      // Record active assessment session
      const newSession: AssessmentSessionItem = {
        id: `assess-${Date.now()}`,
        candidateId: app.id,
        candidateName: app.candidateName || "Candidate",
        jobTitle: app.jobTitle,
        assessmentTitle: templateTitle,
        mode: "STANDARD",
        invitedAt: "Just now",
        expiresIn: "72 hours remaining (3-day deadline)",
        systemTest: { consent: true, webcam: true, screenShare: true, audio: true, networkLatency: "20ms (Broadband)" },
        durationMins: 45,
        autosaveCheckpoints: 0,
        status: "INVITED",
        aiSignals: { faceVisibilityPct: 100, extraPersonsCount: 0, phoneDetected: false, monitorCount: 1, focusLossCount: 0, interruptionsCount: 0 },
        riskScore: 0,
        riskLevel: "LOW",
        auditTrail: [
          { time: "00:00", event: `AI Assessment generated and emailed to ${app.email}`, tone: "ok" },
          { time: "00:00", event: `Exam link created: ${examUrl}`, tone: "info" },
        ],
      };
      setAssessmentSessions((prev) => {
        const next = [newSession, ...prev.filter((s) => s.candidateId !== app.id)];
        localStorage.setItem("bh_assessment_sessions", JSON.stringify(next));
        return next;
      });

      setEmailNotice({
        recipient: app.email,
        subject: sent.subject,
        portalUrl: examUrl,
        stage: "ASSESSMENT",
      });
    } finally {
      setAiAssessmentGenerating(false);
    }
  };

  // --- JOB CRUD WITH PERMISSION CONFIRMATION ---
  const handleCreateJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJobTitle.trim()) {
      setGenerateError("Job title is required.");
      return;
    }
    if (!newJobDesc.trim()) {
      setGenerateError("Please click 'Auto-Generate with AI' to generate the job description before publishing.");
      return;
    }

    setConfirmDialog({
      open: true,
      title: "Confirm Create Job Opening",
      message: `Are you sure you want to publish the new job opening "${newJobTitle.trim()}" in ${newJobDept.trim() || "Technology"}?`,
      actionType: "create",
      confirmLabel: "Yes, Publish Job",
      onConfirm: async () => {
        const item: JobItem = {
          id: "",
          externalRef: `${newJobTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "job"}-${Date.now()}`,
          title: newJobTitle.trim(),
          department: newJobDept.trim() || "Technology",
          location: newJobLoc.trim() || "Remote",
          experience: newJobExp.trim() || undefined,
          keywords: newJobKeywords.trim() || undefined,
          compensationRange: newJobCompRange.trim() || undefined,
          mandatoryCertifications: newJobCerts.trim() || undefined,
          jdVersion: 1,
          publishedChannels: newJobChannels.length > 0 ? newJobChannels : ["Talentra Portal"],
          workplaceType: newJobWorkplace,
          status: "OPEN",
          description: newJobDesc.trim(),
          applicantCount: 0,
          employmentType: "FULL_TIME",
          requirements: [],
          questions: [],
        };

        try {
          const created = await api<AdminJobRecord>(tp(tenantSlug, "/admin/jobs"), {
            method: "POST",
            json: toAdminJobPayload(item),
          });
          const savedJob = mapAdminJob(created);
          setJobs((current) => [savedJob, ...current]);
          autoGenerateScreeningQuestionsForJob(savedJob);
          setNewJobOpen(false);
          setNewJobTitle("");
          setNewJobDept("");
          setNewJobLoc("");
          setNewJobExp("");
          setNewJobKeywords("");
          setNewJobChannels(["Talentra Portal", "LinkedIn", "Indeed"]);
          setNewJobWorkplace("HYBRID");
          setNewJobDesc("");
          setGenerateError("");
        } catch (error) {
          showFeedback(adminErrorMessage(error, "Unable to create this job. Please retry."), "error");
        }
      },
    });
  };

  const handleOpenEditJob = (job: JobItem) => {
    setViewJobModal(null);
    setEditingJob(job);
    setEditJobTitle(job.title);
    setEditJobDept(job.department || "Technology");
    setEditJobLoc(job.location || "Remote");
    setEditJobWorkplace(job.workplaceType || "HYBRID");
    setEditJobExp(job.experience || "");
    setEditJobStatus(job.status || "OPEN");
    setEditJobDesc(job.description || "");
    setEditJobCompRange(job.compensationRange || "");
    setEditJobCerts(job.mandatoryCertifications || "");
  };

  const handleSaveEditJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJob || !editJobTitle.trim()) return;

    setConfirmDialog({
      open: true,
      title: "Confirm Update Job Opening",
      message: `Are you sure you want to save changes to the job opening "${editJobTitle.trim()}"?`,
      actionType: "update",
      confirmLabel: "Yes, Save Changes",
      onConfirm: async () => {
        const updated = {
          ...editingJob,
          title: editJobTitle.trim(),
          department: editJobDept.trim(),
          location: editJobLoc.trim(),
          workplaceType: editJobWorkplace,
          experience: editJobExp.trim() || undefined,
          compensationRange: editJobCompRange.trim() || undefined,
          mandatoryCertifications: editJobCerts.trim() || undefined,
          status: editJobStatus,
          description: editJobDesc.trim(),
        };
        try {
          const saved = await api<AdminJobRecord>(tp(tenantSlug, `/admin/jobs/${encodeURIComponent(editingJob.id)}`), {
            method: "PUT",
            json: toAdminJobPayload(updated),
          });
          const savedJob = mapAdminJob(saved);
          setJobs((current) => current.map((job) => job.id === savedJob.id ? savedJob : job));
          if (viewJobModal?.id === savedJob.id) setViewJobModal(savedJob);
          setEditingJob(null);
          showFeedback(`Job opening "${savedJob.title}" updated.`);
        } catch (error) {
          showFeedback(adminErrorMessage(error, "Unable to update this job. Please retry."), "error");
        }
      },
    });
  };

  const requestDeleteJob = (job: JobItem) => {
    setConfirmDialog({
      open: true,
      title: "Delete job?",
      message: `This permanently deletes “${job.title}” and all applications linked to it from the database. This cannot be undone.`,
      actionType: "delete",
      confirmLabel: "Delete job",
      onConfirm: async () => {
        try {
          await api<void>(tp(tenantSlug, `/admin/jobs/${encodeURIComponent(job.id)}`), { method: "DELETE" });
          await reloadDatabaseData();
          if (viewJobModal?.id === job.id) setViewJobModal(null);
          showFeedback(`Job opening "${job.title}" deleted from the database.`);
        } catch (error) {
          showFeedback(adminErrorMessage(error, "Unable to delete this job. Please retry."), "error");
        }
      },
    });
  };

  // --- CANDIDATE CRUD WITH PERMISSION CONFIRMATION ---
  const handleAddCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!candName.trim() || !candEmail.trim()) {
      showFeedback("Candidate name and email are required.", "error");
      return;
    }
    const targetJob = jobs.find((j) => j.title === candJob) || jobs[0];
    if (!targetJob) {
      showFeedback("Please create a job opening first before adding a candidate.", "error");
      return;
    }

    setConfirmDialog({
      open: true,
      title: "Confirm Add Candidate",
      message: `Create candidate "${candName.trim()}" (${candEmail.trim()}) for "${targetJob.title}" in the database?`,
      actionType: "create",
      confirmLabel: "Yes, Create Candidate",
      onConfirm: async () => {
        try {
          await api(tp(tenantSlug, "/admin/applications"), {
            method: "POST",
            json: {
              name: candName.trim(),
              email: candEmail.trim().toLowerCase(),
              phone: candPhone.trim() || undefined,
              city: candCity.trim() || undefined,
              jobId: targetJob.id,
              stage: candStage || "SUBMITTED",
              experience: candExp || undefined,
              matchScore: Number.isFinite(candScore) ? Math.max(0, Math.min(100, candScore)) : 75,
            },
          });
          await reloadDatabaseData();
          setAddCandOpen(false);
          setCandName("");
          setCandEmail("");
          setCandPhone("");
          setCandCity("");
          showFeedback(`Candidate "${candName.trim()}" created in the database.`);
        } catch (error) {
          showFeedback(adminErrorMessage(error, "Unable to create this candidate. Please retry."), "error");
        }
      },
    });
  };

  const handleOpenEditCandidate = (app: ApplicationItem) => setEditingCandidate(app);

  const handleCandidateSaved = (appId: string, profile: ProfileDto) => {
    const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim();
    const patch = (item: ApplicationItem): ApplicationItem =>
      item.id === appId
        ? {
          ...item,
          candidateName: name || item.candidateName,
          phone: profile.phone || undefined,
          city: profile.city || undefined,
          experience: profile.experience || undefined,
        }
        : item;
    setApplications((prev) => prev.map(patch));
    setActiveReviewApp((prev) => (prev ? patch(prev) : prev));
    setEditingCandidate(null);
    showFeedback(`Candidate "${name}" updated.`);
  };

  const requestDeleteCandidate = (app: ApplicationItem) => {
    setConfirmDialog({
      open: true,
      title: "Confirm Delete Candidate",
      message: `Permanently delete "${app.candidateName || app.email}"? Everything about this candidate is erased: all their applications, assessments and proctoring recordings, interviews, offers and documents, resume and files, emails and notifications, and their sign-in account. This cannot be undone.`,
      actionType: "delete",
      confirmLabel: "Yes, Delete Candidate",
      onConfirm: async () => {
        try {
          if (app.id.startsWith("cand_only_")) {
            const candidateId = app.id.slice("cand_only_".length);
            await api<void>(tp(tenantSlug, `/admin/candidates/${encodeURIComponent(candidateId)}`), { method: "DELETE" });
          } else {
            await api<void>(tp(tenantSlug, `/admin/applications/${encodeURIComponent(app.id)}/candidate`), { method: "DELETE" });
          }
        } catch (error) {
          showFeedback(adminErrorMessage(error, "Unable to delete this candidate. Please retry."), "error");
          return;
        }

        try {
          const matchesCandidate = (entry: any) => {
            if (!entry || typeof entry !== "object") return false;
            if (
              entry.id === app.id ||
              entry.appId === app.id ||
              entry.applicationId === app.id ||
              entry.candidateId === app.id
            ) {
              return true;
            }
            if (app.email) {
              const targetEmail = app.email.toLowerCase();
              if (
                entry.email?.toLowerCase() === targetEmail ||
                entry.candidateEmail?.toLowerCase() === targetEmail
              ) {
                return true;
              }
            }
            return false;
          };

          // 1. Remove candidate from all list-based localStorage stores
          const listKeys = [
            "bh_rejected_applications",
            "bh_admin_applications",
            "bh_screening_invites",
            "bh_assessment_sessions",
            "bh_application_events",
            "bh_assignment_submissions",
            "bh_offers_list",
          ];
          for (const storageKey of listKeys) {
            const raw = localStorage.getItem(storageKey);
            if (!raw) continue;
            try {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                const cleaned = parsed.filter((item: any) => !matchesCandidate(item));
                localStorage.setItem(storageKey, JSON.stringify(cleaned));
              }
            } catch { }
          }

          // 2. Remove per-application assessment, proctoring, draft, and resume keys
          const directKeys = [
            `bh_draft_${app.id}`,
            `bh_assessment_entered_${app.id}`,
            `bh_assessment_disqualified_${app.id}`,
            `bh_proctoring_reports_${app.id}`,
            `bh_r2_draft_${app.id}`,
            `bh_r2_gaze_warns_${app.id}`,
          ];
          directKeys.forEach((k) => localStorage.removeItem(k));

          const keysToRemove: string[] = [];
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (
              key &&
              (key.startsWith("bh_draft_") ||
                key.startsWith("bh_resume_") ||
                key.startsWith("bh_assessment_entered_") ||
                key.startsWith("bh_assessment_disqualified_") ||
                key.startsWith("bh_proctoring_reports_") ||
                key.startsWith("bh_r2_draft_") ||
                key.startsWith("bh_r2_gaze_warns_"))
            ) {
              if (key.includes(app.id)) {
                keysToRemove.push(key);
                continue;
              }
              const val = localStorage.getItem(key);
              if (val && (val.includes(app.id) || (app.email && val.toLowerCase().includes(app.email.toLowerCase())))) {
                keysToRemove.push(key);
              }
            }
          }
          keysToRemove.forEach((k) => localStorage.removeItem(k));
        } catch { }

        // Every row of this person goes (all their applications were deleted with them).
        const gone = (app.email || "").toLowerCase();
        const remainingApps = applications.filter(
          (candidate) => candidate.id !== app.id && !(gone && (candidate.email || "").toLowerCase() === gone),
        );
        setApplications(remainingApps);
        void pushSharedAdminState(tenantSlug, { bh_admin_applications: remainingApps });
        window.dispatchEvent(new Event("storage"));
        window.dispatchEvent(new CustomEvent("bh_application_updated", { detail: { action: "DELETED", appId: app.id } }));
        if (activeReviewApp?.id === app.id) {
          setActiveReviewApp(null);
        }
        void reloadDatabaseData(true);
        showFeedback(`Candidate "${app.candidateName || app.email}" and all their data were permanently deleted.`);
      },
    });
  };

  // --- TEAM (STAFF) CRUD WITH PERMISSION CONFIRMATION ---
  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(staffEmail.trim())) {
      showFeedback("Please enter a valid work email address.", "error");
      return;
    }

    setConfirmDialog({
      open: true,
      title: "Confirm Add Team Member",
      message: `Send a hiring-team invitation to ${staffEmail.trim()} with the ${staffRole} role?`,
      actionType: "create",
      confirmLabel: "Send Invitation",
      onConfirm: async () => {
        try {
          await api(tp(tenantSlug, "/admin/staff"), {
            method: "POST",
            json: {
              email: staffEmail.trim().toLowerCase(),
              role: staffRole,
              title: staffTitle.trim() || undefined,
              displayName: staffName.trim() || undefined,
              password: staffPassword || undefined,
            },
          });
          await reloadDatabaseData();
          setInviteStaffOpen(false);
          setStaffName("");
          setStaffEmail("");
          setStaffTitle("");
          setStaffPassword("");
          showFeedback(`Team member "${staffEmail.trim().toLowerCase()}" added to the database.`);
        } catch (error) {
          showFeedback(adminErrorMessage(error, "Unable to invite this team member. Please retry."), "error");
        }
      },
    });
  };

  const handleOpenEditStaff = (member: StaffItem) => {
    setEditingStaff(member);
    setEditStaffName(member.name);
    setEditStaffRole(member.role);
    setEditStaffTitle(member.title);
    setEditStaffPassword("");
  };

  const handleSaveEditStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;

    setConfirmDialog({
      open: true,
      title: "Confirm Update Team Member",
      message: `Update details${editStaffPassword ? " and password" : ""} for ${editingStaff.email}?`,
      actionType: "update",
      confirmLabel: "Yes, Save Changes",
      onConfirm: async () => {
        try {
          await api(tp(tenantSlug, `/admin/staff/${encodeURIComponent(editingStaff.id)}`), {
            method: "PUT",
            json: {
              role: editStaffRole,
              title: editStaffTitle.trim() || undefined,
              displayName: editStaffName.trim() || undefined,
              password: editStaffPassword || undefined,
            },
          });
          await reloadDatabaseData();
          setEditingStaff(null);
          setEditStaffPassword("");
          showFeedback(`Team member "${editStaffName.trim() || editingStaff.name}" updated.`);
        } catch (error) {
          showFeedback(adminErrorMessage(error, "Unable to update this team member. Please retry."), "error");
        }
      },
    });
  };

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profilePassword && profilePassword !== profileConfirmPassword) {
      showFeedback("New password and confirmation do not match.", "error");
      return;
    }
    setProfileSaving(true);
    try {
      await api(tp(tenantSlug, "/admin/profile"), {
        method: "PUT",
        json: {
          displayName: profileName.trim() || undefined,
          title: profileTitle.trim() || undefined,
          password: profilePassword || undefined,
        },
      });
      await Promise.all([me.refetch(), reloadDatabaseData()]);
      setProfilePassword("");
      setProfileConfirmPassword("");
      showFeedback("Profile updated successfully in the database.");
    } catch (error) {
      showFeedback(adminErrorMessage(error, "Unable to update profile. Please retry."), "error");
    } finally {
      setProfileSaving(false);
    }
  };

  const closeAllSubPages = useCallback(() => {
    setViewingResumeApp(null);
    setViewJobModal(null);
    setShareJobModal(null);
    setRejectModalOpen(false);
    setInviteStaffOpen(false);
    setEditingStaff(null);
    setAddCandOpen(false);
    setEditingCandidate(null);
    setRound2SlotModalOpen(false);
    setConfirmDialog(null);
    setScheduleModalOpen(false);
    setOfferModalOpen(false);
    setPreviewEmailModal(null);
    setIsJdEditorOpen(false);
    setNewJobOpen(false);
    setEditingJob(null);
    setActiveReviewApp(null);
  }, []);

  // A non-admin can never land on the Team page (e.g. from a remembered tab).
  useEffect(() => {
    if (activeTab === "staff" && staffMembership && !canManageTeam) setActiveTab("dashboard");
  }, [activeTab, staffMembership, canManageTeam]);

  const switchTab = useCallback(
    (nextTab: typeof activeTab) => {
      closeAllSubPages();
      setActiveTab(nextTab);
    },
    [closeAllSubPages]
  );

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  // Keyboard Escape handler to go back from any open sub-page, modal, or review view
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (previewEmailModal) { setPreviewEmailModal(null); return; }
      if (confirmDialog?.open) { setConfirmDialog(null); return; }
      if (offerModalOpen) { setOfferModalOpen(false); return; }
      if (scheduleModalOpen) { setScheduleModalOpen(false); return; }
      if (round2SlotModalOpen) { setRound2SlotModalOpen(false); return; }
      if (rejectModalOpen) { setRejectModalOpen(false); return; }
      if (editingCandidate) { setEditingCandidate(null); return; }
      if (addCandOpen) { setAddCandOpen(false); return; }
      if (editingStaff) { setEditingStaff(null); return; }
      if (inviteStaffOpen) { setInviteStaffOpen(false); return; }
      if (shareJobModal) { setShareJobModal(null); return; }
      if (viewJobModal) { setViewJobModal(null); return; }
      if (viewingResumeApp) { setViewingResumeApp(null); return; }
      if (isJdEditorOpen) { setIsJdEditorOpen(false); setNewJobOpen(true); return; }
      if (newJobOpen) { setNewJobOpen(false); return; }
      if (activeReviewApp) { setActiveReviewApp(null); return; }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    previewEmailModal,
    confirmDialog,
    offerModalOpen,
    scheduleModalOpen,
    round2SlotModalOpen,
    rejectModalOpen,
    editingCandidate,
    addCandOpen,
    editingStaff,
    inviteStaffOpen,
    shareJobModal,
    viewJobModal,
    viewingResumeApp,
    isJdEditorOpen,
    newJobOpen,
    activeReviewApp,
  ]);

  const requestDeleteStaff = (member: StaffItem) => {
    if (member.email.trim().toLowerCase() === loggedInAdmin.email.trim().toLowerCase()) {
      showFeedback("You cannot remove your own account.", "error");
      return;
    }
    setConfirmDialog({
      open: true,
      title: "Confirm Remove Team Member",
      message: `Are you sure you want to remove team member "${member.name}" (${member.role}) from the hiring team?`,
      actionType: "delete",
      confirmLabel: "Yes, Remove Member",
      onConfirm: async () => {
        try {
          await api<void>(tp(tenantSlug, `/admin/staff/${encodeURIComponent(member.id)}`), { method: "DELETE" });
          setStaff((current) => current.filter((staffMember) => staffMember.id !== member.id));
          showFeedback(`Team member "${member.name}" removed from the hiring team.`);
        } catch (error) {
          showFeedback(adminErrorMessage(error, "Unable to remove this team member. Please retry."), "error");
        }
      },
    });
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    applyBrand(brandHex);
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 3000);
  };

  if (me.isError) {
    const errStatus = (me.error as { status?: number } | null)?.status;
    if (errStatus === 401 || errStatus === 403 || errStatus === 503) {
      return <AdminLoginPage />;
    }
    return <ErrorState error={me.error} onRetry={() => void me.refetch()} />;
  }
  if (!me.data) return <AdminLoginPage />;
  if (!staffMembership) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <section className="max-w-md space-y-4 rounded-2xl border border-line bg-white p-8 text-center shadow-sm" role="alert">
          <h1 className="text-xl font-bold text-ink">Admin access required</h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            {me.data.email} is not a member of {tenant.name}'s hiring team. Sign out to switch to an authorized admin account.
          </p>
          <Button type="button" onClick={handleSignOut} disabled={logout.isPending}>
            {logout.isPending ? "Signing out..." : "Sign out & switch account"}
          </Button>
        </section>
      </main>
    );
  }
  if (databaseLoading) return <PageLoader />;
  if (databaseError) {
    return (
      <main className="page py-12">
        <ErrorState error={databaseError} onRetry={() => void reloadDatabaseData()} />
      </main>
    );
  }

  const hasActiveSubPage = Boolean(
    viewingResumeApp ||
    viewJobModal ||
    shareJobModal ||
    rejectModalOpen ||
    inviteStaffOpen ||
    editingStaff ||
    addCandOpen ||
    editingCandidate ||
    round2SlotModalOpen ||
    scheduleModalOpen ||
    offerModalOpen ||
    previewEmailModal
  );

  return (
    <div className="admin-portal flex h-screen overflow-hidden bg-canvas text-ink">
      {/* Left Sidebar Navigation (Desktop) */}
      <div className="hidden lg:flex relative h-screen shrink-0 z-40">
        <aside
          className={`flex h-screen shrink-0 border-r border-slate-200 bg-white flex-col justify-between px-3.5 py-5 shadow-sm transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] overflow-y-auto overflow-x-hidden ${sidebarOpen ? "w-64 xl:w-[272px]" : "w-[76px]"
            }`}
        >
          <div className="space-y-5">
            {/* Brand Mark in Sidebar */}
            <div className="flex items-center pl-1.5 pb-1">
              {sidebarOpen ? (
                <div className="flex items-center gap-3 min-w-0">
                  <svg className="h-9 w-9 shrink-0" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                    <path d="M4 22C10.5 10.5 17 6 28 6H60C53.5 17.5 47 22 36 22H4Z" fill="#00A4C8" />
                    <path d="M20 34C22.5 26 27.5 23.5 34.5 23.5H42L32 49C29.5 56 24.5 58 17.5 58H10L20 34Z" fill="#0D1F4F" />
                  </svg>
                  <div className="min-w-0 leading-tight">
                    <div className="text-[19px] font-bold tracking-[-0.02em] text-[#0B1B48]">
                      Talentra <span className="text-[#00A4C8]">AI<sup className="text-[10px] font-bold">™</sup></span>
                    </div>
                    <div className="text-[12.5px] font-medium text-slate-500 truncate">
                      Admin Command Center
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  title={tenant.name || "Talentra AI"}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#0B1B48] text-[#00A8C8] font-bold text-sm shadow-xs mx-auto"
                >
                  T
                </div>
              )}
            </div>

            <div className="h-px bg-slate-200 -mx-4 !mt-2.5 shrink-0" />

            {/* Primary Nav */}
            <nav className="space-y-0.5">
              {[
                { id: "dashboard", label: "Overview", icon: <Dashboard size={17} />, badge: 0 },
                { id: "candidates", label: "Candidates", icon: <Users size={17} />, badge: applications.length },
                { id: "jobs", label: "Jobs", icon: <Briefcase size={17} />, badge: jobs.length },
                { id: "assessments", label: "Assessments", icon: <Shield size={17} />, badge: 0 },
                { id: "brutallyScore", label: "Talentra Score", icon: <Sparkle size={17} />, badge: 0 },
                { id: "interviewSlots", label: "Interview Slots", icon: <Calendar size={17} />, badge: 0 },
                { id: "interviews", label: "Interviews", icon: <Video size={17} />, badge: interviews.length },
                { id: "offers", label: "Offers", icon: <File size={17} />, badge: 0 },
                { id: "documents", label: "Document Checklist", icon: <Shield size={17} />, badge: 0 },
                { id: "onboarding", label: "Onboarding Tracker", icon: <Check size={17} />, badge: 0 },
                { id: "payroll", label: "HR Payroll", icon: <Briefcase size={17} />, badge: 0 },
                { id: "integrations", label: "API & Careers", icon: <Globe size={17} />, badge: 0 },
                { id: "staff", label: "Team", icon: <Users size={17} />, badge: staff.length },
                { id: "settings", label: "My Profile", icon: <User size={17} />, badge: 0 },
              ].filter((tab) => tab.id !== "staff" || canManageTeam).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    title={!sidebarOpen ? (tab.badge > 0 ? `${tab.label} (${tab.badge})` : tab.label) : undefined}
                    aria-label={tab.label}
                    onClick={() => switchTab(tab.id as any)}
                    className={`relative w-full flex items-center justify-between rounded-xl px-2 py-1.5 text-[14px] transition cursor-pointer ${
                      isActive
                        ? "bg-[linear-gradient(90deg,#E2F4FC_0%,#F4FAFE_100%)] text-[#0B1B48] font-semibold"
                        : "text-slate-600 font-medium hover:bg-slate-50 hover:text-[#0B1B48]"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-3.5 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-[linear-gradient(180deg,#00A4C8_0%,#0B1B48_100%)]"
                      />
                    )}
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg transition ${
                          isActive
                            ? "bg-[linear-gradient(135deg,#0B1B48_0%,#007EA7_100%)] text-white shadow-xs"
                            : "bg-white border border-slate-200 text-slate-500"
                        }`}
                      >
                        {tab.icon}
                      </span>
                      {sidebarOpen && <span className="truncate">{tab.label}</span>}
                    </span>
                    {sidebarOpen && tab.badge > 0 && (
                      <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-[12px] font-semibold text-slate-600">
                        {tab.badge}
                      </span>
                    )}
                    {!sidebarOpen && tab.badge > 0 && (
                      <span
                        className={`absolute top-1.5 right-2 h-2 w-2 rounded-full ${isActive ? "bg-[#007EA7]" : "bg-[#00A4C8]"
                          }`}
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Sidebar Footer */}
          <div className="pt-4">
            {sidebarOpen ? (
              <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-2.5 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 shrink-0 rounded-xl bg-[#0B1B48] text-white font-bold text-sm grid place-items-center">
                    {loggedInAdmin.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-[13.5px] font-semibold text-[#0B1B48]" title={loggedInAdmin.email}>
                      {loggedInAdmin.name}
                    </div>
                    <div className="truncate text-[12px] text-slate-500 mt-0.5" title={loggedInAdmin.email}>
                      Role: {loggedInAdmin.role === "ADMIN" ? "Admin" : loggedInAdmin.role === "RECRUITER" ? "Recruiter" : "Interviewer"}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#007EA7] hover:border-[#007EA7] transition cursor-pointer whitespace-nowrap"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div
                  className="mx-auto flex justify-center"
                  title={`${loggedInAdmin.name} (${loggedInAdmin.role})`}
                >
                  <Avatar name={loggedInAdmin.name} size={36} />
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Sign out of Admin"
                  aria-label="Sign out of Admin"
                  className="mx-auto grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-[#007EA7] hover:border-[#007EA7] transition cursor-pointer"
                >
                  <LogOut size={16} />
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Centered Pull-Out / Collapse Handle on Sidebar Edge */}
        <button
          type="button"
          onClick={() => setSidebarOpen((v) => !v)}
          title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          className="absolute -right-3 top-1/2 -translate-y-1/2 z-50 grid h-6 w-6 place-items-center rounded-full bg-[#0B1B48] text-white shadow-md ring-2 ring-transparent hover:bg-[#006994] hover:ring-[#00A4C8] hover:shadow-[0_0_12px_rgba(0,164,200,0.45)] transition-all duration-200 cursor-pointer"
        >
          <svg
            className={`h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${sidebarOpen ? "rotate-0" : "rotate-180"
              }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
      </div>

      {/* Main Content Area */}
      <main className={`flex h-screen min-w-0 flex-1 flex-col overflow-hidden ${activeTab === "dashboard" ? "pt-7 px-2 sm:px-2 lg:px-2" : (activeTab === "candidates" && !activeReviewApp) || activeTab === "jobs" || activeTab === "assessments" ? "pt-7 px-2 sm:px-2 lg:px-2" : activeTab === "brutallyScore" || activeTab === "interviews" || activeTab === "offers" || activeTab === "documents" || activeTab === "onboarding" || activeTab === "payroll" || activeTab === "integrations" || activeTab === "staff" || activeTab === "settings" || activeTab === "interviewSlots" || hasActiveSubPage ? "pt-7 px-2 sm:px-2 lg:px-2" : "pt-2 px-4 sm:px-6 lg:px-7"}`}>
        <div className={`mx-auto flex h-full w-full flex-col gap-2 ${activeTab === "dashboard" || (activeTab === "candidates" && !activeReviewApp) || activeTab === "jobs" || activeTab === "assessments" || activeTab === "brutallyScore" || activeTab === "interviews" || activeTab === "offers" || activeTab === "documents" || activeTab === "onboarding" || activeTab === "payroll" || activeTab === "integrations" || activeTab === "staff" || activeTab === "settings" || activeTab === "interviewSlots" || hasActiveSubPage ? "" : "max-w-[1440px]"}`}>
          {/* Mobile & Tablet Compact Header + Scrollable Nav */}
          <div className="lg:hidden space-y-3 border-b border-line pb-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="min-w-0 space-y-0.5">
                  <TalentraLogo height={26} />
                  <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted truncate">
                    Admin Command Center
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline text-xs font-semibold text-ink-2 truncate max-w-[140px]">
                  {loggedInAdmin.name}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Sign out of Admin"
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-2 hover:text-rose-600 transition-colors"
                >
                  <LogOut size={14} />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            </div>
            <nav className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {[
                { id: "dashboard", label: "Overview" },
                { id: "candidates", label: `Candidates (${applications.length})` },
                { id: "jobs", label: `Jobs (${jobs.length})` },
                { id: "assessments", label: "Assessments" },
                { id: "brutallyScore", label: "Talentra Score" },
                { id: "interviews", label: `Interviews (${interviews.length})` },
                { id: "interviewSlots", label: "Interview Slots" },
                { id: "offers", label: "Offers & Onboarding" },
                { id: "documents", label: "Document Checklist" },
                { id: "onboarding", label: "Onboarding Tracker" },
                { id: "payroll", label: "HR Payroll" },
                { id: "integrations", label: "API & Careers" },
                { id: "staff", label: `Team (${staff.length})` },
                { id: "settings", label: "My Profile" },
              ].filter((tab) => tab.id !== "staff" || canManageTeam).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id as any)}
                  className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${activeTab === tab.id
                    ? "bg-brand text-brand-fg shadow-xs"
                    : "bg-white border border-line text-ink-2 hover:text-ink"
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>
          {!viewJobModal && !((activeTab === "candidates" || activeTab === "jobs" || activeTab === "assessments" || activeTab === "brutallyScore" || activeTab === "interviews" || activeTab === "offers" || activeTab === "documents" || activeTab === "onboarding" || activeTab === "payroll" || activeTab === "staff" || activeTab === "settings" || activeTab === "interviewSlots") && !hasActiveSubPage) && (
            <AdminCommandHeader
              showSearch={false}
            applications={applications}
            jobs={jobs}
            notifications={dashboardNotifications}
            unreadCount={unreadNotifCount}
            readIds={readAdminNotifIds}
            onMarkAllRead={handleMarkAllAdminNotifsRead}
            onClearAll={handleClearAllAdminNotifs}
            onSelectNotification={(n) => {
              if (!readAdminNotifIds.includes(n.id)) {
                const next = [...readAdminNotifIds, n.id];
                setReadAdminNotifIds(next);
                localStorage.setItem("bh_admin_read_notifs", JSON.stringify(next));
              }
              switchTab(n.targetTab);
              if (n.appId) {
                const target = applications.find((a) => a.id === n.appId);
                if (target && n.targetTab === "candidates") setActiveReviewApp(target);
              }
            }}
            onSelectCandidate={(appId) => {
              const target = applications.find((a) => a.id === appId);
              if (target) {
                switchTab("candidates");
                setActiveReviewApp(target);
              }
            }}
            onSelectJob={() => switchTab("jobs")}
          />
          )}
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-clip pb-6">
            {!hasActiveSubPage && (
              <div
                key="admin-tab-shell"
                className="rise space-y-4"
              >
                {(isJdEditorOpen ? (
                  <div className="space-y-5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsJdEditorOpen(false);
                          setNewJobOpen(true);
                        }}
                        aria-label="Back to role details"
                        title="Back to role details"
                        className="inline-flex shrink-0 items-center justify-center p-1 text-ink hover:text-brand transition-colors cursor-pointer"
                      >
                        <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M19 12H5" />
                          <path d="m12 19-7-7 7-7" />
                        </svg>
                      </button>
                      <div>
                        <h1 className="text-2xl font-bold tracking-tight text-ink md:text-[26px]">Review and publish</h1>
                        <p className="text-xs text-ink-muted mt-0.5">Step 2 of 2 · Check the details</p>
                      </div>
                    </div>

                    <Card className="p-6 space-y-4">
                      <div>
                        <h2 className="text-base font-bold text-ink">{newJobTitle}</h2>
                        <div className="mt-1 space-y-0.5 text-xs text-ink-muted">
                          <div>Department: {newJobDept || "—"}</div>
                          <div>Skills: {newJobKeywords || "—"}</div>
                        </div>
                      </div>

                      <div className="text-sm text-ink-2 whitespace-pre-wrap leading-relaxed">
                        {newJobDesc
                          ? newJobDesc.replace(/<[^>]+>/g, " ").trim()
                          : newJobDescHtml.replace(/<[^>]+>/g, " ").trim()}
                      </div>
                    </Card>

                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          const html =
                            newJobDescHtml ||
                            (newJobDesc.startsWith("<")
                              ? newJobDesc
                              : newJobDesc
                                .split(/\n{2,}/)
                                .map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`)
                                .join(""));
                          void handlePublishJd(html, newJobChannels);
                        }}
                        className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-5 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                      >
                        Publish role
                      </button>
                    </div>
                  </div>
                ) : newJobOpen ? (
                  <div className="space-y-6">
                    {/* Full-page Create Job Header + 2-Step Indicator (matching Image 2) */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setNewJobOpen(false);
                            setGenerateError("");
                          }}
                          aria-label="Back to roles"
                          title="Back to roles"
                          className="inline-flex shrink-0 items-center justify-center p-1 text-ink hover:text-brand transition-colors cursor-pointer"
                        >
                          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M19 12H5" />
                            <path d="m12 19-7-7 7-7" />
                          </svg>
                        </button>
                        <div>
                          <h1 className="text-2xl font-bold tracking-tight text-ink md:text-[26px]">Create role</h1>
                          <p className="text-xs text-ink-muted mt-0.5">Step 1 of 2 · Role details</p>
                        </div>
                      </div>
                    </div>

                    <form onSubmit={handleCreateJob} className="space-y-5">
                      {generateError && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                          <Alert size={15} className="shrink-0 text-rose-600 mt-0.5" />
                          <span>{generateError}</span>
                        </div>
                      )}

                      <Card className="p-6 space-y-4">
                        <h2 className="text-[15px] font-bold text-ink">About the role</h2>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr]">
                          <Field label="Role title *" htmlFor="job-title-input">
                            <Input
                              id="job-title-input"
                              placeholder="e.g. Senior Software Architect"
                              value={newJobTitle}
                              onChange={(e) => setNewJobTitle(e.target.value)}
                              required
                            />
                          </Field>

                          <Field label="Department" htmlFor="job-dept-input">
                            <Input
                              id="job-dept-input"
                              placeholder="e.g. Engineering"
                              value={newJobDept}
                              onChange={(e) => setNewJobDept(e.target.value)}
                            />
                          </Field>
                        </div>

                        <Field label="Key skills and competencies *" htmlFor="job-keywords-input">
                          <Input
                            id="job-keywords-input"
                            placeholder="e.g. TypeScript, React, PostgreSQL"
                            value={newJobKeywords}
                            onChange={(e) => setNewJobKeywords(e.target.value)}
                          />
                        </Field>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          <Field label="Experience" htmlFor="job-exp-input">
                            <Input
                              id="job-exp-input"
                              placeholder="e.g. 3–5 years"
                              value={newJobExp}
                              onChange={(e) => setNewJobExp(e.target.value)}
                            />
                          </Field>

                          <Field label="Workplace type" htmlFor="job-mode-select">
                            <Select
                              id="job-mode-select"
                              value={newJobWorkplace}
                              onChange={(e) => setNewJobWorkplace(e.target.value as any)}
                            >
                              <option value="HYBRID">Hybrid</option>
                              <option value="REMOTE">Remote</option>
                              <option value="ONSITE">On-site</option>
                            </Select>
                          </Field>

                          <Field label="Location" htmlFor="job-loc-input">
                            <Input
                              id="job-loc-input"
                              placeholder="e.g. Bengaluru, India"
                              value={newJobLoc}
                              onChange={(e) => setNewJobLoc(e.target.value)}
                            />
                          </Field>

                          <Field label="Compensation range (internal only)" htmlFor="job-comp-input">
                            <Input
                              id="job-comp-input"
                              placeholder="e.g. SGD 5,000–8,000 per month"
                              value={newJobCompRange}
                              onChange={(e) => setNewJobCompRange(e.target.value)}
                            />
                          </Field>
                        </div>

                        <p className="text-xs text-ink-muted">Compensation is used only to screen expected CTC.</p>
                      </Card>

                      <Card className="p-6 space-y-3">
                        <h2 className="text-[15px] font-bold text-ink">Job description</h2>

                        <textarea
                          rows={7}
                          placeholder="Write the description, or generate a draft from the title and skills."
                          value={newJobDesc}
                          onChange={(e) => setNewJobDesc(e.target.value)}
                          className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-[#007EA7] focus:outline-none"
                        />

                        <div>
                          <button
                            type="button"
                            onClick={() => void handleAutoGenerateDesc()}
                            disabled={!newJobTitle.trim() || isGeneratingJd}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:bg-canvas transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Sparkle size={13} className={isGeneratingJd ? "animate-spin" : undefined} />
                            <span>{isGeneratingJd ? "Generating draft\u2026" : "Generate draft with AI"}</span>
                          </button>
                        </div>
                      </Card>

                      <div className="flex justify-between items-center pt-1">
                        <div>
                          {hasDraftLoaded && (
                            <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                              <Check size={12} />
                              <span>Saved draft active</span>
                            </span>
                          )}
                        </div>
                        <div className="flex gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setNewJobOpen(false);
                              setGenerateError("");
                            }}
                            className="rounded-lg border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-canvas transition cursor-pointer"
                          >
                            Cancel
                          </button>
                          {newJobDesc ? (
                            <button
                              type="button"
                              onClick={() => {
                                setNewJobOpen(false);
                                setIsJdEditorOpen(true);
                              }}
                              className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white font-semibold px-5 py-2 text-xs shadow-sm transition cursor-pointer"
                            >
                              Continue
                            </button>
                          ) : (
                            <button
                              type="submit"
                              disabled={!newJobTitle.trim()}
                              className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] text-white font-semibold px-5 py-2 text-xs shadow-sm transition disabled:opacity-50 cursor-pointer"
                            >
                              Continue
                            </button>
                          )}
                        </div>
                      </div>
                    </form>
                  </div>
                ) : editingJob ? (
                  <div className="space-y-6">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingJob(null)}
                          aria-label="Back to roles"
                          title="Back to roles"
                          className="inline-flex shrink-0 items-center justify-center p-1 text-ink hover:text-brand transition-colors cursor-pointer"
                        >
                          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M19 12H5" />
                            <path d="m12 19-7-7 7-7" />
                          </svg>
                        </button>
                        <div>
                          <h1 className="text-2xl font-bold tracking-tight text-ink md:text-[26px]">Edit job</h1>
                          <p className="text-xs text-ink-muted mt-0.5">{editingJob.title}</p>
                        </div>
                      </div>
                    </div>

                    <form onSubmit={handleSaveEditJob} className="space-y-5">
                      <Card className="p-6 space-y-4">
                        <h2 className="text-[15px] font-bold text-ink">Role details</h2>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
                          <Field label="Role title *">
                            <Input
                              value={editJobTitle}
                              onChange={(e) => setEditJobTitle(e.target.value)}
                              required
                            />
                          </Field>
                          <Field label="Department">
                            <Input
                              value={editJobDept}
                              onChange={(e) => setEditJobDept(e.target.value)}
                              required
                            />
                          </Field>
                          <Field label="Location">
                            <Input
                              value={editJobLoc}
                              onChange={(e) => setEditJobLoc(e.target.value)}
                              required
                            />
                          </Field>
                          <Field label="Workplace type">
                            <Select
                              value={editJobWorkplace}
                              onChange={(e) => setEditJobWorkplace(e.target.value as any)}
                            >
                              <option value="HYBRID">Hybrid</option>
                              <option value="REMOTE">Remote</option>
                              <option value="ONSITE">On-site</option>
                            </Select>
                          </Field>
                          <Field label="Experience">
                            <Input
                              value={editJobExp}
                              onChange={(e) => setEditJobExp(e.target.value)}
                            />
                          </Field>
                          <Field label="Status">
                            <Select
                              value={editJobStatus}
                              onChange={(e) => setEditJobStatus(e.target.value as any)}
                            >
                              <option value="OPEN">Published</option>
                              <option value="DRAFT">Draft</option>
                              <option value="CLOSED">Closed</option>
                            </Select>
                          </Field>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6">
                          <Field label="Compensation range (internal only)">
                            <Input
                              placeholder="e.g. SGD 5,000–8,000 per month"
                              value={editJobCompRange}
                              onChange={(e) => setEditJobCompRange(e.target.value)}
                            />
                          </Field>
                        </div>
                      </Card>

                      <Card className="p-6 space-y-3">
                        <h2 className="text-[15px] font-bold text-ink">
                          Role description · Draft v{editingJob.jdVersion || 1}
                        </h2>
                        <WordRichTextEditor
                          docKey={editingJob.id}
                          title={editJobTitle}
                          value={editJobDesc}
                          onChange={setEditJobDesc}
                        />
                      </Card>

                      <div className="flex justify-end gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingJob(null)}
                          className="rounded-lg border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-canvas transition cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-5 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                        >
                          Save changes
                        </button>
                      </div>
                    </form>
                  </div>
                ) : (
                  <>
                    {/* TAB 1: DASHBOARD / OVERVIEW */}
                    {activeTab === "dashboard" && (
                      <div className="space-y-6 overview-fade-up">
                        {/* Header Banner */}
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <h1 className="text-[26px] font-bold tracking-tight text-ink md:text-[28px]">
                              Hiring overview
                            </h1>
                            <p className="text-sm text-ink-muted mt-0.5">What needs your attention today</p>
                          </div>

                          <button
                            type="button"
                            onClick={() => setNewJobOpen(true)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#007EA7] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:shadow-lg hover:shadow-[#007EA7]/30 hover:-translate-y-0.5 transition-all cursor-pointer"
                          >
                            <Plus size={16} />
                            Create role
                          </button>
                        </div>

                        {/* Hiring metrics */}
                        <div className="stagger overview-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          <button
                            type="button"
                            onClick={() => setActiveTab("candidates")}
                            className="card card-hover flex flex-col gap-2 p-5 text-left cursor-pointer"
                          >
                            <span className="text-xs font-medium text-ink-muted">Total applications</span>
                            <span className="font-display text-[28px] font-bold leading-none tracking-tight text-ink">
                              <CountUp value={applications.length} />
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setStageFilter("IN_REVIEW");
                              setActiveTab("candidates");
                            }}
                            className="card card-hover flex flex-col gap-2 p-5 text-left cursor-pointer"
                          >
                            <span className="text-xs font-medium text-ink-muted">In active review</span>
                            <span className="font-display text-[28px] font-bold leading-none tracking-tight text-ink">
                              <CountUp value={applications.filter((a) => a.stage === "IN_REVIEW" || a.stage === "SUBMITTED").length} />
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setActiveTab("jobs")}
                            className="card card-hover flex flex-col gap-2 p-5 text-left cursor-pointer"
                          >
                            <span className="text-xs font-medium text-ink-muted">Active job listings</span>
                            <span className="font-display text-[28px] font-bold leading-none tracking-tight text-ink">
                              <CountUp value={jobs.filter((j) => j.status === "OPEN").length} />
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setActiveTab("interviews")}
                            className="card card-hover flex flex-col gap-2 p-5 text-left cursor-pointer"
                          >
                            <span className="text-xs font-medium text-ink-muted">Scheduled interviews</span>
                            <span className="font-display text-[28px] font-bold leading-none tracking-tight text-ink">
                              <CountUp value={interviews.length} />
                            </span>
                          </button>
                        </div>

                        {/* Recent Candidates & Upcoming Interviews */}
                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.8fr_1fr] items-start overview-fade-up" style={{ animationDelay: "180ms" }}>
                          <Card className="p-0 overflow-hidden">
                            <div className="flex items-center justify-between border-b border-line px-6 py-4">
                              <h3 className="text-[16.5px] font-bold text-ink">Recent candidates</h3>
                              <button
                                type="button"
                                onClick={() => setActiveTab("candidates")}
                                className="text-[13px] font-semibold text-[#007EA7] hover:underline cursor-pointer"
                              >
                                See all candidates →
                              </button>
                            </div>

                            <div className="divide-y divide-slate-200">
                              {applications.length === 0 ? (
                                <div className="px-6 py-8 text-center text-xs text-ink-muted">
                                  No candidates yet. Applicants will appear here once they apply.
                                </div>
                              ) : (
                                applications.slice(0, 5).map((app) => (
                                  <div
                                    key={app.id}
                                    className="flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-canvas/40 transition-colors"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="text-sm font-semibold text-ink truncate">
                                        {app.candidateName || app.email.split("@")[0]}
                                      </div>
                                      <div className="text-xs text-ink-muted truncate mt-0.5">
                                        {app.jobTitle} · AI score {app.score ?? 0}/100
                                      </div>
                                    </div>
                                    <div className="hidden sm:block flex-1 text-center text-xs font-medium text-ink whitespace-nowrap">
                                      {(() => {
                                        const s = (app.stage || "Applied").replace(/_/g, " ").toLowerCase();
                                        return s.charAt(0).toUpperCase() + s.slice(1);
                                      })()}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveReviewApp(app);
                                        setActiveTab("candidates");
                                      }}
                                      className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas transition cursor-pointer shrink-0"
                                    >
                                      View profile
                                    </button>
                                  </div>
                                ))
                              )}
                            </div>
                          </Card>

                          <Card className="p-0 overflow-hidden">
                            <div className="border-b border-line px-5 py-4">
                              <h3 className="text-[16.5px] font-bold text-ink">Upcoming interviews</h3>
                            </div>

                            <div className="divide-y divide-slate-200">
                              {(() => {
                                const upcoming = interviews.filter(
                                  (int) => !int.scheduledAt || new Date(int.scheduledAt).getTime() >= Date.now(),
                                );
                                if (upcoming.length === 0) {
                                  return (
                                    <div className="px-5 py-8 text-center text-xs text-ink-muted">
                                      No upcoming interviews scheduled yet.
                                    </div>
                                  );
                                }
                                return upcoming.slice(0, 6).map((int) => (
                                  <div
                                    key={int.id}
                                    className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-canvas/40 transition-colors"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-sm font-semibold text-ink truncate">
                                        {int.candidateName}
                                      </div>
                                      <div className="text-xs text-ink-muted truncate mt-0.5">
                                        {int.roundName || "Interview"} ·{" "}
                                        {int.scheduledAt
                                          ? new Date(int.scheduledAt).toLocaleString("en-IN", {
                                              day: "numeric",
                                              month: "short",
                                              hour: "numeric",
                                              minute: "2-digit",
                                              hour12: true,
                                            })
                                          : "Time not set"}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setActiveTab("interviews")}
                                      className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas transition cursor-pointer shrink-0"
                                    >
                                      Open
                                    </button>
                                  </div>
                                ));
                              })()}
                            </div>
                          </Card>
                        </div>
                      </div>
                    )}

                    {/* TAB 2: CANDIDATES */}
                    {activeTab === "candidates" && activeReviewApp && (() => {
                      const r1QuestionReviews = activeReviewApp.round1QuestionReviews || [];
                      const isDisqualified =
                        activeReviewApp.stage === "REJECTED" &&
                        (activeReviewApp.rejectionReason?.includes("Proctoring") ||
                          activeReviewApp.rejectionReason?.includes("Disqualification") ||
                          activeReviewApp.holdReason?.includes("proctoring") ||
                          (activeReviewApp as any).assessmentTerminated);
                      let r1ProctoringLogs: any[] = Array.isArray((activeReviewApp as any).proctoringReports)
                        ? (activeReviewApp as any).proctoringReports
                        : [];
                      if (r1ProctoringLogs.length === 0) {
                        try {
                          const savedReports = localStorage.getItem(`bh_proctoring_reports_${activeReviewApp.id}`);
                          if (savedReports) {
                            const parsedReports = JSON.parse(savedReports);
                            if (Array.isArray(parsedReports)) r1ProctoringLogs = parsedReports;
                          }
                        } catch { }
                      }
                      const hasRound1QuestionReviews = Array.isArray((activeReviewApp as any).round1QuestionReviews) && (activeReviewApp as any).round1QuestionReviews.length > 0;
                      const isRound1ProctoringHoldFlag = (() => {
                        try {
                          return localStorage.getItem(`bh_assessment_disqualified_${activeReviewApp.id}`) === "1";
                        } catch {
                          return false;
                        }
                      })();
                      const hasRound1Activity =
                        ["ASSESSMENT", "TEST_SUBMITTED", "ASSESSMENT_SUBMITTED", "INTERVIEW", "OFFER", "ONBOARDING", "HIRED"].includes(activeReviewApp.stage) ||
                        Boolean(activeReviewApp.round1Assigned) ||
                        Boolean(activeReviewApp.round1Submitted) ||
                        Boolean(activeReviewApp.round1Passed) ||
                        hasRound1QuestionReviews ||
                        r1ProctoringLogs.length > 0 ||
                        isRound1ProctoringHoldFlag;
                      const isScreeningOnHold =
                        activeReviewApp.stage === "ON_HOLD" && !hasRound1Activity;
                      const isRound1OnHold =
                        (activeReviewApp.stage === "ON_HOLD" && hasRound1Activity) ||
                        (!isDisqualified &&
                          !["INTERVIEW", "OFFER", "HIRED", "TEST_SUBMITTED", "ASSESSMENT_SUBMITTED"].includes(activeReviewApp.stage) &&
                          (r1ProctoringLogs.length >= 5 || isRound1ProctoringHoldFlag));
                      const isPassed =
                        ["INTERVIEW", "OFFER", "ONBOARDING", "HIRED"].includes(activeReviewApp.stage) ||
                        Boolean(activeReviewApp.round1Passed) ||
                        computeCandidateRoundStatuses(activeReviewApp as unknown as RoundSourceApp).rounds[0]?.status === "SELECTED";
                      const r1Score = isDisqualified ? 0 : (activeReviewApp.round1Score ?? 0);

                      return (
                        <div className="space-y-6">
                          {/* Full-page Header with Back Button */}
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                title="Go back"
                                aria-label="Go back"
                                onClick={() => {
                                  setActiveReviewApp(null);
                                }}
                                className="inline-flex items-center justify-center p-1 text-ink hover:text-brand transition-colors cursor-pointer"
                              >
                                <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M19 12H5" />
                                  <path d="m12 19-7-7 7-7" />
                                </svg>
                              </button>
                              <div>
                                <h1 className="text-xl font-bold tracking-tight text-ink">
                                  Candidate Profile
                                </h1>
                              </div>
                            </div>
                          </div>

                          {/* Candidate pipeline */}
                          {/* Candidate Header & Applied Role Card */}
                          <div className="rounded-2xl border border-line bg-white shadow-xs">
                            <div className="flex flex-wrap items-start justify-between gap-4 p-5">
                              <div className="flex items-center gap-4 min-w-0">
                                <Avatar name={activeReviewApp.candidateName || activeReviewApp.email} size={52} />
                                <div className="min-w-0 space-y-1">
                                  <h2 className="text-lg font-bold text-ink truncate">
                                    {activeReviewApp.candidateName || activeReviewApp.email.split("@")[0]}
                                  </h2>
                                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-ink-muted">
                                    <a
                                      href={`mailto:${activeReviewApp.email}`}
                                      className="text-brand hover:underline inline-flex items-center gap-1.5 font-medium"
                                    >
                                      <Mail size={13} />
                                      <span>{activeReviewApp.email}</span>
                                    </a>
                                    {activeReviewApp.phone && <span>{activeReviewApp.phone}</span>}
                                    {activeReviewApp.city && (
                                      <span className="inline-flex items-center gap-1">
                                        <Pin size={13} />
                                        <span>{activeReviewApp.city}</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => setViewingProfileCandidate(activeReviewApp)}
                                  className="text-sm font-semibold text-brand hover:underline cursor-pointer transition-colors"
                                >
                                  View more
                                </button>
                                <Button size="sm" variant="ghost" onClick={() => handleOpenEditCandidate(activeReviewApp)}>
                                  <Pencil size={13} /> Edit candidate
                                </Button>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line-soft px-5 py-3 text-xs">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                                {isProfileOnlyApp(activeReviewApp) ? "Status" : "Applied Role"}
                              </span>
                              <span className="font-bold text-ink">
                                {isProfileOnlyApp(activeReviewApp) ? "Registered \u2014 hasn\u2019t applied to a job yet" : activeReviewApp.jobTitle}
                              </span>
                              {activeReviewApp.city && <span className="text-ink-muted">{activeReviewApp.city}</span>}
                              <span className="text-ink-muted">
                                {isProfileOnlyApp(activeReviewApp) ? "Registered" : "Applied"} {formatAppliedTime(activeReviewApp.submittedAt)}
                                {activeReviewApp.submittedAt && !Number.isNaN(new Date(activeReviewApp.submittedAt).getTime())
                                  ? ` · ${new Intl.DateTimeFormat("en-IN", {
                                    weekday: "short",
                                    day: "numeric",
                                    month: "short",
                                    hour: "numeric",
                                    minute: "2-digit",
                                    hour12: true,
                                  }).format(new Date(activeReviewApp.submittedAt))}`
                                  : ""}
                              </span>
                            </div>
                          </div>

                          {isProfileOnlyApp(activeReviewApp) ? (
                            <div className="rounded-2xl border border-dashed border-line bg-white px-5 py-4 shadow-xs">
                              <h3 className="text-sm font-bold text-ink">No application yet</h3>
                              <p className="mt-1 text-xs text-ink-muted">
                                This person created an account but hasn&rsquo;t applied to any job. Rounds, scores and actions
                                will appear here once they apply.
                              </p>
                            </div>
                          ) : (
                          <>
                          {/* Candidate Pipeline Card */}
                          {(() => {
                            const pipelineSteps = [
                              { key: "SUBMITTED", label: "Applied", badge: "check" as const },
                              { key: "IN_REVIEW", label: "In review", badge: "dot" as const },
                              { key: "ROUND_1", sub: "ROUND 1", label: "Assessment", badge: "num" as const, num: 1 },
                              { key: "ROUND_2", sub: "ROUND 2", label: "Live Task", badge: "num" as const, num: 2 },
                              { key: "ROUND_3", sub: "ROUND 3", label: "Interview", badge: "num" as const, num: 3 },
                              { key: "OFFER", label: "Offer", badge: "dot" as const },
                              { key: "ONBOARDING", label: "Onboarding", badge: "dot" as const },
                              { key: "HIRED", label: "Hired", badge: "dot" as const },
                            ];
                            const stageUpper = String(activeReviewApp.stage || "").toUpperCase();
                            const activeSeq = (activeReviewApp as any).activeRoundSequence as number | undefined;
                            const roundOverview = computeCandidateRoundStatuses(activeReviewApp as unknown as RoundSourceApp);
                            const anyRoundStarted = roundOverview.rounds.some((r) => r.started || r.status !== "PENDING");
                            const roundStepIdx = anyRoundStarted
                              ? Math.min(1 + Math.max(1, roundOverview.currentRound), 4)
                              : 1;
                            const isRejected =
                              stageUpper === "REJECTED" ||
                              stageUpper === "DISQUALIFIED" ||
                              stageUpper === "WITHDRAWN" ||
                              stageUpper === "NOT_SELECTED";
                            const isOnHold =
                              stageUpper === "ON_HOLD" ||
                              (anyRoundStarted && !roundOverview.completed && roundOverview.currentStatus === "ON_HOLD");
                            const normalizedIdx =
                              stageUpper === "APPLIED" || stageUpper === "SUBMITTED" || stageUpper === "DRAFT" ? 0
                                : stageUpper === "IN_REVIEW" || stageUpper === "SHORTLISTED" || stageUpper === "SCREENING" ? 1
                                  : stageUpper === "ON_HOLD" ? roundStepIdx
                                    : stageUpper === "ASSESSMENT" || stageUpper === "BRUTALLY_SCORE" || stageUpper === "ROUND_1" || stageUpper === "TEST_SUBMITTED" || stageUpper === "ASSESSMENT_SUBMITTED"
                                      ? (anyRoundStarted ? roundStepIdx : 2)
                                      : stageUpper === "ROUND_1_PASSED" || stageUpper === "ROUND_2" || stageUpper === "LIVE_TASK"
                                        ? (anyRoundStarted ? roundStepIdx : 3)
                                        : stageUpper === "ROUND_3" || stageUpper === "INTERVIEW" || stageUpper === "INTERVIEWING"
                                          ? (anyRoundStarted ? roundStepIdx : activeSeq === 2 ? 3 : 4)
                                          : stageUpper === "OFFER" || stageUpper === "OFFER_SENT" ? 5
                                            : stageUpper === "ONBOARDING" ? 6
                                              : stageUpper === "HIRED" || stageUpper === "COMPLETED" ? 7
                                                : 1;
                            return (
                              <div className="rounded-2xl border border-line bg-white px-5 py-5 shadow-xs overflow-x-auto">
                                <ol className="grid min-w-[700px] grid-cols-8 gap-0 sm:min-w-0">
                                  {pipelineSteps.map((step, i) => {
                                    const done = !isRejected && i < normalizedIdx;
                                    const active = !isRejected && i === normalizedIdx;
                                    return (
                                      <li key={step.key} className="relative flex min-w-0 flex-col items-center gap-1.5 text-center">
                                        {i < pipelineSteps.length - 1 && (
                                          <span
                                            aria-hidden="true"
                                            className={`absolute left-1/2 right-[-50%] top-[18px] z-0 h-0.5 ${done ? "bg-emerald-600" : "bg-line"
                                              }`}
                                          />
                                        )}
                                        <span
                                          className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-all ${done
                                              ? "border-emerald-600 bg-emerald-600 text-white"
                                              : active && isOnHold
                                                ? "border-amber-500 bg-amber-500 text-white ring-4 ring-amber-100"
                                                : active
                                                  ? "border-teal-700 bg-teal-700 text-white ring-4 ring-teal-50"
                                                  : "border-line bg-white text-ink-muted"
                                            }`}
                                        >
                                          {done ? (
                                            <Check size={15} />
                                          ) : step.badge === "num" ? (
                                            step.num
                                          ) : (
                                            <span
                                              className={`h-2 w-2 rounded-full ${active ? "bg-white" : "bg-slate-300"
                                                }`}
                                            />
                                          )}
                                        </span>
                                        <div className="space-y-0.5 px-1">
                                          {step.sub && (
                                            <span className="block text-[9px] font-semibold uppercase tracking-wider text-ink-muted leading-none">
                                              {step.sub}
                                            </span>
                                          )}
                                          <span
                                            className={`block truncate text-[11px] font-semibold ${active && isOnHold
                                                ? "text-sky-700"
                                                : active
                                                  ? "text-teal-800"
                                                  : done
                                                    ? "text-ink"
                                                    : "text-ink-muted"
                                              }`}
                                          >
                                            {step.label}
                                          </span>
                                          {active && isOnHold && (
                                            <span className="block text-[10px] font-semibold text-amber-600 leading-none">
                                              On hold
                                            </span>
                                          )}
                                        </div>
                                      </li>
                                    );
                                  })}
                                </ol>
                                {isRejected && (
                                  <span className="mt-3 inline-flex rounded-full bg-rose-50 border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 whitespace-nowrap">
                                    {stageUpper}
                                  </span>
                                )}
                              </div>
                            );
                          })()}

                          {/* Next step: the actions available for this candidate now */}
                          <div className="rounded-2xl border border-line bg-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                            <div>
                              <h3 className="text-sm font-bold text-ink">Next step</h3>
                            </div>
                            <CandidateActionMenu
                              result={actionsFor(activeReviewApp)}
                              busy={actionBusyId === activeReviewApp.id}
                              onPick={(action) => handleCandidateAction(activeReviewApp, action)}
                            />
                          </div>

                          {/* Candidate Round-wise Assessment Status */}
                          <CandidateRoundStatusesCard
                            overview={computeCandidateRoundStatuses(activeReviewApp as unknown as RoundSourceApp)}
                            savingRound={savingRoundStatus}
                            interviewCompleted={activeReviewApp.round3Status === "COMPLETED"}
                            onChangeRoundStatus={(round, status) =>
                              void handleUpdateRoundStatus(activeReviewApp, round, status)
                            }
                          />
                          </>
                          )}

                          {/* Candidate Submitted Resume */}
                          <div className="rounded-2xl border border-line bg-white px-5 py-3.5 flex items-center justify-between gap-4 shadow-xs">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
                                <File size={19} />
                              </span>
                              <div className="min-w-0">
                                <span className="font-semibold text-ink block text-sm truncate">
                                  {activeReviewApp.resumeUrl ? activeReviewApp.resumeName || "Resume" : "Resume not uploaded"}
                                </span>
                                <span className="text-xs text-ink-muted block truncate">
                                  {activeReviewApp.resumeUrl
                                    ? `${activeReviewApp.experience ? `${activeReviewApp.experience} · ` : ""}Uploaded by the candidate`
                                    : "This candidate hasn\u2019t uploaded a resume yet."}
                                </span>
                              </div>
                            </div>
                            {activeReviewApp.resumeUrl && <button
                              type="button"
                              onClick={() => setViewingResumeApp(activeReviewApp)}
                              aria-label="View submitted resume"
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:border-brand/50 hover:text-brand transition-colors cursor-pointer"
                              title="View"
                            >
                              <Eye size={15} />
                              <span>View</span>
                            </button>}
                          </div>

                          {!isProfileOnlyApp(activeReviewApp) && (<>
                          {/* SCREENING TEST RESPONSES & APPROVAL */}
                          <div className="rounded-xl border border-line bg-white">
                            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                              <button
                                type="button"
                                onClick={() => setReviewTalentraScoreOpen((v) => !v)}
                                className="flex flex-1 items-center justify-between gap-3 text-left"
                                aria-expanded={reviewTalentraScoreOpen}
                              >
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <h4 className="text-sm font-bold text-ink">Talentra Score</h4>
                                  {activeReviewApp.screeningTestSubmitted ? (
                                    <span className="rounded-full bg-teal-100 text-teal-800 px-2.5 py-0.5 text-xs font-bold">
                                      Score: {activeReviewApp.screeningScore ?? "—"}/100
                                    </span>
                                  ) : activeReviewApp.screeningTestSent ? (
                                    <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-xs font-bold">
                                      Awaiting candidate
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-canvas border border-line text-ink-muted px-2.5 py-0.5 text-xs font-semibold">
                                      Not sent
                                    </span>
                                  )}
                                  {isScreeningOnHold && (
                                    <span className="rounded-full bg-amber-100 text-amber-800 border border-amber-300 px-2.5 py-0.5 text-xs font-bold">
                                      On Hold
                                    </span>
                                  )}
                                </div>
                                <svg
                                  className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${reviewTalentraScoreOpen ? "rotate-180" : ""}`}
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="m6 9 6 6 6-6" />
                                </svg>
                              </button>
                            </div>

                            {reviewTalentraScoreOpen && (
                              <div className="border-t border-line px-4 py-4 space-y-4">

                            {Array.isArray(activeReviewApp.screeningAnswers) && activeReviewApp.screeningAnswers.length > 0 ? (
                              <div className="grid gap-2">
                                {activeReviewApp.screeningAnswers.map((ans, idx) => (
                                  <div key={ans.questionId || idx} className="rounded-xl border border-line bg-white p-3 space-y-1 text-xs">
                                    <div className="flex items-start justify-between gap-2">
                                      <span className="font-semibold text-ink-muted">{idx + 1}. {ans.prompt}</span>
                                    </div>
                                    <p className="font-bold text-ink text-sm">{ans.answer}</p>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-ink-muted">No screening question answers recorded.</p>
                            )}

                            {((activeReviewApp as any).round1InProgress || (activeReviewApp as any).assessmentStatus === "IN_PROGRESS") &&
                              activeReviewApp.stage !== "ON_HOLD" &&
                              activeReviewApp.stage !== "REJECTED" && (
                                <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-950 flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-2 font-bold">
                                    <span className="h-2.5 w-2.5 rounded-full bg-sky-600 animate-pulse" />
                                    Candidate is currently taking the Round 1 Assessment
                                  </span>
                                  <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-800">
                                    IN PROGRESS
                                  </span>
                                </div>
                              )}

                            {(isScreeningOnHold || (!isRound1OnHold && (activeReviewApp as any).holdReason) || (activeReviewApp as any).screeningAiReason) && (
                              <div
                                className={`rounded-xl border p-4 text-xs space-y-3 ${isScreeningOnHold
                                  ? "border-amber-300 bg-amber-50 text-amber-950"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-950"
                                  }`}
                              >
                                <div>
                                  <strong className="block mb-1">
                                    {isScreeningOnHold
                                      ? "Application ON HOLD — Screening Review"
                                      : "AI Screening: Passed"}
                                  </strong>
                                  <p className="leading-relaxed">
                                    {(activeReviewApp as any).holdReason ||
                                      (activeReviewApp as any).screeningAiReason ||
                                      "Placed on hold for HR review."}
                                  </p>
                                </div>

                                {(() => {
                                  let reports: any[] = Array.isArray((activeReviewApp as any).proctoringReports)
                                    ? (activeReviewApp as any).proctoringReports
                                    : [];
                                  if (reports.length === 0) {
                                    try {
                                      const saved = localStorage.getItem(`bh_proctoring_reports_${activeReviewApp.id}`);
                                      if (saved) {
                                        const parsed = JSON.parse(saved);
                                        if (Array.isArray(parsed)) reports = parsed;
                                      }
                                    } catch { }
                                  }
                                  if (reports.length === 0) return null;
                                  return (
                                    <div className="rounded-lg border border-amber-200 bg-white/80 p-2.5 space-y-1.5">
                                      <span className="font-bold text-[11px] uppercase tracking-wider text-amber-900 block">
                                        Recorded Proctoring Incidents ({reports.length})
                                      </span>
                                      {reports.map((rep: any, idx: number) => (
                                        <div key={rep.id || idx} className="flex items-start justify-between gap-2 text-[11px] border-t border-amber-100 pt-1">
                                          <span>
                                            <strong>#{rep.incidentNumber || idx + 1}:</strong> {rep.description || rep.eventType}
                                          </span>
                                          <span className="font-mono text-amber-800 shrink-0">{rep.timestamp || ""}</span>
                                        </div>
                                      ))}
                                    </div>
                                  );
                                })()}

                                {isScreeningOnHold && (
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="primary"
                                      onClick={async () => {
                                        try {
                                          await api(tp(tenantSlug, `/workflow/applications/${activeReviewApp.id}/round1/resume`), {
                                            method: "POST",
                                          });
                                        } catch (err) {
                                          showFeedback(adminErrorMessage(err, "Could not resume assessment. Please retry."), "error");
                                          return;
                                        }
                                        try {
                                          localStorage.removeItem(`bh_assessment_entered_${activeReviewApp.id}`);
                                          localStorage.removeItem(`bh_assessment_disqualified_${activeReviewApp.id}`);
                                          localStorage.removeItem(`bh_proctoring_reports_${activeReviewApp.id}`);
                                        } catch { }
                                        const updated = applications.map((a) =>
                                          a.id === activeReviewApp.id
                                            ? { ...a, stage: "ASSESSMENT", holdReason: undefined, resumedByAdmin: true, assessmentTerminated: false }
                                            : a,
                                        );
                                        setApplications(updated);
                                        localStorage.setItem("bh_admin_applications", JSON.stringify(updated));
                                        setActiveReviewApp((prev) =>
                                          prev ? { ...prev, stage: "ASSESSMENT", holdReason: undefined, resumedByAdmin: true, assessmentTerminated: false } as any : null,
                                        );
                                        showFeedback("✓ Assessment resumed. Candidate can now re-enter Round 1.");
                                      }}
                                      className="text-xs font-bold"
                                    >
                                      Resume Assessment
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="danger"
                                      onClick={async () => {
                                        const reason =
                                          (activeReviewApp as any).holdReason ||
                                          "Application terminated by HR following proctoring / assessment review.";
                                        try {
                                          await api(tp(tenantSlug, `/workflow/applications/${activeReviewApp.id}/round1/terminate`), {
                                            method: "POST",
                                            json: { reason },
                                          });
                                        } catch (err) {
                                          showFeedback(adminErrorMessage(err, "Could not terminate application. Please retry."), "error");
                                          return;
                                        }
                                        const updated = applications.map((a) =>
                                          a.id === activeReviewApp.id
                                            ? { ...a, stage: "REJECTED", assessmentTerminated: true, holdReason: reason }
                                            : a,
                                        );
                                        setApplications(updated);
                                        localStorage.setItem("bh_admin_applications", JSON.stringify(updated));
                                        setActiveReviewApp((prev) =>
                                          prev ? { ...prev, stage: "REJECTED", assessmentTerminated: true, holdReason: reason } as any : null,
                                        );
                                        showFeedback("Application terminated.");
                                      }}
                                      className="text-xs font-bold"
                                    >
                                      Terminate Application
                                    </Button>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Screening Expired / Extension Request & Outbound Call/WhatsApp Log (Section 5.3) */}
                            {(activeReviewApp.screeningExpired || activeReviewApp.extensionRequested) && (
                              <div className="rounded-xl border border-line bg-white p-3.5 text-xs space-y-3">
                                {(activeReviewApp.screeningExpired || activeReviewApp.extensionRequested) && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5">
                                    <div>
                                      <strong className="text-amber-950 block">
                                        {activeReviewApp.extensionRequested ? "Candidate Requested Extension / Accommodation" : "Screening Expired (Reviewable)"}
                                      </strong>
                                      {activeReviewApp.extensionReason && (
                                        <span className="text-amber-900">Reason: {activeReviewApp.extensionReason}</span>
                                      )}
                                    </div>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="primary"
                                      onClick={() => {
                                        const newExpiry = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
                                        const updated = applications.map((a) =>
                                          a.id === activeReviewApp.id
                                            ? { ...a, stage: "IN_REVIEW", screeningExpired: false, extensionRequested: false, screeningExpiresAt: newExpiry, holdReason: undefined }
                                            : a
                                        );
                                        setApplications(updated);
                                        localStorage.setItem("bh_admin_applications", JSON.stringify(updated));
                                        setActiveReviewApp((prev) => prev ? { ...prev, stage: "IN_REVIEW", screeningExpired: false, extensionRequested: false, screeningExpiresAt: newExpiry, holdReason: undefined } : null);
                                        showFeedback("✓ Screening deadline extended by 72 hours and moved back to Under Review.");
                                      }}
                                      className="text-xs font-bold"
                                    >
                                      Extend Deadline (+72h)
                                    </Button>
                                  </div>
                                )}
                              </div>
                            )}
                              </div>
                            )}
                          </div>
                          </>)}

                          {/* ROUND 1: COMPLETE FIRST ROUND MARKS & ASSESSMENT REPORT (only shown once Round 1 is assigned/active) */}
                          {(hasRound1Activity || isDisqualified) && (
                              <div className="rounded-xl border border-line bg-white">
                                <button
                                  type="button"
                                  onClick={() => setReviewRound1CardOpen((v) => !v)}
                                  className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left"
                                  aria-expanded={reviewRound1CardOpen}
                                >
                                  <div className="flex items-center gap-2.5">
                                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-600 text-white font-bold text-xs">
                                      R1
                                    </span>
                                    <div>
                                      <h4 className="text-sm font-bold text-ink">
                                        Round 1 Assessment
                                      </h4>
                                      <span className="text-xs text-ink-muted">
                                        {r1QuestionReviews.length} questions
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2.5">
                                    {isPassed || activeReviewApp.round1Passed ? (
                                      <span className="rounded-full bg-teal-100 text-teal-800 px-2.5 py-0.5 text-xs font-bold flex items-center gap-1.5">
                                        <Check size={13} className="text-teal-700" />
                                        <span>Passed First Round ({r1Score} / 100 Marks)</span>
                                      </span>
                                    ) : activeReviewApp.stage === "TEST_SUBMITTED" || activeReviewApp.stage === "ASSESSMENT_SUBMITTED" || activeReviewApp.round1Submitted ? (
                                      <span className="rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 text-xs font-bold flex items-center gap-1.5">
                                        <span>Test Submitted ({r1Score}/100) · Review Needed</span>
                                      </span>
                                    ) : isRound1OnHold ? (
                                      <span className="rounded-full bg-rose-100 text-rose-800 border border-rose-300 px-2.5 py-0.5 text-xs font-bold flex items-center gap-1.5">
                                        <Alert size={13} className="text-rose-700" />
                                        <span>On Hold · Proctoring Review ({r1ProctoringLogs.length} Alerts)</span>
                                      </span>
                                    ) : isDisqualified ? (
                                      <span className="rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-xs font-bold flex items-center gap-1.5">
                                        <Alert size={13} className="text-rose-700" />
                                        <span>Terminated (Proctoring Violations)</span>
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-xs font-bold">
                                        {activeReviewApp.stage === "ASSESSMENT" ? "Assessment In Progress" : "Awaiting Slot / Dispatch"}
                                      </span>
                                    )}
                                    <svg
                                      className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${reviewRound1CardOpen ? "rotate-180" : ""}`}
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <path d="m6 9 6 6 6-6" />
                                    </svg>
                                  </div>
                                </button>

                                {reviewRound1CardOpen && (
                                  <div className="border-t border-line px-4 py-4 space-y-4">

                                {(isRound1OnHold || isDisqualified || (hasRound1Activity && (activeReviewApp as any).holdReason) || r1ProctoringLogs.length > 0) && (() => {
                                  const seenLogKeys = new Set<string>();
                                  const uniqueLogs = r1ProctoringLogs.filter((log: any) => {
                                    const k = String(log.id || `${log.eventType || ""}|${log.description || ""}|${log.timestamp || ""}`);
                                    if (seenLogKeys.has(k)) return false;
                                    seenLogKeys.add(k);
                                    return true;
                                  });
                                  return (
                                    <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 space-y-3 text-xs">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-bold text-rose-900">
                                          {isDisqualified ? "Proctoring Alerts & Termination Status" : "Proctoring Alerts & Hold Status"}
                                        </span>
                                        <span className="rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-[10px] font-bold">
                                          {uniqueLogs.length} Alert{uniqueLogs.length === 1 ? "" : "s"}
                                        </span>
                                      </div>
                                      <p className="text-rose-800 font-medium leading-relaxed">
                                        {(activeReviewApp as any).holdReason ||
                                          activeReviewApp.rejectionReason ||
                                          "Assessment placed on hold after reaching the proctoring incident threshold."}
                                      </p>
                                      {uniqueLogs.length > 0 && (
                                        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                                          {uniqueLogs.map((log: any, idx: number) => (
                                            <div
                                              key={log.id || idx}
                                              className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-white px-3 py-2"
                                            >
                                              <div className="space-y-0.5">
                                                <div className="font-semibold text-ink">
                                                  #{log.incidentNumber || idx + 1} · {log.description || log.eventType || "Proctoring Alert"}
                                                </div>
                                              </div>
                                              <div className="text-right shrink-0">
                                                <span className="block text-[10px] font-mono text-ink-muted">
                                                  {(() => {
                                                    const raw = log.createdAt ?? log.at ?? log.timestamp;
                                                    if (!raw) return "";
                                                    const d = new Date(raw);
                                                    if (!Number.isNaN(d.getTime())) return d.toLocaleTimeString();
                                                    return typeof raw === "string" && raw !== "Invalid Date" ? raw : "";
                                                  })()}
                                                </span>
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}

                                {r1QuestionReviews.length > 0 && (
                                  <div className="space-y-2 border-t border-teal-100 pt-3">
                                    <h5 className="text-xs font-bold text-ink">Candidate answers</h5>
                                    {r1QuestionReviews.map((question) => (
                                      <div key={question.questionId} className="rounded-xl border border-line bg-white p-3 text-xs">
                                        <div className="flex items-start justify-between gap-2">
                                          <strong className="text-ink">
                                            {question.questionNumber}. {question.prompt}
                                          </strong>
                                          <span className="shrink-0 text-ink-muted">
                                            {question.earnedPoints}/{question.maxPoints}
                                          </span>
                                        </div>
                                        <p className="mt-2 text-ink-2">Answer: {question.submittedAnswer}</p>
                                        {!question.isCorrect && (
                                          <p className="mt-1 text-ink-muted">Expected: {question.correctAnswer}</p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                                  </div>
                                )}
                              </div>
                            )}

                          {/* ROUND 2 LIVE TASK: QUESTIONS, ANSWERS & PROCTORING ALERTS */}
                          {(() => {
                            const r2Questions = Array.isArray(activeReviewApp.round2LiveQuestions) ? activeReviewApp.round2LiveQuestions : [];
                            const r2Alerts = Array.isArray(activeReviewApp.round2ProctoringAlerts) ? activeReviewApp.round2ProctoringAlerts : [];
                            const r2StatusRaw = String((activeReviewApp as any).round2Status || "").toUpperCase();
                            const r2HrRaw = String((activeReviewApp as any).round2HrDecision || "").toUpperCase();
                            const r2ScoreVal = (activeReviewApp as any).round2Score;
                            const showR2 = Boolean(
                              r2Questions.length > 0 ||
                                r2Alerts.length > 0 ||
                                activeReviewApp.round2TaskTitle ||
                                activeReviewApp.round2Submitted ||
                                (r2StatusRaw && r2StatusRaw !== "CANCELLED"),
                            );
                            if (!showR2) return null;
                            const r2Passed = r2HrRaw === "APPROVED" || r2StatusRaw === "PASSED";
                            const r2Rejected = r2HrRaw === "REJECTED" || r2StatusRaw === "REJECTED";
                            const r2OnHold = r2HrRaw === "ON_HOLD" || (r2HrRaw === "PENDING" && activeReviewApp.stage === "ON_HOLD" && r2Alerts.length >= 5);
                            return (
                              <div className="rounded-xl border border-line bg-white">
                                <button
                                  type="button"
                                  onClick={() => setReviewRound2CardOpen((v) => !v)}
                                  className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left"
                                  aria-expanded={reviewRound2CardOpen}
                                >
                                  <div className="flex items-center gap-2.5">
                                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#007EA7] text-white font-bold text-xs">
                                      R2
                                    </span>
                                    <div>
                                      <h4 className="text-sm font-bold text-ink">
                                        {activeReviewApp.round2TaskTitle || "Round 2 Live Task"}
                                      </h4>
                                      <span className="text-xs text-ink-muted">
                                        {r2Questions.length} question{r2Questions.length === 1 ? "" : "s"}
                                        {r2Alerts.length > 0 ? ` · ${r2Alerts.length} alert${r2Alerts.length === 1 ? "" : "s"}` : ""}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {r2Alerts.length > 0 && (
                                      <span className="rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-xs font-bold">
                                        {r2Alerts.length} Alert{r2Alerts.length === 1 ? "" : "s"}
                                      </span>
                                    )}
                                    {r2Passed ? (
                                      <span className="rounded-full bg-teal-100 text-teal-800 px-2.5 py-0.5 text-xs font-bold">
                                        Selected{typeof r2ScoreVal === "number" ? ` (${Math.round(r2ScoreVal)}%)` : ""}
                                      </span>
                                    ) : r2OnHold ? (
                                      <span className="rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 text-xs font-bold">
                                        On Hold · Proctoring Review
                                      </span>
                                    ) : r2Rejected ? (
                                      <span className="rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-xs font-bold">
                                        Not Selected{typeof r2ScoreVal === "number" ? ` (${Math.round(r2ScoreVal)}%)` : ""}
                                      </span>
                                    ) : activeReviewApp.round2Submitted ? (
                                      <span className="rounded-full bg-sky-100 text-sky-800 px-2.5 py-0.5 text-xs font-bold">
                                        Submitted{typeof r2ScoreVal === "number" ? ` (${Math.round(r2ScoreVal)}%)` : ""}
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-xs font-bold">
                                        {r2StatusRaw === "IN_PROGRESS" ? "In Progress" : "Invited"}
                                      </span>
                                    )}
                                    <svg
                                      className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${reviewRound2CardOpen ? "rotate-180" : ""}`}
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <path d="m6 9 6 6 6-6" />
                                    </svg>
                                  </div>
                                </button>
                                {reviewRound2CardOpen && (
                                  <div className="border-t border-line px-4 py-4 space-y-4">
                                    {r2Alerts.length > 0 && (
                                      <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 space-y-2 text-xs">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-bold text-rose-900">Round 2 Proctoring Alerts</span>
                                          <span className="rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-[10px] font-bold">
                                            {r2Alerts.length} Alert{r2Alerts.length === 1 ? "" : "s"}
                                          </span>
                                        </div>
                                        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                                          {r2Alerts.map((log, idx) => (
                                            <div key={idx} className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-white px-3 py-2">
                                              <div className="font-semibold text-ink">
                                                #{log.incidentNumber || idx + 1} · {log.description || log.eventType || "Proctoring Alert"}
                                              </div>
                                              <span className="shrink-0 text-[10px] font-mono text-ink-muted">
                                                {log.at ? new Date(log.at).toLocaleTimeString() : ""}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                    {r2Questions.length > 0 ? (
                                      <div className="space-y-2">
                                        <h5 className="text-xs font-bold text-ink">Assigned Live Task Questions</h5>
                                        {r2Questions.map((q, idx) => (
                                          <div key={q.id || idx} className="rounded-xl border border-line bg-white p-3 text-xs space-y-1.5">
                                            <div className="flex items-start justify-between gap-2">
                                              <strong className="text-ink">{idx + 1}. {q.title}</strong>
                                              {(q.skillTag || q.difficulty) && (
                                                <span className="shrink-0 rounded bg-canvas px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                                                  {[q.skillTag, q.difficulty].filter(Boolean).join(" · ")}
                                                </span>
                                              )}
                                            </div>
                                            <p className="text-ink-2 whitespace-pre-line">{q.prompt}</p>
                                            {typeof q.answer === "string" && (
                                              <p className="border-t border-line-soft pt-1.5 text-ink">
                                                <span className="font-semibold text-ink-muted">Answer: </span>
                                                {q.answer.trim() ? q.answer : "Not answered yet"}
                                              </p>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <p className="text-xs text-ink-muted">No Round 2 questions attached yet.</p>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* ROUND 3 COMPLETION: ONLY VISIBLE AFTER ROUND 3 INTERVIEW HAS ENDED */}
                          {(() => {
                            const stageUpperR3 = String(activeReviewApp.stage || "").toUpperCase();
                            const hasCompletedRound3Interview = interviews.some(
                              (i: any) =>
                                (i.candidateId === activeReviewApp.id ||
                                  i.candidateName?.toLowerCase() === activeReviewApp.candidateName?.toLowerCase() ||
                                  (i.candidateEmail &&
                                    i.candidateEmail.toLowerCase() === activeReviewApp.email?.toLowerCase())) &&
                                ((i.roundNumber || 1) >= 3 ||
                                  /\b(round\s*3|final|hr\s*round|hiring\s*manager)\b/i.test(i.roundName || "")) &&
                                i.status === "COMPLETED"
                            );
                            const isRound3Ended = Boolean(
                              stageUpperR3 !== "REJECTED" &&
                              (
                                ["OFFER", "ONBOARDING", "HIRED", "COMPLETED"].includes(stageUpperR3) ||
                                (["INTERVIEW", "ROUND_3"].includes(stageUpperR3) &&
                                  (Boolean((activeReviewApp as any).round3Completed) || hasCompletedRound3Interview))
                              )
                            );
                            if (!isRound3Ended) return null;
                            return (
                              <div className="rounded-xl border border-line bg-white">
                                <button
                                  type="button"
                                  onClick={() => setReviewRound3Open((v) => !v)}
                                  className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left"
                                  aria-expanded={reviewRound3Open}
                                >
                                  <div className="flex items-center gap-2.5">
                                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold text-xs">
                                      R3
                                    </span>
                                    <div>
                                      <h4 className="text-sm font-bold text-ink">
                                        Offer &amp; CTC
                                      </h4>
                                      <span className="text-xs text-ink-muted">
                                        {(() => {
                                          const liveOffer = (activeReviewApp as { offer?: { annualCtc?: number | null; status?: string | null } | null }).offer;
                                          return liveOffer?.annualCtc
                                            ? `CTC: ${Number(liveOffer.annualCtc).toLocaleString()} · ${String(liveOffer.status || "DRAFT").replace(/_/g, " ")}`
                                            : "Managed in Offers & Onboarding";
                                        })()}
                                      </span>
                                    </div>
                                  </div>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveReviewApp(null);
                                      switchTab("offers");
                                    }}
                                  >
                                    Open in Offers &amp; Onboarding →
                                  </Button>
                                </button>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })()}

                    {activeTab === "candidates" && !activeReviewApp && (
                      <div className="space-y-5">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <h1 className="text-[26px] font-bold tracking-tight text-ink md:text-[28px]">Candidates</h1>
                            <p className="mt-0.5 text-sm text-ink-muted">
                              Application status and screening scores
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setNewJobOpen(true)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#007EA7] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:shadow-lg hover:shadow-[#007EA7]/30 hover:-translate-y-0.5 transition-all cursor-pointer"
                          >
                            <Plus size={16} />
                            Create role
                          </button>
                        </div>

                        {/* Search and Filters Bar */}
                        <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
                          <div className="grid grid-cols-1 gap-3 md:grid-cols-[2fr_1fr_1fr]">
                            <div className="relative">
                              <input
                                type="search"
                                placeholder="Search by name or email"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-[#007EA7] focus:outline-none"
                              />
                              <Search size={14} className="absolute left-3 top-3 text-ink-muted" />
                            </div>

                            <select
                              value={candidateJobFilter}
                              onChange={(e) => setCandidateJobFilter(e.target.value)}
                              className="h-10 rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink focus:border-[#007EA7] focus:outline-none"
                            >
                              <option value="ALL">All jobs</option>
                              {Array.from(new Set(jobs.map((j) => j.title).filter(Boolean))).map((jTitle) => (
                                <option key={jTitle} value={jTitle}>
                                  {jTitle}
                                </option>
                              ))}
                            </select>

                            <select
                              value={roundFilter}
                              onChange={(e) => setRoundFilter(e.target.value)}
                              aria-label="Filter by current round"
                              className="h-10 rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink focus:border-[#007EA7] focus:outline-none"
                            >
                              <option value="ALL">All rounds</option>
                              <option value="1">First round</option>
                              <option value="2">Second round</option>
                              <option value="3">Final round</option>
                            </select>

                          </div>
                          {dummyEditStaff &&
                            createPortal(
                              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                                <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[340px]">
                                  <div className="w-56 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                                    <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-[#007EA7] mb-4">
                                      <Users size={18} />
                                    </div>
                                    <h3 className="text-lg font-bold text-ink">Edit team member</h3>
                                    <p className="text-xs text-ink-muted mt-1">Editing {dummyEditStaff.name}</p>
                                  </div>
                                  <div className="flex-1 p-6 flex flex-col justify-between gap-4">
                                    <div className="space-y-4 text-xs">
                                      <div className="grid grid-cols-2 gap-3">
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Full name</label>
                                          <input
                                            type="text"
                                            value={dummyEditStaff.name}
                                            onChange={(e) => setDummyEditStaff((p) => (p ? { ...p, name: e.target.value } : p))}
                                            className="w-full rounded-lg border-2 border-ink px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Email address</label>
                                          <input
                                            type="email"
                                            value={dummyEditStaff.email}
                                            readOnly
                                            className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-ink-muted focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Role</label>
                                          <select
                                            value={dummyEditStaff.role}
                                            onChange={(e) => setDummyEditStaff((p) => (p ? { ...p, role: e.target.value } : p))}
                                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-ink focus:outline-none"
                                          >
                                            <option value="ADMIN">Admin</option>
                                            <option value="RECRUITER">Recruiter</option>
                                            <option value="HIRING_MANAGER">Hiring manager</option>
                                            <option value="INTERVIEWER">Interviewer</option>
                                          </select>
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Title / designation</label>
                                          <input
                                            type="text"
                                            value={dummyEditStaff.title}
                                            onChange={(e) => setDummyEditStaff((p) => (p ? { ...p, title: e.target.value } : p))}
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                      </div>
                                      <div>
                                        <label className="block font-semibold text-ink mb-1.5">New password (optional)</label>
                                        <div className="relative">
                                          <input
                                            type={dummyEditShowPw ? "text" : "password"}
                                            placeholder=""
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-14 text-xs text-ink focus:outline-none"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => setDummyEditShowPw((v) => !v)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#007EA7] cursor-pointer"
                                          >
                                            {dummyEditShowPw ? "Hide" : "Show"}
                                          </button>
                                        </div>
                                        <p className="text-[11px] text-ink-muted mt-1">
                                          Leave blank to keep their current password
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-end gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() => setDummyEditStaff(null)}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDummyEditStaff(null)}
                                        className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>,
                              document.body,
                            )}
                          {dummyDeleteStaff &&
                            createPortal(
                              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                                <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[200px]">
                                  <div className="w-52 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                                    <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-rose-600 mb-4">
                                      <Trash size={16} />
                                    </div>
                                    <h3 className="text-lg font-bold text-ink">Delete member?</h3>
                                  </div>
                                  <div className="flex-1 p-6 flex flex-col justify-between gap-5">
                                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3.5 flex items-start gap-2.5 text-xs text-rose-700">
                                      <span className="shrink-0 font-bold">⚠</span>
                                      <span>
                                        Are you sure you want to remove team member &quot;{dummyDeleteStaff.name}&quot; (
                                        {dummyDeleteStaff.role}) from the hiring team?
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-end gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() => setDummyDeleteStaff(null)}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDummyDeleteStaff(null)}
                                        className="rounded-lg bg-[#BE1E3C] hover:bg-rose-800 px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                      >
                                        Delete member
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>,
                              document.body,
                            )}
                          {dummyInviteOpen &&
                            createPortal(
                              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                                <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[340px]">
                                  <div className="w-56 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                                    <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-[#007EA7] mb-4">
                                      <Users size={18} />
                                    </div>
                                    <h3 className="text-lg font-bold text-ink">Add team member</h3>
                                    <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                                      They sign in with your organisation&apos;s secure login.
                                    </p>
                                  </div>
                                  <div className="flex-1 p-6 flex flex-col justify-between gap-4">
                                    <div className="space-y-4 text-xs">
                                      <div className="grid grid-cols-2 gap-3">
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Full name</label>
                                          <input
                                            type="text"
                                            placeholder="e.g. Priya Sharma"
                                            className="w-full rounded-lg border-2 border-ink px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Email address</label>
                                          <input
                                            type="email"
                                            placeholder="name@company.com"
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Role</label>
                                          <select
                                            defaultValue="RECRUITER"
                                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-ink focus:outline-none"
                                          >
                                            <option value="ADMIN">Admin</option>
                                            <option value="RECRUITER">Recruiter</option>
                                            <option value="HIRING_MANAGER">Hiring manager</option>
                                            <option value="INTERVIEWER">Interviewer</option>
                                          </select>
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Title / designation</label>
                                          <input
                                            type="text"
                                            placeholder="e.g. Senior Tech Recruiter"
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                      </div>
                                      <div>
                                        <label className="block font-semibold text-ink mb-1.5">Password (optional)</label>
                                        <div className="relative">
                                          <input
                                            type={dummyInviteShowPw ? "text" : "password"}
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-14 text-xs text-ink focus:outline-none"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => setDummyInviteShowPw((v) => !v)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#007EA7] cursor-pointer"
                                          >
                                            {dummyInviteShowPw ? "Hide" : "Show"}
                                          </button>
                                        </div>
                                        <p className="text-[11px] text-ink-muted mt-1">
                                          Leave blank to let them set one on first login.
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-end gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() => setDummyInviteOpen(false)}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDummyInviteOpen(false)}
                                        className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                      >
                                        Add member
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>,
                              document.body,
                            )}
                        </div>

                        {/* Candidates Table */}
                        <Card className="overflow-hidden p-0">
                          {filteredApps.length === 0 ? (
                            <div className="p-12 text-center space-y-2">
                              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-canvas text-ink-muted">
                                <Users size={24} />
                              </div>
                              <h3 className="text-sm font-bold text-ink">No candidates found</h3>
                              <p className="text-xs text-ink-muted max-w-sm mx-auto">
                                {searchQuery || stageFilter !== "ALL" || candidateJobFilter !== "ALL"
                                  ? "No matches for these filters."
                                  : "Candidates will appear here when they apply."}
                              </p>
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead>
                                  <tr className="border-b border-line bg-white text-[12px] font-semibold text-ink-muted">
                                    <th className="py-3.5 pl-6 pr-4">Candidate</th>
                                    <th className="py-3.5 px-4">Job</th>
                                    <th className="py-3.5 px-4">AI score</th>
                                    <th className="py-3.5 px-4">Stage</th>
                                    <th className="py-3.5 px-4">Next step</th>
                                    <th className="py-3.5 pr-6 text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-line-soft stagger">
                                  {filteredApps.slice((candPage - 1) * 8, candPage * 8).map((app) => (
                                    <tr
                                      key={app.id}
                                      className="hover:bg-canvas/50 transition-colors cursor-pointer group"
                                      onClick={() => setActiveReviewApp(app)}
                                    >
                                      <td className="py-3.5 pl-6 pr-4">
                                        <div className="min-w-0">
                                          <span className="font-bold text-ink block truncate group-hover:text-[#007EA7] transition-colors">
                                            {app.candidateName || app.email.split("@")[0]}
                                          </span>
                                          <span className="text-[11px] text-ink-muted truncate block">
                                            {app.email}
                                          </span>
                                        </div>
                                      </td>
                                      <td className="py-3.5 px-4">
                                        <span className="font-medium text-ink block">{app.jobTitle}</span>
                                        <span className="text-[11px] text-ink-muted block">
                                          {app.department || app.experience || "—"}
                                        </span>
                                      </td>
                                      <td className="py-3.5 px-4 whitespace-nowrap">
                                        <span className="font-bold text-ink">{app.score ?? 0}</span>
                                        <span className="text-ink-muted">/100</span>
                                      </td>
                                      <td className="py-3.5 px-4 text-xs font-medium text-ink whitespace-nowrap">
                                        {(() => {
                                          const s = (app.stage || "Applied").replace(/_/g, " ").toLowerCase();
                                          return s.charAt(0).toUpperCase() + s.slice(1);
                                        })()}
                                      </td>
                                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                                        <div className="flex items-center gap-2">
                                          <CandidateActionMenu
                                            result={actionsFor(app)}
                                            busy={actionBusyId === app.id}
                                            onPick={(action) => handleCandidateAction(app, action)}
                                          />
                                          {app.stage === "IN_REVIEW" && (
                                            <button
                                              type="button"
                                              onClick={() => void handleSendScreeningTest(app)}
                                              className="rounded-lg bg-brand hover:opacity-90 text-white text-[11px] font-semibold px-2.5 py-1 transition-colors cursor-pointer whitespace-nowrap"
                                              title="Send test"
                                            >
                                              {app.screeningTestSent ? "Resend Test" : "Send Screening"}
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                      <td className="py-3.5 pr-6 text-right" onClick={(e) => e.stopPropagation()}>
                                        <div className="flex items-center justify-end gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => setActiveReviewApp(app)}
                                            aria-label={`Review ${app.candidateName || app.email}`}
                                            title="Review"
                                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-[#007EA7] hover:bg-[#E6F4F9] hover:border-[#007EA7] transition-colors cursor-pointer"
                                          >
                                            <Eye size={15} />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleOpenEditCandidate(app)}
                                            aria-label={`Edit ${app.candidateName || app.email}`}
                                            title="Edit candidate"
                                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-[#007EA7] hover:bg-[#E6F4F9] hover:border-[#007EA7] transition-colors cursor-pointer"
                                          >
                                            <Pencil size={14} />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => requestDeleteCandidate(app)}
                                            aria-label={`Delete ${app.candidateName || app.email}`}
                                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 transition-colors"
                                            title="Delete"
                                          >
                                            <Trash size={13} />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                          {filteredApps.length > 8 && (() => {
                            const totalPages = Math.ceil(filteredApps.length / 8);
                            const safePage = Math.min(candPage, totalPages);
                            return (
                              <div className="flex items-center justify-between border-t border-line bg-canvas/30 px-6 py-3 text-xs">
                                <span className="text-ink-muted">
                                  Page <strong className="text-ink">{safePage}</strong> of <strong className="text-ink">{totalPages}</strong>
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={safePage <= 1}
                                    onClick={() => setCandPage((p) => Math.max(1, p - 1))}
                                    className="rounded-lg border border-line bg-white px-3 py-1 font-semibold text-ink hover:border-brand disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                  >
                                    Prev
                                  </button>
                                  <button
                                    type="button"
                                    disabled={safePage >= totalPages}
                                    onClick={() => setCandPage((p) => Math.min(totalPages, p + 1))}
                                    className="rounded-lg border border-line bg-white px-3 py-1 font-semibold text-ink hover:border-brand disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                  >
                                    Next
                                  </button>
                                </div>
                              </div>
                            );
                          })()}
                        </Card>
                      </div>
                    )}

                    {/* TAB 3: JOBS */}
                    {activeTab === "jobs" && (
                      <div className="space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <h1 className="text-2xl font-bold tracking-tight text-ink md:text-[28px]">Jobs</h1>
                            <p className="mt-0.5 text-sm text-ink-muted">
                              Manage job listings
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {hasDraftLoaded && (newJobDesc || newJobTitle) && (
                              <button
                                type="button"
                                onClick={() => setIsJdEditorOpen(true)}
                                className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition-colors shadow-xs"
                                title="Resume draft"
                              >
                                <span>✏️</span>
                                <span>Resume Draft ({newJobTitle || "Requisition"})</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setNewJobOpen(true)}
                              className="inline-flex items-center gap-2 rounded-lg bg-[#007EA7] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:shadow-lg hover:shadow-[#007EA7]/30 hover:-translate-y-0.5 transition-all cursor-pointer"
                            >
                              <Plus size={16} />
                              Create role
                            </button>
                          </div>
                          {dummyEditStaff &&
                            createPortal(
                              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                                <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[340px]">
                                  <div className="w-56 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                                    <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-[#007EA7] mb-4">
                                      <Users size={18} />
                                    </div>
                                    <h3 className="text-lg font-bold text-ink">Edit team member</h3>
                                    <p className="text-xs text-ink-muted mt-1">Editing {dummyEditStaff.name}</p>
                                  </div>
                                  <div className="flex-1 p-6 flex flex-col justify-between gap-4">
                                    <div className="space-y-4 text-xs">
                                      <div className="grid grid-cols-2 gap-3">
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Full name</label>
                                          <input
                                            type="text"
                                            value={dummyEditStaff.name}
                                            onChange={(e) => setDummyEditStaff((p) => (p ? { ...p, name: e.target.value } : p))}
                                            className="w-full rounded-lg border-2 border-ink px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Email address</label>
                                          <input
                                            type="email"
                                            value={dummyEditStaff.email}
                                            readOnly
                                            className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-ink-muted focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Role</label>
                                          <select
                                            value={dummyEditStaff.role}
                                            onChange={(e) => setDummyEditStaff((p) => (p ? { ...p, role: e.target.value } : p))}
                                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-ink focus:outline-none"
                                          >
                                            <option value="ADMIN">Admin</option>
                                            <option value="RECRUITER">Recruiter</option>
                                            <option value="HIRING_MANAGER">Hiring manager</option>
                                            <option value="INTERVIEWER">Interviewer</option>
                                          </select>
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Title / designation</label>
                                          <input
                                            type="text"
                                            value={dummyEditStaff.title}
                                            onChange={(e) => setDummyEditStaff((p) => (p ? { ...p, title: e.target.value } : p))}
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                      </div>
                                      <div>
                                        <label className="block font-semibold text-ink mb-1.5">New password (optional)</label>
                                        <div className="relative">
                                          <input
                                            type={dummyEditShowPw ? "text" : "password"}
                                            placeholder=""
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-14 text-xs text-ink focus:outline-none"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => setDummyEditShowPw((v) => !v)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#007EA7] cursor-pointer"
                                          >
                                            {dummyEditShowPw ? "Hide" : "Show"}
                                          </button>
                                        </div>
                                        <p className="text-[11px] text-ink-muted mt-1">
                                          Leave blank to keep their current password
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-end gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() => setDummyEditStaff(null)}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDummyEditStaff(null)}
                                        className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>,
                              document.body,
                            )}
                          {dummyDeleteStaff &&
                            createPortal(
                              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                                <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[200px]">
                                  <div className="w-52 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                                    <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-rose-600 mb-4">
                                      <Trash size={16} />
                                    </div>
                                    <h3 className="text-lg font-bold text-ink">Delete member?</h3>
                                  </div>
                                  <div className="flex-1 p-6 flex flex-col justify-between gap-5">
                                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3.5 flex items-start gap-2.5 text-xs text-rose-700">
                                      <span className="shrink-0 font-bold">⚠</span>
                                      <span>
                                        Are you sure you want to remove team member &quot;{dummyDeleteStaff.name}&quot; (
                                        {dummyDeleteStaff.role}) from the hiring team?
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-end gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() => setDummyDeleteStaff(null)}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDummyDeleteStaff(null)}
                                        className="rounded-lg bg-[#BE1E3C] hover:bg-rose-800 px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                      >
                                        Delete member
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>,
                              document.body,
                            )}
                          {dummyInviteOpen &&
                            createPortal(
                              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                                <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[340px]">
                                  <div className="w-56 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                                    <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-[#007EA7] mb-4">
                                      <Users size={18} />
                                    </div>
                                    <h3 className="text-lg font-bold text-ink">Add team member</h3>
                                    <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                                      They sign in with your organisation&apos;s secure login.
                                    </p>
                                  </div>
                                  <div className="flex-1 p-6 flex flex-col justify-between gap-4">
                                    <div className="space-y-4 text-xs">
                                      <div className="grid grid-cols-2 gap-3">
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Full name</label>
                                          <input
                                            type="text"
                                            placeholder="e.g. Priya Sharma"
                                            className="w-full rounded-lg border-2 border-ink px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Email address</label>
                                          <input
                                            type="email"
                                            placeholder="name@company.com"
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Role</label>
                                          <select
                                            defaultValue="RECRUITER"
                                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-ink focus:outline-none"
                                          >
                                            <option value="ADMIN">Admin</option>
                                            <option value="RECRUITER">Recruiter</option>
                                            <option value="HIRING_MANAGER">Hiring manager</option>
                                            <option value="INTERVIEWER">Interviewer</option>
                                          </select>
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Title / designation</label>
                                          <input
                                            type="text"
                                            placeholder="e.g. Senior Tech Recruiter"
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                      </div>
                                      <div>
                                        <label className="block font-semibold text-ink mb-1.5">Password (optional)</label>
                                        <div className="relative">
                                          <input
                                            type={dummyInviteShowPw ? "text" : "password"}
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-14 text-xs text-ink focus:outline-none"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => setDummyInviteShowPw((v) => !v)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#007EA7] cursor-pointer"
                                          >
                                            {dummyInviteShowPw ? "Hide" : "Show"}
                                          </button>
                                        </div>
                                        <p className="text-[11px] text-ink-muted mt-1">
                                          Leave blank to let them set one on first login.
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-end gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() => setDummyInviteOpen(false)}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDummyInviteOpen(false)}
                                        className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                      >
                                        Add member
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>,
                              document.body,
                            )}
                        </div>

                        {(() => {
                          const filteredJobs = jobs;
                          if (jobs.length === 0) {
                            return (
                              <div className="rounded-2xl border border-dashed border-line bg-white p-12 text-center space-y-3">
                                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-canvas text-ink-muted">
                                  <Briefcase size={24} />
                                </div>
                                <div className="space-y-1">
                                  <h3 className="text-sm font-bold text-ink">No Job Openings Posted</h3>
                                  <p className="text-xs text-ink-muted max-w-sm mx-auto">No job listings yet.</p>
                                </div>
                              </div>
                            );
                          }
                          return (
                            <Card className="overflow-hidden p-0">
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                  <thead>
                                    <tr className="border-b border-line bg-white text-[12px] font-semibold text-ink-muted">
                                      <th className="py-3.5 pl-6 pr-4">Job</th>
                                      <th className="py-3.5 px-4">Status</th>
                                      <th className="py-3.5 px-4 text-right">Applicants</th>
                                      <th className="py-3.5 pr-6 text-right">Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-line-soft stagger">
                                    {filteredJobs.slice((jobsPage - 1) * 8, jobsPage * 8).map((j) => {
                                      const isOpen = String(j.status || "").toUpperCase() === "OPEN";
                                      return (
                                        <tr
                                          key={j.id}
                                          onClick={() => setViewJobModal(j)}
                                          className="hover:bg-canvas/50 transition-colors cursor-pointer group"
                                        >
                                          <td className="py-4 pl-6 pr-4">
                                            <span className="font-bold text-sm text-ink block group-hover:text-brand transition-colors">
                                              {j.title}
                                            </span>
                                            <span className="text-[11px] text-ink-muted block mt-0.5">
                                              {[j.department || "Engineering", j.location || "Remote"].filter(Boolean).join(" • ")}
                                            </span>
                                          </td>
                                          <td className="py-4 px-4">
                                            <span
                                              className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${isOpen
                                                ? "bg-emerald-50 text-emerald-700"
                                                : "bg-amber-50 text-amber-800"
                                                }`}
                                            >
                                              {isOpen ? "Published" : j.status}
                                            </span>
                                          </td>
                                          <td className="py-4 px-4 text-right font-semibold text-ink tabular-nums">
                                            {j.applicantCount}
                                          </td>
                                          <td className="py-4 pr-6 text-right" onClick={(e) => e.stopPropagation()}>
                                            <div className="flex items-center justify-end gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() => setViewJobModal(j)}
                                                aria-label={`View ${j.title}`}
                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-[#007EA7] hover:bg-[#E6F4F9] hover:border-[#007EA7] transition-colors cursor-pointer"
                                                title="View"
                                              >
                                                <Eye size={15} />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleOpenEditJob(j)}
                                                aria-label={`Edit ${j.title}`}
                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-[#007EA7] hover:bg-[#E6F4F9] hover:border-[#007EA7] transition-colors cursor-pointer"
                                                title="Edit"
                                              >
                                                <Pencil size={15} />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleCopyJobLink(j)}
                                                aria-label={copiedJobId === j.id ? "Copied application link" : `Copy application link for ${j.title}`}
                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-[#007EA7] hover:bg-[#E6F4F9] hover:border-[#007EA7] transition-colors cursor-pointer"
                                                title={copiedJobId === j.id ? "Copied" : "Copy"}
                                              >
                                                {copiedJobId === j.id ? <Check size={15} /> : <Copy size={15} />}
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleShareJob(j)}
                                                aria-label={`Share ${j.title}`}
                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-[#007EA7] hover:bg-[#E6F4F9] hover:border-[#007EA7] transition-colors cursor-pointer"
                                                title="Share"
                                              >
                                                <Share size={15} />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => requestDeleteJob(j)}
                                                aria-label={`Delete ${j.title}`}
                                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 transition-colors cursor-pointer"
                                                title="Delete"
                                              >
                                                <Trash size={15} />
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                              {filteredJobs.length > 8 && (() => {
                                const totalPages = Math.ceil(filteredJobs.length / 8);
                                const safePage = Math.min(jobsPage, totalPages);
                                return (
                                  <div className="flex items-center justify-between border-t border-line bg-canvas/30 px-6 py-3 text-xs">
                                    <span className="text-ink-muted">
                                      Page <strong className="text-ink">{safePage}</strong> of <strong className="text-ink">{totalPages}</strong>
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={safePage <= 1}
                                        onClick={() => setJobsPage((p) => Math.max(1, p - 1))}
                                        className="rounded-lg border border-line bg-white px-3 py-1 font-semibold text-ink hover:border-brand disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                      >
                                        Prev
                                      </button>
                                      <button
                                        type="button"
                                        disabled={safePage >= totalPages}
                                        onClick={() => setJobsPage((p) => Math.min(totalPages, p + 1))}
                                        className="rounded-lg border border-line bg-white px-3 py-1 font-semibold text-ink hover:border-brand disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                      >
                                        Next
                                      </button>
                                    </div>
                                  </div>
                                );
                              })()}
                            </Card>
                          );
                        })()}
                      </div>
                    )}

                    {/* TAB 4: ASSESSMENTS */}
                    {(activeTab === "assessments" || visitedTabs.has("assessments")) && (
                      <div className={activeTab === "assessments" ? "w-full space-y-5" : "hidden"}>
                        {/* ASSESSMENT ROUNDS STUDIO */}
                        <div>
                          <AssessmentRoundsStudio jobs={jobs} applications={applications} tenant={tenant} />
                        </div>



                        {/* SUBTAB 2: INVITES & EXPIRY TRACKER */}
                        {assessmentSubTab === "INVITES" && (
                          <Card className="overflow-hidden p-0">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr className="border-b border-line bg-canvas/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                                  <th className="py-3.5 pl-6 pr-4">Candidate</th>
                                  <th className="py-3.5 px-4">Assessment Challenge</th>
                                  <th className="py-3.5 px-4">3-Day Deadline Expiry</th>
                                  <th className="py-3.5 px-4">Pre-Check System Test</th>
                                  <th className="py-3.5 pr-6 text-right">Invite Link</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line-soft stagger">
                                {assessmentSessions.map((session) => (
                                  <tr key={session.id} className="hover:bg-canvas/40 transition-colors">
                                    <td className="py-3.5 pl-6 pr-4 font-bold text-ink">
                                      {session.candidateName}
                                      <span className="block font-normal text-ink-muted text-[11px]">{session.jobTitle || "Assessment"}</span>
                                    </td>
                                    <td className="py-3.5 px-4 font-medium text-ink">
                                      {session.assessmentTitle}
                                      <span className="block text-ink-muted text-[11px]">{session.durationMins || 60} minutes</span>
                                    </td>
                                    <td className="py-3.5 px-4 font-semibold text-amber-700">
                                      {session.expiresIn || "Active"}
                                    </td>
                                    <td className="py-3.5 px-4">
                                      <div className="flex items-center gap-1.5 text-[11px]">
                                        <span className="text-emerald-700 font-semibold" title="Webcam, screen share & audio passed">
                                          Consent ✓ • Cam ✓ • Screen ✓
                                        </span>
                                        <span className="text-ink-muted">• {session.systemTest?.networkLatency ?? "24ms"}</span>
                                      </div>
                                    </td>
                                    <td className="py-3.5 pr-6 text-right">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          alert(`Secure candidate exam link copied: ${window.location.origin}/exam/${session.id}`);
                                        }}
                                        className="font-semibold text-brand hover:underline"
                                      >
                                        Copy Link →
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </Card>
                        )}

                        {/* SUBTAB 3: TEMPLATES LIBRARY */}
                        {assessmentSubTab === "TEMPLATES" && (
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            {[
                              {
                                title: "Senior Full-Stack & Architecture Challenge",
                                mins: 60,
                                questions: 15,
                                pass: 70,
                                proctored: true,
                                mode: "Web Proctored",
                                signals: "Webcam + Screen + Telemetry",
                              },
                              {
                                title: "Distributed Systems & DB Design Quiz",
                                mins: 45,
                                questions: 10,
                                pass: 65,
                                proctored: true,
                                mode: "Standard Web",
                                signals: "Face Tracking + Autosave",
                              },
                              {
                                title: "AI Strategy & Rubric Assessment",
                                mins: 40,
                                questions: 12,
                                pass: 75,
                                proctored: true,
                                mode: "Standard Web",
                                signals: "Continuous Telemetry",
                              },
                            ].map((tpl) => (
                              <Card key={tpl.title} className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <Shield size={20} className="text-brand" />
                                  <Pill tone={tpl.proctored ? "teal" : "gray"}>
                                    {tpl.proctored ? "Proctored" : "Standard"}
                                  </Pill>
                                </div>
                                <h3 className="text-sm font-bold text-ink">{tpl.title}</h3>
                                <p className="text-xs text-ink-muted">Mode: {tpl.mode} • {tpl.signals}</p>
                                <div className="flex items-center gap-3 text-xs text-ink-muted border-t border-line pt-2">
                                  <span>{tpl.questions} Questions</span>
                                  <span>•</span>
                                  <span>{tpl.mins} Mins</span>
                                  <span>•</span>
                                  <span>Pass: {tpl.pass}%</span>
                                </div>
                              </Card>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* TAB: INTERVIEWS */}
                    {(activeTab === "interviews" || visitedTabs.has("interviews")) && (
                      <div className={activeTab === "interviews" ? "space-y-8" : "hidden"}>
                        <InterviewsModule
                          jobs={jobs}
                          applications={applications}
                          interviews={interviews}
                          onUpdateApplications={setApplications}
                          tenant={tenant}
                          currentAdmin={loggedInAdmin}
                          onNavigateToOffer={(candidateId) => {
                            if (sessionStorage.getItem("bh_open_offer_candidate_id")) {
                              switchTab("offers");
                              return;
                            }
                            const target = applications.find(
                              (a) => a.id === candidateId || a.candidateName === candidateId
                            );
                            if (target) {
                              setOfferApp(target);
                              setOfferModalOpen(true);
                            } else {
                              switchTab("offers");
                            }
                          }}
                        />
                      </div>
                    )}

                    {/* TAB: INTERVIEW SLOTS MODULE */}
                    {(activeTab === "interviewSlots" || visitedTabs.has("interviewSlots")) && (
                      <div className={activeTab === "interviewSlots" ? "block" : "hidden"}>
                        <RoundSlotsModule tenantSlug={tenantSlug} />
                      </div>
                    )}

                    {/* TAB: BRUTALLY SCORE MODULE */}
                    {(activeTab === "brutallyScore" || visitedTabs.has("brutallyScore")) && (
                      <div className={activeTab === "brutallyScore" ? "block" : "hidden"}>
                        <BrutallyScoreModule jobs={jobs} tenant={tenant} applications={applications} />
                      </div>
                    )}

                    {/* TAB: OFFERS MODULE */}
                    {(activeTab === "offers" || visitedTabs.has("offers")) && (
                      <div className={activeTab === "offers" ? "block" : "hidden"}>
                        <OffersPipelineModule tenant={tenant} onNavigateToDocuments={() => switchTab("documents")} />
                      </div>
                    )}

                    {/* TAB: DOCUMENT CHECKLIST & VERIFICATION */}
                    {(activeTab === "documents" || visitedTabs.has("documents")) && (
                      <div className={activeTab === "documents" ? "block" : "hidden"}>
                        <DocumentChecklistModule
                          tenant={tenant}
                          onNavigateToOnboarding={() => switchTab("onboarding")}
                        />
                      </div>
                    )}

                    {/* TAB: ONBOARDING MODULE */}
                    {(activeTab === "onboarding" || visitedTabs.has("onboarding")) && (
                      <div className={activeTab === "onboarding" ? "block" : "hidden"}>
                        <OnboardingModule
                          applications={applications}
                          jobs={jobs}
                          tenant={tenant}
                          onNavigateToOffers={() => switchTab("offers")}
                          onNavigateToPayroll={() => switchTab("payroll")}
                        />
                      </div>
                    )}

                    {/* TAB: HR PAYROLL MODULE */}
                    {(activeTab === "payroll" || visitedTabs.has("payroll")) && (
                      <div className={activeTab === "payroll" ? "block" : "hidden"}>
                        <PayrollModule tenant={tenant} />
                      </div>
                    )}

                    {/* TAB: API & CAREERS INTEGRATION */}
                    {(activeTab === "integrations" || visitedTabs.has("integrations")) && (
                      <div className={activeTab === "integrations" ? "block" : "hidden"}>
                        <CareerApiIntegrationPanel
                          tenant={tenant}
                          jobs={jobs}
                          onOpenJobs={() => switchTab("jobs")}
                        />
                      </div>
                    )}

                    {/* TAB 5: STAFF */}
                    {activeTab === "staff" && canManageTeam && (() => {
                      const rows = staff.map((s) => ({
                        id: s.id,
                        name: s.name,
                        title: s.title,
                        email: s.email,
                        role: s.role,
                        isSelf: s.email.trim().toLowerCase() === loggedInAdmin.email.trim().toLowerCase(),
                      }));
                      const adminCount = rows.filter((r) => r.role === "ADMIN").length;
                      const recruiterCount = rows.filter((r) => r.role === "RECRUITER").length;
                      const hmCount = rows.filter((r) => (r.role as string) === "HIRING_MANAGER").length;
                      const interviewerCount = rows.filter((r) => (r.role as string) === "INTERVIEWER").length;
                      const visibleRows = rows.filter((r) => {
                        const matchesRole = staffRoleFilter === "ALL" || (r.role as string) === staffRoleFilter;
                        const q = staffSearch.trim().toLowerCase();
                        const matchesSearch =
                          !q ||
                          r.name.toLowerCase().includes(q) ||
                          r.email.toLowerCase().includes(q) ||
                          r.title.toLowerCase().includes(q);
                        return matchesRole && matchesSearch;
                      });

                      return (
                        <div className="space-y-5">
                          <div className="flex items-center justify-between gap-4">
                            <div>
                              <h1 className="text-2xl font-bold tracking-tight text-ink">Team &amp; Hiring Staff</h1>
                              <p className="text-sm text-ink-muted">Manage recruiters, hiring managers, and interviewers.</p>
                            </div>
                            {loggedInAdmin.role === "ADMIN" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDummyInviteShowPw(false);
                                  setDummyInviteOpen(true);
                                }}
                                className="rounded-xl bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                              >
                                + Invite member
                              </button>
                            )}
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-200/60 p-1">
                              {[
                                { id: "ALL" as const, label: "All", count: rows.length },
                                { id: "ADMIN" as const, label: "Admins", count: adminCount },
                                { id: "RECRUITER" as const, label: "Recruiters", count: recruiterCount },
                                { id: "HIRING_MANAGER" as const, label: "Hiring managers", count: hmCount },
                                { id: "INTERVIEWER" as const, label: "Interviewers", count: interviewerCount },
                              ].map((p) => {
                                const active = staffRoleFilter === p.id;
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setStaffRoleFilter(p.id)}
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                      active ? "bg-[#007EA7] text-white shadow-sm" : "text-ink-muted hover:text-ink"
                                    }`}
                                  >
                                    <span>{p.label}</span>
                                    <span
                                      className={`inline-flex items-center justify-center min-w-[18px] rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                        active ? "bg-white text-[#007EA7]" : "bg-white text-ink-muted"
                                      }`}
                                    >
                                      {p.count}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>

                            <input
                              type="text"
                              placeholder="Search name, email or title..."
                              value={staffSearch}
                              onChange={(e) => setStaffSearch(e.target.value)}
                              className="w-full sm:w-64 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#007EA7] focus:outline-none"
                            />
                          </div>

                          <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 shadow-sm">
                            {visibleRows.length === 0 ? (
                              <div className="px-5 py-8 text-center text-xs text-ink-muted">
                                No team members match this filter.
                              </div>
                            ) : (
                              visibleRows.map((s) => (
                              <div key={s.id} className="px-5 py-4 flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <div className="relative shrink-0">
                                    <div className="w-10 h-10 rounded-full bg-[#0B1B48] text-white flex items-center justify-center text-xs font-bold">
                                      {s.name[0]?.toUpperCase() ?? "U"}
                                    </div>
                                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-sm text-ink truncate">{s.name}</span>
                                      {s.isSelf && <span className="text-xs text-ink-muted">You</span>}
                                    </div>
                                    <p className="text-xs text-ink-muted truncate">
                                      {s.title} · {s.email}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2.5 shrink-0">
                                  <span
                                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                                      s.role === "ADMIN"
                                        ? "bg-amber-50 text-amber-800"
                                        : "bg-[#EBF6FA] text-[#007EA7]"
                                    }`}
                                  >
                                    {s.role === "ADMIN" ? "Admin" : s.role === "RECRUITER" ? "Recruiter" : s.role}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const real = staff.find((st) => st.id === s.id);
                                      if (real) {
                                        handleOpenEditStaff(real);
                                      } else {
                                        setDummyEditShowPw(false);
                                        setDummyEditStaff({
                                          id: s.id,
                                          name: s.name,
                                          email: s.email,
                                          role: s.role,
                                          title: s.title,
                                        });
                                      }
                                    }}
                                    aria-label={`Edit ${s.name}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-ink-2 hover:bg-slate-50 cursor-pointer"
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  {!s.isSelf && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const real = staff.find((st) => st.id === s.id);
                                        if (real) {
                                          requestDeleteStaff(real);
                                        } else {
                                          setDummyDeleteStaff({ id: s.id, name: s.name, role: s.role });
                                        }
                                      }}
                                      aria-label={`Remove ${s.name}`}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 cursor-pointer"
                                    >
                                      <Trash size={14} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))
                            )}
                          </div>
                          {dummyEditStaff &&
                            createPortal(
                              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                                <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[340px]">
                                  <div className="w-56 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                                    <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-[#007EA7] mb-4">
                                      <Users size={18} />
                                    </div>
                                    <h3 className="text-lg font-bold text-ink">Edit team member</h3>
                                    <p className="text-xs text-ink-muted mt-1">Editing {dummyEditStaff.name}</p>
                                  </div>
                                  <div className="flex-1 p-6 flex flex-col justify-between gap-4">
                                    <div className="space-y-4 text-xs">
                                      <div className="grid grid-cols-2 gap-3">
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Full name</label>
                                          <input
                                            type="text"
                                            value={dummyEditStaff.name}
                                            onChange={(e) => setDummyEditStaff((p) => (p ? { ...p, name: e.target.value } : p))}
                                            className="w-full rounded-lg border-2 border-ink px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Email address</label>
                                          <input
                                            type="email"
                                            value={dummyEditStaff.email}
                                            readOnly
                                            className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-ink-muted focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Role</label>
                                          <select
                                            value={dummyEditStaff.role}
                                            onChange={(e) => setDummyEditStaff((p) => (p ? { ...p, role: e.target.value } : p))}
                                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-ink focus:outline-none"
                                          >
                                            <option value="ADMIN">Admin</option>
                                            <option value="RECRUITER">Recruiter</option>
                                            <option value="HIRING_MANAGER">Hiring manager</option>
                                            <option value="INTERVIEWER">Interviewer</option>
                                          </select>
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Title / designation</label>
                                          <input
                                            type="text"
                                            value={dummyEditStaff.title}
                                            onChange={(e) => setDummyEditStaff((p) => (p ? { ...p, title: e.target.value } : p))}
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                      </div>
                                      <div>
                                        <label className="block font-semibold text-ink mb-1.5">New password (optional)</label>
                                        <div className="relative">
                                          <input
                                            type={dummyEditShowPw ? "text" : "password"}
                                            placeholder=""
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-14 text-xs text-ink focus:outline-none"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => setDummyEditShowPw((v) => !v)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#007EA7] cursor-pointer"
                                          >
                                            {dummyEditShowPw ? "Hide" : "Show"}
                                          </button>
                                        </div>
                                        <p className="text-[11px] text-ink-muted mt-1">
                                          Leave blank to keep their current password
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-end gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() => setDummyEditStaff(null)}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDummyEditStaff(null)}
                                        className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>,
                              document.body,
                            )}
                          {dummyDeleteStaff &&
                            createPortal(
                              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                                <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[200px]">
                                  <div className="w-52 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                                    <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-rose-600 mb-4">
                                      <Trash size={16} />
                                    </div>
                                    <h3 className="text-lg font-bold text-ink">Delete member?</h3>
                                  </div>
                                  <div className="flex-1 p-6 flex flex-col justify-between gap-5">
                                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3.5 flex items-start gap-2.5 text-xs text-rose-700">
                                      <span className="shrink-0 font-bold">⚠</span>
                                      <span>
                                        Are you sure you want to remove team member &quot;{dummyDeleteStaff.name}&quot; (
                                        {dummyDeleteStaff.role}) from the hiring team?
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-end gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() => setDummyDeleteStaff(null)}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDummyDeleteStaff(null)}
                                        className="rounded-lg bg-[#BE1E3C] hover:bg-rose-800 px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                      >
                                        Delete member
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>,
                              document.body,
                            )}
                          {dummyInviteOpen &&
                            createPortal(
                              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                                <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden flex min-h-[340px]">
                                  <div className="w-56 shrink-0 bg-[#EBF6FA] p-6 flex flex-col">
                                    <div className="w-10 h-10 rounded-full bg-white border border-sky-100 flex items-center justify-center text-[#007EA7] mb-4">
                                      <Users size={18} />
                                    </div>
                                    <h3 className="text-lg font-bold text-ink">Add team member</h3>
                                    <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                                      They sign in with your organisation&apos;s secure login.
                                    </p>
                                  </div>
                                  <div className="flex-1 p-6 flex flex-col justify-between gap-4">
                                    <div className="space-y-4 text-xs">
                                      <div className="grid grid-cols-2 gap-3">
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Full name</label>
                                          <input
                                            type="text"
                                            placeholder="e.g. Priya Sharma"
                                            className="w-full rounded-lg border-2 border-ink px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Email address</label>
                                          <input
                                            type="email"
                                            placeholder="name@company.com"
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Role</label>
                                          <select
                                            defaultValue="RECRUITER"
                                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-ink focus:outline-none"
                                          >
                                            <option value="ADMIN">Admin</option>
                                            <option value="RECRUITER">Recruiter</option>
                                            <option value="HIRING_MANAGER">Hiring manager</option>
                                            <option value="INTERVIEWER">Interviewer</option>
                                          </select>
                                        </div>
                                        <div>
                                          <label className="block font-semibold text-ink mb-1.5">Title / designation</label>
                                          <input
                                            type="text"
                                            placeholder="e.g. Senior Tech Recruiter"
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:outline-none"
                                          />
                                        </div>
                                      </div>
                                      <div>
                                        <label className="block font-semibold text-ink mb-1.5">Password (optional)</label>
                                        <div className="relative">
                                          <input
                                            type={dummyInviteShowPw ? "text" : "password"}
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-14 text-xs text-ink focus:outline-none"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => setDummyInviteShowPw((v) => !v)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#007EA7] cursor-pointer"
                                          >
                                            {dummyInviteShowPw ? "Hide" : "Show"}
                                          </button>
                                        </div>
                                        <p className="text-[11px] text-ink-muted mt-1">
                                          Leave blank to let them set one on first login.
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-end gap-2.5">
                                      <button
                                        type="button"
                                        onClick={() => setDummyInviteOpen(false)}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDummyInviteOpen(false)}
                                        className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                      >
                                        Add member
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>,
                              document.body,
                            )}
                        </div>
                      );
                    })()}

                    {/* TAB 6: MY PROFILE */}
                    {(activeTab === "settings" || visitedTabs.has("settings")) && (
                      <div className={activeTab === "settings" ? "w-full space-y-6" : "hidden"}>
                        <div>
                          <h1 className="text-2xl font-bold tracking-tight text-ink">My Profile</h1>
                          <p className="text-sm text-ink-muted">Manage your profile details and login password.</p>
                        </div>

                        <form onSubmit={handleSaveMyProfile} className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-6 items-start">
                          {/* Left Profile Summary Card */}
                          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col items-center text-center space-y-3">
                            <div className="w-16 h-16 rounded-full bg-[#0B1B48] text-white flex items-center justify-center text-xl font-bold">
                              {(profileName || loggedInAdmin.name)[0]?.toUpperCase() ?? "A"}
                            </div>
                            <div>
                              <h2 className="text-base font-bold text-ink">{profileName || loggedInAdmin.name}</h2>
                              <p className="text-xs text-ink-muted mt-0.5">{loggedInAdmin.email}</p>
                            </div>
                            <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800">
                              {loggedInAdmin.role === "ADMIN" ? "Admin" : loggedInAdmin.role}
                            </span>
                            <div className="w-full rounded-xl bg-slate-50 p-3 text-left">
                              <div className="text-[10px] font-medium text-ink-muted">Title</div>
                              <div className="text-xs font-bold text-ink mt-0.5 whitespace-nowrap">
                                {profileTitle || "Primary Company Administrator"}
                              </div>
                            </div>
                            <div className="w-full rounded-xl bg-slate-50 p-3 text-left">
                              <div className="text-[10px] font-medium text-ink-muted">Organization</div>
                              <div className="text-xs font-bold text-ink mt-0.5">{tenant.name}</div>
                            </div>
                            <button
                              type="button"
                              onClick={handleSignOut}
                              className="w-full rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                            >
                              Sign out
                            </button>
                          </div>

                          {/* Right Column */}
                          <div className="space-y-5">
                            {/* Profile details */}
                            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
                              <h3 className="text-[15px] font-bold text-ink">Profile details</h3>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                <div>
                                  <label className="block font-semibold text-ink mb-1.5">Full name</label>
                                  <input
                                    type="text"
                                    value={profileName}
                                    onChange={(e) => setProfileName(e.target.value)}
                                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block font-semibold text-ink mb-1.5">Title / designation</label>
                                  <input
                                    type="text"
                                    value={profileTitle}
                                    onChange={(e) => setProfileTitle(e.target.value)}
                                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block font-semibold text-ink mb-1.5">Email address</label>
                                  <input
                                    type="email"
                                    value={loggedInAdmin.email}
                                    readOnly
                                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-ink-muted focus:outline-none"
                                  />
                                  <p className="text-[11px] text-ink-muted mt-1">Email cannot be changed.</p>
                                </div>
                                <div>
                                  <label className="block font-semibold text-ink mb-1.5">Role</label>
                                  <input
                                    type="text"
                                    value={loggedInAdmin.role === "ADMIN" ? "Admin" : loggedInAdmin.role}
                                    readOnly
                                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-ink-muted focus:outline-none"
                                  />
                                  <p className="text-[11px] text-ink-muted mt-1">Set by your organisation.</p>
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block font-semibold text-ink mb-1.5">Organization</label>
                                  <input
                                    type="text"
                                    value={tenant.name}
                                    readOnly
                                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-ink focus:outline-none"
                                  />
                                </div>
                              </div>
                              <div className="flex justify-end">
                                <button
                                  type="submit"
                                  className="rounded-xl bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                >
                                  Save profile
                                </button>
                              </div>
                            </div>

                            {/* Password */}
                            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
                              <div>
                                <h3 className="text-[15px] font-bold text-ink">Password</h3>
                                <p className="text-xs text-ink-muted mt-0.5">Use at least 8 characters.</p>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                <div>
                                  <label className="block font-semibold text-ink mb-1.5">New password</label>
                                  <div className="relative">
                                    <input
                                      type={showProfilePassword ? "text" : "password"}
                                      value={profilePassword}
                                      onChange={(e) => setProfilePassword(e.target.value)}
                                      className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-14 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowProfilePassword((v) => !v)}
                                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#007EA7] cursor-pointer"
                                    >
                                      {showProfilePassword ? "Hide" : "Show"}
                                    </button>
                                  </div>
                                </div>
                                <div>
                                  <label className="block font-semibold text-ink mb-1.5">Confirm new password</label>
                                  <div className="relative">
                                    <input
                                      type={showProfileConfirmPassword ? "text" : "password"}
                                      value={profileConfirmPassword}
                                      onChange={(e) => setProfileConfirmPassword(e.target.value)}
                                      className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-14 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowProfileConfirmPassword((v) => !v)}
                                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#007EA7] cursor-pointer"
                                    >
                                      {showProfileConfirmPassword ? "Hide" : "Show"}
                                    </button>
                                  </div>
                                </div>
                              </div>
                              <div className="flex justify-end">
                                <button
                                  type="submit"
                                  className="rounded-xl bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                                >
                                  Update password
                                </button>
                              </div>
                            </div>
                          </div>
                        </form>

                        {false && (
                        <form onSubmit={handleSaveMyProfile} className="space-y-6">
                          <Card className="space-y-4">
                            <div className="flex items-center gap-3 pb-3 border-b border-line">
                              <Avatar name={profileName || loggedInAdmin.name} size={44} />
                              <div>
                                <h2 className="text-base font-bold text-ink">{profileName || loggedInAdmin.name}</h2>
                                <p className="text-xs text-ink-muted">{loggedInAdmin.email} • {loggedInAdmin.role}</p>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <Field label="Full Name">
                                <Input
                                  value={profileName}
                                  onChange={(e) => setProfileName(e.target.value)}
                                  placeholder="Enter your full name"
                                />
                              </Field>

                              <Field label="Email Address (Locked)" hint="Email cannot be changed">
                                <Input value={loggedInAdmin.email} readOnly className="bg-canvas/50 cursor-not-allowed text-ink-muted" />
                              </Field>

                              <Field label="Title / Designation">
                                <Input
                                  value={profileTitle}
                                  onChange={(e) => setProfileTitle(e.target.value)}
                                  placeholder="e.g. HR Administrator"
                                />
                              </Field>

                              <Field label="Role">
                                <Input value={loggedInAdmin.role} readOnly className="bg-canvas/50 cursor-not-allowed" />
                              </Field>

                              <Field label="Organization">
                                <Input value={tenant.name} readOnly className="bg-canvas/50 cursor-not-allowed" />
                              </Field>
                            </div>
                          </Card>

                          <Card className="space-y-4">
                            <div className="flex items-center gap-2">
                              <Lock size={16} className="text-brand" />
                              <SectionTitle>Account security & Password</SectionTitle>
                            </div>
                            <p className="text-sm text-ink-muted">
                              Update your Admin Sign In password (leave blank to keep your current password).
                            </p>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <Field label="New Password">
                                <div className="relative">
                                  <Input
                                    type={showProfilePassword ? "text" : "password"}
                                    value={profilePassword}
                                    onChange={(e) => setProfilePassword(e.target.value)}
                                    placeholder="Enter new password"
                                    className="pr-16"
                                  />
                                  <button
                                    type="button"
                                    className="absolute inset-y-0 right-3 text-xs font-semibold text-ink-muted hover:text-brand"
                                    onClick={() => setShowProfilePassword((v) => !v)}
                                  >
                                    {showProfilePassword ? "Hide" : "Show"}
                                  </button>
                                </div>
                              </Field>
                              <Field label="Confirm New Password">
                                <div className="relative">
                                  <Input
                                    type={showProfileConfirmPassword ? "text" : "password"}
                                    value={profileConfirmPassword}
                                    onChange={(e) => setProfileConfirmPassword(e.target.value)}
                                    placeholder="Re-enter new password"
                                    className="pr-16"
                                  />
                                  <button
                                    type="button"
                                    className="absolute inset-y-0 right-3 text-xs font-semibold text-ink-muted hover:text-brand"
                                    onClick={() => setShowProfileConfirmPassword((v) => !v)}
                                  >
                                    {showProfileConfirmPassword ? "Hide" : "Show"}
                                  </button>
                                </div>
                              </Field>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
                              <Button type="button" variant="ghost" onClick={handleSignOut} disabled={logout.isPending}>
                                {logout.isPending ? "Signing out..." : "Sign out"}
                              </Button>
                              <Button type="submit" loading={profileSaving}>
                                Save Profile Changes
                              </Button>
                            </div>
                          </Card>
                        </form>
                        )}
                      </div>
                    )}
                  </>
                ))}
              </div>
            )}

            {/* MODAL: View Candidate Resume */}
            <AdminSubPage
              open={Boolean(viewingResumeApp)}
              onClose={() => setViewingResumeApp(null)}
              title={viewingResumeApp?.resumeUrl ? viewingResumeApp.resumeName || "Resume" : "Resume not uploaded"}
              subtitle={viewingResumeApp?.candidateName || viewingResumeApp?.email || "Candidate"}
              maxWidth="w-full"
            >
              {viewingResumeApp && (() => {
                const { url: rawUrl, filename: resumeFileName } = getCandidateUploadedResume(viewingResumeApp);
                const resumeUrl = rawUrl;

                return (
                  <div className="space-y-4">
                    {/* The Uploaded Resume Display - Authentic Document Only */}
                    {resumeUrl ? (
                      <ResumeDocViewer
                        url={resumeUrl}
                        filename={resumeFileName}
                        className="w-full h-[calc(100vh-210px)] min-h-[480px]"
                      />
                    ) : (
                      <div className="rounded-xl border border-dashed border-line-2 bg-canvas/40 p-10 text-center text-xs text-ink-muted">
                        Not uploaded. This candidate hasn&rsquo;t uploaded a resume yet.
                      </div>
                    )}

                    {/* Footer with ONLY Download button and Close button */}
                    <div className="flex items-center justify-between border-t border-line pt-3">
                      {resumeUrl ? (
                        <Button
                          variant="primary"
                          onClick={() => downloadCandidateResume(resumeUrl, resumeFileName)}
                          className="text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Download size={14} />
                          <span>Download Resume</span>
                        </Button>
                      ) : (
                        <div />
                      )}

                      <Button variant="ghost" onClick={() => setViewingResumeApp(null)}>
                        Close
                      </Button>
                    </div>
                  </div>
                );
              })()}
            </AdminSubPage>

            {/* MODAL: View Job Details */}
            <AdminSubPage
              open={Boolean(viewJobModal)}
              onClose={() => setViewJobModal(null)}
              title={viewJobModal?.title || "Job Details"}
              subtitle={[
                viewJobModal?.department || "Technology",
                viewJobModal?.location || "Remote",
                viewJobModal?.workplaceType || "HYBRID",
                viewJobModal?.experience ? `Exp: ${viewJobModal.experience}` : null,
              ]
                .filter(Boolean)
                .join(" • ")}
              headerActions={
                viewJobModal ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Edit ${viewJobModal.title}`}
                      title="Edit"
                      onClick={() => handleOpenEditJob(viewJobModal)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line-2 bg-white text-ink-2 hover:border-brand hover:text-brand transition-colors cursor-pointer"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${viewJobModal.title}`}
                      title="Delete"
                      onClick={() => requestDeleteJob(viewJobModal)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                    >
                      <Trash size={16} />
                    </button>
                  </div>
                ) : undefined
              }
            >
              {viewJobModal && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.8fr_1fr] items-start">
                  {/* Left: Full Job Description */}
                  <div className="rounded-2xl border border-line bg-white p-6 space-y-4">
                    <h2 className="text-[15px] font-bold text-ink">Full job description</h2>
                    <div className="rounded-xl border border-line bg-canvas/30 p-6 text-sm leading-relaxed text-ink select-text">
                      {viewJobModal.description.includes("<") ? (
                        <div
                          className="prose prose-xs max-w-none [&_h2]:text-sm [&_h2]:font-bold [&_h2]:mt-3 [&_h2]:mb-1 [&_ul]:list-disc [&_ul]:pl-4 [&_p]:mb-2 text-ink-2"
                          dangerouslySetInnerHTML={{ __html: viewJobModal.description }}
                        />
                      ) : (
                        <p className="whitespace-pre-line">{viewJobModal.description}</p>
                      )}
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          const htmlDoc = `<!doctype html><html><head><meta charset="utf-8"><title>${viewJobModal.title} - Job Description</title></head><body style="font-family:Segoe UI,Arial,sans-serif;line-height:1.6;padding:32px;color:#0f172a"><h1>${viewJobModal.title}</h1><p><strong>${viewJobModal.department || "Technology"}</strong> • ${viewJobModal.location || "Remote"} • ${viewJobModal.workplaceType || "HYBRID"}${viewJobModal.experience ? ` • ${viewJobModal.experience}` : ""}</p><hr/>${viewJobModal.description.includes("<") ? viewJobModal.description : `<pre style="white-space:pre-wrap;font-family:inherit">${viewJobModal.description}</pre>`}</body></html>`;
                          const blob = new Blob([htmlDoc], { type: "application/msword;charset=utf-8" });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = `${viewJobModal.title.replace(/[^a-z0-9]+/gi, "_")}_JD.doc`;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          URL.revokeObjectURL(url);
                          showFeedback(`Downloaded JD for "${viewJobModal.title}".`);
                        }}
                        className="rounded-lg border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-canvas transition cursor-pointer"
                      >
                        Download JD
                      </button>
                    </div>
                  </div>

                  {/* Right: Overview, Public Link, Keywords */}
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-line bg-white p-5 space-y-3">
                      <h3 className="text-[15px] font-bold text-ink">Overview</h3>
                      <div className="space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-ink-muted">Status</span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              viewJobModal.status === "OPEN"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-slate-100 text-slate-600"
                            }`}
                          >
                            {viewJobModal.status === "OPEN" ? "Published" : viewJobModal.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-ink-muted">Workplace</span>
                          <span className="font-semibold text-ink">
                            {viewJobModal.workplaceType === "REMOTE"
                              ? "Remote"
                              : viewJobModal.workplaceType === "ONSITE"
                                ? "On-site"
                                : "Hybrid"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-ink-muted">Experience</span>
                          <span className="font-semibold text-ink">{viewJobModal.experience || "—"}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-ink-muted">Applicants</span>
                          <span className="font-semibold text-ink">{viewJobModal.applicantCount}</span>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-line bg-white p-5 space-y-3">
                      <h3 className="text-[15px] font-bold text-ink">Public application link</h3>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-ink-muted font-mono truncate">
                          /apply/{viewJobModal.externalRef}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(`${window.location.origin}/apply/${viewJobModal.externalRef}`);
                            showFeedback("Application link copied to clipboard.");
                          }}
                          className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas transition cursor-pointer shrink-0"
                        >
                          Copy link
                        </button>
                      </div>
                    </div>

                    {viewJobModal.keywords && (
                      <div className="rounded-2xl border border-line bg-white p-5 space-y-3">
                        <h3 className="text-[15px] font-bold text-ink">Keywords</h3>
                        <div className="flex flex-wrap gap-1.5">
                          {viewJobModal.keywords
                            .split(",")
                            .map((k) => k.trim())
                            .filter(Boolean)
                            .map((kw) => (
                              <span
                                key={kw}
                                className="rounded-full bg-[#E6F4F9] px-2.5 py-1 text-[11px] font-semibold text-[#007EA7]"
                              >
                                {kw}
                              </span>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </AdminSubPage>

            {/* MODAL: Share Job Opening */}
            <AdminSubPage
              open={Boolean(shareJobModal)}
              onClose={() => setShareJobModal(null)}
              title="Share Job Opening"
              subtitle={shareJobModal ? `Share "${shareJobModal.title}" with prospective candidates` : undefined}
            >
              {shareJobModal && (
                <div className="space-y-4 text-xs">
                  <div>
                    <span className="text-ink-muted block font-semibold mb-1">Public Application Link</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={getJobApplyUrl(shareJobModal)}
                        className="flex-1 rounded-xl border border-line bg-canvas/60 px-3 py-2 text-xs font-mono text-ink select-all focus:outline-none"
                      />
                      <Button
                        variant={copiedJobId === shareJobModal.id ? "ghost" : "primary"}
                        onClick={() => handleCopyJobLink(shareJobModal)}
                        className="flex items-center gap-1 shrink-0 text-xs"
                      >
                        {copiedJobId === shareJobModal.id ? (
                          <>
                            <Check size={13} className="text-emerald-600" />
                            <span>Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} />
                            <span>Copy Link</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-line-soft bg-canvas/40 p-3 space-y-2">
                    <span className="font-semibold text-ink block">Quick Share via Platforms</span>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <a
                        href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                          `We're hiring for ${shareJobModal.title} at ${tenant.name}! Apply here: ${getJobApplyUrl(shareJobModal)}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface p-2.5 font-semibold text-ink hover:border-brand hover:text-brand transition-colors text-center no-underline"
                      >
                        <span>WhatsApp</span>
                      </a>
                      <a
                        href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(getJobApplyUrl(shareJobModal))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface p-2.5 font-semibold text-ink hover:border-brand hover:text-brand transition-colors text-center no-underline"
                      >
                        <span>LinkedIn</span>
                      </a>
                      <a
                        href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                          `We're hiring a ${shareJobModal.title}! Apply now: `
                        )}&url=${encodeURIComponent(getJobApplyUrl(shareJobModal))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface p-2.5 font-semibold text-ink hover:border-brand hover:text-brand transition-colors text-center no-underline"
                      >
                        <span>Twitter / X</span>
                      </a>
                      <a
                        href={`mailto:?subject=${encodeURIComponent(
                          `Job Opportunity: ${shareJobModal.title} at ${tenant.name}`
                        )}&body=${encodeURIComponent(
                          `Hi,\n\nCheck out this job opening for ${shareJobModal.title} (${shareJobModal.department || "Technology"} • ${shareJobModal.location || "Remote"}):\n\n${getJobApplyUrl(shareJobModal)}\n\nBest regards,\n${tenant.name} Hiring Team`
                        )}`}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface p-2.5 font-semibold text-ink hover:border-brand hover:text-brand transition-colors text-center no-underline"
                      >
                        <span>Email</span>
                      </a>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2 border-t border-line">
                    <Button variant="ghost" onClick={() => setShareJobModal(null)}>
                      Close
                    </Button>
                  </div>
                </div>
              )}
            </AdminSubPage>

            {/* MODAL: Reject or Hold Candidate with Explicit Reason (Diagram 1) */}
            <AdminSubPage
              open={rejectModalOpen}
              onClose={() => setRejectModalOpen(false)}
              title={rejectActionType === "REJECTED" ? "Reject Candidate Application" : "Place Candidate On Hold"}
              subtitle={`Select an explicit reason to record for ${activeReviewApp?.candidateName || activeReviewApp?.email}.`}
            >
              <div className="space-y-4 text-xs">
                <Field label="Select Explicit Reason">
                  <Select
                    value={selectedRejectReason}
                    onChange={(e) => setSelectedRejectReason(e.target.value)}
                  >
                    {(rejectActionType === "REJECTED" ? REJECTION_REASONS : HOLD_REASONS).map((r) => (
                      <option key={r.id} value={r.label}>
                        {r.label}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Additional Recruiter Notes (Optional)">
                  <Textarea
                    rows={3}
                    placeholder="Provide specific justification or notes for this decision..."
                    value={rejectCustomNote}
                    onChange={(e) => setRejectCustomNote(e.target.value)}
                  />
                </Field>

                <div className="flex justify-end gap-2 border-t border-line pt-3">
                  <Button variant="ghost" onClick={() => setRejectModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant={rejectActionType === "REJECTED" ? "danger" : "primary"}
                    onClick={handleConfirmRejectOrHold}
                  >
                    {rejectActionType === "REJECTED" ? "Confirm Rejection" : "Confirm Hold"}
                  </Button>
                </div>
              </div>
            </AdminSubPage>

            {/* MODAL: Invite / Add Staff Member */}
            <AdminSubPage
              open={inviteStaffOpen}
              onClose={() => setInviteStaffOpen(false)}
              title="Add Team Member"
              subtitle="Invite a team member to sign in using the organization's secure authentication"
            >
              <form onSubmit={handleAddStaff} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Full Name">
                    <Input
                      placeholder="e.g. Priya Sharma"
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                    />
                  </Field>
                  <Field label="Email Address">
                    <Input
                      type="email"
                      placeholder="priya.recruiter@company.com"
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      required
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Role">
                    <Select value={staffRole} onChange={(e) => setStaffRole(e.target.value as any)}>
                      <option value="RECRUITER">Recruiter</option>
                      <option value="INTERVIEWER">Interviewer</option>
                      <option value="ADMIN">Admin</option>
                    </Select>
                  </Field>
                  <Field label="Title / Designation">
                    <Input
                      placeholder="e.g. Senior Tech Recruiter"
                      value={staffTitle}
                      onChange={(e) => setStaffTitle(e.target.value)}
                    />
                  </Field>
                </div>
                <Field label="Password (Optional)" hint="Leave blank to let them set a password on their first login">
                  <div className="relative">
                    <Input
                      type={showStaffPassword ? "text" : "password"}
                      placeholder="Set an initial password"
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      className="pr-16"
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-3 text-xs font-semibold text-ink-muted hover:text-brand"
                      onClick={() => setShowStaffPassword((v) => !v)}
                    >
                      {showStaffPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </Field>
                <div className="flex justify-end gap-2 border-t border-line pt-3">
                  <Button variant="ghost" type="button" onClick={() => setInviteStaffOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Add Member</Button>
                </div>
              </form>
            </AdminSubPage>

            {/* MODAL: Edit Team Member */}
            <AdminSubPage
              open={Boolean(editingStaff)}
              onClose={() => setEditingStaff(null)}
              title="Edit Team Member"
              subtitle={editingStaff ? `Editing ${editingStaff.name}` : ""}
            >
              {editingStaff && (
                <form onSubmit={handleSaveEditStaff} className="space-y-4">
                  <Field label="Full Name">
                    <Input
                      value={editStaffName}
                      onChange={(e) => setEditStaffName(e.target.value)}
                      placeholder="Enter full name"
                    />
                  </Field>
                  <Field label="Email Address">
                    <Input type="email" value={editingStaff.email} readOnly />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Role">
                      <Select value={editStaffRole} onChange={(e) => setEditStaffRole(e.target.value as any)}>
                        <option value="RECRUITER">Recruiter</option>
                        <option value="INTERVIEWER">Interviewer</option>
                        <option value="ADMIN">Admin</option>
                      </Select>
                    </Field>
                    <Field label="Title / Designation">
                      <Input
                        value={editStaffTitle}
                        onChange={(e) => setEditStaffTitle(e.target.value)}
                        placeholder="e.g. HR Administrator"
                      />
                    </Field>
                  </div>
                  <Field label="New Password (Optional)" hint="Leave blank to keep their current password">
                    <div className="relative">
                      <Input
                        type={showEditStaffPassword ? "text" : "password"}
                        value={editStaffPassword}
                        onChange={(e) => setEditStaffPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="pr-16"
                      />
                      <button
                        type="button"
                        className="absolute inset-y-0 right-3 text-xs font-semibold text-ink-muted hover:text-brand"
                        onClick={() => setShowEditStaffPassword((v) => !v)}
                      >
                        {showEditStaffPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </Field>
                  <div className="flex justify-end gap-2 border-t border-line pt-3">
                    <Button variant="ghost" type="button" onClick={() => setEditingStaff(null)}>
                      Cancel
                    </Button>
                    <Button type="submit">Save</Button>
                  </div>
                </form>
              )}
            </AdminSubPage>

            {/* MODAL: Add New Candidate */}
            <AdminSubPage
              open={addCandOpen}
              onClose={() => setAddCandOpen(false)}
              title="Add New Candidate Application"
              subtitle="Create an applicant profile and add them to the hiring pipeline"
            >
              <form onSubmit={handleAddCandidate} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Candidate Full Name">
                    <Input
                      placeholder="e.g. Rahul Verma"
                      value={candName}
                      onChange={(e) => setCandName(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Email Address">
                    <Input
                      type="email"
                      placeholder="e.g. rahul.verma@example.com"
                      value={candEmail}
                      onChange={(e) => setCandEmail(e.target.value)}
                      required
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Phone Number">
                    <Input
                      placeholder="e.g. +91 9876543210"
                      value={candPhone}
                      onChange={(e) => setCandPhone(e.target.value)}
                    />
                  </Field>
                  <Field label="City / Location">
                    <Input
                      placeholder="e.g. Visakhapatnam, Hyderabad, Remote"
                      value={candCity}
                      onChange={(e) => setCandCity(e.target.value)}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Applied Job Requisition">
                    <Select value={candJob || jobs[0]?.title} onChange={(e) => setCandJob(e.target.value)}>
                      {jobs.map((j) => (
                        <option key={j.id} value={j.title}>
                          {j.title} ({j.department})
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Initial Pipeline Stage">
                    <Select value={candStage} onChange={(e) => setCandStage(e.target.value)}>
                      <option value="SUBMITTED">Submitted</option>
                      <option value="IN_REVIEW">In Review</option>
                      <option value="SHORTLISTED">Shortlisted</option>
                      <option value="ASSESSMENT">Screening Test / Assessment</option>
                      <option value="INTERVIEW">Interview Schedule</option>
                      <option value="OFFER">Offer</option>
                      <option value="HIRED">Onboarding / Hired</option>
                    </Select>
                  </Field>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Work Experience">
                    <Select value={candExp} onChange={(e) => setCandExp(e.target.value)}>
                      <option value="Less than 2 years">Less than 2 years</option>
                      <option value="2-4 years">2-4 years</option>
                      <option value="5-8 years">5-8 years</option>
                      <option value="8+ years">8+ years</option>
                    </Select>
                  </Field>
                  <Field label="Match Score (0-100)">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={candScore}
                      onChange={(e) => setCandScore(Number(e.target.value) || 0)}
                    />
                  </Field>
                </div>

                <div className="flex justify-end gap-2 border-t border-line pt-3">
                  <Button variant="ghost" type="button" onClick={() => setAddCandOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Create Candidate</Button>
                </div>
              </form>
            </AdminSubPage>

            {/* MODAL: View Candidate Profile (filled fields only) */}
            <CandidateProfileViewModal
              open={Boolean(viewingProfileCandidate)}
              tenantSlug={tenant.slug}
              applicationId={viewingProfileCandidate?.id ?? ""}
              candidateName={viewingProfileCandidate?.candidateName || viewingProfileCandidate?.email || ""}
              onClose={() => setViewingProfileCandidate(null)}
            />

            {/* MODAL: Edit Candidate Details */}
            <AdminSubPage
              open={Boolean(editingCandidate)}
              onClose={() => setEditingCandidate(null)}
              title="Edit candidate"
              subtitle={editingCandidate ? `Editing ${editingCandidate.candidateName || editingCandidate.email}` : ""}
            >
              {editingCandidate && (
                <CandidateEditPanel
                  key={editingCandidate.id}
                  tenantSlug={tenantSlug}
                  applicationId={editingCandidate.id}
                  jobTitle={editingCandidate.jobTitle}
                  onCancel={() => setEditingCandidate(null)}
                  onSaved={(profile) => handleCandidateSaved(editingCandidate.id, profile)}
                />
              )}
            </AdminSubPage>

            {/* MODAL: Select Candidate for Round 1 & Send Round 2 Time Slots */}
            <AdminSubPage
              open={round2SlotModalOpen}
              onClose={() => setRound2SlotModalOpen(false)}
              title="Select Candidate for Round 1 & Send Round 2 Time Slots"
              subtitle={
                (round2SlotTargetApp || activeReviewApp)
                  ? `Candidate: ${(round2SlotTargetApp || activeReviewApp)?.candidateName} • ${(round2SlotTargetApp || activeReviewApp)?.jobTitle}`
                  : ""
              }
              maxWidth="max-w-xl"
            >
              {(round2SlotTargetApp || activeReviewApp) && (() => {
                const target = round2SlotTargetApp || activeReviewApp;
                return (
                  <div className="space-y-4 text-xs">
                    <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-teal-950 text-sm">Round 1 Practical Result Verified</span>
                        <span className="rounded-full bg-teal-200 text-teal-900 font-bold px-2.5 py-0.5 text-[11px]">
                          {target?.round1Score ?? target?.score ?? 0}/100 (Passed)
                        </span>
                      </div>
                      <p className="text-teal-900/80 text-[11px]">
                        {target?.candidateName} has satisfied the practical assessment criteria. By confirming below, HR formally selects the candidate for Round 1 and unlocks Round 2 in the candidate portal.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <label className="font-bold text-ink block">Round 2 Information</label>
                      <div className="rounded-xl border border-line bg-canvas p-3 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-ink-muted">Round Title:</span>
                          <strong className="text-ink">Round 2: Live Technical & System Deep-Dive</strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-muted">Format:</span>
                          <span className="font-semibold text-brand">LiveKit WebRTC Video + Live Coding</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-muted">Interviewer Panelist:</span>
                          <strong className="text-ink">{round2InterviewerName}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="font-bold text-ink block">
                        Interview Time Slots to Offer Candidate:
                      </label>
                      <div className="space-y-1.5">
                        {round2OfferedSlots.map((slotStr, sIdx) => (
                          <div
                            key={sIdx}
                            className="flex items-center justify-between rounded-lg border border-line bg-white p-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-50 text-teal-700 font-bold text-[10px]">
                                {sIdx + 1}
                              </span>
                              <span className="font-medium text-ink">{slotStr}</span>
                            </div>
                            <span className="text-[11px] font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded">
                              Available
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-ink-muted">
                        The candidate will be able to select their preferred time slot directly within the Interviews module of their candidate portal.
                      </p>
                    </div>

                    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-blue-900 text-[11px] leading-relaxed">
                      ✉️ <strong>Automated Email Dispatch:</strong> An invitation email will be dispatched to <strong>{target?.email}</strong> with a direct link to select their Round 2 slot.
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
                      <Button variant="ghost" type="button" onClick={() => setRound2SlotModalOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => void handleConfirmSelectRound1AndSendSlots()}
                        className="bg-teal-700 hover:bg-teal-800 text-white font-bold flex items-center gap-1.5 shadow-sm"
                      >
                        <Check size={14} />
                        <span>Confirm Selection & Email Slots to Candidate</span>
                      </Button>
                    </div>
                  </div>
                );
              })()}
            </AdminSubPage>

            {/* UNIVERSAL CONFIRMATION / PERMISSION DIALOG */}
            {confirmDialog?.open && confirmDialog.actionType === "delete" && !confirmDialog.reason ? (
              <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="w-full max-w-[620px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 md:grid-cols-[200px_1fr]">
                  <div className="bg-[#F0F9FB] border-b md:border-b-0 md:border-r border-slate-100 p-6 flex flex-col">
                    <div className="w-11 h-11 rounded-full bg-white border border-sky-100 shadow-xs flex items-center justify-center mb-4">
                      <Trash size={18} className="text-[#C81E3A]" />
                    </div>
                    <h3 className="text-xl font-bold text-[#0B1B48] leading-snug">{confirmDialog.title}</h3>
                  </div>
                  <div className="p-6 flex flex-col justify-between gap-6">
                    <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-xs">
                      <Alert size={18} className="text-[#C81E3A] mt-0.5 shrink-0" />
                      <p className="text-[#9F1239] leading-relaxed font-medium">
                        {confirmDialog.message}
                      </p>
                    </div>
                    <div className="flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDialog(null)}
                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#0B1B48] hover:bg-slate-50 transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const act = confirmDialog.onConfirm;
                          setConfirmDialog(null);
                          act(undefined);
                        }}
                        className="rounded-lg bg-[#C81E3A] hover:bg-rose-800 px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                      >
                        {confirmDialog.confirmLabel}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
            <Modal
              open={Boolean(confirmDialog?.open)}
              onClose={() => setConfirmDialog(null)}
              title={confirmDialog?.title || "Confirm Action"}
              maxWidth="max-w-md"
            >
              {confirmDialog && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 rounded-xl border border-line bg-canvas p-4 text-xs">
                    <Alert
                      size={18}
                      className={
                        confirmDialog.actionType === "delete"
                          ? "text-rose-600 mt-0.5 shrink-0"
                          : "text-brand mt-0.5 shrink-0"
                      }
                    />
                    <p className="text-ink leading-relaxed font-medium">
                      {confirmDialog.message}
                    </p>
                  </div>
                  {confirmDialog.reason && (
                    <div className="space-y-1.5">
                      <label htmlFor="confirm-reason" className="text-[11px] font-semibold text-ink">
                        {confirmDialog.reason.label}
                        {confirmDialog.reason.required && <span className="text-rose-600"> *</span>}
                      </label>
                      <textarea
                        id="confirm-reason"
                        value={confirmReason}
                        onChange={(e) => setConfirmReason(e.target.value)}
                        rows={3}
                        maxLength={500}
                        placeholder="Saved on the candidate's record and shown to your team"
                        className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink shadow-xs focus:border-brand focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2.5 border-t border-line pt-3">
                    <Button variant="ghost" type="button" onClick={() => setConfirmDialog(null)}>
                      Cancel
                    </Button>
                    <button
                      type="button"
                      disabled={Boolean(confirmDialog.reason?.required) && confirmReason.trim().length < 3}
                      onClick={() => {
                        const act = confirmDialog.onConfirm;
                        const reason = confirmReason.trim() || undefined;
                        setConfirmDialog(null);
                        act(reason);
                      }}
                      className={`rounded-xl px-4 py-2 text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${confirmDialog.actionType === "delete"
                        ? "bg-rose-600 hover:bg-rose-700 text-white"
                        : "bg-brand hover:opacity-90 text-brand-fg"
                        }`}
                    >
                      {confirmDialog.confirmLabel}
                    </button>
                  </div>
                </div>
              )}
            </Modal>
            )}

            <Modal
              open={Boolean(actionFeedback)}
              onClose={() => setActionFeedback(null)}
              title={actionFeedback?.type === "error" ? "Action could not be completed" : "Action successful"}
              maxWidth="max-w-md"
            >
              {actionFeedback && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 rounded-xl border border-line bg-canvas p-4 text-sm">
                    {actionFeedback.type === "error" ? (
                      <Alert size={18} className="mt-0.5 shrink-0 text-rose-600" />
                    ) : (
                      <Check size={18} className="mt-0.5 shrink-0 text-emerald-700" />
                    )}
                    <p className="text-ink leading-relaxed font-medium">{actionFeedback.message}</p>
                  </div>
                  <div className="flex justify-end border-t border-line pt-3">
                    <Button type="button" onClick={() => setActionFeedback(null)}>
                      OK
                    </Button>
                  </div>
                </div>
              )}
            </Modal>

            <Modal
              open={Boolean(screeningAlertJob)}
              onClose={() => setScreeningAlertJob(null)}
              title={screeningAlertJob ? `Screening questions ready for ${screeningAlertJob.title}` : "Screening questions ready"}
              subtitle="The job opening was published successfully."
              maxWidth="max-w-md"
            >
              {screeningAlertJob && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 rounded-xl border border-line bg-canvas p-4 text-sm">
                    <Sparkle size={18} className="mt-0.5 shrink-0 text-brand" />
                    <p className="text-ink-muted leading-relaxed">
                      {screeningAlertJob.count} editable screening questions and expected answers are ready to verify or customize in Talentra Score.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                    <Button variant="ghost" type="button" onClick={() => setScreeningAlertJob(null)}>
                      Dismiss
                    </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        setScreeningAlertJob(null);
                        setActiveTab("brutallyScore");
                      }}
                    >
                      Verify in Talentra Score →
                    </Button>
                  </div>
                </div>
              )}
            </Modal>

            {/* MODAL: Schedule Interview Round */}
            <AdminSubPage
              open={scheduleModalOpen}
              onClose={() => setScheduleModalOpen(false)}
              title="Schedule Technical Interview Round"
              subtitle={scheduleTargetApp ? `Candidate: ${scheduleTargetApp.candidateName} (${scheduleTargetApp.jobTitle})` : ""}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleConfirmScheduleInterview();
                }}
                className="space-y-4"
              >
                <Field label="Interview Round Title">
                  <Input
                    value={scheduleRoundName}
                    onChange={(e) => setScheduleRoundName(e.target.value)}
                    placeholder="e.g. Round 1: System Architecture & Technical Deep-Dive"
                    required
                  />
                </Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Assigned Panelist">
                    <Input
                      value={scheduleInterviewer}
                      onChange={(e) => setScheduleInterviewer(e.target.value)}
                      placeholder="Interviewer name"
                      required
                    />
                  </Field>
                  <Field label="Scheduled Date & Time">
                    <Input
                      value={scheduleDateTime}
                      onChange={(e) => setScheduleDateTime(e.target.value)}
                      placeholder="Tomorrow at 10:00 AM"
                      required
                    />
                  </Field>
                </div>
                <Field label="Panel Evaluation Focus & Prep Notes">
                  <Textarea
                    rows={3}
                    value={scheduleNotes}
                    onChange={(e) => setScheduleNotes(e.target.value)}
                    placeholder="System design scaling, distributed caching, idempotency, LiveKit room setup..."
                  />
                </Field>
                <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3 text-xs text-blue-900 leading-relaxed">
                  ✉️ Scheduling this round will automatically update candidate to <strong>INTERVIEW</strong> stage and dispatch an interview invitation email with the LiveKit room link.
                </div>
                <div className="flex justify-end gap-2 border-t border-line pt-3">
                  <Button variant="ghost" onClick={() => setScheduleModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Schedule Round & Notify Candidate</Button>
                </div>
              </form>
            </AdminSubPage>

            {/* MODAL: Customize & Approve Formal Offer */}
            <AdminSubPage
              open={offerModalOpen}
              onClose={() => setOfferModalOpen(false)}
              title="Prepare & Approve Formal Job Offer"
              subtitle={offerApp ? `Candidate: ${offerApp.candidateName} • ${offerApp.jobTitle}` : ""}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleConfirmSendOffer();
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Annual Base Compensation (SGD)">
                    <Input
                      value={offerBaseSalary}
                      onChange={(e) => setOfferBaseSalary(e.target.value)}
                      placeholder="e.g. S$ 120,000 / year"
                      required
                    />
                  </Field>
                  <Field label="Joining Bonus (SGD)">
                    <Input
                      value={offerBonus}
                      onChange={(e) => setOfferBonus(e.target.value)}
                      placeholder="e.g. S$ 12,000"
                      required
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Stock / Equity Grant">
                    <Input
                      value={offerEquity}
                      onChange={(e) => setOfferEquity(e.target.value)}
                      placeholder="e.g. 5,000 RSUs (4-year vesting)"
                      required
                    />
                  </Field>
                  <Field label="Location & Workplace Type">
                    <Input
                      value={offerWorkplace}
                      onChange={(e) => setOfferWorkplace(e.target.value)}
                      placeholder="Singapore (Hybrid)"
                      required
                    />
                  </Field>
                </div>
                <Field label="Proposed Start Date">
                  <Input
                    value={offerStartDate}
                    onChange={(e) => setOfferStartDate(e.target.value)}
                    placeholder="e.g. 1st of upcoming month"
                    required
                  />
                </Field>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-900 leading-relaxed">
                  ✉️ Approving this formal offer will immediately update candidate stage to <strong>OFFER</strong> and email the candidate their official letter with digital signing capabilities.
                </div>
                <div className="flex justify-end gap-2 border-t border-line pt-3">
                  <Button variant="ghost" onClick={() => setOfferModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
                    Approve & Dispatch Offer Letter
                  </Button>
                </div>
              </form>
            </AdminSubPage>

            {/* MODAL: Inspect Sent Email */}
            <AdminSubPage
              open={Boolean(previewEmailModal)}
              onClose={() => setPreviewEmailModal(null)}
              title="Sent Email Notification Preview"
              subtitle={previewEmailModal?.recipient ? `Delivered to: ${previewEmailModal.recipient}` : ""}
            >
              {previewEmailModal && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-line bg-canvas p-4 text-xs space-y-1.5 font-sans">
                    <div className="flex justify-between">
                      <span className="text-ink-muted font-medium">To:</span>
                      <span className="font-bold text-ink">{previewEmailModal.recipient} ({previewEmailModal.recipientName})</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted font-medium">From:</span>
                      <span className="font-medium text-ink">{tenant.name} hiring team</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted font-medium">Sent At:</span>
                      <span className="text-ink-2">{previewEmailModal.sentAt}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-line-soft">
                      <span className="text-ink-muted font-medium">Subject:</span>
                      <strong className="text-ink font-bold">{previewEmailModal.subject}</strong>
                    </div>
                  </div>

                  {/* Rendered HTML Email Container */}
                  <div className="rounded-2xl border border-line-2 bg-[#F4F6FA] p-6 shadow-inner">
                    <div className="max-w-[500px] mx-auto bg-white rounded-xl border border-[#E9EDF3] p-6 space-y-4 shadow-sm">
                      <div className="flex items-center gap-2 font-bold text-ink text-base border-b border-line pb-3">
                        <span className="h-6 w-6 rounded-lg bg-brand text-white flex items-center justify-center text-xs">TA</span>
                        Talentra AI
                      </div>
                      <h3 className="text-xl font-bold text-ink leading-snug">{previewEmailModal.heading}</h3>
                      <p className="text-sm leading-relaxed text-[#2A3647]">{previewEmailModal.body}</p>

                      <div className="pt-2">
                        <a
                          href={previewEmailModal.portalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block bg-brand hover:bg-brand-hover text-white font-semibold text-sm px-5 py-2.5 rounded-lg no-underline shadow-xs"
                        >
                          Open candidate portal →
                        </a>
                      </div>

                      <div className="pt-4 border-t border-line-soft text-[11px] text-[#5B6676]">
                        You’re receiving this because you applied through Talentra AI’s candidate portal.
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-line pt-3">
                    <a
                      href={previewEmailModal.portalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-brand hover:underline inline-flex items-center gap-1"
                    >
                      Launch Candidate View ↗
                    </a>
                    <Button variant="ghost" onClick={() => setPreviewEmailModal(null)}>
                      Close Preview
                    </Button>
                  </div>
                </div>
              )}
            </AdminSubPage>
          </div>
        </div>
      </main>
    </div>
  );
}
