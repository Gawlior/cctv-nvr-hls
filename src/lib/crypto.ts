import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";

function getKey(): Buffer {
  const raw = process.env.CREDENTIAL_ENCRYPTION_KEY?.trim();
  if (!raw) {
    throw new Error("CREDENTIAL_ENCRYPTION_KEY is not set");
  }
  // Hanya base64 32 byte atau hex 64 karakter (32 byte). Tidak ada fallback
  // SHA-256 dari passphrase lemah / placeholder.
  const base64 = Buffer.from(raw, "base64");
  if (base64.length === 32) return base64;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  throw new Error(
    "CREDENTIAL_ENCRYPTION_KEY tidak valid: harus base64 32 byte atau hex 64 karakter (generate: openssl rand -base64 32)",
  );
}

/**
 * Encrypt a secret using AES-256-GCM.
 * Output format: v1:<ivBase64>:<tagBase64>:<cipherBase64>
 */
export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64"), tag.toString("base64"), encrypted.toString("base64")].join(":");
}

/**
 * Decrypt a value produced by encryptSecret. Legacy plaintext values are
 * returned as-is so existing rows keep working after enabling encryption.
 */
export function decryptSecret(payload: string): string {
  if (!payload.startsWith(`${VERSION}:`)) return payload;
  const parts = payload.split(":");
  if (parts.length !== 4) throw new Error("Invalid encrypted payload");
  const [, ivB64, tagB64, dataB64] = parts;
  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export function isEncrypted(payload: string): boolean {
  return payload.startsWith(`${VERSION}:`) && payload.split(":").length === 4;
}

/** Generate a base64 32-byte key (for setup scripts / CLI). */
export function generateEncryptionKey(): string {
  return randomBytes(32).toString("base64");
}
