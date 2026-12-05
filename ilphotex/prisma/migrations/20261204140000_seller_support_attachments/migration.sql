ALTER TABLE "SupportAttachment"
ALTER COLUMN "uploadedByAgentId" DROP NOT NULL,
ADD COLUMN "uploadedBySellerId" TEXT;

CREATE INDEX "SupportAttachment_uploadedBySellerId_idx"
ON "SupportAttachment"("uploadedBySellerId");

ALTER TABLE "SupportAttachment"
ADD CONSTRAINT "SupportAttachment_uploadedBySellerId_fkey"
FOREIGN KEY ("uploadedBySellerId") REFERENCES "MarketplaceUser"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
