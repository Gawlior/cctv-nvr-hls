"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, RefreshCw, ScrollText, Search } from "lucide-react";
import { ApiClientError, errorMessage, getJson } from "@/lib/api-client";
import type { AccessLogItem, Paginated } from "@/lib/types";
import { cn, formatDateTime, truncate } from "@/lib/utils";
import { AdminPageHeader } from "@/components/operator/AdminPageHeader";
import { Alert } from "@/components/operator/Alert";
import { EmptyState } from "@/components/operator/EmptyState";
import { ForbiddenPanel } from "@/components/operator/ForbiddenPanel";
import { LoadingSpinner } from "@/components/operator/LoadingSpinner";
import { useAdminSession } from "@/features/operator/session-context";

const PAGE_SIZE = 20;

const ACTION_SUGGESTIONS = [
  "auth.login",
  "auth.logout",
  "camera.create",
  "camera.update",
  "camera.delete",
  "nvr.create",
  "nvr.update",
  "nvr.delete",
  "nvr.test",
  "user.create",
  "user.update",
  "user.delete",
];

export default function AdminAuditPage() {
  const session = useAdminSession();

  if (session.role !== "admin") {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title="Log Akses"
          description="Riwayat aktivitas login dan perubahan data oleh operator."
        />
        <ForbiddenPanel description="Halaman Log Akses hanya dapat diakses oleh admin." />
      </div>
    );
  }

  return <AuditManager />;
}

function AuditManager() {
  const router = useRouter();
  const [items, setItems] = useState<AccessLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [actionInput, setActionInput] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      if (actionFilter) params.set("action", actionFilter);

      const data = await getJson<Paginated<AccessLogItem>>(
        `/api/audit-logs?${params.toString()}`,
      );
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotal(typeof data.total === "number" ? data.total : 0);
      setError(null);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/auth");
        return;
      }
      if (err instanceof ApiClientError && err.status === 403) {
        setForbidden(true);
        return;
      }
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, router]);

  useEffect(() => {
    if (forbidden) return;
    void loadLogs();
  }, [loadLogs, forbidden]);

  if (forbidden) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title="Log Akses"
          description="Riwayat aktivitas login dan perubahan data oleh operator."
        />
        <ForbiddenPanel description="Halaman Log Akses hanya dapat diakses oleh admin." />
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function applyFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = actionInput.trim();
    if (page === 1 && next === actionFilter) {
      void loadLogs();
      return;
    }
    setPage(1);
    setActionFilter(next);
  }

  function resetFilter() {
    setActionInput("");
    if (page === 1 && actionFilter === "") {
      void loadLogs();
      return;
    }
    setPage(1);
    setActionFilter("");
  }

  const showFooter = !(loading && items.length === 0);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Log Akses"
        description="Riwayat aktivitas login, perubahan kamera, NVR, dan user. Hanya dapat diakses oleh admin."
        actions={
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void loadLogs()}
            disabled={loading}
          >
            <RefreshCw
              className={cn("h-4 w-4", loading ? "animate-spin" : "")}
              aria-hidden="true"
            />
            {loading ? "Memuat..." : "Refresh"}
          </button>
        }
      />

      {error ? (
        <Alert tone="error" title="Gagal memuat log akses">
          {error}
        </Alert>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <form onSubmit={applyFilter} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label htmlFor="audit-action-filter" className="label-base">
                Filter Aksi
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="audit-action-filter"
                  type="text"
                  list="audit-action-suggestions"
                  value={actionInput}
                  onChange={(event) => setActionInput(event.target.value)}
                  placeholder="mis. login, camera.create (kosongkan untuk semua)"
                  autoComplete="off"
                  spellCheck={false}
                  className="input-base pl-9 font-mono text-xs"
                />
                <datalist id="audit-action-suggestions">
                  {ACTION_SUGGESTIONS.map((action) => (
                    <option key={action} value={action} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button type="submit" className="btn-primary" disabled={loading}>
                Terapkan
              </button>
              {actionInput.trim() !== "" || actionFilter !== "" ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={resetFilter}
                  disabled={loading}
                >
                  Reset
                </button>
              ) : null}
            </div>
          </form>

          {actionFilter ? (
            <p className="mt-3 text-xs text-slate-500">
              Filter aktif:{" "}
              <span className="badge border-blue-200 bg-blue-50 font-mono text-[11px] text-blue-700">
                {actionFilter}
              </span>
            </p>
          ) : null}
        </div>

        {loading && items.length === 0 ? (
          <div className="p-10">
            <LoadingSpinner label="Memuat log akses..." />
          </div>
        ) : items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={ScrollText}
              title={
                error
                  ? "Log akses tidak tersedia"
                  : actionFilter
                    ? "Tidak ada log untuk filter tersebut"
                    : "Belum ada log akses"
              }
              description={
                error
                  ? "Periksa koneksi ke server lalu klik Refresh untuk mencoba lagi."
                  : actionFilter
                    ? "Coba reset filter atau gunakan kata kunci aksi lain."
                    : "Aktivitas login dan perubahan data akan tercatat di sini."
              }
              action={
                error ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void loadLogs()}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Coba Lagi
                  </button>
                ) : actionFilter ? (
                  <button type="button" className="btn-secondary" onClick={resetFilter}>
                    Reset Filter
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className={cn("overflow-x-auto transition-opacity", loading ? "opacity-60" : "")}>
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-4 py-3 font-medium sm:px-5">
                    Waktu
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    User
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Aksi
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Resource
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium sm:px-5">
                    IP
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-slate-100 align-top last:border-0 hover:bg-slate-50"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700 sm:px-5">
                      {formatDateTime(item.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      {item.user ? (
                        <>
                          <p className="text-slate-900">{item.user.email}</p>
                          {item.user.name ? (
                            <p className="mt-0.5 text-xs text-slate-500">{item.user.name}</p>
                          ) : null}
                        </>
                      ) : (
                        <span className="italic text-slate-500">Sistem</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="badge border-blue-200 bg-blue-50 font-mono text-[11px] text-blue-700">
                        {item.action}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {item.resource ? (
                        <span
                          className="font-mono text-xs text-slate-700"
                          title={item.resource}
                        >
                          {truncate(item.resource, 64)}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 sm:px-5">
                      {item.ip || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {showFooter ? (
          <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-xs text-slate-500" aria-live="polite">
              Halaman <span className="font-medium text-slate-900">{page}</span> dari{" "}
              <span className="font-medium text-slate-900">{totalPages}</span> (total{" "}
              <span className="font-medium text-slate-900">{total}</span>)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={loading || page <= 1}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Sebelumnya
              </button>
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={loading || page >= totalPages}
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
