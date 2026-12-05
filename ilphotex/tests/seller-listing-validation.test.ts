import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseSellerCategoryDetails,
  parseSellerHouseFeatures,
  parseSellerRentalTerms,
  sellerHouseFeatureEntries,
} from "../lib/seller-listing-validation";
import { sanitizeSellerRichText } from "../lib/seller-rich-text";

test("sale listings must not carry rental terms", () => {
  assert.deepEqual(parseSellerRentalTerms("SALE", null, null, null), {
    rentalPeriod: null,
    availableFrom: null,
    availableUntil: null,
  });
  assert.equal(parseSellerRentalTerms("SALE", "MONTH", null, null), null);
});

test("rental listings accept a supported billing period and ordered dates", () => {
  assert.deepEqual(
    parseSellerRentalTerms("RENT", "MONTH", "2026-12-10", "2027-01-10"),
    {
      rentalPeriod: "MONTH",
      availableFrom: new Date("2026-12-10T00:00:00.000Z"),
      availableUntil: new Date("2027-01-10T00:00:00.000Z"),
    },
  );
});

test("rental listings reject invalid periods, calendar dates, and reversed availability", () => {
  assert.equal(parseSellerRentalTerms("RENT", "WEEK", "2026-12-10", "2027-01-10"), null);
  assert.equal(parseSellerRentalTerms("RENT", "DAY", "2026-02-30", "2026-03-10"), null);
  assert.equal(parseSellerRentalTerms("RENT", "YEAR", "2027-01-10", "2026-12-10"), null);
});

test("category details require a land UPI only for land listings", () => {
  assert.deepEqual(parseSellerCategoryDetails("LAND", "Residential plot near the road.", "UPI-123"), {
    categoryDetails: "Residential plot near the road.",
    landUpi: "UPI-123",
  });
  assert.equal(parseSellerCategoryDetails("LAND", "Residential plot near the road.", null), null);
  assert.equal(parseSellerCategoryDetails("HOUSE", "Three bedrooms and a garden.", "UPI-123"), null);
  assert.deepEqual(parseSellerCategoryDetails("HOUSE", "", null), {
    categoryDetails: "",
    landUpi: null,
  });
  assert.equal(parseSellerCategoryDetails("CAR", "", null), null);
  assert.equal(parseSellerCategoryDetails("CAR", "Good.", null), null);
});

test("house features allow selected positive integer quantities only", () => {
  assert.deepEqual(
    parseSellerHouseFeatures("HOUSE", { bedrooms: 3, bathrooms: 2, modernKitchen: 1 }),
    { bedrooms: 3, bathrooms: 2, modernKitchen: 1 },
  );
  assert.deepEqual(parseSellerHouseFeatures("HOUSE", null), {});
  assert.equal(parseSellerHouseFeatures("HOUSE", { gardens: 1.5 }), undefined);
  assert.equal(parseSellerHouseFeatures("HOUSE", { bedrooms: 0 }), undefined);
  assert.equal(parseSellerHouseFeatures("HOUSE", { unknownFeature: 1 }), undefined);
  assert.equal(parseSellerHouseFeatures("LAND", { bedrooms: 2 }), undefined);
  assert.equal(parseSellerHouseFeatures("LAND", null), null);
});

test("house feature values include their human-readable labels", () => {
  assert.deepEqual(
    sellerHouseFeatureEntries({ bedrooms: 3, gardens: 1 }),
    [
      { key: "bedrooms", label: "Bedrooms", count: 3 },
      { key: "gardens", label: "Gardens", count: 1 },
    ],
  );
});

test("seller rich text preserves formatting while removing unsafe markup", () => {
  const result = sanitizeSellerRichText(
    '<h2 style="text-align:center">A <strong>bright</strong> home</h2><script>alert(1)</script><a href="javascript:alert(1)">bad link</a>',
  );
  assert.ok(result);
  assert.match(result.html, /<h2/);
  assert.match(result.html, /<strong>bright<\/strong>/);
  assert.doesNotMatch(result.html, /script|javascript:/i);
  assert.equal(result.plainText, "A bright homebad link");
});

test("seller rich text accepts embedded raster images but not SVG data URLs", () => {
  const raster = sanitizeSellerRichText(
    '<p>Photo content text</p><img src="data:image/png;base64,aGVsbG8=" alt="House">',
  );
  const svg = sanitizeSellerRichText(
    '<p>Photo content text</p><img src="data:image/svg+xml;base64,PHN2Zy8+" alt="Unsafe">',
  );
  assert.ok(raster?.html.includes('src="data:image/png;base64,aGVsbG8="'));
  assert.ok(svg);
  assert.doesNotMatch(svg.html, /data:image\/svg/i);
});
