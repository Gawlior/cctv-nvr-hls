import { beforeAll, describe, expect, it } from "vitest";
import {
  AuthError,
  clearSessionCookie,
  hashPassword,
  requireRole,
  setSessionCookie,
  signSession,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth";
import { NextResponse } from "next/server";

beforeAll(() => {
  process.env.JWT_SECRET = "unit-test-secret-that-is-long-enough-for-hs256";
});

describe("auth helpers", () => {
  it("hashes and verifies passwords", async () => {
    const hash = await hashPassword("rahasia123");
    expect(hash).not.toBe("rahasia123");
    expect(await verifyPassword("rahasia123", hash)).toBe(true);
    expect(await verifyPassword("salah", hash)).toBe(false);
  });

  it("signs and verifies a session token", async () => {
    const token = await signSession({
      id: "user_1",
      email: "admin@example.com",
      name: "Admin",
      role: "admin",
    });
    const decoded = await verifySessionToken(token);
    expect(decoded).toMatchObject({
      id: "user_1",
      email: "admin@example.com",
      name: "Admin",
      role: "admin",
    });
  });

  it("rejects tampered tokens", async () => {
    const token = await signSession({
      id: "user_1",
      email: "admin@example.com",
      name: "Admin",
      role: "admin",
    });
    const tampered = `${token.slice(0, -2)}xx`;
    expect(await verifySessionToken(tampered)).toBeNull();
    expect(await verifySessionToken("not-a-jwt")).toBeNull();
  });

  it("enforces role checks", () => {
    const operator = {
      id: "u",
      email: "op@example.com",
      name: null,
      role: "operator" as const,
    };
    expect(requireRole(operator, ["operator", "admin"]).id).toBe("u");
    expect(() => requireRole(operator, ["admin"])).toThrow(AuthError);
    expect(() => requireRole(null)).toThrow(AuthError);
  });

  it("sets and clears the session cookie", () => {
    const res = NextResponse.json({ data: {} });
    setSessionCookie(res, "token123");
    expect(res.cookies.get("cctv_token")?.value).toBe("token123");
    expect(res.cookies.get("cctv_token")?.httpOnly).toBe(true);

    const res2 = NextResponse.json({ data: {} });
    clearSessionCookie(res2);
    expect(res2.cookies.get("cctv_token")?.value).toBe("");
  });
});
