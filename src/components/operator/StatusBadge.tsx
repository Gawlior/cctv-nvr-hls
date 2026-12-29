import { Globe, Lock } from "lucide-react";
import type { CameraStatus, Role } from "@/lib/types";
import { BRAND_LABELS, cn } from "@/lib/utils";

const STATUS_STYLES: Record<CameraStatus, { label: string; box: string; dot: string }> = {
  online: {
    label: "Online",
    box: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
  },
  offline: {
    label: "Offline",
    box: "border-red-500/30 bg-red-500/10 text-red-300",
    dot: "bg-red-400",
  },
  unknown: {
    label: "Tidak diketahui",
    box: "border-slate-500/30 bg-slate-500/10 text-slate-300",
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
          ? "border-accent/30 bg-accent/10 text-accent"
          : "border-sky-500/30 bg-sky-500/10 text-sky-300",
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
          ? "border-accent/30 bg-accent/10 text-accent"
          : "border-white/10 bg-white/5 text-slate-300",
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
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-amber-500/30 bg-amber-500/10 text-amber-300",
        className,
      )}
    >
      {isActive ? "Aktif" : "Nonaktif"}
    </span>
  );
}

export function BrandBadge({ brand, className }: { brand: string; className?: string }) {
  return (
    <span className={cn("badge border-white/10 bg-white/5 text-slate-200", className)}>
      {BRAND_LABELS[brand] ?? brand}
    </span>
  );
}
