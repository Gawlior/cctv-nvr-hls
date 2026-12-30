"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Play, RefreshCw, Search } from "lucide-react";
import { errorMessage, getJson } from "@/lib/api-client";
import type { CameraStatus } from "@/lib/types";
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD,
  INPUT,
  LoadingBlock,
  Notice,
  PAGE,
  PageHeader,
  isAuthError,
} from "@/features/operator/legacy/ui";
import { LiveCctvModal, type LiveCameraTarget } from "./LiveCctvModal";

interface LiveCameraItem {
  id: string;
  slug: string;
  name: string;
  status: CameraStatus;
  hlsUrl: string;
}

interface LiveCamerasResponse {
  items: LiveCameraItem[];
  ts: number | null;
  stale: boolean;
}

const POLL_MS = 5000;

const CAM_STATUS_STYLE: Record<CameraStatus, string> = {
  online: "border-emerald-200 bg-emerald-50 text-emerald-700",
  offline: "border-red-200 bg-red-50 text-red-700",
  unknown: "border-slate-200 bg-slate-100 text-slate-600",
};

const CAM_STATUS_LABEL: Record<CameraStatus, string> = {
  online: "Online",
  offline: "Offline",
  unknown: "Unknown",
};

function CameraStatusBadge({ status }: { status: CameraStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${CAM_STATUS_STYLE[status]}`}
    >
      {CAM_STATUS_LABEL[status]}
    </span>
  );
}

export function AdminLiveView() {
  const router = useRouter();
  const [items, setItems] = useState<LiveCameraItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const autoOpenedRef = useRef(false);
  const pollingRef = useRef(false);

  const load = useCallback(
    async (mode: "initial" | "manual" | "poll") => {
      if (mode === "initial") setLoading(true);
      else if (mode === "manual") setRefreshing(true);
      try {
        const data = await getJson<LiveCamerasResponse>("/api/admin/live-cameras");
        const next = Array.isArray(data?.items) ? data.items : [];
        setItems(next);
        setError(null);

        if (!autoOpenedRef.current) {
          autoOpenedRef.current = true;
          const slug = new URLSearchParams(window.location.search).get("camera")?.trim();
          if (slug && next.some((item) => item.slug === slug)) {
            setSelectedSlug(slug);
          }
        }
      } catch (err) {
        if (isAuthError(err)) {
          router.replace("/auth");
          return;
        }
        if (mode !== "poll") setError(errorMessage(err));
      } finally {
        if (mode === "initial") setLoading(false);
        if (mode === "manual") setRefreshing(false);
      }
    },
    [router],
  );

  useEffect(() => {
    void load("initial");
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden || pollingRef.current) return;
      pollingRef.current = true;
      void load("poll").finally(() => {
        pollingRef.current = false;
      });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(query) || item.slug.toLowerCase().includes(query),
    );
  }, [items, search]);

  const selected: LiveCameraTarget | null = useMemo(() => {
    if (!selectedSlug) return null;
    const found = items.find((item) => item.slug === selectedSlug);
    return found ?? null;
  }, [items, selectedSlug]);

  return (
    <div className={PAGE}>
      <PageHeader
        title="Live CCTV"
        description="Tonton siaran langsung kamera portal yang aktif dan publik."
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

      <section className={`${CARD} overflow-hidden`}>
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div className="relative max-w-md">
            <label htmlFor="live-search" className="sr-only">
              Cari kamera
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="live-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama kamera..."
              className={`${INPUT} pl-9`}
            />
          </div>
          <p className="mt-3 text-xs text-slate-500" aria-live="polite">
            Menampilkan <span className="font-semibold text-slate-700">{filtered.length}</span> dari{" "}
            <span className="font-semibold text-slate-700">{items.length}</span> kamera.
          </p>
        </div>

        {loading ? (
          <LoadingBlock label="Memuat daftar kamera live..." />
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {items.length === 0
              ? "Belum ada kamera portal aktif yang publik."
              : "Tidak ada kamera yang cocok dengan pencarian."}
          </div>
        ) : (
          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
            {filtered.map((camera) => (
              <div
                key={camera.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-300 hover:shadow-sm"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{camera.name}</p>
                  <p className="mt-0.5 truncate font-mono text-xs text-slate-500">{camera.slug}</p>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <CameraStatusBadge status={camera.status} />
                  <button
                    type="button"
                    onClick={() => setSelectedSlug(camera.slug)}
                    className={`${BTN_PRIMARY} px-3 py-1.5 text-xs`}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Lihat
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <LiveCctvModal
        open={Boolean(selected)}
        camera={selected}
        onClose={() => setSelectedSlug(null)}
      />
    </div>
  );
}
