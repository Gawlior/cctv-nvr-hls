"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  LayoutGrid,
  Map as MapIcon,
  Radio,
  RefreshCw,
  Search,
  SearchX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { CameraPublic, CameraStatus } from "@/lib/types";
import { errorMessage } from "@/lib/api-client";
import { CATEGORY_LABELS, cn } from "@/lib/utils";
import { CameraCard } from "@/components/public/CameraCard";
import { countByStatus, fetchPublicCameras } from "@/features/public/data";

const CameraMap = dynamic(
  () => import("@/components/public/CameraMap").then((m) => m.CameraMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-[420px] w-full animate-pulse rounded-2xl border border-white/10 bg-ink-900" />
    ),
  },
);

const LIST_REFRESH_MS = 30_000;
const THUMB_REFRESH_MS = 45_000;

type StatusFilter = "all" | "online" | "offline";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "online", label: "Online" },
  { value: "offline", label: "Offline" },
];

function matchesStatus(cameraStatus: CameraStatus | undefined, filter: StatusFilter) {
  if (filter === "all") return true;
  return (cameraStatus ?? "unknown") === filter;
}

function CameraCardSkeleton() {
  return (
    <div className="glass-card overflow-hidden" aria-hidden="true">
      <div className="aspect-video w-full animate-pulse bg-ink-800" />
      <div className="space-y-2.5 p-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-ink-700" />
        <div className="h-3 w-full animate-pulse rounded bg-ink-800" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-ink-800" />
      </div>
    </div>
  );
}

export function HomeView() {
  const [cameras, setCameras] = useState<CameraPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshWarning, setRefreshWarning] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [thumbTick, setThumbTick] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const hasLoadedRef = useRef(false);

  const load = useCallback(async (mode: "initial" | "refresh") => {
    if (mode === "initial") {
      setLoading(true);
      setError(null);
    }
    try {
      const items = await fetchPublicCameras();
      setCameras(items);
      setError(null);
      setRefreshWarning(false);
      setLastUpdated(new Date());
      hasLoadedRef.current = true;
    } catch (err) {
      if (mode === "initial" || !hasLoadedRef.current) {
        setError(errorMessage(err));
        setCameras([]);
      } else {
        setRefreshWarning(true);
      }
    } finally {
      if (mode === "initial") setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = (mode: "initial" | "refresh") => {
      if (!active) return;
      void load(mode);
    };
    run("initial");
    const listTimer = window.setInterval(() => run("refresh"), LIST_REFRESH_MS);
    const thumbTimer = window.setInterval(() => setThumbTick((t) => t + 1), THUMB_REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(listTimer);
      window.clearInterval(thumbTimer);
    };
  }, [load]);

  const stats = useMemo(() => countByStatus(cameras), [cameras]);
  const locatedCount = useMemo(
    () => cameras.filter((c) => c.latitude != null && c.longitude != null).length,
    [cameras],
  );

  const categories = useMemo(() => {
    const known = Object.keys(CATEGORY_LABELS);
    const extras = Array.from(
      new Set(
        cameras
          .map((c) => c.category)
          .filter((c): c is string => !!c && !known.includes(c)),
      ),
    );
    return [
      { value: "all", label: "Semua" },
      ...known.map((value) => ({ value, label: CATEGORY_LABELS[value] })),
      ...extras.map((value) => ({ value, label: value })),
    ];
  }, [cameras]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cameras.filter((c) => {
      if (category !== "all") {
        const cat = c.category ?? "lain";
        if (cat !== category) return false;
      }
      if (!matchesStatus(c.status, statusFilter)) return false;
      if (!q) return true;
      const haystack = `${c.name} ${c.description ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [cameras, query, category, statusFilter]);

  const hasActiveFilter = query.trim() !== "" || category !== "all" || statusFilter !== "all";

  const resetFilters = () => {
    setQuery("");
    setCategory("all");
    setStatusFilter("all");
  };

  const retry = () => void load("initial");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-ink-900 via-ink-900/80 to-ink-950 p-6 shadow-xl shadow-black/30 sm:p-10">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-4">
            <span className="badge border-accent/30 bg-accent/10 text-accent">
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              Live WebRTC
              <span className="text-accent/60">· fallback HLS</span>
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl lg:text-5xl">
              Pantau kondisi{" "}
              <span className="bg-gradient-to-r from-accent to-sky-400 bg-clip-text text-transparent">
                area publik
              </span>{" "}
              secara real-time
            </h1>
            <p className="text-sm leading-relaxed text-slate-400 sm:text-base">
              Portal CCTV publik untuk memantau lalu lintas dan fasilitas umum di sekitar Anda.
              Streaming latensi rendah melalui WebRTC, dengan cadangan HLS agar tetap dapat diakses
              di berbagai perangkat.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href="/grid" className="btn-primary px-5 py-2.5">
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                Lihat Grid Kamera
              </Link>
              <a href="#peta" className="btn-secondary px-5 py-2.5">
                <MapIcon className="h-4 w-4" aria-hidden="true" />
                Jelajahi Peta
              </a>
            </div>
          </div>

          {/* Stats */}
          <dl className="grid w-full grid-cols-3 gap-3 lg:w-auto lg:min-w-[340px]">
            <div className="rounded-2xl border border-white/10 bg-ink-950/60 p-3.5 sm:p-4">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                <Camera className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                Total
              </dt>
              <dd className="mt-1.5 text-2xl font-bold text-slate-50 sm:text-3xl">
                {loading ? <span className="inline-block h-8 w-10 animate-pulse rounded bg-ink-700" /> : stats.total}
              </dd>
            </div>
            <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/5 p-3.5 sm:p-4">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-emerald-300/80">
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                Online
              </dt>
              <dd className="mt-1.5 text-2xl font-bold text-emerald-300 sm:text-3xl">
                {loading ? <span className="inline-block h-8 w-10 animate-pulse rounded bg-ink-700" /> : stats.online}
              </dd>
            </div>
            <div className="rounded-2xl border border-red-400/20 bg-red-400/5 p-3.5 sm:p-4">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-red-300/80">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                Offline
              </dt>
              <dd className="mt-1.5 text-2xl font-bold text-red-300 sm:text-3xl">
                {loading ? <span className="inline-block h-8 w-10 animate-pulse rounded bg-ink-700" /> : stats.offline}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {error && !loading && (
        <div
          role="alert"
          className="mt-6 flex flex-col gap-3 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-red-200">Gagal memuat data kamera</p>
              <p className="text-xs text-red-200/80">{error}</p>
            </div>
          </div>
          <button type="button" onClick={retry} className="btn-secondary shrink-0">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Coba lagi
          </button>
        </div>
      )}

      {/* Peta */}
      <section id="peta" className="mt-10 scroll-mt-24 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-50 sm:text-xl">
              <MapIcon className="h-5 w-5 text-accent" aria-hidden="true" />
              Peta Lokasi Kamera
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Klik marker untuk melihat nama kamera dan membuka stream.
            </p>
          </div>
          {!loading && (
            <span className="text-xs text-slate-500">
              {locatedCount} dari {cameras.length} kamera memiliki koordinat
            </span>
          )}
        </div>
        <div className="relative">
          <CameraMap cameras={hasActiveFilter ? filtered : cameras} />
          {!loading && !error && locatedCount === 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-[500] flex justify-center px-4">
              <p className="rounded-full border border-white/10 bg-ink-950/90 px-4 py-1.5 text-xs text-slate-300 shadow-lg backdrop-blur">
                Belum ada kamera dengan koordinat lokasi untuk ditampilkan di peta.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Daftar kamera */}
      <section id="kamera" className="mt-10 scroll-mt-24 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-50 sm:text-xl">Daftar Kamera Publik</h2>
            <p className="mt-1 text-sm text-slate-400">
              Cari kamera berdasarkan nama atau deskripsi, lalu saring berdasarkan kategori dan status.
            </p>
          </div>
          {refreshWarning && (
            <span className="inline-flex items-center gap-1.5 text-xs text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Gagal memperbarui data, menampilkan data terakhir.
            </span>
          )}
        </div>

        <div className="glass-card space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama atau deskripsi kamera..."
                className="input-base pl-9 pr-9"
                aria-label="Cari kamera"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
                  aria-label="Hapus pencarian"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-ink-950/60 p-1" role="group" aria-label="Filter status kamera">
              {STATUS_FILTERS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setStatusFilter(s.value)}
                  aria-pressed={statusFilter === s.value}
                  className={cn(
                    "flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 lg:flex-none",
                    statusFilter === s.value
                      ? "bg-accent text-ink-950"
                      : "text-slate-300 hover:bg-white/5 hover:text-slate-50",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter kategori kamera">
            {categories.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCategory(c.value)}
                aria-pressed={category === c.value}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                  category === c.value
                    ? "border-accent/50 bg-accent/15 text-accent"
                    : "border-white/10 bg-white/5 text-slate-300 hover:border-white/20 hover:bg-white/10",
                )}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3 text-xs text-slate-400">
            <span aria-live="polite">
              {loading
                ? "Memuat data kamera..."
                : `Menampilkan ${filtered.length} dari ${cameras.length} kamera`}
              {lastUpdated && !loading ? ` · diperbarui ${lastUpdated.toLocaleTimeString("id-ID")}` : ""}
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="font-medium text-accent hover:text-accent-soft"
              >
                Reset filter
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Memuat kamera">
            {Array.from({ length: 6 }).map((_, i) => (
              <CameraCardSkeleton key={i} />
            ))}
          </div>
        ) : error && cameras.length === 0 ? (
          <div className="glass-card flex flex-col items-center gap-4 px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-red-400/30 bg-red-500/10 text-red-300">
              <CameraOff className="h-7 w-7" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-100">Data kamera belum dapat dimuat</h3>
              <p className="mx-auto max-w-md text-sm text-slate-400">
                Layanan kamera publik sedang tidak dapat dihubungi. Periksa koneksi Anda lalu coba
                beberapa saat lagi.
              </p>
            </div>
            <button type="button" onClick={retry} className="btn-primary">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Muat ulang
            </button>
          </div>
        ) : cameras.length === 0 ? (
          <div className="glass-card flex flex-col items-center gap-4 px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-400">
              <CameraOff className="h-7 w-7" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-100">Belum ada kamera publik</h3>
              <p className="mx-auto max-w-md text-sm text-slate-400">
                Saat ini belum ada kamera yang dibagikan untuk publik. Operator dapat mengaktifkan
                kamera melalui panel operator.
              </p>
            </div>
            <Link href="/admin/login" className="btn-secondary">
              Masuk Operator
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="glass-card flex flex-col items-center gap-4 px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-400">
              <SearchX className="h-7 w-7" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-100">Tidak ada kamera yang cocok</h3>
              <p className="mx-auto max-w-md text-sm text-slate-400">
                Coba ubah kata kunci pencarian atau reset filter kategori dan status.
              </p>
            </div>
            <button type="button" onClick={resetFilters} className="btn-secondary">
              Reset filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((camera) => (
              <CameraCard key={camera.id} camera={camera} refreshKey={thumbTick} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default HomeView;
