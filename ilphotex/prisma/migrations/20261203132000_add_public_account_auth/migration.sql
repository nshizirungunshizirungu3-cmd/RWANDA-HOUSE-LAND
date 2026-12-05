-- Add phone-based account identifiers and password auth for public accounts.
ALTER TABLE "AdminUser" ADD COLUMN "phone" TEXT;
ALTER TABLE "MarketplaceUser" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "MarketplaceUser" ADD COLUMN "phone" TEXT;
ALTER TABLE "MarketplaceUser" ADD COLUMN "passwordHash" TEXT;
ALTER TABLE "Agent" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "Agent" ADD COLUMN "phone" TEXT;
ALTER TABLE "Agent" ADD COLUMN "passwordHash" TEXT;

CREATE UNIQUE INDEX "AdminUser_phone_key" ON "AdminUser"("phone");
CREATE UNIQUE INDEX "MarketplaceUser_phone_key" ON "MarketplaceUser"("phone");
CREATE UNIQUE INDEX "Agent_phone_key" ON "Agent"("phone");

CREATE TABLE "MarketplaceUserSession" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceUserSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AgentSession" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HumanCheckChallenge" (
    "id" TEXT NOT NULL,
    "answerHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HumanCheckChallenge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MarketplaceUserSession_tokenHash_key" ON "MarketplaceUserSession"("tokenHash");
CREATE INDEX "MarketplaceUserSession_userId_idx" ON "MarketplaceUserSession"("userId");
CREATE INDEX "MarketplaceUserSession_expiresAt_idx" ON "MarketplaceUserSession"("expiresAt");
CREATE UNIQUE INDEX "AgentSession_tokenHash_key" ON "AgentSession"("tokenHash");
CREATE INDEX "AgentSession_agentId_idx" ON "AgentSession"("agentId");
CREATE INDEX "AgentSession_expiresAt_idx" ON "AgentSession"("expiresAt");
CREATE INDEX "HumanCheckChallenge_expiresAt_idx" ON "HumanCheckChallenge"("expiresAt");

ALTER TABLE "MarketplaceUserSession"
ADD CONSTRAINT "MarketplaceUserSession_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "MarketplaceUser"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AgentSession"
ADD CONSTRAINT "AgentSession_agentId_fkey"
FOREIGN KEY ("agentId") REFERENCES "Agent"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
