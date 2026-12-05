ALTER TABLE "Agent"
ADD COLUMN "profilePhotoUrl" TEXT,
ADD COLUMN "notificationPreferences" JSONB;

CREATE TABLE "AgentFollowUp" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "sellerAssignmentId" TEXT,
    "customerInquiryId" TEXT,
    "note" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AgentFollowUp_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AgentFollowUp_agentId_dueAt_completedAt_idx"
ON "AgentFollowUp"("agentId", "dueAt", "completedAt");

CREATE INDEX "AgentFollowUp_sellerAssignmentId_dueAt_idx"
ON "AgentFollowUp"("sellerAssignmentId", "dueAt");

CREATE INDEX "AgentFollowUp_customerInquiryId_dueAt_idx"
ON "AgentFollowUp"("customerInquiryId", "dueAt");

ALTER TABLE "AgentFollowUp"
ADD CONSTRAINT "AgentFollowUp_agentId_fkey"
FOREIGN KEY ("agentId") REFERENCES "Agent"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AgentFollowUp"
ADD CONSTRAINT "AgentFollowUp_sellerAssignmentId_fkey"
FOREIGN KEY ("sellerAssignmentId") REFERENCES "SellerAgentAssignment"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AgentFollowUp"
ADD CONSTRAINT "AgentFollowUp_customerInquiryId_fkey"
FOREIGN KEY ("customerInquiryId") REFERENCES "CustomerInquiry"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
