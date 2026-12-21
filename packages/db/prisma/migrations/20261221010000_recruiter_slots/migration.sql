-- Recruiter-offered interview slots (one row = one recruiter, one candidate, one time)
CREATE TABLE "RecruiterSlot" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "staffUserId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "bookedRoundId" TEXT,
    "bookedAt" TIMESTAMP(3),
    CONSTRAINT "RecruiterSlot_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RecruiterSlot_bookedRoundId_key" ON "RecruiterSlot"("bookedRoundId");
CREATE UNIQUE INDEX "RecruiterSlot_staffUserId_sequence_startsAt_key" ON "RecruiterSlot"("staffUserId", "sequence", "startsAt");
CREATE INDEX "RecruiterSlot_tenantId_sequence_startsAt_idx" ON "RecruiterSlot"("tenantId", "sequence", "startsAt");
ALTER TABLE "RecruiterSlot" ADD CONSTRAINT "RecruiterSlot_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecruiterSlot" ADD CONSTRAINT "RecruiterSlot_staffUserId_fkey" FOREIGN KEY ("staffUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecruiterSlot" ADD CONSTRAINT "RecruiterSlot_bookedRoundId_fkey" FOREIGN KEY ("bookedRoundId") REFERENCES "InterviewRound"("id") ON DELETE SET NULL ON UPDATE CASCADE;
