CREATE TYPE "PasswordResetAccountType" AS ENUM ('ADMIN', 'AGENT', 'MARKETPLACE');

CREATE TABLE "PasswordResetChallenge" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "emailHash" TEXT NOT NULL,
    "ipHash" TEXT,
    "accountType" "PasswordResetAccountType",
    "accountId" TEXT,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "resetTokenHash" TEXT,
    "resetTokenExpiresAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetChallenge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PasswordResetChallenge_tokenHash_key" ON "PasswordResetChallenge"("tokenHash");
CREATE UNIQUE INDEX "PasswordResetChallenge_resetTokenHash_key" ON "PasswordResetChallenge"("resetTokenHash");
CREATE INDEX "PasswordResetChallenge_emailHash_createdAt_idx" ON "PasswordResetChallenge"("emailHash", "createdAt");
CREATE INDEX "PasswordResetChallenge_ipHash_createdAt_idx" ON "PasswordResetChallenge"("ipHash", "createdAt");
CREATE INDEX "PasswordResetChallenge_expiresAt_idx" ON "PasswordResetChallenge"("expiresAt");
