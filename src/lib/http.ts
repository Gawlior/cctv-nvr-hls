import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status = 400, code = "BAD_REQUEST", details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function created<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, { status: 201, ...init });
}

export function noContent() {
  return new NextResponse(null, { status: 204 });
}

export function fail(message: string, status = 400, code = "BAD_REQUEST", details?: unknown) {
  return NextResponse.json(
    { error: { code, message, ...(details !== undefined ? { details } : {}) } },
    { status },
  );
}

export function handleApiError(error: unknown) {
  if (error instanceof AuthError) {
    return fail(error.message, error.status, error.code);
  }
  if (error instanceof ApiError) {
    return fail(error.message, error.status, error.code, error.details);
  }
  if (error instanceof ZodError) {
    return fail(
      "Data yang dikirim tidak valid",
      422,
      "VALIDATION_ERROR",
      error.flatten(),
    );
  }
  // Prisma known request errors (avoid importing Prisma at edge/runtime unnecessarily)
  const prismaCode = (error as { code?: string } | null)?.code;
  if (prismaCode === "P2002") {
    return fail("Data duplikat: nilai unik sudah digunakan", 409, "CONFLICT");
  }
  if (prismaCode === "P2025") {
    return fail("Data tidak ditemukan", 404, "NOT_FOUND");
  }
  console.error("[api] unhandled error:", error);
  return fail("Terjadi kesalahan pada server", 500, "INTERNAL_ERROR");
}

function normalizeIp(value: string | null): string | null {
  if (!value) return null;
  const candidate = value.trim().replace(/^\[/, "").replace(/\]$/, "");
  if (!candidate || candidate.length > 64) return null;
  // IPv4 / IPv6 tanpa port; tolak karakter aneh agar tidak jadi kunci rate-limit raksasa.
  if (!/^[0-9a-fA-F:.]+$/.test(candidate)) return null;
  return candidate;
}

export function getClientIp(req: NextRequest | Request): string {
  const headers = req.headers;

  // Caddy menulis ulang X-Real-IP dengan IP klien asli (header_up),
  // sehingga header ini aman dipakai walau klien mengirim X-Forwarded-For palsu.
  const realIp = normalizeIp(headers.get("x-real-ip"));
  if (realIp) return realIp;

  // Untuk deployment di belakang proxy tepercaya tanpa X-Real-IP, opsional:
  // TRUST_PROXY=true memakai hop paling kanan (proxy tepercaya terakhir).
  if (process.env.TRUST_PROXY === "true") {
    const forwarded = headers.get("x-forwarded-for");
    if (forwarded) {
      const hops = forwarded.split(",").map((part) => normalizeIp(part));
      for (let i = hops.length - 1; i >= 0; i -= 1) {
        const hop = hops[i];
        if (hop) return hop;
      }
    }
  }

  return "unknown";
}

export async function parseJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError("Body harus berupa JSON yang valid", 400, "INVALID_JSON");
  }
}
