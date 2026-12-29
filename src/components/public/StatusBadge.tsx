import { cn } from "@/lib/utils";
import type { CameraStatus } from "@/lib/types";

const STATUS_STYLES: Record<CameraStatus, { label: string; dot: string; badge: string }> = {
  online: {
    label: "Online",
    dot: "bg-emerald-400",
    badge: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  },
  offline: {
    label: "Offline",
    dot: "bg-red-400",
    badge: "border-red-400/30 bg-red-400/10 text-red-300",
  },
  unknown: {
    label: "Tidak diketahui",
    dot: "bg-slate-400",
    badge: "border-slate-400/30 bg-slate-400/10 text-slate-300",
  },
};

export function normalizeStatus(status?: CameraStatus | null): CameraStatus {
  if (status === "online" || status === "offline") return status;
  return "unknown";
}

export function statusLabel(status?: CameraStatus | null) {
  return STATUS_STYLES[normalizeStatus(status)].label;
}

export function StatusBadge({
  status,
  className,
  pulse = true,
}: {
  status?: CameraStatus | null;
  className?: string;
  pulse?: boolean;
}) {
  const s = normalizeStatus(status);
  const style = STATUS_STYLES[s];
  return (
    <span className={cn("badge", style.badge, className)}>
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          style.dot,
          pulse && s === "online" && "animate-pulse",
        )}
        aria-hidden="true"
      />
      {style.label}
    </span>
  );
}
