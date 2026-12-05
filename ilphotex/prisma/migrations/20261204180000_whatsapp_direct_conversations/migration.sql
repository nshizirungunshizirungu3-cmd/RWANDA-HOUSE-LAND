ALTER TYPE "SupportChannel" ADD VALUE 'DIRECT';

ALTER TABLE "SupportThread"
ADD COLUMN "directKey" TEXT;

CREATE UNIQUE INDEX "SupportThread_directKey_key"
ON "SupportThread"("directKey");
