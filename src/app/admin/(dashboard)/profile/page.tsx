"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Save } from "lucide-react";
import { errorMessage, getJson, putJson } from "@/lib/api-client";
import type { ProfileData } from "@/features/operator/legacy/types";
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD,
  INPUT,
  LABEL,
  LoadingBlock,
  Notice,
  PAGE,
  PageHeader,
  isAuthError,
} from "@/features/operator/legacy/ui";

const EMPTY: ProfileData = {
  name: "",
  address: "",
  phone: "",
  email: "",
  logo: "",
  description: "",
  timeZone: "Asia/Jakarta",
};

export default function AdminProfilePage() {
  const router = useRouter();
  const [form, setForm] = useState<ProfileData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    async (mode: "initial" | "manual" = "initial") => {
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      try {
        const data = await getJson<ProfileData>("/api/admin/profile");
        setForm({
          name: data?.name ?? "",
          address: data?.address ?? "",
          phone: data?.phone ?? "",
          email: data?.email ?? "",
          logo: data?.logo ?? "",
          description: data?.description ?? "",
          timeZone: data?.timeZone ?? "Asia/Jakarta",
        });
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

  function updateField(key: keyof ProfileData, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await putJson<ProfileData>("/api/admin/profile", form);
      if (saved) setForm((prev) => ({ ...prev, ...saved }));
      setNotice("Profile perusahaan berhasil disimpan.");
    } catch (err) {
      if (isAuthError(err)) {
        router.replace("/auth");
        return;
      }
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={PAGE}>
      <PageHeader
        title="Profile Perusahaan"
        description="Kelola identitas instansi yang tampil pada portal publik."
        actions={
          <button
            type="button"
            className={BTN_SECONDARY}
            onClick={() => void load("manual")}
            disabled={refreshing || loading || saving}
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

      <section className={`${CARD} p-5 sm:p-6`}>
        {loading ? (
          <LoadingBlock label="Memuat profile perusahaan..." />
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="max-w-3xl space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-name" className={LABEL}>
                  Nama Perusahaan
                </label>
                <input
                  id="profile-name"
                  className={INPUT}
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                />
              </div>
              <div>
                <label htmlFor="profile-email" className={LABEL}>
                  Email
                </label>
                <input
                  id="profile-email"
                  type="email"
                  className={INPUT}
                  value={form.email}
                  onChange={(event) => updateField("email", event.target.value)}
                />
              </div>
              <div>
                <label htmlFor="profile-phone" className={LABEL}>
                  Telepon
                </label>
                <input
                  id="profile-phone"
                  className={INPUT}
                  value={form.phone}
                  onChange={(event) => updateField("phone", event.target.value)}
                />
              </div>
              <div>
                <label htmlFor="profile-timezone" className={LABEL}>
                  Zona Waktu
                </label>
                <input
                  id="profile-timezone"
                  className={INPUT}
                  value={form.timeZone}
                  onChange={(event) => updateField("timeZone", event.target.value)}
                  placeholder="Asia/Jakarta"
                />
              </div>
            </div>
            <div>
              <label htmlFor="profile-address" className={LABEL}>
                Alamat
              </label>
              <input
                id="profile-address"
                className={INPUT}
                value={form.address}
                onChange={(event) => updateField("address", event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="profile-logo" className={LABEL}>
                URL Logo
              </label>
              <input
                id="profile-logo"
                className={INPUT}
                value={form.logo}
                onChange={(event) => updateField("logo", event.target.value)}
                placeholder="https://..."
              />
            </div>
            <div>
              <label htmlFor="profile-description" className={LABEL}>
                Deskripsi
              </label>
              <textarea
                id="profile-description"
                className={`${INPUT} min-h-[110px] resize-y`}
                value={form.description}
                onChange={(event) => updateField("description", event.target.value)}
              />
            </div>
            <div>
              <button type="submit" className={BTN_PRIMARY} disabled={saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                {saving ? "Menyimpan..." : "Simpan Profile"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
