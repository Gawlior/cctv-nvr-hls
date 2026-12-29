/**
 * Shared DTO & contract types between frontend and backend.
 * Keep this file free of server-only imports.
 */

export type Role = "admin" | "operator";

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
}

export interface CameraPublic {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  category: string | null;
  isPublic: boolean;
  isActive: boolean;
  thumbnailUrl: string | null;
  sortOrder: number;
  status?: CameraStatus;
  /** Present only on detail endpoint */
  stream?: CameraStreamLinks;
  createdAt: string;
  updatedAt: string;
}

export interface CameraStreamLinks {
  /** POST WHEP endpoint (relative) */
  whepUrl: string;
  /** HLS playlist endpoint (relative) */
  hlsUrl: string;
  /** MediaMTX path, e.g. cam_<id> */
  path: string;
}

export type CameraStatus = "online" | "offline" | "unknown";

export interface CameraAdmin extends CameraPublic {
  nvrId: string;
  nvrName?: string;
  channel: number;
  streamType: "main" | "sub";
  /** Masked; raw credentials are never returned */
  rtspUrlMasked?: string;
  status: CameraStatus;
}

export interface CameraInput {
  slug?: string | null;
  name: string;
  description?: string | null;
  nvrId: string;
  channel: number;
  streamType?: "main" | "sub";
  latitude?: number | null;
  longitude?: number | null;
  category?: string | null;
  isPublic?: boolean;
  isActive?: boolean;
  sortOrder?: number;
  /** Optional full RTSP override; otherwise built from NVR config */
  rtspUrl?: string;
}

export interface NvrAdmin {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  brand: string;
  cameraCount?: number;
  rtspBaseMasked: string;
  createdAt: string;
  updatedAt: string;
}

export interface NvrInput {
  name: string;
  host: string;
  port?: number;
  username: string;
  password?: string;
  brand?: string;
}

export interface UserAdmin {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  createdAt: string;
  updatedAt: string;
  _count?: { accessLogs: number };
}

export interface UserInput {
  email: string;
  name?: string | null;
  password?: string;
  role?: Role;
}

export interface AccessLogItem {
  id: string;
  userId: string | null;
  ip: string;
  action: string;
  resource: string | null;
  createdAt: string;
  user?: { id: string; email: string; name: string | null } | null;
}

export interface StreamHealthItem {
  cameraId: string;
  name: string;
  isActive: boolean;
  isPublic: boolean;
  path: string;
  status: CameraStatus;
  ready: boolean;
  readers: number;
  tracks?: string[];
  bytesReceived?: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Standard API envelopes */
export interface ApiSuccess<T> {
  data: T;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorBody;

export function isApiError<T>(res: ApiResponse<T>): res is ApiErrorBody {
  return typeof res === "object" && res !== null && "error" in res;
}
