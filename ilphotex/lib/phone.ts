export function normalizePhone(value: string): string | null {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  let normalized: string;

  if (trimmed.startsWith("+")) {
    normalized = `+${digits}`;
  } else if (digits.startsWith("00")) {
    normalized = `+${digits.slice(2)}`;
  } else if (digits.startsWith("0") && digits.length === 10) {
    normalized = `+250${digits.slice(1)}`;
  } else if (digits.length === 9) {
    normalized = `+250${digits}`;
  } else {
    return null;
  }

  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : null;
}
