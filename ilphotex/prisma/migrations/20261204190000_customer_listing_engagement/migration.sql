CREATE TABLE "CustomerSavedListing" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerSavedListing_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerRecentlyViewedListing" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "firstViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "viewCount" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "CustomerRecentlyViewedListing_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CustomerSavedListing_customerId_listingId_key"
ON "CustomerSavedListing"("customerId", "listingId");

CREATE INDEX "CustomerSavedListing_customerId_createdAt_idx"
ON "CustomerSavedListing"("customerId", "createdAt");

CREATE INDEX "CustomerSavedListing_listingId_idx"
ON "CustomerSavedListing"("listingId");

CREATE UNIQUE INDEX "CustomerRecentlyViewedListing_customerId_listingId_key"
ON "CustomerRecentlyViewedListing"("customerId", "listingId");

CREATE INDEX "CustomerRecentlyViewedListing_customerId_lastViewedAt_idx"
ON "CustomerRecentlyViewedListing"("customerId", "lastViewedAt");

CREATE INDEX "CustomerRecentlyViewedListing_listingId_idx"
ON "CustomerRecentlyViewedListing"("listingId");

ALTER TABLE "CustomerSavedListing"
ADD CONSTRAINT "CustomerSavedListing_customerId_fkey"
FOREIGN KEY ("customerId") REFERENCES "MarketplaceUser"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CustomerSavedListing"
ADD CONSTRAINT "CustomerSavedListing_listingId_fkey"
FOREIGN KEY ("listingId") REFERENCES "Listing"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CustomerRecentlyViewedListing"
ADD CONSTRAINT "CustomerRecentlyViewedListing_customerId_fkey"
FOREIGN KEY ("customerId") REFERENCES "MarketplaceUser"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CustomerRecentlyViewedListing"
ADD CONSTRAINT "CustomerRecentlyViewedListing_listingId_fkey"
FOREIGN KEY ("listingId") REFERENCES "Listing"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
