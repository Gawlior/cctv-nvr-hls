import { Globe, Lock } from "lucide-react";
import type { CameraStatus, Role } from "@/lib/types";
import { BRAND_LABELS, cn } from "@/lib/utils";

const STATUS_STYLES: Record<CameraStatus, { label: string; box: string; dot: string }> = {
  online: {
    label: "Online",
    box: "border-emerald-200 bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-500",
  },
  offline: {
    label: "Offline",
    box: "border-red-200 bg-red-50 text-red-700",
    dot: "bg-red-500",
  },
  unknown: {
    label: "Tidak diketahui",
    box: "border-slate-200 bg-slate-50 text-slate-600",
    dot: "bg-slate-400",
  },
};

export function StatusBadge({ status, className }: { status: CameraStatus | string; className?: string }) {
  const meta = STATUS_STYLES[status as CameraStatus] ?? STATUS_STYLES.unknown;
  const key = status in STATUS_STYLES ? (status as CameraStatus) : "unknown";
  return (
    <span className={cn("badge", meta.box, className)}>
      <span
        aria-hidden="true"
        className={cn("h-1.5 w-1.5 rounded-full", meta.dot, key === "online" ? "animate-pulse" : "")}
      />
      {meta.label}
    </span>
  );
}

export function RoleBadge({ role, className }: { role: Role | string; className?: string }) {
  const isAdmin = role === "admin";
  return (
    <span
      className={cn(
        "badge",
        isAdmin
          ? "border-blue-200 bg-blue-50 text-blue-700"
          : "border-sky-200 bg-sky-50 text-sky-700",
        className,
      )}
    >
      {isAdmin ? "Admin" : "Operator"}
    </span>
  );
}

export function VisibilityBadge({ isPublic, className }: { isPublic: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "badge",
        isPublic
          ? "border-blue-200 bg-blue-50 text-blue-700"
          : "border-slate-200 bg-slate-50 text-slate-600",
        className,
      )}
    >
      {isPublic ? (
        <Globe className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Lock className="h-3 w-3" aria-hidden="true" />
      )}
      {isPublic ? "Publik" : "Privat"}
    </span>
  );
}

export function ActiveBadge({ isActive, className }: { isActive: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "badge",
        isActive
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-amber-200 bg-amber-50 text-amber-700",
        className,
      )}
    >
      {isActive ? "Aktif" : "Nonaktif"}
    </span>
  );
}

export function BrandBadge({ brand, className }: { brand: string; className?: string }) {
  return (
    <span className={cn("badge border-slate-200 bg-slate-50 text-slate-700", className)}>
      {BRAND_LABELS[brand] ?? brand}
    </span>
  );
}
