/* eslint-disable @next/next/no-css-tags, @next/next/no-page-custom-font */
// Tampilan 1:1 dari frontend PHP lama: aset CSS/font asli dimuat apa adanya.
import { prisma } from "@/lib/prisma";
import LiveAppLoader, {
  type LiveCctvData,
  type LiveCctvItem,
  type LiveGroupItem,
  type LiveWifiItem,
} from "./LiveAppLoader";
import { LIVE_TEMPLATE } from "./live-template";

export const dynamic = "force-dynamic";

export const metadata = {
  title: { absolute: "Sarangan Vision — CCTV Magetan" },
  description:
    "CCTV Online - Pantau siaran langsung CCTV dan titik Free WiFi secara real-time.",
  keywords: ["CCTV Magetan", "Live CCTV Magetan", "CCTV Online Magetan", "Free WiFi Magetan"],
  robots: "index, follow",
  icons: { icon: "/cctv/assets/img/icon/favicon-16x16.png" },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// URL kamera portal disimpan relatif agar same-origin (tanpa CORS). URL legacy lain dibiarkan.
function normalizePortalUrl(url: string): string {
  return url.replace(/^https?:\/\/cctv\.saranganvision\.my\.id(?=\/|$)/i, "");
}

const DEFAULT_RUNNING_TEXT =
  "Pantau kondisi lalu lintas dan fasilitas publik secara langsung.";

export default async function CctvLegacyPage() {
  const [cctvRows, groupRows, wifiRows, settingRows] = await Promise.all([
    prisma.legacyCctv.findMany({
      where: { isActive: true, portalSlug: { not: null } },
      orderBy: { id: "asc" },
    }),
    prisma.legacyGroup.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.wifiSpot.findMany({ orderBy: { id: "asc" } }),
    prisma.siteSetting.findMany(),
  ]);

  const cctv: LiveCctvItem[] = cctvRows
    .filter((row) => row.portalSlug !== null && row.url.startsWith("/api/public/stream/"))
    .map((row) => ({
      id: row.id,
      name: row.name,
      groupId: row.groupId,
      group: row.groupName,
      address: row.address,
      lat: row.latitude,
      lng: row.longitude,
      url: normalizePortalUrl(row.url),
    }));
  const wifi: LiveWifiItem[] = wifiRows.map((row) => ({
    id: row.id,
    name: row.name,
    ssid: row.ssid,
    password: row.password,
    address: row.address,
    lat: row.latitude,
    lng: row.longitude,
  }));

  // Sama seperti Display::index(): chip grup dihitung dari kamera aktif.
  const countByGroup = new Map<number, number>();
  for (const item of cctv) {
    countByGroup.set(item.groupId, (countByGroup.get(item.groupId) ?? 0) + 1);
  }
  const groups: LiveGroupItem[] = groupRows
    .map((g) => ({ id: g.id, name: g.name || "Lainnya", count: countByGroup.get(g.id) ?? 0 }))
    .filter((g) => g.count > 0);

  const settingMap = new Map(settingRows.map((s) => [s.key, s.value]));
  const appTitle = settingMap.get("nm") || "CCTV LIVE";
  const runningText = settingMap.get("running_text") || DEFAULT_RUNNING_TEXT;
  // ponytail: PHP menghitung file session; di Next cukup 1 (pengunjung yang membuka halaman).
  // Upgrade: ganti dengan hitungan pengunjung aktif dari DB/analytics kalau perlu.
  const onlineCount = 1;
  const now = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());

  const values: Record<string, string> = {
    ASSET: "/cctv/",
    APP_TITLE: escapeHtml(appTitle),
    RUNNING_TEXT: escapeHtml(runningText),
    CCTV_COUNT: String(cctv.length),
    WIFI_COUNT: String(wifi.length),
    ONLINE_COUNT: String(onlineCount),
    NOW: escapeHtml(now),
  };
  const html = LIVE_TEMPLATE.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => values[key] ?? "");

  const liveData: LiveCctvData = { cctv, wifi, groups, assetsBase: "/cctv/assets/" };

  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link
        href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
        rel="stylesheet"
      />
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <link
        rel="stylesheet"
        href="/cctv/assets/vendor/fontawesome-free/css/all.min.css"
      />
      {/* Stylesheet asli dari frontend PHP; dimuat sebagai file statis agar 1:1. */}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/cctv/assets/css/live-modern.css?v=5" />
      <div dangerouslySetInnerHTML={{ __html: html }} />
      <LiveAppLoader data={liveData} />
    </>
  );
}
