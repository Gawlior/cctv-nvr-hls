"use client";

import { useEffect, useState } from "react";
import { CameraOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function cameraThumbnailPath(cameraId: string) {
  return `/api/public/cameras/${encodeURIComponent(cameraId)}/thumbnail`;
}

export function CameraThumbnail({
  cameraId,
  alt,
  className,
  refreshKey = 0,
}: {
  cameraId: string;
  alt: string;
  className?: string;
  /** Berubah berkala agar thumbnail di-refresh tanpa flicker (gambar lama tetap tampil). */
  refreshKey?: number;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Reset error state when camera changes
  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [cameraId]);

  if (failed) {
    return (
      <div
        className={cn(
          "flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-ink-700 via-ink-800 to-ink-950 text-slate-500",
          className,
        )}
        role="img"
        aria-label={`${alt} — pratinjau tidak tersedia`}
      >
        <CameraOff className="h-7 w-7" aria-hidden="true" />
        <span className="text-[11px] font-medium uppercase tracking-wider">Tanpa pratinjau</span>
      </div>
    );
  }

  return (
    <>
      {!loaded && (
        <div
          className="absolute inset-0 animate-pulse bg-gradient-to-br from-ink-700/80 via-ink-800 to-ink-950"
          aria-hidden="true"
        />
      )}
      <img
        src={`${cameraThumbnailPath(cameraId)}${refreshKey ? `?t=${refreshKey}` : ""}`}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={cn(
          "h-full w-full object-cover transition-opacity duration-500",
          loaded ? "opacity-100" : "opacity-0",
          className,
        )}
      />
    </>
  );
}
