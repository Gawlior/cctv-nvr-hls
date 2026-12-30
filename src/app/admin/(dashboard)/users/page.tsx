"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, RefreshCw, Trash2, UserPlus, Users as UsersIcon } from "lucide-react";
import { ApiClientError, deleteJson, errorMessage, getJson } from "@/lib/api-client";
import type { UserAdmin } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";
import { AdminPageHeader } from "@/components/operator/AdminPageHeader";
import { Alert } from "@/components/operator/Alert";
import { ConfirmDialog } from "@/components/operator/ConfirmDialog";
import { EmptyState } from "@/components/operator/EmptyState";
import { ForbiddenPanel } from "@/components/operator/ForbiddenPanel";
import { LoadingSpinner } from "@/components/operator/LoadingSpinner";
import { RoleBadge } from "@/components/operator/StatusBadge";
import { Toast, type ToastState } from "@/components/operator/Toast";
import { useAdminSession } from "@/features/operator/session-context";
import { UserFormModal } from "@/features/operator/UserFormModal";

export default function AdminUsersPage() {
  const session = useAdminSession();

  if (session.role !== "admin") {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title="Manajemen User"
          description="Kelola akun admin dan operator panel."
        />
        <ForbiddenPanel description="Halaman Manajemen User hanya dapat diakses oleh admin. Hubungi admin jika Anda memerlukan perubahan akun." />
      </div>
    );
  }

  return <UsersManager currentUserId={session.id} />;
}

function UsersManager({ currentUserId }: { currentUserId: string }) {
  const router = useRouter();
  const [users, setUsers] = useState<UserAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserAdmin | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserAdmin | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const loadUsers = useCallback(
    async (mode: "initial" | "manual" | "silent" = "initial") => {
      if (mode === "initial") setLoading(true);
      if (mode === "manual") setRefreshing(true);
      try {
        const data = await getJson<UserAdmin[]>("/api/users");
        setUsers(Array.isArray(data) ? data : []);
        setError(null);
        setForbidden(false);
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
        setRefreshing(false);
      }
    },
    [router],
  );

  useEffect(() => {
    void loadUsers("initial");
  }, [loadUsers]);

  function openCreateModal() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEditModal(user: UserAdmin) {
    setEditing(user);
    setModalOpen(true);
  }

  function handleSaved(mode: "create" | "edit") {
    setModalOpen(false);
    setEditing(null);
    setToast({
      id: Date.now(),
      tone: "success",
      message: mode === "edit" ? "Data user berhasil diperbarui." : "User baru berhasil ditambahkan.",
    });
    void loadUsers("silent");
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteJson<void>(`/api/users/${encodeURIComponent(deleteTarget.id)}`);
      setUsers((prev) => prev.filter((user) => user.id !== deleteTarget.id));
      setToast({
        id: Date.now(),
        tone: "success",
        message: `User "${deleteTarget.email}" berhasil dihapus.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/auth");
        return;
      }
      if (err instanceof ApiClientError && err.status === 403) {
        setDeleteError(err.message || "Akses ditolak. Anda tidak dapat menghapus user ini.");
        return;
      }
      setDeleteError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  if (forbidden) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title="Manajemen User"
          description="Kelola akun admin dan operator panel."
        />
        <ForbiddenPanel description="Halaman Manajemen User hanya dapat diakses oleh admin." />
      </div>
    );
  }

  const deletingSelf = deleteTarget?.id === currentUserId;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Manajemen User"
        description="Kelola akun admin dan operator yang dapat mengakses panel operator."
        actions={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void loadUsers("manual")}
              disabled={refreshing || loading}
            >
              <RefreshCw
                className={cn("h-4 w-4", refreshing ? "animate-spin" : "")}
                aria-hidden="true"
              />
              {refreshing ? "Memuat..." : "Refresh"}
            </button>
            <button type="button" className="btn-primary" onClick={openCreateModal}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Tambah User
            </button>
          </>
        }
      />

      {error ? (
        <Alert tone="error" title="Gagal memuat daftar user" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-10">
            <LoadingSpinner label="Memuat daftar user..." />
          </div>
        ) : users.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={UsersIcon}
              title={error ? "Daftar user tidak tersedia" : "Belum ada user"}
              description={
                error
                  ? "Periksa koneksi ke server lalu klik Refresh untuk mencoba lagi."
                  : "Tambahkan akun operator atau admin untuk mengakses panel."
              }
              action={
                error ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void loadUsers("manual")}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Coba Lagi
                  </button>
                ) : (
                  <button type="button" className="btn-primary" onClick={openCreateModal}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Tambah User
                  </button>
                )
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-4 py-3 font-medium sm:px-5">
                    Nama
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Email
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Role
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Dibuat
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium sm:px-5">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const isSelf = user.id === currentUserId;
                  return (
                    <tr
                      key={user.id}
                      className="border-b border-slate-100 align-top last:border-0 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 sm:px-5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-900">
                            {user.name?.trim() || "—"}
                          </span>
                          {isSelf ? (
                            <span className="badge border-blue-200 bg-blue-50 text-blue-700">
                              Anda
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{user.email}</td>
                      <td className="px-4 py-3">
                        <RoleBadge role={user.role} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(user.createdAt)}
                      </td>
                      <td className="px-4 py-3 sm:px-5">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            className="btn-secondary px-2.5 py-1.5 text-xs"
                            aria-label={`Edit user ${user.email}`}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(user);
                            }}
                            disabled={isSelf}
                            title={
                              isSelf ? "Anda tidak dapat menghapus akun sendiri." : undefined
                            }
                            className="btn-danger px-2.5 py-1.5 text-xs"
                            aria-label={
                              isSelf
                                ? `Tidak dapat menghapus akun sendiri (${user.email})`
                                : `Hapus user ${user.email}`
                            }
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

      <UserFormModal
        open={modalOpen}
        user={editing}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus User?"
        description={
          <>
            <p>
              Akun{" "}
              <span className="font-semibold text-slate-900">
                {deleteTarget?.email ?? ""}
              </span>{" "}
              akan dihapus permanen dan tidak dapat login lagi.
            </p>
            {deleteTarget?.role === "admin" ? (
              <p className="mt-2 text-amber-700">
                User ini adalah admin. Jika ia satu-satunya admin tersisa, penghapusan akan
                ditolak oleh sistem.
              </p>
            ) : null}
            {deletingSelf ? (
              <p className="mt-2 text-red-600">Anda tidak dapat menghapus akun sendiri.</p>
            ) : null}
          </>
        }
        confirmLabel={deleting ? "Menghapus..." : "Hapus User"}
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
