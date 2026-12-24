import type {
  ApplicationStageKey, AssessmentQuestionTypeKey, AuthProviderKey, ExperienceBandKey, InterviewStatusKey, InviteStatusKey,
  MilestoneKey, NoticePeriodKey, OfferStatusKey, OnboardingStatusKey, PublicEventType, QuestionTypeKey, StaffRoleKey,
} from "./enums.js";
import type { MilestoneState } from "./journey.js";
import type { EducationEntry, GenderKey, ResumeSummary } from "./schemas/candidate.js";

export interface ApiErrorBody {
  error: { code: string; message?: string; fields?: Record<string, string[]> };
  companies?: AdminCompanyChoice[];
}

export interface AdminCompanyChoice {
  id: string;
  name: string;
  slug: string;
}

export interface TenantPublic {
  slug: string;
  name: string;
  logoUrl: string | null;
  brandColor: string;
  careersUrl: string | null;
  privacyNoticeUrl: string | null;
  termsUrl: string | null;
  supportEmail: string | null;
  timezone: string;
  talentPoolMonths: number;
}

export interface SessionUser {
  id: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
  /** Candidate sign-in username, when the account was registered with one. */
  username?: string | null;
  /** Optional IANA timezone preference saved on the user's account. */
  timezone?: string | null;
  identities: { provider: AuthProviderKey; email: string | null; createdAt: string }[];
  staffOf: { tenantSlug: string; role: StaffRoleKey }[];
}

export interface LinkIntentDto {
  id: string;
  provider: AuthProviderKey;
  email: string;
  existingProviders: AuthProviderKey[];
}

export interface FileMeta {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
}

export interface JobPublic {
  id: string;
  externalRef: string;
  title: string;
  department: string | null;
  location: string;
  employmentType: string;
  workplaceType: string | null;
  experienceText: string | null;
  summary: string;
  hasAssessment: boolean;
  questions: { id: string; prompt: string; helpText: string | null; type: QuestionTypeKey; options: string[]; required: boolean }[];
}

export interface ProfileDto {
  firstName: string;
  lastName: string;
  phone: string | null;
  city: string | null;
  experience: ExperienceBandKey | null;
  noticePeriod: NoticePeriodKey | null;
  /** YYYY-MM-DD */
  dateOfBirth: string | null;
  gender: GenderKey | null;
  addressLine: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  currentCompany: string | null;
  currentDesignation: string | null;
  skills: string[];
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  education: EducationEntry[];
}

export type ResumeReadStatus = "NONE" | "READING" | "READ" | "UNAVAILABLE";

export interface ApplicationDraftDto {
  id: string;
  reference: string;
  stage: ApplicationStageKey;
  job: JobPublic;
  profile: ProfileDto | null;
  resume: FileMeta | null;
  resumeSummary: ResumeSummary | null;
  resumeReadStatus: ResumeReadStatus;
  coverLetterText: string | null;
  coverLetterFile: FileMeta | null;
  answers: Record<string, string | number>;
}

export interface ApplicationListItem {
  id: string;
  reference: string;
  stage: ApplicationStageKey;
  jobTitle: string;
  jobLocation: string;
  submittedAt: string | null;
  updatedAt: string;
}

export interface PublicEvent {
  id: string;
  type: PublicEventType;
  data: Record<string, unknown> | null;
  createdAt: string;
}

export type NextAction =
  | { type: "COMPLETE_APPLICATION" }
  | { type: "AWAIT_REVIEW" }
  | { type: "TAKE_ASSESSMENT"; inviteId: string; dueAt: string; title: string; durationMinutes: number }
  | { type: "AWAIT_ASSESSMENT_REVIEW" }
  | { type: "TAKE_LIVE_TASK"; ready: boolean; started: boolean; title: string | null; domain: "IT" | "CHEMICAL" | null; durationMinutes: number; dueAt: string | null; opensAt: string | null }
  | { type: "BOOK_INTERVIEW"; roundId: string; title: string; durationMinutes: number; bookByAt: string | null }
  | { type: "ATTEND_INTERVIEW"; roundId: string; title: string; startsAt: string; endsAt: string }
  | { type: "AWAIT_DECISION" }
  | { type: "AWAIT_OFFER" }
  | { type: "RESPOND_TO_OFFER"; respondBy: string; missingDocuments: number }
  | { type: "RESPOND_TO_JOINING_DATE"; proposedDate: string }
  | { type: "COMPLETE_ONBOARDING"; pending: number; startDate: string | null }
  | { type: "READY_TO_START"; startDate: string | null }
  | { type: "CLOSED"; reason: "WITHDRAWN" | "NOT_SELECTED" | "OFFER_DECLINED" };

export type SectionAvailability = "locked" | "available" | "done";

export interface ApplicationOverview {
  id: string;
  reference: string;
  stage: ApplicationStageKey;
  closed: boolean;
  job: { id: string; title: string; location: string; employmentType: string; department: string | null };
  submittedAt: string | null;
  track: { key: MilestoneKey; state: MilestoneState; at: string | null }[];
  nextAction: NextAction;
  events: PublicEvent[];
  recruiter: { name: string | null; title: string | null; email: string } | null;
  sections: {
    assessment: SectionAvailability | "none";
    interviews: SectionAvailability;
    offer: SectionAvailability;
    onboarding: SectionAvailability;
  };
  badges: { assessment: number; interviews: number; offer: number; onboarding: number };
  /** Round-wise status for the candidate (scores omitted). */
  rounds: RoundsOverviewDto;
  /**
   * The automatic check that runs right after submitting:
   * CHECKING while it runs (about a minute), REVIEW when the team will look at it themselves,
   * DONE once the candidate was moved on (e.g. the First Round is open). null before submitting.
   */
  screening: "CHECKING" | "REVIEW" | "DONE" | null;
}

export interface AssessmentInviteDto {
  id: string;
  applicationId: string;
  roundNumber: number;
  title: string;
  description: string | null;
  durationMinutes: number;
  proctored: boolean;
  topics: string[];
  questionCount: number;
  dueAt: string;
  status: InviteStatusKey;
  attempt: { id: string; deadlineAt: string; submittedAt: string | null } | null;
}

export interface AttemptDto {
  id: string;
  deadlineAt: string;
  serverNow: string;
  questions: { id: string; order: number; type: AssessmentQuestionTypeKey; prompt: string; options: string[] }[];
  answers: Record<string, number[] | string>;
}

export interface InterviewRoundDto {
  id: string;
  sequence: number;
  totalRounds: number;
  title: string;
  description: string | null;
  preparation: string | null;
  durationMinutes: number;
  status: InterviewStatusKey;
  linkExpired?: boolean;
  bookByAt: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  panelists: { name: string; title: string | null }[];
  /** Times on offer. Unavailable ones are listed too (greyed out): FULL = every recruiter booked, CLASH = you have another round then. */
  slots: { id: string; startsAt: string; endsAt: string; available?: boolean; unavailableReason?: "FULL" | "CLASH" | null; seatsLeft?: number }[];
  joinOpensAt: string | null;
  joinClosesAt: string | null;
}

export interface JoinTokenDto {
  url: string;
  token: string;
  roomName: string;
}

export interface JoiningDetailsDto {
  startDate: string;
  arrivalTime: string | null;
  location: string;
  contactName: string | null;
  contactTitle: string | null;
  whatToBring: string | null;
  notes: string | null;
}

export interface OfferDto {
  id: string;
  status: OfferStatusKey;
  terms: { label: string; value: string }[];
  message: string | null;
  letter: FileMeta | null;
  respondBy: string;
  sentAt: string | null;
  respondedAt: string | null;
  signatureName: string | null;
  recruiter: { name: string | null; title: string | null; email: string } | null;
  /** Annual cost to company and its monthly/annual split. */
  annualCtc: number | null;
  compensation: { label: string; monthly: number; annual: number }[];
  /** Proposed joining date written into the letter (YYYY-MM-DD). */
  joiningDate: string | null;
  location: string | null;
  letterText: string | null;
  /** Same-origin URL of the offer letter PDF (signed copy once accepted). */
  pdfUrl: string;
  declineReason: string | null;
  /** Documents the hiring team asked for; required ones must be uploaded before accepting. */
  documents: OnboardingDto["tasks"];
  missingDocuments: string[];
}

export interface OnboardingDto {
  tasks: {
    id: string;
    title: string;
    description: string | null;
    required: boolean;
    status: OnboardingStatusKey;
    reviewerNote: string | null;
    file: FileMeta | null;
    submittedAt: string | null;
  }[];
  joining: JoiningDetailsDto | null;
  /** Joining-date agreement between candidate and HR. */
  negotiation: {
    status: "PROPOSED" | "HR_COUNTERED" | "CANDIDATE_REQUESTED" | "CONFIRMED" | "ONBOARDED";
    proposedDate: string | null;
    requestedDate: string | null;
    requestReason: string | null;
    confirmedDate: string | null;
    history: { actor: "HR" | "CANDIDATE"; action: string; date: string; reason: string | null; at: string }[];
  } | null;
  hired: boolean;
}

export interface NotificationDto {
  id: string;
  type: PublicEventType;
  applicationId: string | null;
  data: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
}

export interface Paginated<T> {
  items: T[];
  nextCursor: string | null;
}


export type GazeZone = "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN" | "OFF_SCREEN_OR_UNCERTAIN";
export type HeadPoseOrientation = "CENTER" | "LEFT" | "RIGHT" | "UP" | "DOWN" | "TURNED_AWAY";
export type IdentityVerificationStatus =
  | "VERIFIED"
  | "FACE_ABSENT"
  | "MULTIPLE_FACES"
  | "FACE_MISMATCH"
  | "LIVENESS_FAILED"
  | "PENDING"
  | "SUSPECTED_MISMATCH"
  | "UNKNOWN"
  | "VERIFICATION_PENDING"
  | "LIVENESS_INCONCLUSIVE"
  | "MULTIPLE_PEOPLE"
  | "FACE_UNAVAILABLE"
  | "POSSIBLE_MISMATCH"
  | "INCONCLUSIVE"
  | "IDENTITY_VERIFIED";

export interface GazeTelemetry {
  zone: GazeZone;
  horizontalRatio: number;
  verticalRatio: number;
  confidence: number;
  sustainedDurationMs: number;
}

export interface HeadPoseTelemetry {
  yaw: number;
  pitch: number;
  roll: number;
  orientation: HeadPoseOrientation;
  deviationDeg: number;
  sustainedDurationMs: number;
}

export interface DetectedObjectTelemetry {
  label: string;
  confidence: number;
  bbox: [number, number, number, number];
  durationMs: number;
}

export interface FacialActivityTelemetry {
  ear: number;
  eyeClosed: boolean;
  prolongedClosureMs: number;
  mar: number;
  speaking: boolean;
  faceOccluded: boolean;
  occlusionConfidence: number;
}

export interface BodyVisibilityTelemetry {
  bodyDetected: boolean;
  bodyConfidence: number;
  confidence?: number;
  headVisible: boolean;
  leftShoulderVisible: boolean;
  rightShoulderVisible: boolean;
  bothShouldersVisible: boolean;
  upperTorsoVisible: boolean;
  leftElbowVisible?: boolean;
  rightElbowVisible?: boolean;
  bodyFrameHeightPercentage: number;
  meetsMinHeightThreshold: boolean;
  bodyPosition: "CENTER" | "LEFT" | "RIGHT" | "TOO_HIGH" | "TOO_LOW" | "OUT_OF_FRAME";
  framingStatus: "OPTIMAL" | "TOO_FAR" | "TOO_CLOSE" | "OUT_OF_FRAME" | "LEANING_OR_OCCLUDED";
  framingGuidance?: string;
  sustainedDeviationMs?: number;
  keypoints?: {
    nose?: [number, number];
    leftShoulder?: [number, number];
    rightShoulder?: [number, number];
    leftElbow?: [number, number];
    rightElbow?: [number, number];
    midHip?: [number, number];
  };
}

export interface AudioActivityTelemetry {
  enabled: boolean;
  active: boolean;
  rmsLevel: number;
  speechDetected: boolean;
}

export interface RiskScoreTelemetry {
  overallScore: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  activeIncidents: string[];
  topContributingFactors: string[];
}

/** Round-wise status, one entry per round of the job's hiring pipeline. */
export type RoundOutcomeKey = "PENDING" | "SELECTED" | "ON_HOLD" | "REJECTED";

/** What a pipeline round is: run by the AI (assessment / live task) or a live interview with people. */
export type JobRoundKindKey = "AI_ASSESSMENT" | "AI_LIVE_TASK" | "LIVE_INTERVIEW";

export interface JobRoundDto {
  position: number;
  kind: JobRoundKindKey;
  name: string;
  description: string | null;
  durationMinutes: number;
  passMark: number | null;
}

export interface JobPipelineDto {
  jobId: string;
  /** True when the job still uses the default three rounds (nothing saved yet). */
  isDefault: boolean;
  rounds: JobRoundDto[];
}

export interface RoundStatusDto {
  /** Position in the pipeline, from 1. */
  round: number;
  name: string;
  /** Human label of the round type ("AI assessment", "Live task", "Live interview"). */
  kind: string;
  roundKind: JobRoundKindKey;
  isFinal: boolean;
  status: RoundOutcomeKey;
  /** The candidate has reached this round (invited / booked / taken). */
  started: boolean;
  isCurrent: boolean;
  scheduledStart: string | null;
  decidedAt: string | null;
  /** Staff only; null in the candidate portal. */
  score: number | null;
}

export interface RoundsOverviewDto {
  currentRound: number;
  currentStatus: RoundOutcomeKey;
  /** Selected in the final round. */
  completed: boolean;
  /** Application closed (rejected / not selected / withdrawn). */
  closed: boolean;
  rounds: RoundStatusDto[];
}
