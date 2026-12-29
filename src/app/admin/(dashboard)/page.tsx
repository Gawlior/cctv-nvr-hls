"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Globe,
  Plus,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import { ApiClientError, errorMessage, getJson } from "@/lib/api-client";
import type { CameraAdmin, StreamHealthItem } from "@/lib/types";
import { cn, formatDateTime, formatRelativeTime } from "@/lib/utils";
import { AdminPageHeader } from "@/components/operator/AdminPageHeader";
import { Alert } from "@/components/operator/Alert";
import { EmptyState } from "@/components/operator/EmptyState";
import { LoadingSpinner } from "@/components/operator/LoadingSpinner";
import { StatCard } from "@/components/operator/StatCard";
import { ActiveBadge, StatusBadge, VisibilityBadge } from "@/components/operator/StatusBadge";

const AUTO_REFRESH_MS = 15_000;

type LoadMode = "initial" | "manual" | "auto";

export default function AdminDashboardPage() {
  const router = useRouter();
  const [cameras, setCameras] = useState<CameraAdmin[]>([]);
  const [streams, setStreams] = useState<StreamHealthItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [camerasError, setCamerasError] = useState<string | null>(null);
  const [streamsError, setStreamsError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadData = useCallback(
    async (mode: LoadMode) => {
      if (mode === "manual") setRefreshing(true);

      const [camerasResult, streamsResult] = await Promise.allSettled([
        getJson<CameraAdmin[]>("/api/cameras"),
        getJson<StreamHealthItem[]>("/api/health/streams"),
      ]);

      const unauthorized = [camerasResult, streamsResult].some(
        (result) =>
          result.status === "rejected" &&
          result.reason instanceof ApiClientError &&
          result.reason.status === 401,
      );
      if (unauthorized) {
        router.replace("/admin/login");
        return;
      }

      if (camerasResult.status === "fulfilled") {
        setCameras(Array.isArray(camerasResult.value) ? camerasResult.value : []);
        setCamerasError(null);
      } else {
        setCamerasError(errorMessage(camerasResult.reason));
      }

      if (streamsResult.status === "fulfilled") {
        setStreams(Array.isArray(streamsResult.value) ? streamsResult.value : []);
        setStreamsError(null);
      } else {
        const reason = streamsResult.reason;
        const unavailable =
          reason instanceof ApiClientError && (reason.status === 502 || reason.status === 503);
        setStreamsError(
          unavailable
            ? `Layanan MediaMTX sedang tidak dapat dihubungi (${errorMessage(reason)}).`
            : errorMessage(reason),
        );
      }

      setLastUpdated(new Date());
      setLoading(false);
      setRefreshing(false);
    },
    [router],
  );

  useEffect(() => {
    void loadData("initial");
    const interval = window.setInterval(() => {
      void loadData("auto");
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(interval);
  }, [loadData]);

  const cameraById = useMemo(() => new Map(cameras.map((camera) => [camera.id, camera])), [cameras]);

  const stats = useMemo(() => {
    const streamById = new Map(streams.map((item) => [item.cameraId, item]));
    let online = 0;
    let offline = 0;
    let unknown = 0;
    let active = 0;
    let isPublic = 0;

    for (const camera of cameras) {
      if (camera.isActive) active += 1;
      if (camera.isPublic) isPublic += 1;
      const status = streamById.get(camera.id)?.status ?? camera.status;
      if (status === "online") online += 1;
      else if (status === "offline") offline += 1;
      else unknown += 1;
    }

    return {
      total: cameras.length,
      online,
      offline,
      unknown,
      active,
      inactive: cameras.length - active,
      isPublic,
      isPrivate: cameras.length - isPublic,
    };
  }, [cameras, streams]);

  const sortedStreams = useMemo(
    () => [...streams].sort((a, b) => a.name.localeCompare(b.name, "id")),
    [streams],
  );

  const recentCameras = useMemo(
    () =>
      [...cameras]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 5),
    [cameras],
  );

  const inactiveCameras = useMemo(
    () =>
      cameras
        .filter((camera) => !camera.isActive)
        .sort((a, b) => a.name.localeCompare(b.name, "id")),
    [cameras],
  );

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Dashboard Monitoring"
        description="Pantau kondisi kamera dan status stream dari MediaMTX secara ringkas."
        actions={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void loadData("manual")}
              disabled={refreshing || loading}
            >
              <RefreshCw
                className={cn("h-4 w-4", refreshing ? "animate-spin" : "")}
                aria-hidden="true"
              />
              {refreshing ? "Memuat..." : "Refresh"}
            </button>
            <Link href="/admin/cameras/new" className="btn-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Kamera
            </Link>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Terakhir diperbarui:{" "}
          <span className="text-slate-200">{lastUpdated ? formatDateTime(lastUpdated) : "-"}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent/60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
          </span>
          Auto-refresh setiap 15 detik
        </span>
      </div>

      {loading ? (
        <div className="glass-card p-10">
          <LoadingSpinner label="Memuat data dashboard..." />
        </div>
      ) : (
        <>
          {camerasError ? (
            <Alert tone="error" title="Gagal memuat data kamera">
              {camerasError}
            </Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Kamera"
              value={stats.total}
              icon={Camera}
              tone="cyan"
              hint={`${stats.active} aktif · ${stats.inactive} nonaktif`}
            />
            <StatCard
              label="Online"
              value={stats.online}
              icon={CheckCircle2}
              tone="emerald"
              hint={`Dari ${stats.total} kamera terdaftar`}
            />
            <StatCard
              label="Offline"
              value={stats.offline}
              icon={WifiOff}
              tone="rose"
              hint={
                stats.unknown > 0
                  ? `${stats.unknown} kamera berstatus tidak diketahui`
                  : "Berdasarkan status stream"
              }
            />
            <StatCard
              label="Kamera Publik"
              value={stats.isPublic}
              icon={Globe}
              tone="sky"
              hint={`${stats.isPrivate} kamera privat`}
            />
          </div>

          {streamsError ? (
            <Alert tone="warning" title="Status stream tidak tersedia">
              {streamsError}
            </Alert>
          ) : null}

          <section className="glass-card overflow-hidden" aria-labelledby="stream-status-heading">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-4 sm:px-5">
              <div>
                <h2 id="stream-status-heading" className="text-base font-semibold text-slate-50">
                  Status Stream
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Status jalur MediaMTX untuk seluruh kamera ({streams.length} stream).
                </p>
              </div>
              <Link
                href="/admin/cameras"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent transition hover:text-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                Kelola kamera
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {sortedStreams.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Activity}
                  title="Belum ada data stream"
                  description={
                    streamsError
                      ? "Data status stream belum dapat diambil dari server. Coba refresh kembali."
                      : "Stream akan muncul di sini setelah kamera ditambahkan dan terhubung ke MediaMTX."
                  }
                  action={
                    <Link href="/admin/cameras/new" className="btn-secondary">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Tambah Kamera
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.03] text-xs uppercase tracking-wide text-slate-400">
                      <th scope="col" className="px-4 py-3 font-medium sm:px-5">
                        Kamera
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        NVR
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">
                        Readers
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium sm:px-5">
                        Tracks
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedStreams.map((item) => (
                      <tr
                        key={item.cameraId}
                        className="border-b border-white/5 last:border-0 hover:bg-white/[0.03]"
                      >
                        <td className="px-4 py-3 sm:px-5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-slate-100">{item.name}</span>
                            {!item.isActive ? <ActiveBadge isActive={false} /> : null}
                            {!item.isPublic ? <VisibilityBadge isPublic={false} /> : null}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500">{item.path}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {cameraById.get(item.cameraId)?.nvrName ?? "-"}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-200">
                          {item.readers}
                        </td>
                        <td className="px-4 py-3 sm:px-5">
                          {item.tracks && item.tracks.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {item.tracks.map((track) => (
                                <span
                                  key={track}
                                  className="badge border-white/10 bg-white/5 font-mono text-[11px] text-slate-300"
                                >
                                  {track}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="grid gap-6 xl:grid-cols-2">
            <section className="glass-card overflow-hidden" aria-labelledby="recent-cameras-heading">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-4 sm:px-5">
                <div>
                  <h2 id="recent-cameras-heading" className="text-base font-semibold text-slate-50">
                    Kamera Terbaru
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">5 kamera yang terakhir ditambahkan.</p>
                </div>
                <Link
                  href="/admin/cameras"
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent transition hover:text-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  Lihat semua
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              {recentCameras.length === 0 ? (
                <div className="px-5 py-8 text-center text-sm text-slate-400">
                  Belum ada kamera terdaftar.{" "}
                  <Link
                    href="/admin/cameras/new"
                    className="font-medium text-accent hover:text-accent-soft"
                  >
                    Tambah kamera pertama
                  </Link>
                  .
                </div>
              ) : (
                <ul className="divide-y divide-white/5">
                  {recentCameras.map((camera) => (
                    <li key={camera.id}>
                      <Link
                        href={`/admin/cameras/${camera.id}`}
                        className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03] focus:outline-none focus-visible:bg-white/[0.05] sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-medium text-slate-100">{camera.name}</span>
                            <VisibilityBadge isPublic={camera.isPublic} />
                            {!camera.isActive ? <ActiveBadge isActive={false} /> : null}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-400">
                            {camera.nvrName ?? "NVR tidak diketahui"} · Channel {camera.channel} ·{" "}
                            {formatRelativeTime(camera.createdAt)}
                          </p>
                        </div>
                        <StatusBadge status={camera.status} className="hidden sm:inline-flex" />
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="glass-card overflow-hidden" aria-labelledby="inactive-cameras-heading">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-4 sm:px-5">
                <div>
                  <h2 id="inactive-cameras-heading" className="text-base font-semibold text-slate-50">
                    Kamera Nonaktif
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Kamera yang dinonaktifkan dari portal publik.
                  </p>
                </div>
                <span className="badge border-white/10 bg-white/5 text-slate-300">
                  {inactiveCameras.length} kamera
                </span>
              </div>
              {inactiveCameras.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 px-5 py-8 text-center text-sm text-slate-400">
                  <CheckCircle2 className="h-6 w-6 text-emerald-300" aria-hidden="true" />
                  Semua kamera berstatus aktif.
                </div>
              ) : (
                <ul className="divide-y divide-white/5">
                  {inactiveCameras.map((camera) => (
                    <li key={camera.id}>
                      <Link
                        href={`/admin/cameras/${camera.id}`}
                        className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03] focus:outline-none focus-visible:bg-white/[0.05] sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-slate-100">{camera.name}</p>
                          <p className="mt-0.5 truncate text-xs text-slate-400">
                            {camera.nvrName ?? "NVR tidak diketahui"} · Channel {camera.channel} ·{" "}
                            {camera.isPublic ? "Publik" : "Privat"}
                          </p>
                        </div>
                        <ActiveBadge isActive={false} />
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
