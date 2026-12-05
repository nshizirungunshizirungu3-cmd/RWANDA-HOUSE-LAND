import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export const ADMIN_MFA_CHALLENGE_COOKIE = "ils_admin_mfa_challenge";
export const ADMIN_MFA_CHALLENGE_TTL_SECONDS = 10 * 60;
export const ADMIN_MFA_MAX_ATTEMPTS = 5;

export function getMfaEncryptionKey(
  variableName = "ADMIN_MFA_ENCRYPTION_KEY",
): Buffer | null {
  const key = process.env[variableName]?.trim() ?? "";
  return /^[\da-f]{64}$/i.test(key) ? Buffer.from(key, "hex") : null;
}

function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function decodeBase32(value: string): Buffer {
  const normalized = value.replace(/=+$/g, "").toUpperCase();
  if (!normalized || !/^[A-Z2-7]+$/.test(normalized)) {
    throw new Error("The stored authenticator secret is invalid.");
  }
  let bits = 0;
  let buffer = 0;
  const output: number[] = [];
  for (const character of normalized) {
    buffer = (buffer << 5) | BASE32_ALPHABET.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      output.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

export function createTotpSecret(): string {
  return encodeBase32(randomBytes(20));
}

export function encryptMfaSecret(
  secret: string,
  variableName = "ADMIN_MFA_ENCRYPTION_KEY",
): string {
  const key = getMfaEncryptionKey(variableName);
  if (!key) {
    throw new Error(
      `Set ${variableName} to a 32-byte hexadecimal key before configuring MFA.`,
    );
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  return `v1:${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${ciphertext.toString("hex")}`;
}

export function decryptMfaSecret(
  encrypted: string,
  variableName = "ADMIN_MFA_ENCRYPTION_KEY",
): string {
  const key = getMfaEncryptionKey(variableName);
  if (!key) {
    throw new Error(
      `${variableName} is not configured; MFA cannot be verified.`,
    );
  }
  const [version, ivHex, tagHex, ciphertextHex, extra] = encrypted.split(":");
  if (
    version !== "v1" ||
    extra !== undefined ||
    !/^[\da-f]{24}$/i.test(ivHex ?? "") ||
    !/^[\da-f]{32}$/i.test(tagHex ?? "") ||
    !/^(?:[\da-f]{2})+$/i.test(ciphertextHex ?? "")
  ) {
    throw new Error("The stored authenticator secret is invalid.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex"),
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

export function createTotpUri(email: string, secret: string): string {
  const label = encodeURIComponent(`ILS:${email}`);
  const parameters = new URLSearchParams({
    secret,
    issuer: "ILS",
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${parameters.toString()}`;
}

function totpAtStep(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", decodeBase32(secret))
    .update(counter)
    .digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function verifyTotpCode(
  secret: string,
  candidate: string,
  lastUsedStep: bigint | null,
  now = Date.now(),
): number | null {
  if (!/^\d{6}$/.test(candidate)) return null;
  const currentStep = Math.floor(now / 30_000);
  const provided = Buffer.from(candidate);
  for (const step of [currentStep - 1, currentStep, currentStep + 1]) {
    if (step < 0 || (lastUsedStep !== null && BigInt(step) <= lastUsedStep)) {
      continue;
    }
    if (timingSafeEqual(Buffer.from(totpAtStep(secret, step)), provided)) {
      return step;
    }
  }
  return null;
}
