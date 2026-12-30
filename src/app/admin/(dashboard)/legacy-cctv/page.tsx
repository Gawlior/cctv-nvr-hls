"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Play, RefreshCw, Search } from "lucide-react";
import { errorMessage, getJson, putJson } from "@/lib/api-client";
import type {
  GroupItem,
  LegacyCctv,
  LegacyCctvInput,
} from "@/features/operator/legacy/types";
import { LiveCctvModal, type LiveCameraTarget } from "@/features/operator/legacy/live/LiveCctvModal";
import {
  ActiveBadge,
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

interface EditForm {
  name: string;
  groupId: string;
  address: string;
  latitude: string;
  longitude: string;
  sortOrder: string;
  isActive: boolean;
}

export default function AdminLegacyCctvPage() {
  const router = useRouter();
  const [items, setItems] = useState<LegacyCctv[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [editing, setEditing] = useState<LegacyCctv | null>(null);
  const [form, setForm] = useState<EditForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [liveCamera, setLiveCamera] = useState<LiveCameraTarget | null>(null);

  const load = useCallback(
    async (mode: "initial" | "manual" = "initial") => {
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      try {
        const [cctvData, groupData] = await Promise.all([
          getJson<LegacyCctv[]>("/api/admin/legacy-cctv"),
          getJson<GroupItem[]>("/api/admin/groups"),
        ]);
        setItems(Array.isArray(cctvData) ? cctvData : []);
        setGroups(Array.isArray(groupData) ? groupData : []);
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

  const sortedGroups = useMemo(
    () => [...groups].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [groups],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = [...items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    if (!query) return list;
    return list.filter((item) =>
      `${item.name} ${item.address ?? ""} ${item.groupName ?? ""} ${item.portalSlug ?? ""}`
        .toLowerCase()
        .includes(query),
    );
  }, [items, search]);

  function buildPayload(row: LegacyCctv, patch: Partial<LegacyCctvInput> = {}): LegacyCctvInput {
    const groupId = patch.groupId !== undefined ? patch.groupId : row.groupId;
    const group = groups.find((entry) => entry.id === groupId);
    const groupName = patch.groupName !== undefined ? patch.groupName : (group?.name ?? row.groupName);
    return {
      name: patch.name ?? row.name,
      groupId: groupId ?? null,
      groupName: groupName ?? null,
      address: patch.address !== undefined ? patch.address : row.address,
      latitude: patch.latitude !== undefined ? patch.latitude : row.latitude,
      longitude: patch.longitude !== undefined ? patch.longitude : row.longitude,
      isActive: patch.isActive ?? row.isActive,
      sortOrder: patch.sortOrder ?? row.sortOrder,
    };
  }

  async function saveRow(
    row: LegacyCctv,
    patch: Partial<LegacyCctvInput>,
    successMessage: string,
  ) {
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    try {
      const payload = buildPayload(row, patch);
      const saved = await putJson<LegacyCctv | undefined>(
        `/api/admin/legacy-cctv/${encodeURIComponent(row.id)}`,
        payload,
      );
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === row.id ? { ...entry, ...payload, ...(saved ?? {}) } : entry,
        ),
      );
      setNotice(successMessage);
      return true;
    } catch (err) {
      if (isAuthError(err)) {
        router.replace("/auth");
        return false;
      }
      setError(errorMessage(err));
      return false;
    } finally {
      setBusyId(null);
    }
  }

  function handleGroupChange(row: LegacyCctv, groupId: string) {
    const nextGroup = groups.find((entry) => entry.id === groupId);
    void saveRow(
      row,
      { groupId: groupId || null, groupName: nextGroup?.name ?? null },
      `Grup CCTV "${row.name}" berhasil diperbarui.`,
    );
  }

  function handleToggleActive(row: LegacyCctv) {
    void saveRow(
      row,
      { isActive: !row.isActive },
      `CCTV "${row.name}" diubah menjadi ${!row.isActive ? "aktif" : "nonaktif"}.`,
    );
  }

  function openEdit(row: LegacyCctv) {
    setEditing(row);
    setForm({
      name: row.name ?? "",
      groupId: row.groupId ?? "",
      address: row.address ?? "",
      latitude: row.latitude != null ? String(row.latitude) : "",
      longitude: row.longitude != null ? String(row.longitude) : "",
      sortOrder: String(row.sortOrder ?? 0),
      isActive: Boolean(row.isActive),
    });
    setFormError(null);
  }

  function updateForm(key: keyof EditForm, value: string | boolean) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!editing || !form) return;
    if (!form.name.trim()) {
      setFormError("Nama CCTV wajib diisi.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const ok = await saveRow(
        editing,
        {
          name: form.name.trim(),
          groupId: form.groupId || null,
          address: form.address.trim() || null,
          latitude: toNumberOrNull(form.latitude),
          longitude: toNumberOrNull(form.longitude),
          isActive: form.isActive,
          sortOrder: Number(form.sortOrder) || 0,
        },
        `CCTV "${form.name.trim()}" berhasil diperbarui.`,
      );
      if (ok) {
        setEditing(null);
        setForm(null);
      }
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

  return (
    <div className={PAGE}>
      <PageHeader
        title="CCTV Lama"
        description="Kelola data CCTV legacy: nama, grup wilayah, alamat, koordinat, dan status aktif."
        actions={
          <button
            type="button"
            className={BTN_SECONDARY}
            onClick={() => void load("manual")}
            disabled={refreshing || loading}
          >
            <RefreshCw className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden="true" />
            {refreshing ? "Memuat..." : "Refresh"}
          </button>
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
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div className="relative max-w-md">
            <label htmlFor="legacy-search" className="sr-only">
              Cari CCTV
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="legacy-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama, grup, alamat, atau slug..."
              className={`${INPUT} pl-9`}
            />
          </div>
          <p className="mt-3 text-xs text-slate-500" aria-live="polite">
            Menampilkan <span className="font-semibold text-slate-700">{filtered.length}</span> dari{" "}
            <span className="font-semibold text-slate-700">{items.length}</span> CCTV.
          </p>
        </div>

        {loading ? (
          <LoadingBlock label="Memuat data CCTV lama..." />
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {items.length === 0 ? "Belum ada data CCTV lama." : "Tidak ada CCTV yang cocok dengan pencarian."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className={TH}>Nama</th>
                  <th className={TH}>Grup Wilayah</th>
                  <th className={TH}>Alamat</th>
                  <th className={TH}>Latitude / Longitude</th>
                  <th className={TH}>Status</th>
                  <th className={TH}>Slug / URL</th>
                  <th className={`${TH} text-right`}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const busy = busyId === row.id;
                  const portalSlug = row.portalSlug;
                  return (
                    <tr
                      key={row.id}
                      className="border-b border-slate-100 align-top last:border-0 hover:bg-slate-50"
                    >
                      <td className={`${TD} font-medium text-slate-900`}>
                        <span className="inline-flex items-center gap-2">
                          {row.name}
                          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" aria-hidden="true" /> : null}
                        </span>
                      </td>
                      <td className={TD}>
                        <select
                          aria-label={`Grup wilayah ${row.name}`}
                          className={`${INPUT} min-w-[150px] py-1.5`}
                          value={row.groupId ?? ""}
                          onChange={(event) => handleGroupChange(row, event.target.value)}
                          disabled={busy}
                        >
                          <option value="">- Tanpa Grup -</option>
                          {sortedGroups.map((group) => (
                            <option key={group.id} value={group.id}>
                              {group.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className={`${TD} max-w-[220px]`}>{row.address || "-"}</td>
                      <td className={`${TD} font-mono text-xs`}>
                        {row.latitude ?? "-"}, {row.longitude ?? "-"}
                      </td>
                      <td className={TD}>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(row)}
                          disabled={busy}
                          title="Klik untuk mengubah status aktif"
                          className="disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <ActiveBadge active={Boolean(row.isActive)} />
                        </button>
                      </td>
                      <td className={`${TD} max-w-[200px] break-all font-mono text-xs text-slate-500`}>
                        <span className="block">{row.portalSlug || "-"}</span>
                        {row.url ? <span className="block text-slate-400">{row.url}</span> : null}
                      </td>
                      <td className={`${TD} text-right`}>
                        <div className="flex justify-end gap-2">
                          {portalSlug ? (
                            <button
                              type="button"
                              className={`${BTN_PRIMARY} px-2.5 py-1.5 text-xs`}
                              onClick={() =>
                                setLiveCamera({
                                  id: row.id,
                                  slug: portalSlug,
                                  name: row.name,
                                  status: "unknown",
                                  hlsUrl: `/api/public/stream/${portalSlug}/hls`,
                                })
                              }
                            >
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                              Lihat
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className={`${BTN_SECONDARY} px-2.5 py-1.5 text-xs`}
                            onClick={() => openEdit(row)}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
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

      <LightModal
        open={Boolean(editing && form)}
        title={`Edit CCTV${editing ? `: ${editing.name}` : ""}`}
        onClose={() => {
          if (!saving) {
            setEditing(null);
            setForm(null);
          }
        }}
        closeDisabled={saving}
      >
        {form && editing ? (
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
            {formError ? <Notice tone="error">{formError}</Notice> : null}
            <div>
              <label htmlFor="legacy-name" className={LABEL}>
                Nama CCTV
              </label>
              <input
                id="legacy-name"
                className={INPUT}
                value={form.name}
                onChange={(event) => updateForm("name", event.target.value)}
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="legacy-group" className={LABEL}>
                  Grup Wilayah
                </label>
                <select
                  id="legacy-group"
                  className={INPUT}
                  value={form.groupId}
                  onChange={(event) => updateForm("groupId", event.target.value)}
                >
                  <option value="">- Tanpa Grup -</option>
                  {sortedGroups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="legacy-order" className={LABEL}>
                  Urutan
                </label>
                <input
                  id="legacy-order"
                  type="number"
                  className={INPUT}
                  value={form.sortOrder}
                  onChange={(event) => updateForm("sortOrder", event.target.value)}
                />
              </div>
            </div>
            <div>
              <label htmlFor="legacy-address" className={LABEL}>
                Alamat
              </label>
              <input
                id="legacy-address"
                className={INPUT}
                value={form.address}
                onChange={(event) => updateForm("address", event.target.value)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="legacy-lat" className={LABEL}>
                  Latitude
                </label>
                <input
                  id="legacy-lat"
                  type="number"
                  step="any"
                  className={INPUT}
                  value={form.latitude}
                  onChange={(event) => updateForm("latitude", event.target.value)}
                />
              </div>
              <div>
                <label htmlFor="legacy-lng" className={LABEL}>
                  Longitude
                </label>
                <input
                  id="legacy-lng"
                  type="number"
                  step="any"
                  className={INPUT}
                  value={form.longitude}
                  onChange={(event) => updateForm("longitude", event.target.value)}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                checked={form.isActive}
                onChange={(event) => updateForm("isActive", event.target.checked)}
              />
              Aktif (tampil di portal)
            </label>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
              <p>
                Slug: <span className="font-mono text-slate-700">{editing.portalSlug || "-"}</span>
              </p>
              <p className="mt-1 break-all">
                URL: <span className="font-mono text-slate-700">{editing.url || "-"}</span>
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                className={BTN_SECONDARY}
                onClick={() => {
                  setEditing(null);
                  setForm(null);
                }}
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
        ) : null}
      </LightModal>

      <LiveCctvModal
        open={Boolean(liveCamera)}
        camera={liveCamera}
        onClose={() => setLiveCamera(null)}
      />
    </div>
  );
}
