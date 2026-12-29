"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CameraOff,
  Check,
  Grid2X2,
  Grid3X3,
  LayoutGrid,
  RefreshCw,
  Square,
  SquareCheck,
} from "lucide-react";
import type { CameraPublic } from "@/lib/types";
import { errorMessage } from "@/lib/api-client";
import { categoryLabel, cn } from "@/lib/utils";
import { StatusBadge, statusLabel } from "@/components/public/StatusBadge";
import { VideoPlayer } from "@/features/player/VideoPlayer";
import { fetchPublicCameras } from "@/features/public/data";

type LayoutSize = 4 | 9 | 16;

const LAYOUT_OPTIONS: { value: LayoutSize; label: string; hint: string }[] = [
  { value: 4, label: "4", hint: "Grid 2×2" },
  { value: 9, label: "9", hint: "Grid 3×3" },
  { value: 16, label: "16", hint: "Grid 4×4" },
];

const GRID_CLASS: Record<LayoutSize, string> = {
  4: "grid-cols-1 sm:grid-cols-2",
  9: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  16: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
};

function statusRank(c: CameraPublic) {
  return c.status === "online" ? 0 : c.status === "offline" ? 1 : 2;
}

/** Pilih kamera prioritas online lebih dulu hingga kapasitas terpenuhi. */
function pickForCapacity(
  cameras: CameraPublic[],
  capacity: number,
  preferred: string[] = [],
): string[] {
  const available = new Set(cameras.map((c) => c.id));
  const chosen = preferred.filter((id) => available.has(id)).slice(0, capacity);
  const sorted = [...cameras].sort(
    (a, b) => statusRank(a) - statusRank(b) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
  );
  for (const c of sorted) {
    if (chosen.length >= capacity) break;
    if (c.status === "online" && !chosen.includes(c.id)) chosen.push(c.id);
  }
  for (const c of sorted) {
    if (chosen.length >= capacity) break;
    if (!chosen.includes(c.id)) chosen.push(c.id);
  }
  return chosen;
}

const REFRESH_MS = 30_000;

export function GridView() {
  const [cameras, setCameras] = useState<CameraPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshWarning, setRefreshWarning] = useState(false);
  const [layout, setLayout] = useState<LayoutSize>(4);
  const [selected, setSelected] = useState<string[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const initializedRef = useRef(false);
  const layoutRef = useRef<LayoutSize>(layout);
  layoutRef.current = layout;
  const selectionRef = useRef<HTMLDivElement | null>(null);

  const applyList = useCallback((items: CameraPublic[], initial: boolean) => {
    setCameras(items);
    if (initial || !initializedRef.current) {
      initializedRef.current = true;
      setSelected(pickForCapacity(items, layoutRef.current));
    } else {
      // Buang ID yang sudah tidak ada di daftar
      const ids = new Set(items.map((c) => c.id));
      setSelected((prev) => {
        const next = prev.filter((id) => ids.has(id));
        return next.length === prev.length ? prev : next;
      });
    }
  }, []);

  const load = useCallback(
    async (mode: "initial" | "refresh") => {
      if (mode === "initial") {
        setLoading(true);
        setError(null);
      }
      try {
        const items = await fetchPublicCameras();
        applyList(items, mode === "initial");
        setError(null);
        setRefreshWarning(false);
        setLastUpdated(new Date());
      } catch (err) {
        if (mode === "initial" || !initializedRef.current) {
          setError(errorMessage(err));
        } else {
          setRefreshWarning(true);
        }
      } finally {
        if (mode === "initial") setLoading(false);
      }
    },
    [applyList],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      if (active) await load("initial");
    })();
    const timer = window.setInterval(() => {
      if (active) void load("refresh");
    }, REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [load]);

  const capacity = layout;

  const selectedCameras = useMemo(() => {
    const map = new Map(cameras.map((c) => [c.id, c]));
    return selected
      .map((id) => map.get(id))
      .filter((c): c is CameraPublic => Boolean(c))
      .slice(0, capacity);
  }, [cameras, selected, capacity]);

  // Bersihkan pilihan yang melebihi kapasitas (mis. setelah data berubah)
  useEffect(() => {
    if (selected.length > capacity) {
      setSelected((prev) => prev.slice(0, capacity));
    }
  }, [capacity, selected.length]);

  const handleLayout = (next: LayoutSize) => {
    if (next === layout) return;
    setLayout(next);
    setSelected((prev) => pickForCapacity(cameras, next, prev.slice(0, next)));
  };

  const toggleCamera = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= capacity) return prev;
      return [...prev, id];
    });
  };

  const handleSelectAll = () => {
    setSelected(pickForCapacity(cameras, capacity, []));
  };

  const handleClear = () => {
    setSelected([]);
  };

  const selectedCount = selectedCameras.length;
  const isFull = selectedCount >= capacity;
  const onlineCount = cameras.filter((c) => c.status === "online").length;

  const scrollToSelection = () => {
    selectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Multi-Kamera</p>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
            <LayoutGrid className="h-6 w-6 text-accent" aria-hidden="true" />
            Grid Kamera Publik
          </h1>
          <p className="max-w-2xl text-sm text-slate-400">
            Pantau beberapa kamera publik sekaligus. Pilih tata letak 4, 9, atau 16 slot, lalu
            centang kamera yang ingin ditampilkan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex items-center gap-1 rounded-xl border border-white/10 bg-ink-950/60 p-1"
            role="group"
            aria-label="Pilih jumlah slot grid"
          >
            {LAYOUT_OPTIONS.map((opt) => {
              const active = layout === opt.value;
              const Icon = opt.value === 4 ? Grid2X2 : opt.value === 9 ? Grid3X3 : LayoutGrid;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleLayout(opt.value)}
                  aria-pressed={active}
                  title={opt.hint}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                    active
                      ? "bg-accent text-ink-950"
                      : "text-slate-300 hover:bg-white/5 hover:text-slate-50",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {opt.label}
                  <span className="sr-only"> slot ({opt.hint})</span>
                </button>
              );
            })}
          </div>
          <span
            className={cn(
              "badge px-3 py-1.5 text-sm",
              isFull
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-white/10 bg-white/5 text-slate-300",
            )}
            aria-live="polite"
          >
            Terpilih {selectedCount}/{capacity}
          </span>
        </div>
      </header>

      {error && cameras.length === 0 && !loading && (
        <div
          role="alert"
          className="glass-card flex flex-col items-center gap-4 px-6 py-14 text-center"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-red-400/30 bg-red-500/10 text-red-300">
            <CameraOff className="h-7 w-7" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">Gagal memuat daftar kamera</h2>
            <p className="mx-auto max-w-md text-sm text-slate-400">{error}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => void load("initial")} className="btn-primary">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Coba lagi
            </button>
            <Link href="/" className="btn-secondary">
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      )}

      {!error && !loading && cameras.length === 0 && (
        <div className="glass-card flex flex-col items-center gap-4 px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-400">
            <CameraOff className="h-7 w-7" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">Belum ada kamera publik</h2>
            <p className="mx-auto max-w-md text-sm text-slate-400">
              Grid belum dapat menampilkan apa pun karena belum ada kamera yang dibagikan untuk
              publik. Silakan kembali lagi nanti.
            </p>
          </div>
          <Link href="/" className="btn-secondary">
            Kembali ke Beranda
          </Link>
        </div>
      )}

      {loading && cameras.length === 0 && (
        <div className="space-y-5" aria-busy="true" aria-label="Memuat grid kamera">
          <div className="glass-card h-28 animate-pulse" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {Array.from({ length: capacity }).map((_, i) => (
              <div
                key={i}
                className="aspect-video w-full animate-pulse rounded-xl border border-white/10 bg-ink-900"
              />
            ))}
          </div>
        </div>
      )}

      {cameras.length > 0 && (
        <>
          {/* Panel pemilihan kamera */}
          <section
            ref={selectionRef}
            className="glass-card mb-5 scroll-mt-24 p-4 sm:p-5"
            aria-labelledby="pilih-kamera-heading"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="pilih-kamera-heading" className="text-sm font-semibold text-slate-100">
                  Pilih Kamera
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {onlineCount} kamera online dari {cameras.length} kamera publik. Maksimal {capacity}{" "}
                  kamera sesuai tata letak.
                  {refreshWarning ? " Data mungkin belum yang terbaru." : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  disabled={cameras.length === 0}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <SquareCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Pilih semua
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={selectedCount === 0}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Kosongkan
                </button>
              </div>
            </div>

            <ul className="mt-4 grid max-h-[320px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {cameras.map((camera) => {
                const checked = selected.includes(camera.id);
                const disabled = !checked && isFull;
                return (
                  <li key={camera.id}>
                    <label
                      className={cn(
                        "flex items-start gap-2.5 rounded-xl border p-2.5 text-sm transition",
                        checked
                          ? "cursor-pointer border-accent/40 bg-accent/10"
                          : disabled
                            ? "cursor-not-allowed border-white/5 bg-white/[0.02] opacity-55"
                            : "cursor-pointer border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggleCamera(camera.id)}
                        className="sr-only"
                        aria-label={`Tampilkan ${camera.name} di grid`}
                      />
                      <span
                        className={cn(
                          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition",
                          checked
                            ? "border-accent bg-accent text-ink-950"
                            : "border-white/20 bg-ink-950/60 text-transparent",
                        )}
                        aria-hidden="true"
                      >
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-100">{camera.name}</span>
                          <StatusBadge status={camera.status} pulse={false} className="shrink-0" />
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-slate-400">
                          {categoryLabel(camera.category)} · {statusLabel(camera.status)}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {isFull && cameras.length > capacity && (
              <p className="mt-3 text-[11px] text-slate-500">
                Slot sudah penuh. Kosongkan salah satu kamera untuk memilih kamera lain.
              </p>
            )}
          </section>

          {/* Tampilan grid player */}
          <section aria-label="Grid video kamera">
            {selectedCount === 0 && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-3 text-sm text-slate-400">
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  Belum ada kamera terpilih. Pilih kamera di panel atas atau klik &ldquo;Pilih semua&rdquo;.
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  {lastUpdated ? `Diperbarui ${lastUpdated.toLocaleTimeString("id-ID")}` : null}
                </span>
              </div>
            )}

            <div className={cn("grid gap-3", GRID_CLASS[layout])}>
              {selectedCameras.map((camera) => (
                <div key={camera.id} className="min-w-0">
                  <VideoPlayer
                    cameraId={camera.id}
                    name={camera.name}
                    status={camera.status}
                    mode="auto"
                    muted
                    autoPlay
                    className="rounded-xl"
                  />
                </div>
              ))}
              {Array.from({ length: Math.max(0, capacity - selectedCount) }).map((_, idx) => (
                <button
                  key={`empty-${idx}`}
                  type="button"
                  onClick={scrollToSelection}
                  className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-ink-950/40 text-slate-500 transition hover:border-accent/40 hover:bg-accent/5 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  aria-label="Slot kosong — pilih kamera"
                >
                  <span className="text-xs font-medium">Slot {selectedCount + idx + 1} kosong</span>
                  <span className="text-[11px]">Klik untuk memilih kamera</span>
                </button>
              ))}
            </div>

            <p className="mt-3 text-[11px] text-slate-500">
              Tips: gunakan tombol speaker pada tiap pemutar untuk mengaktifkan suara. Pada perangkat
              seluler, gulir ke bawah untuk melihat seluruh slot.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

export default GridView;
