import { beforeAll, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, generateEncryptionKey, isEncrypted } from "@/lib/crypto";

beforeAll(() => {
  process.env.CREDENTIAL_ENCRYPTION_KEY = generateEncryptionKey();
});

describe("crypto AES-256-GCM", () => {
  it("encrypts and decrypts a secret round-trip", () => {
    const plaintext = "admin:P@ssw0rd!#";
    const encrypted = encryptSecret(plaintext);
    expect(encrypted).not.toContain(plaintext);
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(isEncrypted(encrypted)).toBe(true);
    expect(decryptSecret(encrypted)).toBe(plaintext);
  });

  it("uses a random IV so ciphertext differs each time", () => {
    const a = encryptSecret("same-secret");
    const b = encryptSecret("same-secret");
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe("same-secret");
    expect(decryptSecret(b)).toBe("same-secret");
  });

  it("returns legacy plaintext unchanged", () => {
    expect(decryptSecret("plain-password")).toBe("plain-password");
    expect(isEncrypted("plain-password")).toBe(false);
  });

  it("fails to decrypt tampered ciphertext", () => {
    const encrypted = encryptSecret("secret");
    const parts = encrypted.split(":");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(() => decryptSecret(parts.join(":"))).toThrow();
  });
});
