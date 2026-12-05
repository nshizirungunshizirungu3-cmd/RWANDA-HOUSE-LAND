ALTER TYPE "AgentStatus" ADD VALUE 'REJECTED';

CREATE TABLE "AgentStatusHistory" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "fromStatus" "AgentStatus",
    "toStatus" "AgentStatus" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentStatusHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AgentStatusHistory_agentId_createdAt_idx" ON "AgentStatusHistory"("agentId", "createdAt");
CREATE INDEX "AgentStatusHistory_adminId_idx" ON "AgentStatusHistory"("adminId");

ALTER TABLE "AgentStatusHistory" ADD CONSTRAINT "AgentStatusHistory_agentId_fkey"
FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AgentStatusHistory" ADD CONSTRAINT "AgentStatusHistory_adminId_fkey"
FOREIGN KEY ("adminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
