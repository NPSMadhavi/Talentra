import type { SlotTime } from "../services/slots.service.js";
import type {
  FileObject,
  InterviewPanelist,
  InterviewRound,
  InterviewSlot,
  Job,
  JobQuestion,
  JoiningDetails,
  Offer,
  OnboardingNegotiation,
  OnboardingTask,
  Admin,
  User,
} from "@verity/db";
import type { FileMeta, InterviewRoundDto, JobPublic, JoiningDetailsDto, OfferDto, OnboardingDto } from "@verity/shared";
import { env } from "../config/env.js";
import { addMs, iso, minutes } from "../utils/time.js";

const LINK_OPEN_TTL_MS = 3 * 24 * 60 * 60 * 1000;

export const fileMeta = (f: FileObject | null | undefined): FileMeta | null =>
  f ? { id: f.id, name: f.originalName, sizeBytes: f.sizeBytes, mimeType: f.mimeType, createdAt: f.createdAt.toISOString() } : null;

export const jobPublic = (job: Job & { questions: JobQuestion[] }): JobPublic => ({
  id: job.id,
  externalRef: job.externalRef,
  title: job.title,
  department: job.department,
  location: job.location,
  employmentType: job.employmentType,
  workplaceType: job.workplaceType,
  experienceText: job.experienceText,
  summary: job.summary,
  hasAssessment: Boolean(job.assessmentTemplateId),
  questions: [...job.questions]
    .sort((a, b) => a.order - b.order)
    .map((q) => ({ id: q.id, prompt: q.prompt, helpText: q.helpText, type: q.type, options: q.options, required: q.required })),
});

export function interviewDto(
  round: InterviewRound & { panelists: InterviewPanelist[]; slots: InterviewSlot[] },
  totalRounds: number,
  now = new Date(),
  /** Recruiter-offered times (rounds 2 and 3); when given they replace the round's own slots. */
  times?: SlotTime[],
): InterviewRoundDto {
  const linkExpired =
    round.status !== "COMPLETED" &&
    round.status !== "CANCELLED" &&
    round.emailSentAt !== null &&
    round.candidateOpenedAt === null &&
    round.emailSentAt.getTime() + LINK_OPEN_TTL_MS <= now.getTime();
  const bookable = !linkExpired && (round.status === "AWAITING_BOOKING" || round.status === "SCHEDULED");
  return {
    id: round.id,
    sequence: round.sequence,
    totalRounds,
    title: round.title,
    description: round.description,
    preparation: round.preparation,
    durationMinutes: round.durationMinutes,
    status: round.status,
    linkExpired,
    bookByAt: iso(round.bookByAt),
    scheduledStart: iso(round.scheduledStart),
    scheduledEnd: iso(round.scheduledEnd),
    panelists: round.panelists.map((p) => ({ name: p.name, title: p.title })),
    slots: bookable && times
      ? times
          .filter((t) => !(round.scheduledStart && t.startsAt.getTime() === round.scheduledStart.getTime()))
          .map((t) => ({
            id: t.id,
            startsAt: t.startsAt.toISOString(),
            endsAt: t.endsAt.toISOString(),
            available: t.available,
            unavailableReason: t.reason ?? null,
            seatsLeft: t.free,
          }))
      : bookable
      ? round.slots
          .filter((s) => !s.bookedAt && s.startsAt > addMs(now, minutes(60)))
          .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
          .map((s) => ({ id: s.id, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString() }))
      : [],
    joinOpensAt: round.scheduledStart ? addMs(round.scheduledStart, -minutes(env.INTERVIEW_JOIN_EARLY_MINUTES)).toISOString() : null,
    joinClosesAt: round.scheduledEnd ? addMs(round.scheduledEnd, minutes(env.INTERVIEW_JOIN_LATE_MINUTES)).toISOString() : null,
  };
}

export const joiningDto = (j: JoiningDetails | null | undefined): JoiningDetailsDto | null =>
  j
    ? {
        startDate: j.startDate.toISOString(),
        arrivalTime: j.arrivalTime,
        location: j.location,
        contactName: j.contactName,
        contactTitle: j.contactTitle,
        whatToBring: j.whatToBring,
        notes: j.notes,
      }
    : null;

export const recruiterDto = (u: (User & { admins: Admin[] }) | null, tenantId: string) =>
  u ? { name: u.displayName, title: u.admins.find((s) => s.tenantId === tenantId)?.title ?? null, email: u.email } : null;

type OfferBaseDto = Pick<OfferDto, "id" | "status" | "terms" | "message" | "letter" | "respondBy" | "sentAt" | "respondedAt" | "signatureName" | "recruiter">;

export const offerDto = (o: Offer, letter: FileObject | null, recruiter: OfferDto["recruiter"]): OfferBaseDto => ({
  id: o.id,
  status: o.status,
  terms: Array.isArray(o.terms) ? (o.terms as { label: string; value: string }[]) : [],
  message: o.message,
  letter: fileMeta(letter),
  respondBy: o.respondBy.toISOString(),
  sentAt: iso(o.sentAt),
  respondedAt: iso(o.respondedAt),
  signatureName: o.signatureName,
  recruiter,
});

export const onboardingDto = (
  tasks: (OnboardingTask & { file: FileObject | null })[],
  joining: JoiningDetails | null,
  negotiations: OnboardingNegotiation[] = [],
  hired = false,
): OnboardingDto => ({
  tasks: [...tasks]
    .sort((a, b) => a.order - b.order)
    .map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      required: t.required,
      status: t.status,
      reviewerNote: t.status === "REJECTED" ? t.reviewerNote : null,
      file: fileMeta(t.file),
      submittedAt: iso(t.submittedAt),
    })),
  joining: joiningDto(joining),
  negotiation: joining
    ? {
        status: joining.negotiationStatus as NonNullable<OnboardingDto["negotiation"]>["status"],
        proposedDate: joining.proposedDate ? joining.proposedDate.toISOString().slice(0, 10) : null,
        requestedDate: joining.candidateRequestedDate ? joining.candidateRequestedDate.toISOString().slice(0, 10) : null,
        requestReason: joining.candidateReason,
        confirmedDate: joining.confirmedDate ? joining.confirmedDate.toISOString().slice(0, 10) : null,
        history: negotiations.map((n) => ({
          actor: n.actor === "HR" ? "HR" : "CANDIDATE",
          action: n.action,
          date: n.proposedDate.toISOString().slice(0, 10),
          reason: n.reason,
          at: n.createdAt.toISOString(),
        })),
      }
    : null,
  hired,
});
