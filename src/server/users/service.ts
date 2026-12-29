import type { Role, UserAdmin } from "@/lib/types";

export interface UserWithAccessCount {
  id: string;
  email: string;
  name: string | null;
  role: string;
  createdAt: Date;
  updatedAt: Date;
  _count: { accessLogs: number };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === code
  );
}

export function normalizeRole(role: string): Role {
  return role === "admin" ? "admin" : "operator";
}

export function toUserAdmin(user: UserWithAccessCount): UserAdmin {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: normalizeRole(user.role),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    _count: { accessLogs: user._count.accessLogs },
  };
}

/** Hilangkan password kosong agar update tanpa ganti password tetap valid. */
export function stripEmptyPassword(body: unknown): unknown {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return body;
  const record: Record<string, unknown> = { ...(body as Record<string, unknown>) };
  if (record.password === "" || record.password === null) {
    delete record.password;
  }
  return record;
}
