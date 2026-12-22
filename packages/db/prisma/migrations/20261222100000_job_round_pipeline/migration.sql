-- Per-job hiring pipeline (ordered rounds) and the snapshot each application follows.
CREATE TYPE "JobRoundKind" AS ENUM ('AI_ASSESSMENT', 'AI_LIVE_TASK', 'LIVE_INTERVIEW');

CREATE TABLE "JobRound" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" "JobRoundKind" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "durationMinutes" INTEGER NOT NULL,
    "passMark" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "JobRound_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "JobRound_jobId_position_key" ON "JobRound"("jobId", "position");

ALTER TABLE "JobRound" ADD CONSTRAINT "JobRound_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Application" ADD COLUMN "pipeline" JSONB;
