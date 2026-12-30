import { z } from "zod";

const latSchema = z.coerce.number().min(-90, "Latitude tidak valid").max(90, "Latitude tidak valid");
const lngSchema = z.coerce
  .number()
  .min(-180, "Longitude tidak valid")
  .max(180, "Longitude tidak valid");
const sortSchema = z.coerce.number().int().min(0).max(9999);

export const legacyCctvUpdateSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi").max(200).optional(),
  groupId: z.coerce.number().int().min(0).optional(),
  groupName: z.string().trim().max(200).optional(),
  address: z.string().trim().max(500).optional(),
  latitude: latSchema.optional(),
  longitude: lngSchema.optional(),
  isActive: z.boolean().optional(),
  sortOrder: sortSchema.optional(),
});

export const groupInputSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi").max(200),
  cabangId: z.coerce.number().int().min(0).default(1),
  sortOrder: sortSchema.default(0),
});

export const groupUpdateSchema = groupInputSchema.partial();

export const wifiInputSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi").max(200),
  ssid: z.string().trim().max(200).default(""),
  password: z.string().max(255).default(""),
  address: z.string().trim().max(500).default(""),
  latitude: latSchema,
  longitude: lngSchema,
});

export const wifiUpdateSchema = wifiInputSchema.partial();

export const settingsUpdateSchema = z.object({
  nm: z.string().max(500).optional(),
  running_text: z.string().max(5000).optional(),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().max(200).optional(),
  address: z.string().trim().max(500).optional(),
  phone: z.string().trim().max(100).optional(),
  email: z.string().trim().max(200).optional(),
  logo: z.string().trim().max(500).optional(),
  description: z.string().max(5000).optional(),
  timeZone: z.string().trim().max(100).optional(),
});

export type LegacyCctvUpdateInput = z.infer<typeof legacyCctvUpdateSchema>;
export type GroupInput = z.infer<typeof groupInputSchema>;
export type WifiInput = z.infer<typeof wifiInputSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
