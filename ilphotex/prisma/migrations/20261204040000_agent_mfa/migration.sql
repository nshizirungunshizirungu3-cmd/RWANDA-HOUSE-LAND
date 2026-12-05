ALTER TABLE "Agent"
ADD COLUMN "mfaSecretEncrypted" TEXT,
ADD COLUMN "mfaEnrolledAt" TIMESTAMP(3),
ADD COLUMN "mfaLastTotpStep" BIGINT;

ALTER TABLE "AgentSession"
ADD COLUMN "mfaVerifiedAt" TIMESTAMP(3);

CREATE TABLE "AgentMfaChallenge" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "pendingSecret" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentMfaChallenge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AgentMfaChallenge_tokenHash_key" ON "AgentMfaChallenge"("tokenHash");
CREATE INDEX "AgentMfaChallenge_agentId_idx" ON "AgentMfaChallenge"("agentId");
CREATE INDEX "AgentMfaChallenge_expiresAt_idx" ON "AgentMfaChallenge"("expiresAt");

ALTER TABLE "AgentMfaChallenge"
ADD CONSTRAINT "AgentMfaChallenge_agentId_fkey"
FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
