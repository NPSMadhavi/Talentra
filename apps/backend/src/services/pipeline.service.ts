/**
 * The hiring pipeline: the ordered rounds a job's candidates go through.
 *
 *   AI_ASSESSMENT   the proctored AI assessment (always the first round; AssessmentInvite roundNumber 1)
 *   AI_LIVE_TASK    the AI-generated live coding / simulation task (TechnicalProjectAssessment, at most one)
 *   LIVE_INTERVIEW  a live video interview booked from recruiter slots (InterviewRound, sequence = position)
 *
 * The last round is always a live interview: it is where the hire decision is made and the offer starts.
 * A job without saved rounds uses DEFAULT_PIPELINE. Each application keeps a snapshot of the rounds it
 * started with (Application.pipeline), so editing a job's rounds never changes a candidate mid-process.
 */
import { z } from "zod";
import { prisma, Prisma, type Tenant } from "@verity/db";
import type { JobPipelineDto, JobRoundDto, JobRoundKindKey } from "@verity/shared";
import { HttpError } from "../utils/errors.js";

export const ROUND_KIND_LABEL: Record<JobRoundKindKey, string> = {
  AI_ASSESSMENT: "AI assessment",
  AI_LIVE_TASK: "Live task",
  LIVE_INTERVIEW: "Live interview",
};

export const DEFAULT_PIPELINE: JobRoundDto[] = [
  {
    position: 1,
    kind: "AI_ASSESSMENT",
    name: "First Round",
    description: "Proctored AI assessment built from the job description.",
    durationMinutes: 60,
    passMark: null,
  },
  {
    position: 2,
    kind: "AI_LIVE_TASK",
    name: "Second Round",
    description: "AI-generated live task checked automatically against test cases.",
    durationMinutes: 60,
    passMark: null,
  },
  {
    position: 3,
    kind: "LIVE_INTERVIEW",
    name: "Final Round",
    description: "A live video interview with the hiring team about your experience, the role and next steps.",
    durationMinutes: 45,
    passMark: null,
  },
];

export const MIN_ROUNDS = 2;
export const MAX_ROUNDS = 8;

const roundInputSchema = z.object({
  kind: z.enum(["AI_ASSESSMENT", "AI_LIVE_TASK", "LIVE_INTERVIEW"]),
  name: z.string().trim().min(1, "Give the round a name").max(80),
  description: z.string().trim().max(1000).nullish(),
  durationMinutes: z.coerce.number().int().min(5).max(480),
  passMark: z.coerce.number().int().min(0).max(100).nullish(),
});
export const pipelineInputSchema = z.object({ rounds: z.array(roundInputSchema).min(1).max(MAX_ROUNDS) });
export type PipelineInput = z.infer<typeof pipelineInputSchema>;

/** Checks the rules the round automation depends on; returns the rounds numbered from 1. */
export function normalisePipeline(input: PipelineInput["rounds"]): JobRoundDto[] {
  const fields: Record<string, string[]> = {};
  if (input.length < MIN_ROUNDS || input.length > MAX_ROUNDS) {
    fields.rounds = [`A hiring process has ${MIN_ROUNDS} to ${MAX_ROUNDS} rounds.`];
  } else {
    if (input[0]!.kind !== "AI_ASSESSMENT") {
      fields["rounds.0.kind"] = ["The first round must be an AI assessment."];
    }
    if (input[input.length - 1]!.kind !== "LIVE_INTERVIEW") {
      fields[`rounds.${input.length - 1}.kind`] = ["The final round must be a live interview."];
    }
    const assessments = input.map((r, i) => (r.kind === "AI_ASSESSMENT" ? i : -1)).filter((i) => i >= 0);
    if (assessments.length > 1) fields[`rounds.${assessments[1]}.kind`] = ["A hiring process can have one AI assessment round."];
    const tasks = input.map((r, i) => (r.kind === "AI_LIVE_TASK" ? i : -1)).filter((i) => i >= 0);
    if (tasks.length > 1) fields[`rounds.${tasks[1]}.kind`] = ["A hiring process can have one AI live task."];
  }
  if (Object.keys(fields).length) {
    throw new HttpError(400, "invalid_pipeline", Object.values(fields)[0]![0], fields);
  }
  return input.map((r, i) => ({
    position: i + 1,
    kind: r.kind,
    name: r.name,
    description: r.description?.trim() || null,
    durationMinutes: r.durationMinutes,
    passMark: r.passMark ?? null,
  }));
}

/** A stored snapshot, if it is a usable pipeline. */
function parseSnapshot(raw: unknown): JobRoundDto[] | null {
  if (!Array.isArray(raw) || raw.length < MIN_ROUNDS) return null;
  const parsed = z.array(roundInputSchema).safeParse(raw);
  if (!parsed.success) return null;
  try {
    return normalisePipeline(parsed.data);
  } catch {
    return null;
  }
}

type JobRoundRow = { position: number; kind: JobRoundKindKey; name: string; description: string | null; durationMinutes: number; passMark: number | null };
const toDto = (r: JobRoundRow): JobRoundDto => ({
  position: r.position,
  kind: r.kind,
  name: r.name,
  description: r.description,
  durationMinutes: r.durationMinutes,
  passMark: r.passMark,
});

async function jobRoundsMap(jobIds: string[]): Promise<Map<string, JobRoundDto[]>> {
  const ids = [...new Set(jobIds)];
  if (!ids.length) return new Map();
  const rows = await prisma.jobRound.findMany({ where: { jobId: { in: ids } }, orderBy: { position: "asc" } });
  const map = new Map<string, JobRoundDto[]>();
  for (const r of rows) {
    const list = map.get(r.jobId) ?? [];
    list.push(toDto(r as JobRoundRow));
    map.set(r.jobId, list);
  }
  return map;
}

export async function jobPipeline(jobId: string): Promise<JobPipelineDto> {
  const rounds = (await jobRoundsMap([jobId])).get(jobId);
  return { jobId, isDefault: !rounds?.length, rounds: rounds?.length ? rounds : DEFAULT_PIPELINE };
}

/** Pipelines for many applications at once (admin lists). */
export async function pipelinesFor(apps: { id: string; jobId: string; pipeline: unknown }[]): Promise<Map<string, JobRoundDto[]>> {
  const needJob = apps.filter((a) => !parseSnapshot(a.pipeline)).map((a) => a.jobId);
  const byJob = await jobRoundsMap(needJob);
  return new Map(
    apps.map((a) => {
      const own = parseSnapshot(a.pipeline);
      const job = byJob.get(a.jobId);
      return [a.id, own ?? (job?.length ? job : DEFAULT_PIPELINE)];
    }),
  );
}

export async function pipelineForApplication(applicationId: string): Promise<JobRoundDto[]> {
  const app = await prisma.application.findUnique({ where: { id: applicationId }, select: { id: true, jobId: true, pipeline: true } });
  if (!app) throw new HttpError(404, "not_found", "Application not found");
  return (await pipelinesFor([app])).get(app.id)!;
}

/** Fixes the application's rounds once it enters the process; later job edits don't affect it. */
export async function snapshotPipeline(applicationId: string): Promise<JobRoundDto[]> {
  const app = await prisma.application.findUnique({ where: { id: applicationId }, select: { id: true, jobId: true, pipeline: true } });
  if (!app) throw new HttpError(404, "not_found", "Application not found");
  const existing = parseSnapshot(app.pipeline);
  if (existing) return existing;
  const rounds = (await pipelinesFor([app])).get(app.id)!;
  await prisma.application.update({ where: { id: app.id }, data: { pipeline: rounds as unknown as Prisma.InputJsonValue } });
  return rounds;
}

/** Applications that have entered the rounds (anything beyond resume screening). */
const startedWhere = (jobId: string): Prisma.ApplicationWhereInput => ({
  jobId,
  pipeline: { equals: Prisma.DbNull },
  OR: [
    { assessmentInvites: { some: {} } },
    { technicalProject: { isNot: null } },
    { interviewRounds: { some: {} } },
    { stage: { in: ["ASSESSMENT", "INTERVIEW", "OFFER", "ONBOARDING", "HIRED"] } },
  ],
});

/** Replaces a job's rounds. Candidates already in the process keep the rounds they started with. */
export async function saveJobPipeline(jobId: string, input: PipelineInput["rounds"]): Promise<JobPipelineDto> {
  const rounds = normalisePipeline(input);
  const before = await jobPipeline(jobId);
  await prisma.$transaction(async (tx) => {
    await tx.application.updateMany({
      where: startedWhere(jobId),
      data: { pipeline: before.rounds as unknown as Prisma.InputJsonValue },
    });
    await tx.jobRound.deleteMany({ where: { jobId } });
    await tx.jobRound.createMany({
      data: rounds.map((r) => ({
        jobId,
        position: r.position,
        kind: r.kind,
        name: r.name,
        description: r.description,
        durationMinutes: r.durationMinutes,
        passMark: r.passMark,
      })),
    });
  });
  return jobPipeline(jobId);
}

// ── Helpers used by the round automation ──

export const finalPosition = (pipeline: JobRoundDto[]) => pipeline.length;
export const roundAt = (pipeline: JobRoundDto[], position: number) => pipeline[position - 1] ?? null;
export const liveTaskPosition = (pipeline: JobRoundDto[]) => pipeline.find((r) => r.kind === "AI_LIVE_TASK")?.position ?? null;

/**
 * Before rounds were configurable, the Round 2 live task was booked through an InterviewRound with
 * sequence 2 and a "bh-r2-" room. Those rows belong to the live task, never to an interview round.
 */
export const isLegacyLiveTaskBooking = (r: { sequence: number; roomName?: string | null }) =>
  r.sequence === 2 && Boolean(r.roomName?.startsWith("bh-r2-"));

export type TenantLite = Pick<Tenant, "id" | "slug" | "name" | "timezone" | "brandColor" | "logoUrl">;
