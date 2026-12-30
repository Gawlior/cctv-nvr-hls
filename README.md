# Portal CCTV Publik

Portal publik untuk menampilkan stream CCTV lewat browser tanpa plugin. **Semua host memakai HLS biasa (fMP4) same-origin lewat proxy app** (`/api/public/stream/<slug>/hls`). UI/app tidak lagi memakai WHEP/WebRTC (config WebRTC MediaMTX dipertahankan, tidak dipakai). LL-HLS sudah dinonaktifkan karena blocking reload-nya terlalu lambat lewat Cloudflare Tunnel. Backend Next.js 14 + SQLite + MediaMTX; halaman publik Next (`/cctv`) adalah tampilan 1:1 dari view PHP lama dengan data legacy di SQLite.

- Dokumen produk: [`cctv.md`](./cctv.md)
- Repo: <https://github.com/Gawlior/cctv-nvr-hls>
- Panduan Windows: [`docs/WINDOWS-SETUP.md`](./docs/WINDOWS-SETUP.md)
- Integrasi frontend PHP: [`docs/php-integration/README.md`](./docs/php-integration/README.md)

## Fitur

- **Publik (`/cctv`)**: tampilan 1:1 dari view PHP lama (Leaflet + daftar per grup + WiFi + modal HLS + status realtime), data dari tabel `LegacyGroup`/`LegacyCctv`/`WifiSpot`/`SiteSetting`; URL stream portal relatif `/api/public/stream/<slug>/hls`, status polling same-origin `/api/public/streams/status`. `GET /` redirect ke `/cctv`.
- **Operator**: login JWT + role (admin/operator) di `/auth`, dashboard monitoring, CRUD kamera & NVR, **Test Koneksi RTSP** (Digest/Basic), **Scan Kamera** otomatis (channel 1–N) lalu impor sekaligus, manajemen user, audit log.
- **Streaming & konfigurasi**: MediaMTX (RTSP → HLS fMP4; config WebRTC dipertahankan tapi tidak dipakai UI), proxy HLS same-origin di backend, resync path otomatis saat startup & periodik, CORS allowlist untuk frontend PHP lintas-domain, kredensial NVR/RTSP terenkripsi AES-256-GCM.
- **Sistem**: SQLite (file DB, tanpa server database), impor data legacy dari dump MySQL lama, rate limit, health check, snapshotter ffmpeg opsional, Docker Compose + Caddy opsional.

## Stack

| Layer | Teknologi |
|---|---|
| Backend/Frontend | Next.js 14 (App Router, TypeScript) + Prisma + SQLite |
| Media server | MediaMTX (HLS fMP4; config WebRTC ada, tidak dipakai UI) |
| Peta & Player | Leaflet + hls.js (CDN) memutar view 1:1 `/cctv` (CSS/font/gambar dari `public/cctv/assets/`) |
| Auth | JWT HS256 (`jose`), cookie httpOnly, bcrypt |
| Enkripsi | AES-256-GCM untuk password NVR & URL RTSP |
| Reverse proxy | Caddy (opsional; Docker Compose profil `edge`) |
| Thumbnail | ffmpeg (service `snapshotter`, opsional) |

## Struktur Folder

```
src/app/              Halaman & API routes: / redirect -> /cctv, /cctv (view 1:1), /auth (login admin, /admin/login -> redirect), /admin/*
src/app/cctv/         live-template.ts (markup 1:1), LiveAppLoader.tsx, page.tsx (baca tabel legacy)
public/cctv/assets/   Aset asli view PHP: css (live-modern), vendor (FontAwesome), img, js/live-app.js
src/components/       Komponen UI operator (komponen public lama sudah dihapus)
src/features/         UI fitur operator (fitur public/player lama sudah dihapus)
src/lib/              Shared: types, validation, auth, crypto, rtsp, cors, api-client
src/server/           Server logic: auth, cameras, nvrs, users, audit, stream (MediaMTX/HLS/resync), status
src/middleware.ts     CORS allowlist untuk /api/public/*
prisma/               Schema SQLite (termasuk LegacyGroup/LegacyCctv/WifiSpot/SiteSetting) & seed (DB default: prisma/dev.db)
infra/                Config MediaMTX (native/Docker) & Caddyfile
scripts/              setup.ps1, start-mediamtx.ps1, start-snapshotter.ps1, snapshotter.ts, import-legacy-cctv.ts
tests/                Unit test
docs/                 API, keputusan arsitektur, setup Windows, integrasi PHP, runbook ops
```

## Mulai Cepat (Windows, native, tanpa Docker/MySQL)

Prasyarat: **Node.js 22+**, **MediaMTX** (`winget install --id bluenviron.mediamtx -e`), ffmpeg opsional untuk snapshotter (`winget install --id Gyan.FFmpeg -e`). Database SQLite dibuat otomatis.

```powershell
# 1. Siapkan .env, dependency, Prisma SQLite, dan seed
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1

# 2. Terminal 1 - MediaMTX (config native; wrapper mencari exe di PATH/winget)
powershell -ExecutionPolicy Bypass -File .\scripts\start-mediamtx.ps1

# 3. Terminal 2 - aplikasi
npm run dev

# 4. Terminal 3 (opsional) - snapshotter ffmpeg
powershell -ExecutionPolicy Bypass -File .\scripts\start-snapshotter.ps1

# 5. Impor data legacy untuk halaman /cctv (default dump: cctv-frontend/u936013138_cctv.sql, di-ignore)
npx tsx scripts/import-legacy-cctv.ts
```

Buka:
- Portal publik: <http://localhost:3000> → redirect ke <http://localhost:3000/cctv>
- Login operator/admin: <http://localhost:3000/auth> (`/admin/login` redirect ke `/auth`; tanpa sesi admin diarahkan ke `/auth`)

Kredensial admin default dari `.env` (`admin@example.com` / `admin12345`) — **ganti setelah login pertama**. File database: `prisma/dev.db`.

> Di Windows, tutup dan buka ulang PowerShell setelah `winget install` agar PATH terbaru terbaca. Wrapper `start-mediamtx.ps1` / `start-snapshotter.ps1` mencari executable di folder paket winget bila tidak ada di PATH.

## Konfigurasi `.env`

Variabel penting (lihat `.env.example`):

| Variabel | Fungsi |
|---|---|
| `DATABASE_URL` | SQLite, default `file:./dev.db` (file `prisma/dev.db`) |
| `JWT_SECRET` | Minimal 32 karakter acak; wajib di production |
| `CREDENTIAL_ENCRYPTION_KEY` | Base64 32 byte / hex 64 karakter untuk AES-256-GCM |
| `CORS_ALLOWED_ORIGINS` | Origin frontend lintas-domain, mis. `https://cctv.saranganvision.com` (pisah koma; tanpa path `/cctv`) |
| `MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS` | Khusus Docker/LAN: host/IP untuk kandidat ICE WebRTC |
| `SEED_ADMIN_*`, `SEED_DEMO` | Akun admin awal & data demo; production menolak password default dan `SEED_DEMO=true` |

## Menambah NVR & Kamera

1. Login ke `/auth` (setelah login masuk `/admin`).
2. Menu **NVR** → Tambah NVR (host, port 554, username, password, brand Dahua/Hikvision/Hanwha/generic).
3. Klik **Test** untuk verifikasi login RTSP (bukan hanya cek port). Hasil `401` berarti username/password/brand salah.
4. Klik **Scan** untuk mendeteksi channel kamera yang aktif (1–N, sub/main stream), lalu **Tambah X Kamera** sekaligus.
5. Kamera juga bisa ditambah/diubah manual di menu **Kamera**.

**Rekomendasi codec NVR:** ubah **sub-stream semua kamera ke H.264** dengan interval keyframe/GOP ±1 detik. HLS fMP4 mendukung H.264 dan H.265 (bila perangkat mendukung HEVC), tetapi H.264 paling kompatibel di semua HP/browser dan membuat segmen HLS lebih stabil. Mengubah codec di NVR tidak perlu scan ulang.

## Streaming & URL

| Endpoint | Fungsi |
|---|---|
| `GET /` | Redirect ke `/cctv` |
| `GET /cctv` | Tampilan publik 1:1 dari frontend PHP lama (Leaflet + daftar per grup + WiFi + modal HLS + status realtime), data dari tabel `LegacyCctv`/`LegacyGroup`/`WifiSpot`/`SiteSetting`; URL stream kamera portal relatif same-origin `/api/public/stream/<slug>/hls` |
| `GET /api/public/stream/<id-atau-slug>/hls` (+ subpath) | Master HLS fMP4 same-origin (playlist turunan/segmen lewat proxy); slug bisa diatur di admin |
| `GET /api/public/streams/status` | Status online/offline realtime kamera publik, same-origin (worker prober RTSP 18 dtk; rate limit 600/menit; `items` memuat alias `slug`) |
| `GET /auth` | Halaman login admin (`/admin/login` redirect ke `/auth`; sesi admin membuka `/admin/*`) |
| `GET /grid`, `GET /cameras/<id>` | Route lama: sekarang redirect ke `/cctv` |

Endpoint publik Next lama **sudah dihapus**: `GET /api/public/cameras`, `GET /api/public/cameras/<id>`, `GET /api/public/cameras/<id>/thumbnail`, `POST/DELETE /api/public/stream/<id>/whep` (WebRTC WHEP). Komponen `src/components/public/*`, `src/features/public/*`, `src/features/player/*` juga dihapus.

- **HLS fMP4 (semua host, same-origin)**: MediaMTX `hlsVariant: fmp4`, `hlsSegmentDuration: 1s`; view `/cctv` memutar URL relatif `/api/public/stream/<slug>/hls` dan polling status same-origin `/api/public/streams/status`, jadi jalan di `http://localhost:3000/cctv` maupun domain publik tanpa CORS. LL-HLS (`lowLatency`) sudah dinonaktifkan: blocking reload-nya terlalu lambat/fragile lewat Cloudflare Tunnel.
- **WebRTC**: config MediaMTX (termasuk ICE UDP 8889) tidak dihapus, tetapi UI/app tidak lagi memakai WHEP.
- Path kamera MediaMTX = `cam_<cameraId>`, disinkronkan otomatis saat app start dan tiap ±60 detik; tidak perlu simpan ulang kamera setelah MediaMTX restart.
- **Halaman `/cctv` 1:1**: markup, CSS, font, ikon, dan logika JS diambil dari `cctv-frontend` (`public/cctv/assets/`, `src/app/cctv/live-template.ts`, `src/app/cctv/LiveAppLoader.tsx`, `public/cctv/assets/js/live-app.js`); Leaflet + hls.js dari CDN. Data lama diimpor dari dump MySQL lewat `npx tsx scripts/import-legacy-cctv.ts` (default `cctv-frontend/u936013138_cctv.sql`, file dump di-ignore) ke tabel `LegacyGroup`, `LegacyCctv`, `WifiSpot`, `SiteSetting`: 15 grup, 34 CCTV (30 aktif), 7 WiFi; 18 kamera terpetakan ke slug portal, 12 kamera lama masih memakai URL lama.

## Akses Remote: Cloudflare Tunnel + CORS

- Cloudflare Tunnel hanya meneruskan HTTP/HTTPS/WebSocket — media WebRTC (UDP) tidak bisa lewat tunnel. Halaman `/cctv` selalu memakai **HLS fMP4 lewat proxy app** (same-origin, tanpa CORS).
- Frontend lintas-domain (mis. PHP di `https://cctv.saranganvision.com`) membaca HLS dari portal:
  ```
  https://<host-portal>/api/public/stream/<cameraId-atau-slug>/hls
  ```
  Portal menambahkan `Access-Control-Allow-Origin` hanya untuk origin di `CORS_ALLOWED_ORIGINS` (dan menangani preflight `OPTIONS`).
- URL stream yang dipakai frontend PHP harus HTTP(S), bukan `file:///` atau path lokal Windows.
- Lindungi `/admin` dan `/auth` dengan **Cloudflare Access** (atau batasi akses) dan ganti password admin default.
- Cloudflare Tunnel gratis bukan jalur ideal untuk video banyak/beban besar. Untuk produksi skala besar, gunakan VPS dengan IP publik.

## Integrasi Frontend PHP Lama (CodeIgniter 3)

Portal Next sudah punya tampilan `/cctv` 1:1 (same-origin) dari view lama; folder `cctv-frontend/` tetap disimpan sebagai arsip sumber 1:1 + file PHP (hosting opsional).

Lihat panduan lengkap + patch di [`docs/php-integration/README.md`](./docs/php-integration/README.md). Ringkasnya (bila hosting PHP lama masih dipakai):
- View publik aktif: `display/index_live_v2.php`; URL stream = `domain.nm` + `cctv.url_directory`.
- Ganti URL stream di DB lama ke URL HLS portal; bersihkan nilai `file:///`/path lokal, lalu terapkan snippet `startCctvStream()` (HLS biasa + validasi URL; timeout 30 dtk).
- Mapping kamera: `docs/php-integration/mapping-kamera.csv`; SQL diagnosa & template ada di `docs/php-integration/sql/`.
- `cctv.zip` dan kredensial di dalamnya **tidak boleh di-commit**; rotasi password DB/NVR yang pernah ikut terbagi.

## Menjalankan dengan Docker (opsional, disarankan untuk produksi Linux)

```bash
cp .env.example .env   # isi JWT_SECRET, CREDENTIAL_ENCRYPTION_KEY, CORS_ALLOWED_ORIGINS, MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS

docker compose --profile tools --profile edge build
docker compose --profile tools run --rm tools                    # prisma db push (SQLite di volume sqlite_data)
docker compose --profile tools run --rm tools npx tsx prisma/seed.ts
docker compose --profile edge up -d
```

Di Windows tambahkan overlay: `docker compose -f docker-compose.yml -f docker-compose.windows.yml ...` (atau set `$env:COMPOSE_FILE = "docker-compose.yml;docker-compose.windows.yml"`). Panduan deploy produksi, TLS, backup SQLite, dan scaling: [`docs/ops/DEPLOYMENT.md`](./docs/ops/DEPLOYMENT.md).

> Untuk akses lewat tunnel, jangan andalkan `npm run start` (project memakai `output: standalone`); gunakan stack Docker/Caddy di atas atau jalankan server standalone dengan benar. `npm run dev` cukup untuk pengembangan/uji lokal.

## Testing

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Keamanan & Batasan

- `.env`, `prisma/*.db`, `snapshots/`, `node_modules/`, `.next/`, `cctv.zip`, dan file kredensial frontend PHP (`cctv-frontend/application/config/database.php`, `cctv-frontend/srg_cctv_app.sql`) sudah di-ignore; jangan pernah di-commit.
- `CREDENTIAL_ENCRYPTION_KEY` wajib base64 32 byte/hex 64; kehilangannya membuat kredensial NVR tidak bisa didekripsi. Di production, `JWT_SECRET` tidak boleh placeholder.
- **SQLite** hanya untuk satu instance aplikasi (bukan multi-server/NFS). Untuk skala multi-instance, migrasikan ke PostgreSQL/MySQL.
- WebRTC/WHEP tidak dipakai UI/app (config MediaMTX dipertahankan). Semua host memakai HLS fMP4. H.265/HEVC hanya jalan di perangkat yang mendukungnya; ubah sub-stream NVR ke H.264 untuk kompatibilitas penuh.
- `hlsVariant` MediaMTX bersifat global dan kini `fmp4`; LL-HLS tidak dipakai lagi.
- `npm audit` masih melaporkan advisory pada Next.js 14; evaluasi upgrade major sebelum produksi jangka panjang.

## Dokumentasi

- [`docs/API.md`](./docs/API.md) — kontrak API & CORS/HLS
- [`docs/DECISIONS.md`](./docs/DECISIONS.md) — keputusan arsitektur
- [`docs/WINDOWS-SETUP.md`](./docs/WINDOWS-SETUP.md) — setup Windows native/Docker
- [`docs/php-integration/README.md`](./docs/php-integration/README.md) — integrasi CodeIgniter lama
- [`docs/ops/DEPLOYMENT.md`](./docs/ops/DEPLOYMENT.md) — deployment produksi
- [`docs/ops/RUNBOOK.md`](./docs/ops/RUNBOOK.md) — operasi & insiden
