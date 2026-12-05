CREATE TYPE "RentalBillingPeriod" AS ENUM ('DAY', 'MONTH', 'YEAR');

ALTER TABLE "Listing"
ADD COLUMN "rentalPeriod" "RentalBillingPeriod",
ADD COLUMN "availableFrom" TIMESTAMP(3),
ADD COLUMN "availableUntil" TIMESTAMP(3);
