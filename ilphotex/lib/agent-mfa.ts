import {
  createTotpSecret,
  createTotpUri,
  decryptMfaSecret,
  encryptMfaSecret,
  getMfaEncryptionKey,
  verifyTotpCode,
} from "@/lib/admin-mfa";

export const AGENT_MFA_CHALLENGE_COOKIE = "ils_agent_mfa_challenge";
export const AGENT_MFA_ENROLLMENT_COOKIE = "ils_agent_mfa_enrollment";
export const AGENT_MFA_CHALLENGE_TTL_SECONDS = 10 * 60;
export const AGENT_MFA_MAX_ATTEMPTS = 5;

const ENCRYPTION_KEY_NAME = "AGENT_MFA_ENCRYPTION_KEY";

export function getAgentMfaEncryptionKey(): Buffer | null {
  return getMfaEncryptionKey(ENCRYPTION_KEY_NAME);
}

export function encryptAgentMfaSecret(secret: string): string {
  return encryptMfaSecret(secret, ENCRYPTION_KEY_NAME);
}

export function decryptAgentMfaSecret(encrypted: string): string {
  return decryptMfaSecret(encrypted, ENCRYPTION_KEY_NAME);
}

export { createTotpSecret, createTotpUri, verifyTotpCode };
