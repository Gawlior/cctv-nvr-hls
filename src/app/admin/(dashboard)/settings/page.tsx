"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Save } from "lucide-react";
import { errorMessage, getJson, putJson } from "@/lib/api-client";
import type { SettingsData } from "@/features/operator/legacy/types";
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

export default function AdminSettingsPage() {
  const router = useRouter();
  const [nm, setNm] = useState("");
  const [runningText, setRunningText] = useState("");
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
        const data = await getJson<SettingsData>("/api/admin/settings");
        setNm(data?.nm ?? "");
        setRunningText(data?.running_text ?? "");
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

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await putJson<SettingsData>("/api/admin/settings", {
        nm,
        running_text: runningText,
      });
      if (saved) {
        setNm(saved.nm ?? nm);
        setRunningText(saved.running_text ?? runningText);
      }
      setNotice("Pengaturan berhasil disimpan.");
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
        title="Pengaturan"
        description="Atur nama aplikasi dan teks berjalan pada portal CCTV."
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
          <LoadingBlock label="Memuat pengaturan..." />
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="max-w-2xl space-y-5">
            <div>
              <label htmlFor="settings-nm" className={LABEL}>
                Nama Aplikasi
              </label>
              <input
                id="settings-nm"
                className={INPUT}
                value={nm}
                onChange={(event) => setNm(event.target.value)}
                placeholder="Sarangan Vision"
              />
            </div>
            <div>
              <label htmlFor="settings-running-text" className={LABEL}>
                Running Text
              </label>
              <textarea
                id="settings-running-text"
                className={`${INPUT} min-h-[110px] resize-y`}
                value={runningText}
                onChange={(event) => setRunningText(event.target.value)}
                placeholder="Teks informasi berjalan di bagian bawah portal..."
              />
            </div>
            <div>
              <button type="submit" className={BTN_PRIMARY} disabled={saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                {saving ? "Menyimpan..." : "Simpan Pengaturan"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
