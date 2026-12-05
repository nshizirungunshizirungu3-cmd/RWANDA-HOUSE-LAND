CREATE TYPE "MarketplaceRole" AS ENUM ('CUSTOMER', 'SELLER');
CREATE TYPE "SellerStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');
CREATE TYPE "ListingCategory" AS ENUM ('HOUSE', 'LAND', 'CAR', 'OTHER');
CREATE TYPE "ListingType" AS ENUM ('SALE', 'RENT');
CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'ENDED');

ALTER TYPE "ListingStatus" ADD VALUE 'SOLD';
ALTER TYPE "ListingStatus" ADD VALUE 'RENTED';
ALTER TYPE "ListingStatus" ADD VALUE 'EXPIRED';
ALTER TYPE "ListingStatus" ADD VALUE 'SUSPENDED';

ALTER TABLE "MarketplaceUser"
ADD COLUMN "role" "MarketplaceRole" NOT NULL DEFAULT 'CUSTOMER',
ADD COLUMN "sellerStatus" "SellerStatus";

ALTER TABLE "Listing"
ADD COLUMN "description" TEXT,
ADD COLUMN "category" "ListingCategory",
ADD COLUMN "listingType" "ListingType",
ADD COLUMN "price" DECIMAL(16,2),
ADD COLUMN "location" TEXT,
ADD COLUMN "imageUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "sellerId" TEXT,
ADD COLUMN "assignedAgentId" TEXT,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "Listing" ALTER COLUMN "updatedAt" DROP DEFAULT;

CREATE INDEX "MarketplaceUser_role_sellerStatus_idx"
ON "MarketplaceUser"("role", "sellerStatus");
CREATE INDEX "Listing_status_createdAt_idx"
ON "Listing"("status", "createdAt");
CREATE INDEX "Listing_sellerId_idx" ON "Listing"("sellerId");
CREATE INDEX "Listing_assignedAgentId_idx" ON "Listing"("assignedAgentId");

CREATE TABLE "ListingStatusHistory" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "fromStatus" "ListingStatus",
    "toStatus" "ListingStatus" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ListingStatusHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SellerAgentAssignment" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "assignedByAdminId" TEXT NOT NULL,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    CONSTRAINT "SellerAgentAssignment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SellerStatusHistory" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "fromStatus" "SellerStatus",
    "toStatus" "SellerStatus" NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SellerStatusHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ListingStatusHistory_listingId_createdAt_idx"
ON "ListingStatusHistory"("listingId", "createdAt");
CREATE INDEX "ListingStatusHistory_adminId_idx"
ON "ListingStatusHistory"("adminId");
CREATE INDEX "SellerAgentAssignment_sellerId_status_idx"
ON "SellerAgentAssignment"("sellerId", "status");
CREATE INDEX "SellerAgentAssignment_agentId_status_idx"
ON "SellerAgentAssignment"("agentId", "status");
CREATE INDEX "SellerAgentAssignment_assignedByAdminId_idx"
ON "SellerAgentAssignment"("assignedByAdminId");
CREATE INDEX "SellerStatusHistory_sellerId_createdAt_idx"
ON "SellerStatusHistory"("sellerId", "createdAt");
CREATE INDEX "SellerStatusHistory_adminId_idx"
ON "SellerStatusHistory"("adminId");

ALTER TABLE "Listing"
ADD CONSTRAINT "Listing_sellerId_fkey"
FOREIGN KEY ("sellerId") REFERENCES "MarketplaceUser"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Listing"
ADD CONSTRAINT "Listing_assignedAgentId_fkey"
FOREIGN KEY ("assignedAgentId") REFERENCES "Agent"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ListingStatusHistory"
ADD CONSTRAINT "ListingStatusHistory_listingId_fkey"
FOREIGN KEY ("listingId") REFERENCES "Listing"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ListingStatusHistory"
ADD CONSTRAINT "ListingStatusHistory_adminId_fkey"
FOREIGN KEY ("adminId") REFERENCES "AdminUser"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SellerAgentAssignment"
ADD CONSTRAINT "SellerAgentAssignment_sellerId_fkey"
FOREIGN KEY ("sellerId") REFERENCES "MarketplaceUser"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SellerAgentAssignment"
ADD CONSTRAINT "SellerAgentAssignment_agentId_fkey"
FOREIGN KEY ("agentId") REFERENCES "Agent"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SellerAgentAssignment"
ADD CONSTRAINT "SellerAgentAssignment_assignedByAdminId_fkey"
FOREIGN KEY ("assignedByAdminId") REFERENCES "AdminUser"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SellerStatusHistory"
ADD CONSTRAINT "SellerStatusHistory_sellerId_fkey"
FOREIGN KEY ("sellerId") REFERENCES "MarketplaceUser"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SellerStatusHistory"
ADD CONSTRAINT "SellerStatusHistory_adminId_fkey"
FOREIGN KEY ("adminId") REFERENCES "AdminUser"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
