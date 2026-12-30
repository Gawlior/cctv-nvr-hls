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
- UI/app tidak lagi memakai WHEP/WebRTC (endpoint proxy WHEP dihapus); config
  WebRTC MediaMTX dipertahankan tapi tidak dipakai.

LL-HLS (`hlsVariant: lowLatency`) sudah dinonaktifkan: blocking reload-nya
terlalu lambat/fragile lewat Cloudflare Tunnel dan playlist-nya tidak stabil
untuk klien HLS biasa. Proxy HLS tetap meneruskan query allowlist (`session`,
`_HLS_msn`, `_HLS_part`, `_HLS_skip`) demi kompatibilitas MediaMTX; parameter
lain dibuang.

H.264 tetap pilihan paling kompatibel; H.265/HEVC hanya berjalan bila
browser/perangkat mendukung HEVC. Rekomendasi GOP NVR/kamera: 1 detik.

## ADR-03 — WebRTC/WHEP (tidak dipakai UI; konfigurasi dipertahankan)
Catatan historis: dulu backend mem-proxy WHEP lewat
`/api/public/stream/:id/whep` dan hanya media ICE **UDP 8889** yang
dipublikasikan ke host (`8889/tcp` tidak dipublish). Endpoint proxy WHEP sudah
dihapus dan UI/app tidak lagi memakai WHEP; config MediaMTX WebRTC tidak
dihapus. `MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS` / `MTX_WEBRTCADDITIONALHOSTS`
masih ada di konfigurasi/env.

**Cloudflare Tunnel:** tunnel hanya meneruskan HTTP/HTTPS/WebSocket, bukan UDP.
Semua host, termasuk frontend PHP lama, memakai HLS fMP4 lewat proxy HTTPS app.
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
thumbnail (`GET /api/public/cameras/:id/thumbnail`) sudah dihapus bersama
halaman publik Next lama; snapshotter tetap ada sebagai layanan opsional.

## ADR-09 — Halaman publik Next = tampilan 1:1 legacy + login `/auth`
- `GET /` → redirect `GET /cctv`. Halaman `/cctv` adalah tampilan 1:1 dari
  view PHP lama (`cctv-frontend/application/views/display/index_live_v2.php`)
  memakai Next.js + data SQLite legacy (`LegacyGroup`, `LegacyCctv`,
  `WifiSpot`, `SiteSetting`) yang diimpor via `npx tsx scripts/import-legacy-cctv.ts`
  dari dump MySQL lama (default `cctv-frontend/u936013138_cctv.sql`, di-ignore).
  Aset dari `public/cctv/assets/` (CSS live-modern, FontAwesome, gambar),
  Leaflet + hls.js dari CDN, logika `public/cctv/assets/js/live-app.js`.
- Data awal impor: 15 grup, 34 CCTV (30 aktif), 7 WiFi; 18 kamera terpetakan ke
  slug portal, 12 kamera lama masih memakai URL lama.
- Login admin: `GET /auth`; `/admin/login` → redirect `/auth`; setelah login →
  `/admin/*`; tanpa sesi admin diarahkan ke `/auth`.
- Fitur/halaman publik Next lama dihapus: `/grid` dan `/cameras/*` redirect ke
  `/cctv`; komponen `src/components/public/*`, `src/features/public/*`,
  `src/features/player/*` dihapus; endpoint `GET /api/public/cameras`,
  `/api/public/cameras/:id`, `/api/public/cameras/:id/thumbnail`,
  `POST/DELETE /api/public/stream/:id/whep` dihapus.
- `cctv-frontend/` disimpan sebagai arsip sumber 1:1 + file PHP; integrasi
  hosting PHP lama tetap opsional dan langkahnya tetap valid.
