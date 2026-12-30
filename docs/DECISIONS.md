# Architecture Decisions (ADR Ringkas)

## ADR-01 — Database: SQLite + Prisma
SQLite dipilih untuk MVP single instance (Windows/Linux): tanpa server database
atau Docker, file DB dibuat otomatis (`prisma/dev.db` untuk development). Ini
cukup karena beban tulis rendah (CRUD, audit log) dan beban utama ada di
MediaMTX/bandwidth, bukan DB. Kolom terenkripsi (`Nvr.password`,
`Camera.rtspUrl`) disimpan sebagai string biasa. Catatan: satu instance aplikasi
saja; untuk multi-instance/HA, migrasi ke database server (PostgreSQL) adalah upgrade path.
Aktifkan WAL + busy_timeout jika akses tulis mulai sering. Skema ada di
`prisma/schema.prisma`.

## ADR-02 — Streaming: MediaMTX, tanpa ffmpeg untuk live
MediaMTX menarik RTSP dari NVR (`sourceOnDemand`, `rtspTransport: tcp`) dan
mengeluarkan HLS. MediaMTX diset `hlsVariant: fmp4` (`hlsSegmentDuration: 1s`):
HLS standar dengan segmen fMP4 penuh.

Jalur player saat ini:
- Semua host (localhost, LAN, publik/tunnel) memakai **HLS fMP4** lewat proxy
  app (`lowLatencyMode: false`). Halaman Next `/cctv` memakai URL relatif
  same-origin `/api/public/stream/<slug>/hls` sehingga tidak butuh CORS.
- UI/app tidak memakai WebRTC (endpoint proxy WebRTC lama dihapus); config
  WebRTC MediaMTX dipertahankan tapi tidak dipakai.

LL-HLS (`hlsVariant: lowLatency`) sudah dinonaktifkan: blocking reload-nya
terlalu lambat/fragile lewat Cloudflare Tunnel dan playlist-nya tidak stabil
untuk klien HLS biasa. Proxy HLS tetap meneruskan query allowlist (`session`,
`_HLS_msn`, `_HLS_part`, `_HLS_skip`) demi kompatibilitas MediaMTX; parameter
lain dibuang.

H.264 tetap pilihan paling kompatibel; H.265/HEVC hanya berjalan bila
browser/perangkat mendukung HEVC. Rekomendasi GOP NVR/kamera: 1 detik.

## ADR-03 — WebRTC tidak dipakai UI; konfigurasi dipertahankan
Catatan historis: dulu backend mem-proxy WebRTC lewat endpoint `/api/public/stream/:id/...`
dan hanya media ICE **UDP 8889** yang dipublikasikan ke host (`8889/tcp` tidak
dipublish). Endpoint proxy tersebut sudah dihapus dan UI/app tidak memakai
WebRTC; config MediaMTX WebRTC tidak dihapus.
`MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS` / `MTX_WEBRTCADDITIONALHOSTS` masih ada di
konfigurasi/env.

**Cloudflare Tunnel:** tunnel hanya meneruskan HTTP/HTTPS/WebSocket, bukan UDP.
Semua host memakai HLS fMP4 lewat proxy HTTPS app.
Produksi utama: Linux + Caddy.

## ADR-04 — Auth: JWT httpOnly cookie
JWT HS256 (`jose`), expiry default 24 jam, cookie `cctv_token` (`httpOnly`,
`sameSite=lax`, `secure` di produksi). Role: `admin` dan `operator`.
Password di-hash bcrypt.

## ADR-05 — Enkripsi kredensial NVR
`Nvr.password` dan `Camera.rtspUrl` dienkripsi AES-256-GCM (`src/lib/crypto.ts`).
Key dari `CREDENTIAL_ENCRYPTION_KEY` (base64 32 byte). Kredensial tidak pernah
dikirim ke client; UI hanya menerima `rtspUrlMasked`/`rtspBaseMasked`.

## ADR-06 — Path MediaMTX deterministik
Path = `cam_<cameraId>`. Backend mendaftarkan/menghapus path via MediaMTX API
(`/v3/config/paths/...`). Jika MediaMTX tidak bisa dihubungi saat CRUD kamera,
CRUD database tetap sukses dan error sinkronisasi dicatat (tidak me-rollback data).

## ADR-07 — Windows
Development native (disarankan untuk instalasi tanpa Docker): Node 22+,
SQLite (file DB, tanpa server), MediaMTX.exe, ffmpeg (thumbnail), Caddy.exe
(opsional untuk HTTPS). Docker/WSL2 hanya opsi tambahan, bukan syarat.
Produksi: Linux (satu instance). Deliverable Windows: `scripts/setup.ps1`,
`infra/mediamtx/mediamtx.yml`, `docs/WINDOWS-SETUP.md`.

## ADR-08 — Thumbnail (endpoint publik dihapus)
Service `snapshotter` (Node script / container) menjalankan ffmpeg 1 frame dari
sub-stream tiap interval (default 45 dtk), concurrency 3, resize lebar 480px,
disimpan di `SNAPSHOT_DIR/<cameraId>.jpg`, di-cache 30–60 dtk. Endpoint publik
thumbnail sudah dihapus bersama halaman publik Next lama; snapshotter tetap
ada sebagai layanan opsional.

## ADR-09 — Aplikasi Next.js tunggal; halaman publik 1:1 legacy
- **Next.js tunggal**: tidak ada frontend PHP terpisah. Artefak PHP lama
  (folder frontend PHP, panduan integrasi PHP, arsip zip lama, dump SQL) sudah
  dihapus dari repo/disk (backup arsip di folder temp).
- `GET /` → redirect `GET /cctv`. Halaman `/cctv` adalah tampilan 1:1 dari
  view lama (`public/cctv/assets/` CSS live-modern, FontAwesome, gambar;
  `src/app/cctv/live-template.ts`, `LiveAppLoader.tsx`; Leaflet + hls.js dari
  CDN), memakai data SQLite legacy (`LegacyGroup`, `LegacyCctv`, `WifiSpot`,
  `SiteSetting`, `LegacyProfile`, `VisitStat`).
- Data legacy diimpor opsional via `npx tsx scripts/import-legacy-cctv.ts <path-dump.sql>`
  (path dump wajib sebagai argumen; dump SQL lama sudah tidak ada di repo).
  `LegacyCctv` hanya menyimpan **18 kamera yang punya slug portal**; 12 kamera
  lama tanpa slug dihapus.
- Login admin: `GET /auth`; `/admin/login` → redirect `/auth`; setelah login →
  `/admin/*`; tanpa sesi admin diarahkan ke `/auth`.
- Fitur/halaman publik Next lama dihapus: `/grid` dan `/cameras/*` redirect ke
  `/cctv`; komponen `src/components/public/*`, `src/features/public/*`,
  `src/features/player/*` dihapus; endpoint publik lama (katalog kamera,
  thumbnail, proxy WebRTC) dihapus.

## ADR-10 — Panel admin tema terang + data legacy dikelola di admin
- Panel admin `/admin` memakai tema terang (sidebar gelap, konten terang).
- Menu: Dashboard Monitoring (`/admin`), Daftar CCTV (`/admin/legacy-cctv`),
  Live CCTV (`/admin/live`), Group Wilayah (`/admin/groups`), WiFi Gratis
  (`/admin/wifi`), Kamera (`/admin/cameras`), NVR (`/admin/nvrs`), Pengaturan
  (`/admin/settings`), Profile Perusahaan (`/admin/profile`), User Management
  (`/admin/users`), Audit (`/admin/audit`).
- `/admin/live` memutar stream kamera portal langsung di admin (modal player
  HLS) memakai `GET /api/admin/live-cameras` (status prober + `hlsUrl`).
- Data legacy dikelola lewat API admin: `/api/admin/legacy/stats`,
  `/api/admin/legacy-cctv` (+ `PUT :id`), `/api/admin/groups`, `/api/admin/wifi`,
  `/api/admin/settings`, `/api/admin/profile`. Setelah cleanup,
  `legacy/stats` melaporkan `totalCctv=18`.
- Menu Domain Server dihapus dari panel admin (model & endpoint terkait
  dibersihkan).
