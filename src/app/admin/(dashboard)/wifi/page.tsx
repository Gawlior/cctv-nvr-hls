"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { deleteJson, errorMessage, getJson, postJson, putJson } from "@/lib/api-client";
import type { WifiInput, WifiItem } from "@/features/operator/legacy/types";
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
  toNumberOrNull,
} from "@/features/operator/legacy/ui";

interface WifiForm {
  name: string;
  ssid: string;
  password: string;
  address: string;
  latitude: string;
  longitude: string;
}

const EMPTY_FORM: WifiForm = {
  name: "",
  ssid: "",
  password: "",
  address: "",
  latitude: "",
  longitude: "",
};

export default function AdminWifiPage() {
  const router = useRouter();
  const [items, setItems] = useState<WifiItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WifiItem | null>(null);
  const [form, setForm] = useState<WifiForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    async (mode: "initial" | "manual" = "initial") => {
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      try {
        const data = await getJson<WifiItem[]>("/api/admin/wifi");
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
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(item: WifiItem) {
    setEditing(item);
    setForm({
      name: item.name ?? "",
      ssid: item.ssid ?? "",
      password: item.password ?? "",
      address: item.address ?? "",
      latitude: item.latitude != null ? String(item.latitude) : "",
      longitude: item.longitude != null ? String(item.longitude) : "",
    });
    setFormError(null);
    setModalOpen(true);
  }

  function updateField(key: keyof WifiForm, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim() || !form.ssid.trim() || !form.password.trim()) {
      setFormError("Nama, SSID, dan password wajib diisi.");
      return;
    }
    const body: WifiInput = {
      name: form.name.trim(),
      ssid: form.ssid.trim(),
      password: form.password,
      address: form.address.trim() || null,
      latitude: toNumberOrNull(form.latitude),
      longitude: toNumberOrNull(form.longitude),
    };
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await putJson<WifiItem>(`/api/admin/wifi/${encodeURIComponent(editing.id)}`, body);
        setNotice("Titik WiFi berhasil diperbarui.");
      } else {
        await postJson<WifiItem>("/api/admin/wifi", body);
        setNotice("Titik WiFi berhasil ditambahkan.");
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

  async function handleDelete(item: WifiItem) {
    if (!window.confirm(`Hapus titik WiFi "${item.name}"?`)) return;
    setBusyId(item.id);
    setError(null);
    try {
      await deleteJson<void>(`/api/admin/wifi/${encodeURIComponent(item.id)}`);
      setItems((prev) => prev.filter((entry) => entry.id !== item.id));
      setNotice(`Titik WiFi "${item.name}" berhasil dihapus.`);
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

  return (
    <div className={PAGE}>
      <PageHeader
        title="WiFi Gratis"
        description="Kelola titik Free WiFi beserta SSID dan password."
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
              Tambah WiFi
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
          <LoadingBlock label="Memuat data WiFi..." />
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">Belum ada titik WiFi.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className={TH}>Nama</th>
                  <th className={TH}>SSID</th>
                  <th className={TH}>Password</th>
                  <th className={TH}>Alamat</th>
                  <th className={TH}>Koordinat</th>
                  <th className={`${TH} text-right`}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                    <td className={`${TD} font-medium text-slate-900`}>{item.name}</td>
                    <td className={`${TD} font-mono text-xs`}>{item.ssid}</td>
                    <td className={`${TD} font-mono text-xs`}>{item.password}</td>
                    <td className={TD}>{item.address || "-"}</td>
                    <td className={`${TD} font-mono text-xs`}>
                      {item.latitude ?? "-"}, {item.longitude ?? "-"}
                    </td>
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
        title={editing ? "Edit Titik WiFi" : "Tambah Titik WiFi"}
        onClose={() => setModalOpen(false)}
        closeDisabled={saving}
      >
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <div>
            <label htmlFor="wifi-name" className={LABEL}>
              Nama Lokasi
            </label>
            <input
              id="wifi-name"
              className={INPUT}
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="wifi-ssid" className={LABEL}>
                SSID
              </label>
              <input
                id="wifi-ssid"
                className={INPUT}
                value={form.ssid}
                onChange={(event) => updateField("ssid", event.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="wifi-password" className={LABEL}>
                Password
              </label>
              <input
                id="wifi-password"
                className={INPUT}
                value={form.password}
                onChange={(event) => updateField("password", event.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <label htmlFor="wifi-address" className={LABEL}>
              Alamat
            </label>
            <input
              id="wifi-address"
              className={INPUT}
              value={form.address}
              onChange={(event) => updateField("address", event.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="wifi-lat" className={LABEL}>
                Latitude
              </label>
              <input
                id="wifi-lat"
                type="number"
                step="any"
                className={INPUT}
                value={form.latitude}
                onChange={(event) => updateField("latitude", event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="wifi-lng" className={LABEL}>
                Longitude
              </label>
              <input
                id="wifi-lng"
                type="number"
                step="any"
                className={INPUT}
                value={form.longitude}
                onChange={(event) => updateField("longitude", event.target.value)}
              />
            </div>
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
