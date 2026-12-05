import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type PaymentReceivingAccount = {
  label: string;
  provider: string;
  account: string;
};

export function getPaymentAccountEncryptionKey(): Buffer | null {
  const key = process.env.PAYMENT_ACCOUNT_ENCRYPTION_KEY?.trim() ?? "";
  return /^[\da-f]{64}$/i.test(key) ? Buffer.from(key, "hex") : null;
}

export function encryptPaymentReceivingAccounts(
  accounts: PaymentReceivingAccount[],
): string {
  const key = getPaymentAccountEncryptionKey();
  if (!key) {
    throw new Error(
      "Set PAYMENT_ACCOUNT_ENCRYPTION_KEY to a 32-byte hexadecimal key before storing receiving accounts.",
    );
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(accounts), "utf8"),
    cipher.final(),
  ]);
  return `v1:${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptPaymentReceivingAccounts(
  value: string,
): PaymentReceivingAccount[] {
  const key = getPaymentAccountEncryptionKey();
  if (!key) {
    throw new Error(
      "PAYMENT_ACCOUNT_ENCRYPTION_KEY is not configured; receiving accounts cannot be decrypted.",
    );
  }
  const [version, ivHex, tagHex, ciphertextHex, extra] = value.split(":");
  if (
    version !== "v1" ||
    extra !== undefined ||
    !/^[\da-f]{24}$/i.test(ivHex ?? "") ||
    !/^[\da-f]{32}$/i.test(tagHex ?? "") ||
    !/^(?:[\da-f]{2})+$/i.test(ciphertextHex ?? "")
  ) {
    throw new Error("The encrypted receiving-account setting is invalid.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex"),
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const plainText = Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
  const parsed: unknown = JSON.parse(plainText);
  if (
    !Array.isArray(parsed) ||
    parsed.some(
      (item) =>
        typeof item !== "object" ||
        item === null ||
        typeof item.label !== "string" ||
        typeof item.provider !== "string" ||
        typeof item.account !== "string",
    )
  ) {
    throw new Error("The encrypted receiving-account setting is invalid.");
  }
  return parsed;
}
