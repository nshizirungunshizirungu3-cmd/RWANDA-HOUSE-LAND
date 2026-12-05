CREATE TYPE "ListingDocumentType" AS ENUM (
    'PROPERTY_OWNERSHIP',
    'LAND_TITLE',
    'OCCUPANCY_PERMIT',
    'VEHICLE_REGISTRATION',
    'OTHER'
);

ALTER TABLE "ListingMedia"
ALTER COLUMN "uploadedByAdminId" DROP NOT NULL,
ADD COLUMN "uploadedByAgentId" TEXT,
ADD COLUMN "documentType" "ListingDocumentType";

CREATE INDEX "ListingMedia_uploadedByAgentId_idx"
ON "ListingMedia"("uploadedByAgentId");

ALTER TABLE "ListingMedia"
ADD CONSTRAINT "ListingMedia_uploadedByAgentId_fkey"
FOREIGN KEY ("uploadedByAgentId") REFERENCES "Agent"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
