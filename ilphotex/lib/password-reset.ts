import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

export const PASSWORD_RESET_CODE_TTL_MS = 10 * 60 * 1000;
export const PASSWORD_RESET_TOKEN_TTL_MS = 10 * 60 * 1000;
export const PASSWORD_RESET_MAX_ATTEMPTS = 5;
export const PASSWORD_RESET_EMAIL_WINDOW_MS = 30 * 60 * 1000;
export const PASSWORD_RESET_EMAIL_REQUEST_LIMIT = 3;
export const PASSWORD_RESET_IP_WINDOW_MS = 60 * 60 * 1000;
export const PASSWORD_RESET_IP_REQUEST_LIMIT = 10;

export function createPasswordResetToken() {
  return randomBytes(32).toString("hex");
}

export function createPasswordResetCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashPasswordResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function hashPasswordResetIdentifier(identifier: string) {
  return createHash("sha256").update(identifier).digest("hex");
}

export function hashPasswordResetCode(token: string, code: string) {
  return createHmac("sha256", token).update(code).digest("hex");
}

export function matchesPasswordResetCode(
  token: string,
  code: string,
  storedHash: string,
) {
  if (!/^\d{6}$/.test(code) || !/^[\da-f]{64}$/i.test(storedHash)) {
    return false;
  }

  const expected = Buffer.from(storedHash, "hex");
  const supplied = Buffer.from(hashPasswordResetCode(token, code), "hex");
  return timingSafeEqual(expected, supplied);
}

export function isValidResetPassword(password: string, minimumLength = 12) {
  return (
    Number.isInteger(minimumLength) &&
    minimumLength >= 12 &&
    minimumLength <= 128 &&
    password.length >= minimumLength &&
    password.length <= 128 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password)
  );
}
