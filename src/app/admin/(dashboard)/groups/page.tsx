"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { deleteJson, errorMessage, getJson, postJson, putJson } from "@/lib/api-client";
import type { GroupItem } from "@/features/operator/legacy/types";
import {
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD,
  INPUT,
  LABEL,
  LightModal,
  LoadingBlock,
  Notice,
  PAGE,
  PageHeader,
  TD,
  TH,
  isAuthError,
} from "@/features/operator/legacy/ui";

export default function AdminGroupsPage() {
  const router = useRouter();
  const [items, setItems] = useState<GroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GroupItem | null>(null);
  const [name, setName] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    async (mode: "initial" | "manual" = "initial") => {
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      try {
        const data = await getJson<GroupItem[]>("/api/admin/groups");
        setItems(Array.isArray(data) ? data : []);
        setError(null);
      } catch (err) {
        if (isAuthError(err)) {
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
    void load("initial");
  }, [load]);

  function openCreate() {
    setEditing(null);
    setName("");
    setSortOrder(String(items.length));
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(item: GroupItem) {
    setEditing(item);
    setName(item.name);
    setSortOrder(String(item.sortOrder ?? 0));
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setFormError("Nama grup wajib diisi.");
      return;
    }
    setSaving(true);
    setFormError(null);
    const body = { name: name.trim(), sortOrder: Number(sortOrder) || 0 };
    try {
      if (editing) {
        await putJson<GroupItem>(`/api/admin/groups/${encodeURIComponent(editing.id)}`, body);
        setNotice("Grup wilayah berhasil diperbarui.");
      } else {
        await postJson<GroupItem>("/api/admin/groups", body);
        setNotice("Grup wilayah berhasil ditambahkan.");
      }
      setModalOpen(false);
      setEditing(null);
      await load("manual");
    } catch (err) {
      if (isAuthError(err)) {
        router.replace("/auth");
        return;
      }
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: GroupItem) {
    if (!window.confirm(`Hapus grup "${item.name}"?`)) return;
    setBusyId(item.id);
    setError(null);
    try {
      await deleteJson<void>(`/api/admin/groups/${encodeURIComponent(item.id)}`);
      setItems((prev) => prev.filter((entry) => entry.id !== item.id));
      setNotice(`Grup "${item.name}" berhasil dihapus.`);
    } catch (err) {
      if (isAuthError(err)) {
        router.replace("/auth");
        return;
      }
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  const sorted = [...items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  return (
    <div className={PAGE}>
      <PageHeader
        title="Group Wilayah"
        description="Kelola kelompok wilayah untuk pengelompokan CCTV dan Free WiFi."
        actions={
          <>
            <button
              type="button"
              className={BTN_SECONDARY}
              onClick={() => void load("manual")}
              disabled={refreshing || loading}
            >
              <RefreshCw className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden="true" />
              {refreshing ? "Memuat..." : "Refresh"}
            </button>
            <button type="button" className={BTN_PRIMARY} onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Grup
            </button>
          </>
        }
      />

      {error ? (
        <Notice tone="error" onDismiss={() => setError(null)}>
          {error}
        </Notice>
      ) : null}
      {notice ? (
        <Notice tone="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Notice>
      ) : null}

      <section className={`${CARD} overflow-hidden`}>
        {loading ? (
          <LoadingBlock label="Memuat grup wilayah..." />
        ) : sorted.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">Belum ada grup wilayah.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className={TH}>Nama</th>
                  <th className={TH}>Urutan</th>
                  <th className={`${TH} text-right`}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                    <td className={`${TD} font-medium text-slate-900`}>{item.name}</td>
                    <td className={TD}>{item.sortOrder ?? 0}</td>
                    <td className={`${TD} text-right`}>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          className={`${BTN_SECONDARY} px-2.5 py-1.5 text-xs`}
                          onClick={() => openEdit(item)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          className={`${BTN_DANGER} px-2.5 py-1.5 text-xs`}
                          onClick={() => void handleDelete(item)}
                          disabled={busyId === item.id}
                        >
                          {busyId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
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

      <LightModal
        open={modalOpen}
        title={editing ? "Edit Grup Wilayah" : "Tambah Grup Wilayah"}
        onClose={() => setModalOpen(false)}
        closeDisabled={saving}
      >
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <div>
            <label htmlFor="group-name" className={LABEL}>
              Nama Grup
            </label>
            <input
              id="group-name"
              className={INPUT}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Wilayah Sarangan"
              required
            />
          </div>
          <div>
            <label htmlFor="group-order" className={LABEL}>
              Urutan
            </label>
            <input
              id="group-order"
              type="number"
              className={INPUT}
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              className={BTN_SECONDARY}
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Batal
            </button>
            <button type="submit" className={BTN_PRIMARY} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {saving ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </LightModal>
    </div>
  );
}
