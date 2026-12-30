"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  Camera,
  CalendarRange,
  CheckCircle2,
  Map,
  RefreshCw,
  Settings,
  Tv,
  Users,
  Video,
  Wifi,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { errorMessage, getJson } from "@/lib/api-client";
import type { LegacyStats } from "@/features/operator/legacy/types";
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD,
  LoadingBlock,
  Notice,
  PAGE,
  PageHeader,
  isAuthError,
} from "@/features/operator/legacy/ui";

interface StatDef {
  key: keyof LegacyStats;
  label: string;
  icon: LucideIcon;
  tone: "blue" | "emerald" | "red" | "sky" | "amber" | "violet" | "teal" | "slate";
}

const STATS: StatDef[] = [
  { key: "totalCctv", label: "TOTAL CCTV", icon: Camera, tone: "blue" },
  { key: "activeCctv", label: "CCTV ON / AKTIF", icon: CheckCircle2, tone: "emerald" },
  { key: "inactiveCctv", label: "CCTV OFF", icon: WifiOff, tone: "red" },
  { key: "groups", label: "GROUP WILAYAH", icon: Map, tone: "sky" },
  { key: "wifiActive", label: "FREE WIFI AKTIF", icon: Wifi, tone: "amber" },
  { key: "visitsToday", label: "KUNJUNGAN HARI INI", icon: CalendarDays, tone: "violet" },
  { key: "visits30d", label: "30 HARI", icon: CalendarRange, tone: "teal" },
  { key: "visitsTotal", label: "TOTAL KUNJUNGAN", icon: BarChart3, tone: "slate" },
];

const ICON_TONES: Record<StatDef["tone"], string> = {
  blue: "bg-blue-50 text-blue-600",
  emerald: "bg-emerald-50 text-emerald-600",
  red: "bg-red-50 text-red-600",
  sky: "bg-sky-50 text-sky-600",
  amber: "bg-amber-50 text-amber-600",
  violet: "bg-violet-50 text-violet-600",
  teal: "bg-teal-50 text-teal-600",
  slate: "bg-slate-100 text-slate-600",
};

const QUICK_LINKS: { href: string; label: string; description: string; icon: LucideIcon }[] = [
  { href: "/admin/legacy-cctv", label: "CCTV Lama", description: "Kelola 34 CCTV legacy", icon: Video },
  { href: "/admin/groups", label: "Group Wilayah", description: "CRUD grup wilayah", icon: Map },
  { href: "/admin/wifi", label: "WiFi Gratis", description: "CRUD titik Free WiFi", icon: Wifi },
  { href: "/admin/settings", label: "Pengaturan", description: "Nama aplikasi & running text", icon: Settings },
  { href: "/admin/profile", label: "Profile Perusahaan", description: "Identitas & logo instansi", icon: Users },
  { href: "/admin/live", label: "Live CCTV", description: "Tonton kamera langsung", icon: Tv },
];

export default function AdminDashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<LegacyStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(
    async (mode: "initial" | "manual" = "initial") => {
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      try {
        const data = await getJson<LegacyStats>("/api/admin/legacy/stats");
        setStats(data);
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
    void loadStats("initial");
  }, [loadStats]);

  return (
    <div className={PAGE}>
      <PageHeader
        title="Dashboard Monitoring"
        description="Ringkasan data CCTV, wilayah, Free WiFi, dan kunjungan portal."
        actions={
          <button
            type="button"
            className={BTN_SECONDARY}
            onClick={() => void loadStats("manual")}
            disabled={refreshing || loading}
          >
            <RefreshCw className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden="true" />
            {refreshing ? "Memuat..." : "Refresh"}
          </button>
        }
      />

      {error ? (
        <Notice tone="error" onDismiss={() => setError(null)}>
          Gagal memuat statistik: {error}
        </Notice>
      ) : null}

      {loading ? (
        <div className={CARD}>
          <LoadingBlock label="Memuat statistik dashboard..." />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {STATS.map((item) => {
            const Icon = item.icon;
            const value = stats ? Number(stats[item.key] ?? 0) : 0;
            return (
              <div key={item.key} className={`${CARD} p-4`}>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {item.label}
                  </p>
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ICON_TONES[item.tone]}`}
                    aria-hidden="true"
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
                  {value.toLocaleString("id-ID")}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <section className={`${CARD} p-5`} aria-labelledby="quick-links-heading">
        <div className="mb-4">
          <h2 id="quick-links-heading" className="text-base font-semibold text-slate-900">
            Akses Cepat
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">Kelola data portal CCTV legacy.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {QUICK_LINKS.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-blue-300 hover:bg-blue-50/40 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">
                    {link.label}
                  </span>
                  <span className="block truncate text-xs text-slate-500">{link.description}</span>
                </span>
              </Link>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/cctv" className={BTN_PRIMARY}>
            Buka Portal CCTV
          </Link>
          <Link href="/admin/cameras" className={BTN_SECONDARY}>
            Manajemen Kamera
          </Link>
        </div>
      </section>
    </div>
  );
}
