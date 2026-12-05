ALTER TABLE "AdminUser"
ADD COLUMN "mfaSecretEncrypted" TEXT,
ADD COLUMN "mfaEnrolledAt" TIMESTAMP(3),
ADD COLUMN "mfaLastTotpStep" BIGINT;

ALTER TABLE "AdminSession"
ADD COLUMN "mfaVerifiedAt" TIMESTAMP(3);

CREATE TABLE "AdminMfaChallenge" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "pendingSecret" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminMfaChallenge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AdminMfaChallenge_tokenHash_key"
ON "AdminMfaChallenge"("tokenHash");

CREATE INDEX "AdminMfaChallenge_adminId_idx"
ON "AdminMfaChallenge"("adminId");

CREATE INDEX "AdminMfaChallenge_expiresAt_idx"
ON "AdminMfaChallenge"("expiresAt");

ALTER TABLE "AdminMfaChallenge"
ADD CONSTRAINT "AdminMfaChallenge_adminId_fkey"
FOREIGN KEY ("adminId") REFERENCES "AdminUser"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
