import type { NextRequest } from "next/server";
import { AuthError, getSession, type SessionClaims } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Role, SessionUser } from "@/lib/types";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Cegah CSRF untuk request mutasi berbasis cookie: Origin (bila ada) harus sama
 * dengan Host. Request dengan Authorization: Bearer (klien API non-browser)
 * dikecualikan. SameSite=Lax pada cookie tetap menjadi lapisan pertama.
 */
function assertSameOrigin(req: NextRequest): void {
  if (!MUTATING_METHODS.has(req.method)) return;
  if (req.headers.get("authorization")?.toLowerCase().startsWith("bearer ")) return;
  const origin = req.headers.get("origin");
  if (!origin) return;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AuthError("FORBIDDEN", "Origin request tidak valid", 403);
  }
  const host = req.headers.get("host");
  if (!host || originHost !== host) {
    throw new AuthError("FORBIDDEN", "Origin request tidak diizinkan", 403);
  }
}

/**
 * Ambil sesi dari request (cookie httpOnly atau header Authorization: Bearer),
 * verifikasi ulang user & role ke database (agar perubahan role / penghapusan
 * user langsung berlaku tanpa menunggu JWT kedaluwarsa), lalu cek role.
 * Melempar AuthError (401/403) yang ditangani handleApiError.
 */
export async function requireSession(req: NextRequest, roles?: Role[]): Promise<SessionClaims> {
  const session = await getSession(req);
  if (!session) {
    throw new AuthError("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);
  }
  assertSameOrigin(req);

  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { id: true, email: true, name: true, role: true },
  });
  if (!user) {
    throw new AuthError("UNAUTHORIZED", "Sesi tidak valid, silakan login ulang", 401);
  }

  const current: SessionClaims = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: normalizeRole(user.role),
  };
  if (roles && roles.length > 0 && !roles.includes(current.role)) {
    throw new AuthError("FORBIDDEN", "Akses ditolak untuk role Anda", 403);
  }
  return current;
}

/** Normalisasi role dari DB (kolom String) ke union Role. */
export function normalizeRole(role: string): Role {
  return role === "admin" ? "admin" : "operator";
}

/** Bentuk SessionUser aman (tanpa password) dari row User. */
export function toSessionUser(user: {
  id: string;
  email: string;
  name: string | null;
  role: string;
}): SessionUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: normalizeRole(user.role),
  };
}
