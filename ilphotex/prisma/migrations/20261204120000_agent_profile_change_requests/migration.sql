CREATE TYPE "AgentProfileChangeStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "Agent"
ADD COLUMN "latitude" DOUBLE PRECISION,
ADD COLUMN "longitude" DOUBLE PRECISION;

CREATE TABLE "AgentProfileChangeRequest" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "activeAgentId" TEXT,
    "requestedChanges" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "AgentProfileChangeStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedByAdminId" TEXT,
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "AgentProfileChangeRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AgentProfileChangeRequest_activeAgentId_key"
ON "AgentProfileChangeRequest"("activeAgentId");

CREATE INDEX "AgentProfileChangeRequest_agentId_status_createdAt_idx"
ON "AgentProfileChangeRequest"("agentId", "status", "createdAt");

CREATE INDEX "AgentProfileChangeRequest_status_createdAt_idx"
ON "AgentProfileChangeRequest"("status", "createdAt");

ALTER TABLE "AgentProfileChangeRequest"
ADD CONSTRAINT "AgentProfileChangeRequest_agentId_fkey"
FOREIGN KEY ("agentId") REFERENCES "Agent"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AgentProfileChangeRequest"
ADD CONSTRAINT "AgentProfileChangeRequest_reviewedByAdminId_fkey"
FOREIGN KEY ("reviewedByAdminId") REFERENCES "AdminUser"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
