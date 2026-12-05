const rentalPeriods = ["DAY", "MONTH", "YEAR"] as const;

export const sellerHouseFeatureOptions = [
  { key: "bedrooms", label: "Bedrooms" },
  { key: "bathrooms", label: "Bathrooms" },
  { key: "parking", label: "Parking spaces" },
  { key: "livingRoom", label: "Living rooms" },
  { key: "diningRoom", label: "Dining rooms" },
  { key: "familyRoom", label: "Family rooms" },
  { key: "modernKitchen", label: "Modern kitchens" },
  { key: "gardens", label: "Gardens" },
] as const;

export type SellerHouseFeatureKey = (typeof sellerHouseFeatureOptions)[number]["key"];
export type SellerHouseFeatures = Partial<Record<SellerHouseFeatureKey, number>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSellerHouseFeatures(
  category: unknown,
  value: unknown,
): SellerHouseFeatures | null | undefined {
  if (category !== "HOUSE") return value == null ? null : undefined;
  if (value == null) return {};
  if (!isRecord(value)) return undefined;

  const entries = Object.entries(value);
  if (entries.length > sellerHouseFeatureOptions.length) return undefined;
  const parsed: SellerHouseFeatures = {};
  for (const [key, count] of entries) {
    const option = sellerHouseFeatureOptions.find((feature) => feature.key === key);
    if (!option || typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 99) return undefined;
    parsed[option.key] = count;
  }
  return parsed;
}

export function sellerHouseFeatureEntries(value: unknown) {
  const features = parseSellerHouseFeatures("HOUSE", value);
  if (!features) return [];
  return sellerHouseFeatureOptions.flatMap(({ key, label }) => {
    const count = features[key];
    return count === undefined ? [] : [{ key, label, count }];
  });
}

function parseDate(value: unknown): Date | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? undefined : date;
}

export function parseSellerRentalTerms(
  listingType: unknown,
  periodValue: unknown,
  availableFromValue: unknown,
  availableUntilValue: unknown,
) {
  if (listingType === "SALE") {
    if (periodValue !== null || availableFromValue !== null || availableUntilValue !== null) return null;
    return { rentalPeriod: null, availableFrom: null, availableUntil: null };
  }
  const rentalPeriod = rentalPeriods.find((period) => period === periodValue);
  if (listingType !== "RENT" || !rentalPeriod) return null;

  const availableFrom = parseDate(availableFromValue);
  const availableUntil = parseDate(availableUntilValue);
  if (!availableFrom || !availableUntil || availableUntil < availableFrom) return null;

  return {
    rentalPeriod,
    availableFrom,
    availableUntil,
  };
}

export function parseSellerCategoryDetails(
  category: unknown,
  detailsValue: unknown,
  landUpiValue: unknown,
) {
  if (typeof detailsValue !== "string") return null;
  const categoryDetails = detailsValue.trim();
  if (category === "HOUSE" && !categoryDetails) return { categoryDetails, landUpi: null };
  if (categoryDetails.length < 10 || categoryDetails.length > 1_500_000) return null;

  if (category === "LAND") {
    if (typeof landUpiValue !== "string") return null;
    const landUpi = landUpiValue.trim();
    if (landUpi.length < 3 || landUpi.length > 100) return null;
    return { categoryDetails, landUpi };
  }
  if (!["HOUSE", "CAR", "OTHER"].includes(String(category)) || landUpiValue !== null) return null;
  return { categoryDetails, landUpi: null };
}
