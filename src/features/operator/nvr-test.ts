import { ApiClientError, errorMessage, postJson } from "@/lib/api-client";

export const NVR_BRAND_OPTIONS = [
  { value: "dahua", label: "Dahua" },
  { value: "hikvision", label: "Hikvision" },
  { value: "hanwha", label: "Hanwha" },
  { value: "generic", label: "Generic / Lainnya" },
] as const;

export type NvrBrand = (typeof NVR_BRAND_OPTIONS)[number]["value"];

export function normalizeNvrBrand(brand: string): NvrBrand {
  const match = NVR_BRAND_OPTIONS.find((option) => option.value === brand);
  return match ? match.value : "generic";
}

export interface NvrTestResult {
  reachable: boolean;
  authenticated: boolean;
  statusCode: number | null;
  statusText: string;
  latencyMs: number | null;
  sampleUrlMasked: string | null;
  message: string;
}

/**
 * Loose response shape for POST /api/nvrs/test. The API contract only says it
 * returns TCP reachability + a masked RTSP sample, so accept common field names.
 */
interface NvrTestApiResponse {
  reachable?: boolean;
  authenticated?: boolean;
  statusCode?: number | null;
  statusText?: string | null;
  ok?: boolean;
  success?: boolean;
  latencyMs?: number | null;
  latency?: number | null;
  rtspUrlMasked?: string | null;
  rtspMasked?: string | null;
  sampleUrl?: string | null;
  sampleRtsp?: string | null;
  maskedUrl?: string | null;
  urlMasked?: string | null;
  sampleRtspUrlMasked?: string | null;
  message?: string | null;
  error?: string | null;
}

export interface NvrTestPayload {
  host: string;
  port: number;
  brand: NvrBrand;
  username?: string;
  password?: string;
  channel?: number;
  streamType?: "main" | "sub";
  /** NVR yang sudah tersimpan: backend memakai password terenkripsi bila password kosong */
  nvrId?: string;
}

function firstString(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim() !== "") return value;
  }
  return null;
}

function firstNumber(...values: Array<number | null | undefined>): number | null {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return null;
}

export async function testNvrConnection(payload: NvrTestPayload): Promise<NvrTestResult> {
  try {
    const response = await postJson<NvrTestApiResponse>("/api/nvrs/test", {
      host: payload.host,
      port: payload.port,
      brand: payload.brand,
      username: payload.username ?? "",
      password: payload.password ?? "",
      channel: payload.channel ?? 1,
      streamType: payload.streamType ?? "sub",
      ...(payload.nvrId ? { nvrId: payload.nvrId } : {}),
    });

    const reachable =
      typeof response?.reachable === "boolean"
        ? response.reachable
        : typeof response?.ok === "boolean"
          ? response.ok
          : Boolean(response?.success);
    const authenticated = response?.authenticated === true;

    return {
      reachable,
      authenticated,
      statusCode: firstNumber(response?.statusCode),
      statusText: firstString(response?.statusText) ?? "",
      latencyMs: firstNumber(response?.latencyMs, response?.latency),
      sampleUrlMasked: firstString(
        response?.rtspUrlMasked,
        response?.rtspMasked,
        response?.sampleUrl,
        response?.sampleRtsp,
        response?.sampleRtspUrlMasked,
        response?.maskedUrl,
        response?.urlMasked,
      ),
      message:
        firstString(response?.message, response?.error) ??
        (authenticated
          ? "Login RTSP berhasil."
          : reachable
            ? "NVR terjangkau, tetapi login RTSP gagal."
            : "NVR tidak dapat dijangkau."),
    };
  } catch (error) {
    // Auth errors must bubble up so the caller can redirect to login.
    if (error instanceof ApiClientError && error.status === 401) throw error;
    return {
      reachable: false,
      authenticated: false,
      statusCode: null,
      statusText: "",
      latencyMs: null,
      sampleUrlMasked: null,
      message: errorMessage(error),
    };
  }
}
