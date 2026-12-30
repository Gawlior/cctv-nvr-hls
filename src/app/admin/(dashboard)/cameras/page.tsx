"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Eye, Pencil, Plus, RefreshCw, Search, SearchX, Trash2 } from "lucide-react";
import { ApiClientError, deleteJson, errorMessage, getJson } from "@/lib/api-client";
import type { CameraAdmin } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AdminPageHeader } from "@/components/operator/AdminPageHeader";
import { Alert } from "@/components/operator/Alert";
import { ConfirmDialog } from "@/components/operator/ConfirmDialog";
import { EmptyState } from "@/components/operator/EmptyState";
import { LoadingSpinner } from "@/components/operator/LoadingSpinner";
import { ActiveBadge, StatusBadge, VisibilityBadge } from "@/components/operator/StatusBadge";
import { Toast, type ToastState } from "@/components/operator/Toast";

type PublicFilter = "all" | "public" | "private";
type ActiveFilter = "all" | "active" | "inactive";

export default function AdminCamerasPage() {
  const router = useRouter();
  const [cameras, setCameras] = useState<CameraAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [publicFilter, setPublicFilter] = useState<PublicFilter>("all");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("all");
  const [deleteTarget, setDeleteTarget] = useState<CameraAdmin | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const loadCameras = useCallback(
    async (mode: "initial" | "manual" = "initial") => {
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      try {
        const data = await getJson<CameraAdmin[]>("/api/cameras");
        setCameras(Array.isArray(data) ? data : []);
        setError(null);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace("/auth");
          return;
        }
        setError(errorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router],
  );

  useEffect(() => {
    void loadCameras("initial");
  }, [loadCameras]);

  const filteredCameras = useMemo(() => {
    const query = search.trim().toLowerCase();
    return cameras.filter((camera) => {
      if (query) {
        const haystack = `${camera.name} ${camera.slug ?? ""} ${camera.nvrName ?? ""} ${camera.description ?? ""}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      if (publicFilter === "public" && !camera.isPublic) return false;
      if (publicFilter === "private" && camera.isPublic) return false;
      if (activeFilter === "active" && !camera.isActive) return false;
      if (activeFilter === "inactive" && camera.isActive) return false;
      return true;
    });
  }, [cameras, search, publicFilter, activeFilter]);

  const hasActiveFilters = search.trim() !== "" || publicFilter !== "all" || activeFilter !== "all";

  function resetFilters() {
    setSearch("");
    setPublicFilter("all");
    setActiveFilter("all");
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteJson<void>(`/api/cameras/${encodeURIComponent(deleteTarget.id)}`);
      setCameras((prev) => prev.filter((camera) => camera.id !== deleteTarget.id));
      setToast({
        id: Date.now(),
        tone: "success",
        message: `Kamera "${deleteTarget.name}" berhasil dihapus.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/auth");
        return;
      }
      setDeleteError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Manajemen Kamera"
        description="Kelola kamera yang terdaftar, pemetaan channel NVR, dan publikasi ke portal publik."
        actions={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void loadCameras("manual")}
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

      {error ? (
        <Alert tone="error" title="Gagal memuat daftar kamera" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <label htmlFor="camera-search" className="sr-only">
                Cari kamera
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                id="camera-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama kamera atau NVR..."
                className="input-base pl-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
              <div>
                <label htmlFor="filter-visibility" className="sr-only">
                  Filter visibilitas
                </label>
                <select
                  id="filter-visibility"
                  value={publicFilter}
                  onChange={(event) => setPublicFilter(event.target.value as PublicFilter)}
                  className="input-base sm:w-40"
                >
                  <option value="all">Semua visibilitas</option>
                  <option value="public">Publik</option>
                  <option value="private">Privat</option>
                </select>
              </div>

              <div>
                <label htmlFor="filter-active" className="sr-only">
                  Filter status aktif
                </label>
                <select
                  id="filter-active"
                  value={activeFilter}
                  onChange={(event) => setActiveFilter(event.target.value as ActiveFilter)}
                  className="input-base sm:w-36"
                >
                  <option value="all">Semua status</option>
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
              </div>

              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="btn-secondary col-span-2 whitespace-nowrap px-3 py-2 text-xs sm:col-span-1"
                >
                  Reset Filter
                </button>
              ) : null}
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-500" aria-live="polite">
            Menampilkan{" "}
            <span className="font-medium text-slate-900">{filteredCameras.length}</span> dari{" "}
            <span className="font-medium text-slate-900">{cameras.length}</span> kamera
            {hasActiveFilters ? " (terfilter)" : ""}.
          </p>
        </div>

        {loading ? (
          <div className="p-10">
            <LoadingSpinner label="Memuat daftar kamera..." />
          </div>
        ) : filteredCameras.length === 0 ? (
          <div className="p-5">
            {cameras.length === 0 ? (
              <EmptyState
                icon={Camera}
                title={error ? "Daftar kamera tidak tersedia" : "Belum ada kamera terdaftar"}
                description={
                  error
                    ? "Periksa koneksi ke server lalu klik Refresh untuk mencoba lagi."
                    : "Tambahkan kamera pertama dan petakan ke channel NVR untuk mulai memantau."
                }
                action={
                  error ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => void loadCameras("manual")}
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      Coba Lagi
                    </button>
                  ) : (
                    <Link href="/admin/cameras/new" className="btn-primary">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Tambah Kamera
                    </Link>
                  )
                }
              />
            ) : (
              <EmptyState
                icon={SearchX}
                title="Tidak ada kamera yang cocok"
                description="Coba ubah kata kunci pencarian atau reset filter yang aktif."
                action={
                  <button type="button" className="btn-secondary" onClick={resetFilters}>
                    Reset Filter
                  </button>
                }
              />
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-4 py-3 font-medium sm:px-5">
                    Kamera
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    NVR
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Channel
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Stream
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Visibilitas
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium sm:px-5">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredCameras.map((camera) => (
                  <tr
                    key={camera.id}
                    className="border-b border-slate-100 align-top last:border-0 hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 sm:px-5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-slate-900">{camera.name}</span>
                        {!camera.isActive ? <ActiveBadge isActive={false} /> : null}
                      </div>
                      {camera.slug ? (
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          /cameras/{camera.slug}
                        </p>
                      ) : null}
                      {camera.description ? (
                        <p className="mt-0.5 line-clamp-2 max-w-xs text-xs text-slate-500">
                          {camera.description}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {camera.nvrName ?? <span className="text-slate-400">-</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">{camera.channel}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {camera.streamType === "main" ? "Main Stream" : "Sub Stream"}
                    </td>
                    <td className="px-4 py-3">
                      <VisibilityBadge isPublic={camera.isPublic} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={camera.status} />
                    </td>
                    <td className="px-4 py-3 sm:px-5">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <Link
                          href={`/admin/cameras/${camera.id}`}
                          className="btn-secondary px-2.5 py-1.5 text-xs"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Link>
                        {camera.isPublic ? (
                          <Link
                            href={`/cameras/${camera.slug ?? camera.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-secondary px-2.5 py-1.5 text-xs"
                            title="Lihat di portal publik"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Lihat
                          </Link>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(camera);
                          }}
                          className="btn-danger px-2.5 py-1.5 text-xs"
                          aria-label={`Hapus kamera ${camera.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Kamera?"
        description={
          <>
            Kamera{" "}
            <span className="font-semibold text-slate-900">{deleteTarget?.name ?? ""}</span> akan
            dihapus permanen beserta path MediaMTX-nya. Tindakan ini tidak dapat dibatalkan.
          </>
        }
        confirmLabel={deleting ? "Menghapus..." : "Hapus Kamera"}
        loading={deleting}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onClose={() => {
          if (!deleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
