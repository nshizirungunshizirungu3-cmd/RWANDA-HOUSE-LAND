ALTER TABLE "MarketplaceUser"
ADD COLUMN "latitude" DOUBLE PRECISION,
ADD COLUMN "longitude" DOUBLE PRECISION,
ADD COLUMN "profilePhotoBytes" BYTEA,
ADD COLUMN "profilePhotoMimeType" TEXT,
ADD COLUMN "notificationPreferences" JSONB;
