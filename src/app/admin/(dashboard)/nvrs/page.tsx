"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Pencil, PlugZap, Plus, RefreshCw, Search, Server, Trash2 } from "lucide-react";
import { ApiClientError, deleteJson, errorMessage, getJson } from "@/lib/api-client";
import type { NvrAdmin } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AdminPageHeader } from "@/components/operator/AdminPageHeader";
import { Alert } from "@/components/operator/Alert";
import { ConfirmDialog } from "@/components/operator/ConfirmDialog";
import { EmptyState } from "@/components/operator/EmptyState";
import { LoadingSpinner } from "@/components/operator/LoadingSpinner";
import { BrandBadge } from "@/components/operator/StatusBadge";
import { Toast, type ToastState } from "@/components/operator/Toast";
import { NvrDiscoverModal } from "@/features/operator/NvrDiscoverModal";
import { NvrFormModal } from "@/features/operator/NvrFormModal";
import {
  normalizeNvrBrand,
  testNvrConnection,
  type NvrTestResult,
} from "@/features/operator/nvr-test";

interface RowTestState {
  nvr: NvrAdmin;
  result: NvrTestResult;
}

export default function AdminNvrsPage() {
  const router = useRouter();
  const [nvrs, setNvrs] = useState<NvrAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NvrAdmin | null>(null);
  const [discoverTarget, setDiscoverTarget] = useState<NvrAdmin | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NvrAdmin | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [rowTest, setRowTest] = useState<RowTestState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const loadNvrs = useCallback(
    async (mode: "initial" | "manual" | "silent" = "initial") => {
      if (mode === "initial") setLoading(true);
      if (mode === "manual") setRefreshing(true);
      try {
        const data = await getJson<NvrAdmin[]>("/api/nvrs");
        setNvrs(Array.isArray(data) ? data : []);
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
    void loadNvrs("initial");
  }, [loadNvrs]);

  function openCreateModal() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEditModal(nvr: NvrAdmin) {
    setEditing(nvr);
    setModalOpen(true);
  }

  function handleSaved(mode: "create" | "edit") {
    setModalOpen(false);
    setEditing(null);
    setToast({
      id: Date.now(),
      tone: "success",
      message: mode === "edit" ? "Data NVR berhasil diperbarui." : "NVR baru berhasil ditambahkan.",
    });
    void loadNvrs("silent");
  }

  async function handleRowTest(nvr: NvrAdmin) {
    setTestingId(nvr.id);
    setRowTest(null);
    try {
      const result = await testNvrConnection({
        host: nvr.host,
        port: nvr.port,
        brand: normalizeNvrBrand(nvr.brand),
        username: nvr.username,
        channel: 1,
        streamType: "sub",
        nvrId: nvr.id,
      });
      setRowTest({ nvr, result });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/auth");
        return;
      }
      setRowTest({
        nvr,
        result: {
          reachable: false,
          authenticated: false,
          statusCode: null,
          statusText: "",
          latencyMs: null,
          sampleUrlMasked: null,
          message: errorMessage(err),
        },
      });
    } finally {
      setTestingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteJson<void>(`/api/nvrs/${encodeURIComponent(deleteTarget.id)}`);
      setNvrs((prev) => prev.filter((nvr) => nvr.id !== deleteTarget.id));
      setToast({
        id: Date.now(),
        tone: "success",
        message: `NVR "${deleteTarget.name}" berhasil dihapus.`,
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

  const deleteCameraCount = deleteTarget?.cameraCount ?? 0;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Manajemen NVR"
        description="Kelola NVR, verifikasi login RTSP, dan scan otomatis channel kamera."
        actions={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void loadNvrs("manual")}
              disabled={refreshing || loading}
            >
              <RefreshCw
                className={cn("h-4 w-4", refreshing ? "animate-spin" : "")}
                aria-hidden="true"
              />
              {refreshing ? "Memuat..." : "Refresh"}
            </button>
            <button type="button" className="btn-primary" onClick={openCreateModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah NVR
            </button>
          </>
        }
      />

      {error ? (
        <Alert tone="error" title="Gagal memuat daftar NVR" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      {rowTest ? (
        <Alert
          tone={
            rowTest.result.authenticated
              ? "success"
              : rowTest.result.reachable
                ? "warning"
                : "error"
          }
          title={`Test koneksi NVR "${rowTest.nvr.name}": ${
            rowTest.result.authenticated
              ? "Login RTSP berhasil"
              : rowTest.result.reachable
                ? "Terjangkau, tetapi login RTSP gagal"
                : "Tidak terjangkau"
          }${rowTest.result.latencyMs !== null ? ` (${rowTest.result.latencyMs} ms)` : ""}`}
          onDismiss={() => setRowTest(null)}
        >
          <p>{rowTest.result.message}</p>
          {rowTest.result.sampleUrlMasked ? (
            <p className="mt-1 break-all text-xs">
              URL diuji: <code className="font-mono">{rowTest.result.sampleUrlMasked}</code>
            </p>
          ) : null}
          <p className="mt-1 text-xs opacity-80">
            Kredensial tersimpan diuji langsung ke RTSP NVR (tidak dikirim ke browser). Gunakan
            tombol Scan untuk mendeteksi channel kamera.
          </p>
        </Alert>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-10">
            <LoadingSpinner label="Memuat daftar NVR..." />
          </div>
        ) : nvrs.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Server}
              title={error ? "Daftar NVR tidak tersedia" : "Belum ada NVR terdaftar"}
              description={
                error
                  ? "Periksa koneksi ke server lalu klik Refresh untuk mencoba lagi."
                  : "Tambahkan perangkat NVR terlebih dahulu sebelum mendaftarkan kamera."
              }
              action={
                error ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void loadNvrs("manual")}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Coba Lagi
                  </button>
                ) : (
                  <button type="button" className="btn-primary" onClick={openCreateModal}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Tambah NVR
                  </button>
                )
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-4 py-3 font-medium sm:px-5">
                    NVR
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Host:Port
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Merek
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Username
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Kamera
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium sm:px-5">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {nvrs.map((nvr) => {
                  const isTesting = testingId === nvr.id;
                  const cameraCount = nvr.cameraCount ?? 0;
                  return (
                    <tr
                      key={nvr.id}
                      className="border-b border-slate-100 align-top last:border-0 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 sm:px-5">
                        <p className="font-medium text-slate-900">{nvr.name}</p>
                        {nvr.rtspBaseMasked ? (
                          <p className="mt-0.5 max-w-xs truncate font-mono text-[11px] text-slate-500">
                            {nvr.rtspBaseMasked}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {nvr.host}:{nvr.port}
                      </td>
                      <td className="px-4 py-3">
                        <BrandBadge brand={nvr.brand} />
                      </td>
                      <td className="px-4 py-3 text-slate-700">{nvr.username}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-slate-700">
                          <Camera className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          {cameraCount}
                        </span>
                      </td>
                      <td className="px-4 py-3 sm:px-5">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleRowTest(nvr)}
                            disabled={testingId !== null}
                            className="btn-secondary px-2.5 py-1.5 text-xs"
                            aria-label={`Test koneksi NVR ${nvr.name}`}
                          >
                            {isTesting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isTesting ? "Menguji..." : "Test"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDiscoverTarget(nvr)}
                            disabled={testingId !== null}
                            className="btn-secondary px-2.5 py-1.5 text-xs"
                            aria-label={`Scan kamera NVR ${nvr.name}`}
                          >
                            <Search className="h-3.5 w-3.5" aria-hidden="true" />
                            Scan
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(nvr)}
                            className="btn-secondary px-2.5 py-1.5 text-xs"
                            aria-label={`Edit NVR ${nvr.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(nvr);
                            }}
                            className="btn-danger px-2.5 py-1.5 text-xs"
                            aria-label={`Hapus NVR ${nvr.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <NvrFormModal
        open={modalOpen}
        nvr={editing}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSaved={handleSaved}
      />

      <NvrDiscoverModal
        open={Boolean(discoverTarget)}
        nvr={discoverTarget}
        onClose={() => setDiscoverTarget(null)}
        onImported={(added, skipped) => {
          setToast({
            id: Date.now(),
            tone: "success",
            message:
              `${added} kamera ditambahkan dari hasil scan` +
              (skipped > 0 ? `, ${skipped} dilewati karena sudah terdaftar.` : "."),
          });
          void loadNvrs("silent");
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus NVR?"
        description={
          <>
            <p>
              NVR <span className="font-semibold text-slate-900">{deleteTarget?.name ?? ""}</span>{" "}
              akan dihapus permanen.
            </p>
            <p className="mt-2">
              {deleteCameraCount > 0 ? (
                <>
                  Sebanyak{" "}
                  <span className="font-semibold text-red-600">{deleteCameraCount} kamera</span> yang
                  terhubung ke NVR ini juga akan ikut terhapus beserta path MediaMTX-nya.
                </>
              ) : (
                "Semua kamera yang terhubung ke NVR ini (jika ada) akan ikut terhapus beserta path MediaMTX-nya."
              )}{" "}
              Tindakan ini tidak dapat dibatalkan.
            </p>
          </>
        }
        confirmLabel={deleting ? "Menghapus..." : "Hapus NVR"}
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
