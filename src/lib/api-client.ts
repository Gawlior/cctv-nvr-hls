"use client";

import type { ApiResponse } from "@/lib/types";

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code = "REQUEST_FAILED", details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  /** Send JSON body (default true unless body is FormData/string/Blob) */
  json?: boolean;
};

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, json = true, headers, ...rest } = options;
  const init: RequestInit = {
    credentials: "include",
    cache: "no-store",
    ...rest,
    headers: { ...(headers || {}) },
  };

  if (body !== undefined) {
    if (json && !(body instanceof FormData) && typeof body !== "string" && !(body instanceof Blob)) {
      init.headers = { "Content-Type": "application/json", ...init.headers };
      init.body = JSON.stringify(body);
    } else {
      init.body = body as BodyInit;
    }
  }

  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiClientError("Tidak dapat terhubung ke server", 0, "NETWORK_ERROR");
  }

  if (res.status === 204) return undefined as T;

  const contentType = res.headers.get("content-type") || "";
  let payload: unknown = null;
  if (contentType.includes("application/json")) {
    payload = await res.json().catch(() => null);
  } else {
    payload = await res.text().catch(() => "");
  }

  if (!res.ok) {
    const err = payload as { error?: { code?: string; message?: string; details?: unknown } } | null;
    throw new ApiClientError(
      err?.error?.message || `Permintaan gagal (${res.status})`,
      res.status,
      err?.error?.code || "REQUEST_FAILED",
      err?.error?.details,
    );
  }

  // Unwrap { data } envelope when present
  if (payload && typeof payload === "object" && "data" in (payload as object)) {
    return (payload as ApiResponse<T> & { data: T }).data;
  }
  return payload as T;
}

export function getJson<T>(path: string, options?: RequestOptions) {
  return apiFetch<T>(path, { ...options, method: "GET" });
}

export function postJson<T>(path: string, body?: unknown, options?: RequestOptions) {
  return apiFetch<T>(path, { ...options, method: "POST", body });
}

export function putJson<T>(path: string, body?: unknown, options?: RequestOptions) {
  return apiFetch<T>(path, { ...options, method: "PUT", body });
}

export function patchJson<T>(path: string, body?: unknown, options?: RequestOptions) {
  return apiFetch<T>(path, { ...options, method: "PATCH", body });
}

export function deleteJson<T = void>(path: string, options?: RequestOptions) {
  return apiFetch<T>(path, { ...options, method: "DELETE" });
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return "Terjadi kesalahan";
}
