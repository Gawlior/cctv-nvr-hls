import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTime(value: string | Date | null | undefined, locale = "id-ID") {
  if (!value) return "-";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatRelativeTime(value: string | Date | null | undefined, locale = "id-ID") {
  if (!value) return "-";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "-";
  const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

export function truncate(value: string, max = 80) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export const CATEGORY_LABELS: Record<string, string> = {
  "lalu-lintas": "Lalu Lintas",
  fasilitas: "Fasilitas Publik",
  lain: "Lainnya",
};

export function categoryLabel(category?: string | null) {
  if (!category) return "Umum";
  return CATEGORY_LABELS[category] ?? category;
}

export const STREAM_TYPE_LABELS: Record<string, string> = {
  main: "Main Stream",
  sub: "Sub Stream",
};

export const BRAND_LABELS: Record<string, string> = {
  dahua: "Dahua",
  hikvision: "Hikvision",
  hanwha: "Hanwha",
  generic: "Generic / Lainnya",
};
