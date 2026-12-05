CREATE TYPE "SellerAgentAssignmentRequestStatus" AS ENUM (
  'PENDING',
  'ACCEPTED',
  'DECLINED'
);

ALTER TABLE "SellerAgentAssignment"
ALTER COLUMN "assignedByAdminId" DROP NOT NULL;

ALTER TABLE "SellerAgentAssignment"
DROP CONSTRAINT "SellerAgentAssignment_assignedByAdminId_fkey";

ALTER TABLE "SellerAgentAssignment"
ADD CONSTRAINT "SellerAgentAssignment_assignedByAdminId_fkey"
FOREIGN KEY ("assignedByAdminId") REFERENCES "AdminUser"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "SellerAgentAssignmentRequest" (
  "id" TEXT NOT NULL,
  "sellerId" TEXT NOT NULL,
  "agentId" TEXT NOT NULL,
  "status" "SellerAgentAssignmentRequestStatus" NOT NULL DEFAULT 'PENDING',
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "respondedAt" TIMESTAMP(3),
  CONSTRAINT "SellerAgentAssignmentRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SellerAgentAssignmentRequest_sellerId_status_requestedAt_idx"
ON "SellerAgentAssignmentRequest"("sellerId", "status", "requestedAt");

CREATE INDEX "SellerAgentAssignmentRequest_agentId_status_requestedAt_idx"
ON "SellerAgentAssignmentRequest"("agentId", "status", "requestedAt");

ALTER TABLE "SellerAgentAssignmentRequest"
ADD CONSTRAINT "SellerAgentAssignmentRequest_sellerId_fkey"
FOREIGN KEY ("sellerId") REFERENCES "MarketplaceUser"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SellerAgentAssignmentRequest"
ADD CONSTRAINT "SellerAgentAssignmentRequest_agentId_fkey"
FOREIGN KEY ("agentId") REFERENCES "Agent"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
