-- Candidate username + password accounts
ALTER TABLE "User" ADD COLUMN "username" TEXT;
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- Extended candidate profile (personal, address, professional, education)
ALTER TABLE "Candidate" ADD COLUMN "dateOfBirth" TIMESTAMP(3),
ADD COLUMN "gender" TEXT,
ADD COLUMN "addressLine" TEXT,
ADD COLUMN "state" TEXT,
ADD COLUMN "country" TEXT,
ADD COLUMN "postalCode" TEXT,
ADD COLUMN "currentCompany" TEXT,
ADD COLUMN "currentDesignation" TEXT,
ADD COLUMN "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "linkedinUrl" TEXT,
ADD COLUMN "portfolioUrl" TEXT,
ADD COLUMN "education" JSONB;
