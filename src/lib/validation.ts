import { z } from "zod";
import { assertSafeRtspUrl, normalizeNvrHost } from "@/lib/rtsp";

function safeHostSchema() {
  return z
    .string()
    .trim()
    .min(1, "Host/IP wajib diisi")
    .max(255)
    .superRefine((value, ctx) => {
      try {
        normalizeNvrHost(value);
      } catch (error) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: error instanceof Error ? error.message : "Host tidak valid",
        });
      }
    });
}

function safeRtspUrlSchema() {
  return z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      try {
        assertSafeRtspUrl(value);
      } catch (error) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: error instanceof Error ? error.message : "URL RTSP tidak valid",
        });
      }
    });
}

export const loginSchema = z.object({
  email: z.string().email("Email tidak valid"),
  password: z.string().min(1, "Password wajib diisi"),
});

const cameraSlugSchema = z.preprocess(
  (value) => (typeof value === "string" ? (value.trim() === "" ? null : value.trim()) : value),
  z
    .string()
    .regex(
      /^[a-z0-9][a-z0-9-]{1,48}$/,
      "Slug URL hanya boleh huruf kecil, angka, dan tanda hubung (2–49 karakter)",
    )
    .nullable()
    .optional(),
);

export const cameraInputSchema = z.object({
  slug: cameraSlugSchema,
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120),
  description: z.string().trim().max(2000).optional().nullable(),
  nvrId: z.string().min(1, "NVR wajib dipilih"),
  channel: z.coerce.number().int().min(1, "Channel minimal 1").max(256),
  streamType: z.enum(["main", "sub"]).default("sub"),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  category: z.string().trim().max(60).optional().nullable(),
  isPublic: z.boolean().default(true),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  rtspUrl: z.union([safeRtspUrlSchema(), z.literal("")]).optional(),
});

export const cameraUpdateSchema = cameraInputSchema.partial();

export const nvrInputSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120),
  host: safeHostSchema(),
  port: z.coerce.number().int().min(1).max(65535).default(554),
  username: z.string().trim().min(1, "Username wajib diisi").max(120),
  password: z.string().min(1, "Password wajib diisi").max(256).optional(),
  brand: z.enum(["dahua", "hikvision", "hanwha", "generic"]).default("generic"),
});

export const nvrUpdateSchema = nvrInputSchema.partial();

export const nvrTestSchema = z.object({
  nvrId: z.string().trim().min(1).optional(),
  host: safeHostSchema(),
  port: z.coerce.number().int().min(1).max(65535).default(554),
  brand: z.enum(["dahua", "hikvision", "hanwha", "generic"]).default("generic"),
  username: z.string().trim().optional().default(""),
  password: z.string().max(256).optional().default(""),
  channel: z.coerce.number().int().min(1).max(256).default(1),
  streamType: z.enum(["main", "sub"]).default("sub"),
});

export const nvrDiscoverSchema = z.object({
  nvrId: z.string().trim().min(1).optional(),
  host: safeHostSchema().optional(),
  port: z.coerce.number().int().min(1).max(65535).optional(),
  brand: z.enum(["dahua", "hikvision", "hanwha", "generic"]).optional(),
  username: z.string().trim().min(1).max(120).optional(),
  password: z.string().max(256).optional(),
  maxChannels: z.coerce.number().int().min(1).max(64).default(32),
  streamType: z.enum(["main", "sub"]).default("sub"),
});

export const userCreateSchema = z.object({
  email: z.string().email("Email tidak valid"),
  name: z.string().trim().max(120).optional().nullable(),
  password: z.string().min(8, "Password minimal 8 karakter").max(128),
  role: z.enum(["admin", "operator"]).default("operator"),
});

export const userUpdateSchema = z.object({
  email: z.string().email().optional(),
  name: z.string().trim().max(120).optional().nullable(),
  password: z.string().min(8).max(128).optional(),
  role: z.enum(["admin", "operator"]).optional(),
});

export const publicCameraQuerySchema = z.object({
  category: z.string().trim().optional(),
  q: z.string().trim().max(120).optional(),
  status: z.enum(["online", "offline", "all"]).optional().default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().optional(),
  userId: z.string().trim().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CameraFormInput = z.infer<typeof cameraInputSchema>;
export type NvrFormInput = z.infer<typeof nvrInputSchema>;
export type UserCreateInput = z.infer<typeof userCreateSchema>;
