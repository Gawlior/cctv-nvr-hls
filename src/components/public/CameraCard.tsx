import Link from "next/link";
import { MapPin, Play, Tag } from "lucide-react";
import type { CameraPublic } from "@/lib/types";
import { categoryLabel, cn } from "@/lib/utils";
import { CameraThumbnail } from "@/components/public/CameraThumbnail";
import { StatusBadge } from "@/components/public/StatusBadge";

export function CameraCard({
  camera,
  refreshKey = 0,
  className,
}: {
  camera: CameraPublic;
  refreshKey?: number;
  className?: string;
}) {
  const hasCoords = camera.latitude != null && camera.longitude != null;
  return (
    <Link
      href={`/cameras/${encodeURIComponent(camera.id)}`}
      className={cn(
        "glass-card group flex flex-col overflow-hidden transition hover:border-accent/40 hover:shadow-glow focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
        className,
      )}
      aria-label={`Lihat stream ${camera.name}`}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-ink-950">
        <CameraThumbnail cameraId={camera.id} alt={`Pratinjau kamera ${camera.name}`} refreshKey={refreshKey} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950/70 via-transparent to-transparent" />
        <div className="absolute left-3 top-3">
          <StatusBadge status={camera.status} className="bg-ink-950/70 backdrop-blur" />
        </div>
        <div className="absolute right-3 top-3">
          <span className="badge border-white/10 bg-ink-950/70 text-slate-200 backdrop-blur">
            <Tag className="h-3 w-3" aria-hidden="true" />
            {categoryLabel(camera.category)}
          </span>
        </div>
        <span className="absolute bottom-3 right-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent text-ink-950 opacity-90 shadow-lg transition group-hover:scale-105 group-hover:opacity-100">
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="line-clamp-1 text-sm font-semibold text-slate-50 group-hover:text-accent">
          {camera.name}
        </h3>
        {camera.description ? (
          <p className="line-clamp-2 text-xs leading-relaxed text-slate-400">{camera.description}</p>
        ) : (
          <p className="text-xs italic text-slate-500">Tidak ada deskripsi</p>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {hasCoords
              ? `${camera.latitude!.toFixed(4)}, ${camera.longitude!.toFixed(4)}`
              : "Tanpa koordinat"}
          </span>
          <span className="font-medium text-accent opacity-0 transition group-hover:opacity-100">
            Lihat stream →
          </span>
        </div>
      </div>
    </Link>
  );
}

export default CameraCard;
