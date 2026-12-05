ALTER TABLE "Listing"
ADD COLUMN "latitude" DOUBLE PRECISION,
ADD COLUMN "longitude" DOUBLE PRECISION;

CREATE TABLE "SupportAttachment" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "uploadedByAgentId" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupportAttachment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SupportAttachment_objectKey_key"
ON "SupportAttachment"("objectKey");

CREATE INDEX "SupportAttachment_threadId_createdAt_idx"
ON "SupportAttachment"("threadId", "createdAt");

CREATE INDEX "SupportAttachment_uploadedByAgentId_idx"
ON "SupportAttachment"("uploadedByAgentId");

ALTER TABLE "SupportAttachment"
ADD CONSTRAINT "SupportAttachment_threadId_fkey"
FOREIGN KEY ("threadId") REFERENCES "SupportThread"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SupportAttachment"
ADD CONSTRAINT "SupportAttachment_uploadedByAgentId_fkey"
FOREIGN KEY ("uploadedByAgentId") REFERENCES "Agent"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
