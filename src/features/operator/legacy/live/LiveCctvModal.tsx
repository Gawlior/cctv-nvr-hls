"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, RefreshCw, X } from "lucide-react";
import type Hls from "hls.js";
import type { CameraStatus } from "@/lib/types";

export interface LiveCameraTarget {
  id: string;
  slug: string;
  name: string;
  status: CameraStatus;
  hlsUrl: string;
}

interface LiveCctvModalProps {
  open: boolean;
  camera: LiveCameraTarget | null;
  onClose: () => void;
}

type StreamState = "loading" | "live" | "offline";

const CAM_STATUS_STYLE: Record<CameraStatus, string> = {
  online: "border-emerald-200 bg-emerald-50 text-emerald-700",
  offline: "border-red-200 bg-red-50 text-red-700",
  unknown: "border-slate-200 bg-slate-100 text-slate-600",
};

const CAM_STATUS_LABEL: Record<CameraStatus, string> = {
  online: "Online",
  offline: "Offline",
  unknown: "Unknown",
};

const STREAM_STYLE: Record<StreamState, string> = {
  live: "border-emerald-200 bg-emerald-50 text-emerald-700",
  loading: "border-amber-200 bg-amber-50 text-amber-700",
  offline: "border-red-200 bg-red-50 text-red-700",
};

const STREAM_LABEL: Record<StreamState, string> = {
  live: "LIVE",
  loading: "MENYAMBUNG",
  offline: "OFFLINE",
};

function isValidUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) || url.startsWith("/");
}

export function LiveCctvModal({ open, camera, onClose }: LiveCctvModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const titleId = useId();
  const [streamState, setStreamState] = useState<StreamState>("loading");
  const [streamError, setStreamError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const slug = camera?.slug ?? "";
  const hlsUrl = camera?.hlsUrl ?? "";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !slug) return;
    const video = videoRef.current;
    if (!video) return;

    const url = hlsUrl || `/api/public/stream/${encodeURIComponent(slug)}/hls`;

    if (!isValidUrl(url)) {
      setStreamState("offline");
      setStreamError("URL stream tidak valid.");
      return;
    }

    let cancelled = false;
    let hls: Hls | null = null;
    setStreamState("loading");
    setStreamError(null);

    const timeoutId = setTimeout(() => {
      if (cancelled) return;
      if (!video.readyState || video.readyState < 2) {
        setStreamState("offline");
        setStreamError("Koneksi ke kamera terlalu lama. Coba muat ulang stream.");
      }
    }, 30000);

    const onNativeReady = () => {
      if (cancelled) return;
      clearTimeout(timeoutId);
      setStreamState("live");
      setStreamError(null);
    };

    const onNativeError = () => {
      if (cancelled) return;
      clearTimeout(timeoutId);
      setStreamState("offline");
      setStreamError("Stream CCTV sedang offline atau tidak dapat dijangkau.");
    };

    void (async () => {
      try {
        const mod = await import("hls.js");
        if (cancelled) return;
        const HlsCtor = mod.default;

        if (HlsCtor.isSupported()) {
          const instance = new HlsCtor({
            lowLatencyMode: false,
            fragLoadingTimeOut: 25000,
            manifestLoadingTimeOut: 25000,
            levelLoadingTimeOut: 25000,
            fragLoadingMaxRetry: 2,
            manifestLoadingMaxRetry: 2,
            levelLoadingMaxRetry: 2,
          });
          hls = instance;

          instance.on(HlsCtor.Events.MANIFEST_PARSED, () => {
            if (cancelled) return;
            video.play().catch(() => {});
          });

          instance.on(HlsCtor.Events.FRAG_LOADED, () => {
            if (cancelled) return;
            clearTimeout(timeoutId);
            setStreamState("live");
            setStreamError(null);
          });

          instance.on(HlsCtor.Events.ERROR, (_event, data) => {
            if (cancelled || !data?.fatal) return;
            clearTimeout(timeoutId);
            setStreamState("offline");
            setStreamError("Stream CCTV sedang offline atau tidak dapat dijangkau.");
          });

          instance.loadSource(url);
          instance.attachMedia(video);
          return;
        }

        if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.addEventListener("loadeddata", onNativeReady);
          video.addEventListener("error", onNativeError);
          video.src = url;
          video.play().catch(() => {});
          return;
        }

        clearTimeout(timeoutId);
        setStreamState("offline");
        setStreamError("Browser Anda tidak mendukung pemutaran HLS.");
      } catch {
        if (cancelled) return;
        clearTimeout(timeoutId);
        setStreamState("offline");
        setStreamError("Gagal memuat pemutar video.");
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      video.removeEventListener("loadeddata", onNativeReady);
      video.removeEventListener("error", onNativeError);
      if (hls) {
        try {
          hls.destroy();
        } catch {
          // ignore
        }
        hls = null;
      }
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [open, slug, hlsUrl, reloadKey]);

  if (!open || !camera) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 backdrop-blur-sm sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative my-auto w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl sm:p-5"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-lg font-semibold text-slate-900">
              {camera.name}
            </h2>
            <p className="truncate font-mono text-xs text-slate-500">{camera.slug}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${CAM_STATUS_STYLE[camera.status]}`}
          >
            Kamera {CAM_STATUS_LABEL[camera.status]}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STREAM_STYLE[streamState]}`}
          >
            {streamState === "loading" ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : null}
            {STREAM_LABEL[streamState]}
          </span>
        </div>

        <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
          <video
            ref={videoRef}
            className="h-full w-full object-contain"
            autoPlay
            muted
            playsInline
          />
          {streamState !== "live" ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/60 px-4 text-center text-sm text-white">
              {streamState === "loading" ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                  <span>Menghubungkan ke siaran langsung...</span>
                </>
              ) : (
                <span>{streamError ?? "Stream CCTV sedang offline atau tidak dapat dijangkau."}</span>
              )}
            </div>
          ) : null}
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Muat Ulang
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
