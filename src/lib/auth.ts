import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import type { NextRequest, NextResponse } from "next/server";
import type { Role, SessionUser } from "@/lib/types";

export const SESSION_COOKIE = process.env.AUTH_COOKIE_NAME || "cctv_token";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24; // 24h

const DEV_FALLBACK_SECRET = "dev-insecure-secret-change-me-in-production-please";

function getSecret(): Uint8Array {
  const configured = process.env.JWT_SECRET?.trim();
  const isProduction = process.env.NODE_ENV === "production";
  if (configured) {
    if (configured.length < 32) {
      throw new Error("JWT_SECRET minimal 32 karakter");
    }
    const lower = configured.toLowerCase();
    const isPlaceholder =
      configured === DEV_FALLBACK_SECRET ||
      lower.includes("change-me") ||
      lower.includes("replace_with") ||
      lower.includes("replace-with");
    if (isProduction && isPlaceholder) {
      throw new Error("JWT_SECRET masih memakai placeholder; generate secret acak");
    }
    return new TextEncoder().encode(configured);
  }
  if (isProduction) {
    throw new Error("JWT_SECRET wajib di-set minimal 32 karakter di production");
  }
  return new TextEncoder().encode(DEV_FALLBACK_SECRET);
}

function isSecureCookie(): boolean {
  const flag = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV === "production";
}

export interface SessionClaims extends SessionUser {
  exp?: number;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSession(user: SessionUser): Promise<string> {
  return new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(process.env.JWT_EXPIRES_IN || "24h")
    .sign(getSecret());
}

export async function verifySessionToken(token: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (!payload.sub || typeof payload.email !== "string") return null;
    const role = payload.role === "admin" ? "admin" : "operator";
    return {
      id: payload.sub,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : null,
      role: role as Role,
      exp: typeof payload.exp === "number" ? payload.exp : undefined,
    };
  } catch {
    return null;
  }
}

export async function getSessionFromRequest(req: NextRequest): Promise<SessionClaims | null> {
  const bearer = req.headers.get("authorization");
  if (bearer?.toLowerCase().startsWith("bearer ")) {
    const fromHeader = await verifySessionToken(bearer.slice(7).trim());
    if (fromHeader) return fromHeader;
  }
  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  if (!cookie) return null;
  return verifySessionToken(cookie);
}

/** Read the session from an incoming route-handler Request or NextRequest. */
export async function getSession(req: NextRequest): Promise<SessionClaims | null> {
  return getSessionFromRequest(req);
}

export function setSessionCookie(res: NextResponse, token: string) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookie(),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookie(),
    path: "/",
    maxAge: 0,
  });
}

export function requireRole(session: SessionClaims | null, roles?: Role[]): SessionClaims {
  if (!session) throw new AuthError("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  if (roles && roles.length > 0 && !roles.includes(session.role)) {
    throw new AuthError("FORBIDDEN", "Akses ditolak untuk role Anda", 403);
  }
  return session;
}

export class AuthError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 401) {
    super(message);
    this.name = "AuthError";
    this.code = code;
    this.status = status;
  }
}
