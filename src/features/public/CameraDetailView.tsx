"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CameraOff,
  Clock,
  ExternalLink,
  Info,
  MapPin,
  RefreshCw,
  Tag,
} from "lucide-react";
import type { CameraPublic } from "@/lib/types";
import { ApiClientError, errorMessage } from "@/lib/api-client";
import { categoryLabel, cn, formatDateTime, formatRelativeTime } from "@/lib/utils";
import { CameraCard } from "@/components/public/CameraCard";
import { StatusBadge } from "@/components/public/StatusBadge";
import { VideoPlayer } from "@/features/player/VideoPlayer";
import { fetchPublicCamera, fetchPublicCameras } from "@/features/public/data";

type LoadState = "loading" | "ready" | "not-found" | "error";

const OTHER_CAMERAS_LIMIT = 6;

export function CameraDetailView({ id }: { id: string }) {
  const [camera, setCamera] = useState<CameraPublic | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [others, setOthers] = useState<CameraPublic[]>([]);

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      const data = await fetchPublicCamera(id);
      setCamera(data);
      setState("ready");
    } catch (err) {
      setCamera(null);
      if (err instanceof ApiClientError && err.status === 404) {
        setState("not-found");
      } else {
        setError(errorMessage(err));
        setState("error");
      }
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let active = true;
    fetchPublicCameras()
      .then((items) => {
        if (!active) return;
        setOthers(items.filter((c) => c.id !== id).slice(0, OTHER_CAMERAS_LIMIT));
      })
      .catch(() => {
        if (active) setOthers([]);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const hasCoords = camera?.latitude != null && camera?.longitude != null;
  const osmUrl = hasCoords
    ? `https://www.openstreetmap.org/?mlat=${camera!.latitude}&mlon=${camera!.longitude}#map=17/${camera!.latitude}/${camera!.longitude}`
    : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-slate-400 transition hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 rounded"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke Beranda
        </Link>
      </nav>

      {state === "loading" && (
        <div className="space-y-5" aria-busy="true" aria-label="Memuat detail kamera">
          <div className="space-y-3">
            <div className="h-8 w-2/3 max-w-md animate-pulse rounded-lg bg-ink-800" />
            <div className="flex gap-2">
              <div className="h-6 w-24 animate-pulse rounded-full bg-ink-800" />
              <div className="h-6 w-32 animate-pulse rounded-full bg-ink-800" />
            </div>
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="aspect-video w-full animate-pulse rounded-xl border border-white/10 bg-ink-900 lg:col-span-2" />
            <div className="h-64 animate-pulse rounded-2xl border border-white/10 bg-ink-900" />
          </div>
        </div>
      )}

      {state === "not-found" && (
        <div className="glass-card flex flex-col items-center gap-4 px-6 py-16 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-400">
            <CameraOff className="h-8 w-8" aria-hidden="true" />
          </span>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent">404</p>
            <h1 className="text-2xl font-bold text-slate-50">Kamera tidak ditemukan</h1>
            <p className="mx-auto max-w-md text-sm text-slate-400">
              Kamera dengan ID tersebut tidak tersedia, sudah dihapus, atau tidak dibagikan untuk publik.
            </p>
          </div>
          <Link href="/" className="btn-primary mt-2">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke Beranda
          </Link>
        </div>
      )}

      {state === "error" && (
        <div className="glass-card flex flex-col items-center gap-4 px-6 py-16 text-center" role="alert">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-red-400/30 bg-red-500/10 text-red-300">
            <AlertTriangle className="h-8 w-8" aria-hidden="true" />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-50">Gagal memuat kamera</h1>
            <p className="mx-auto max-w-md text-sm text-slate-400">
              {error ?? "Terjadi kesalahan saat mengambil data kamera."}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => void load()} className="btn-primary">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Coba lagi
            </button>
            <Link href="/" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Beranda
            </Link>
          </div>
        </div>
      )}

      {state === "ready" && camera && (
        <>
          <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={camera.status} />
                <span className="badge border-white/10 bg-white/5 text-slate-300">
                  <Tag className="h-3 w-3" aria-hidden="true" />
                  {categoryLabel(camera.category)}
                </span>
              </div>
              <h1 className="break-words text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
                {camera.name}
              </h1>
              {camera.description && (
                <p className="max-w-2xl text-sm leading-relaxed text-slate-400">{camera.description}</p>
              )}
            </div>
            <Link href="/grid" className="btn-secondary shrink-0 self-start">
              <span aria-hidden="true">⊞</span>
              Buka Grid
            </Link>
          </header>

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <div className="glass-card overflow-hidden p-2 sm:p-3">
                <VideoPlayer
                  cameraId={camera.id}
                  name={camera.name}
                  stream={camera.stream}
                  status={camera.status}
                  mode="auto"
                  muted
                  className="rounded-lg border-white/5"
                />
              </div>
              <p className="mt-2 px-1 text-[11px] text-slate-500">
                Stream diputar otomatis dalam mode senyap. Gunakan tombol speaker untuk mengaktifkan suara.
              </p>
            </div>

            <aside className="glass-card h-fit space-y-4 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Info className="h-4 w-4 text-accent" aria-hidden="true" />
                Informasi Kamera
              </h2>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Deskripsi</dt>
                  <dd className="mt-0.5 text-slate-300">
                    {camera.description || <span className="italic text-slate-500">Tidak ada deskripsi</span>}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Kategori</dt>
                  <dd className="mt-0.5 text-slate-300">{categoryLabel(camera.category)}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Koordinat</dt>
                  <dd className="mt-0.5">
                    {hasCoords ? (
                      <span className="inline-flex flex-wrap items-center gap-2 text-slate-300">
                        <span className="inline-flex items-center gap-1 font-mono text-xs">
                          <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                          {camera.latitude!.toFixed(5)}, {camera.longitude!.toFixed(5)}
                        </span>
                        {osmUrl && (
                          <a
                            href={osmUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-accent/30 bg-accent/10 px-2 py-1 text-xs font-medium text-accent transition hover:bg-accent/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                          >
                            Buka di Peta
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </span>
                    ) : (
                      <span className="italic text-slate-500">Koordinat belum tersedia</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Terakhir diperbarui
                  </dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 text-slate-300" title={formatDateTime(camera.updatedAt)}>
                    <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    {formatDateTime(camera.updatedAt)}
                    <span className="text-xs text-slate-500">({formatRelativeTime(camera.updatedAt)})</span>
                  </dd>
                </div>
              </dl>
              <div className="rounded-xl border border-white/10 bg-ink-950/50 p-3 text-xs leading-relaxed text-slate-400">
                Kualitas stream mengikuti konfigurasi operator. Jika koneksi WebRTC gagal, pemutar
                otomatis beralih ke HLS.
              </div>
            </aside>
          </div>

          {others.length > 0 && (
            <section className="mt-10 space-y-4" aria-labelledby="kamera-lain-heading">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h2 id="kamera-lain-heading" className="text-lg font-semibold text-slate-50">
                    Kamera Lainnya
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">Jelajahi kamera publik lain di sekitar Anda.</p>
                </div>
                <Link href="/" className="text-xs font-medium text-accent hover:text-accent-soft">
                  Lihat semua →
                </Link>
              </div>
              <div className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3")}>
                {others.map((c) => (
                  <CameraCard key={c.id} camera={c} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default CameraDetailView;
