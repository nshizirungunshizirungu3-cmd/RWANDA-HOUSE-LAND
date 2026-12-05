ALTER TABLE "SupportThread"
ADD COLUMN "guestAccessTokenHash" TEXT,
ADD COLUMN "guestAccessExpiresAt" TIMESTAMP(3);

CREATE INDEX "SupportThread_guestAccessTokenHash_guestAccessExpiresAt_idx"
ON "SupportThread"("guestAccessTokenHash", "guestAccessExpiresAt");
