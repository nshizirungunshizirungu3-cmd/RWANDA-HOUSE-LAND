const textFields = [
  "email",
  "country",
  "province",
  "district",
  "sector",
  "cell",
  "village",
  "referralSource",
] as const;

type TextField = (typeof textFields)[number];
export type AgentProfileChangeValues = Partial<
  Record<TextField, string | null>
> & {
  latitude?: number | null;
  longitude?: number | null;
};

type ParseResult =
  | { ok: true; changes: AgentProfileChangeValues }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseAgentProfileChanges(value: unknown): ParseResult {
  if (!isRecord(value) || !Object.keys(value).length) {
    return { ok: false, error: "Choose at least one profile field to change." };
  }

  const allowedFields = new Set<string>([
    ...textFields,
    "latitude",
    "longitude",
  ]);
  if (Object.keys(value).some((field) => !allowedFields.has(field))) {
    return { ok: false, error: "Choose valid profile fields to request." };
  }

  const changes: AgentProfileChangeValues = {};
  for (const field of textFields) {
    if (!(field in value)) continue;
    const raw = value[field];
    if (raw !== null && typeof raw !== "string") {
      return { ok: false, error: "Requested profile details must be text." };
    }
    const text = typeof raw === "string" ? raw.trim() : "";
    if (text.length > (field === "email" ? 254 : 100)) {
      return { ok: false, error: "One or more requested profile fields are too long." };
    }
    const normalized =
      text.length === 0
        ? null
        : field === "email"
          ? text.toLowerCase()
          : text;
    if (
      field === "email" &&
      normalized !== null &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
    ) {
      return { ok: false, error: "Enter a valid email address." };
    }
    changes[field] = normalized;
  }

  const hasLatitude = "latitude" in value;
  const hasLongitude = "longitude" in value;
  if (hasLatitude !== hasLongitude) {
    return { ok: false, error: "Submit both location coordinates together." };
  }
  if (hasLatitude && hasLongitude) {
    const { latitude, longitude } = value;
    if (latitude === null && longitude === null) {
      changes.latitude = null;
      changes.longitude = null;
    } else if (
      typeof latitude === "number" &&
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      typeof longitude === "number" &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180
    ) {
      changes.latitude = latitude;
      changes.longitude = longitude;
    } else {
      return { ok: false, error: "Choose a valid location on the map." };
    }
  }

  return { ok: true, changes };
}
