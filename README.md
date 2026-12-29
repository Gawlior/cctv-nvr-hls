# Portal CCTV Publik

Portal publik untuk menampilkan stream CCTV lewat browser tanpa plugin. **Semua host memakai HLS biasa (fMP4)** lewat proxy app; **LAN memakai WebRTC lebih dulu lalu fallback HLS**. (LL-HLS sudah dinonaktifkan karena blocking reload-nya terlalu lambat lewat Cloudflare Tunnel.) Backend Next.js 14 + SQLite + MediaMTX, siap diintegrasikan dengan frontend lama (CodeIgniter PHP) maupun dipakai langsung.

- Dokumen produk: [`cctv.md`](./cctv.md)
- Repo: <https://github.com/Gawlior/cctv-nvr-hls>
- Panduan Windows: [`docs/WINDOWS-SETUP.md`](./docs/WINDOWS-SETUP.md)
- Integrasi frontend PHP: [`docs/php-integration/README.md`](./docs/php-integration/README.md)

## Fitur

- **Publik**: peta Leaflet + daftar kamera, pencarian/filter, grid 4/9/16, single view, player HLS standar (publik/tunnel: **HLS**; LAN: WebRTC → **HLS**), indikator status, thumbnail.
- **Operator**: login JWT + role (admin/operator), dashboard monitoring, CRUD kamera & NVR, **Test Koneksi RTSP** (Digest/Basic), **Scan Kamera** otomatis (channel 1–N) lalu impor sekaligus, manajemen user, audit log.
- **Streaming & konfigurasi**: MediaMTX (RTSP → HLS fMP4 + WebRTC), proxy stream same-origin di backend, resync path otomatis saat startup & periodik, CORS allowlist untuk frontend lintas-domain, kredensial NVR/RTSP terenkripsi AES-256-GCM.
- **Sistem**: SQLite (file DB, tanpa server database), rate limit, health check, snapshotter ffmpeg opsional, Docker Compose + Caddy opsional.

## Stack

| Layer | Teknologi |
|---|---|
| Backend/Frontend | Next.js 14 (App Router, TypeScript) + Prisma + SQLite |
| Media server | MediaMTX (HLS fMP4 + WebRTC WHEP) |
| Peta & Player | Leaflet + React-Leaflet, hls.js, WHEP native (LAN) |
| Auth | JWT HS256 (`jose`), cookie httpOnly, bcrypt |
| Enkripsi | AES-256-GCM untuk password NVR & URL RTSP |
| Reverse proxy | Caddy (opsional; Docker Compose profil `edge`) |
| Thumbnail | ffmpeg (service `snapshotter`, opsional) |

## Struktur Folder

```
src/app/              Halaman & API routes (Next.js App Router)
src/components/       Komponen UI: public, operator
src/features/         UI fitur: public, operator, player (HLS + WebRTC LAN)
src/lib/              Shared: types, validation, auth, crypto, rtsp, cors, api-client
src/server/           Server logic: auth, cameras, nvrs, users, audit, stream (MediaMTX/HLS/resync)
src/middleware.ts     CORS allowlist untuk /api/public/*
prisma/               Schema SQLite & seed (DB default: prisma/dev.db)
infra/                Config MediaMTX (native/Docker) & Caddyfile
scripts/              setup.ps1, start-mediamtx.ps1, start-snapshotter.ps1, snapshotter.ts
tests/                Unit test
docs/                 API, keputusan arsitektur, setup Windows, integrasi PHP, runbook ops
```

## Mulai Cepat (Windows, native, tanpa Docker/MySQL)

Prasyarat: **Node.js 22+**, **MediaMTX** (`winget install --id bluenviron.mediamtx -e`), ffmpeg opsional untuk thumbnail (`winget install --id Gyan.FFmpeg -e`). Database SQLite dibuat otomatis.

```powershell
# 1. Siapkan .env, dependency, Prisma SQLite, dan seed
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1

# 2. Terminal 1 - MediaMTX (config native; wrapper mencari exe di PATH/winget)
powershell -ExecutionPolicy Bypass -File .\scripts\start-mediamtx.ps1

# 3. Terminal 2 - aplikasi
npm run dev

# 4. Terminal 3 (opsional) - thumbnail/snapshotter
powershell -ExecutionPolicy Bypass -File .\scripts\start-snapshotter.ps1
```

Buka:
- Portal publik: <http://localhost:3000>
- Login operator/admin: <http://localhost:3000/admin/login>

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

1. Login ke `/admin`.
2. Menu **NVR** → Tambah NVR (host, port 554, username, password, brand Dahua/Hikvision/Hanwha/generic).
3. Klik **Test** untuk verifikasi login RTSP (bukan hanya cek port). Hasil `401` berarti username/password/brand salah.
4. Klik **Scan** untuk mendeteksi channel kamera yang aktif (1–N, sub/main stream), lalu **Tambah X Kamera** sekaligus.
5. Kamera juga bisa ditambah/diubah manual di menu **Kamera**.

**Rekomendasi codec NVR:** ubah **sub-stream semua kamera ke H.264** dengan interval keyframe/GOP ±1 detik. HLS fMP4 mendukung H.264 dan H.265 (bila perangkat mendukung HEVC), tetapi H.264 paling kompatibel di semua HP/browser dan membuat segmen HLS lebih stabil. Mengubah codec di NVR tidak perlu scan ulang.

## Streaming & URL

| Endpoint | Fungsi |
|---|---|
| `GET /api/public/stream/<id-atau-slug>/hls` | Master HLS fMP4 (playlist turunan/segmen lewat proxy); slug bisa diatur di admin |
| `POST/DELETE /api/public/stream/<id-atau-slug>/whep` | Proxy WebRTC WHEP (untuk LAN dengan UDP 8889) |
| `GET /api/public/streams/status` | Status online/offline realtime kamera publik (worker prober RTSP 18 dtk; rate limit 600/menit; `items` memuat alias `slug`) |
| `GET /cctv` | Tampilan publik 1:1 dari frontend PHP lama (Leaflet + daftar per grup + WiFi + modal HLS + status realtime), data dari tabel `LegacyCctv`/`LegacyGroup`/`WifiSpot`/`SiteSetting` |
| `GET /api/public/cameras` | Daftar kamera publik |
| `GET /api/public/cameras/<id>` | Detail + `stream.whepUrl` & `stream.hlsUrl` |
| `GET /api/public/cameras/<id>/thumbnail` | Thumbnail JPEG (jika snapshotter berjalan) |

- **HLS fMP4 (semua host)**: MediaMTX `hlsVariant: fmp4`, `hlsSegmentDuration: 1s`; player memakai `hls.js` dengan `lowLatencyMode: false` (badge **HLS**). LL-HLS (`lowLatency`) sudah dinonaktifkan: blocking reload-nya terlalu lambat/fragile lewat Cloudflare Tunnel sehingga player terlihat "muter" di perangkat lain.
- **WebRTC**: hanya dijalankan untuk host LAN/localhost (`mode auto`), bukan untuk hostname publik/tunnel. Bila gagal, fallback ke HLS fMP4. Config native bind ICE UDP ke `0.0.0.0:8889`; WHEP/HTTP `8889/tcp` tetap loopback/internal. Buka firewall UDP 8889 (Private) untuk perangkat LAN.
- Path kamera MediaMTX = `cam_<cameraId>`, disinkronkan otomatis saat app start dan tiap ±60 detik; tidak perlu simpan ulang kamera setelah MediaMTX restart.
- **Halaman `/cctv` 1:1**: markup, CSS, font, ikon, dan logika JS diambil dari `cctv-frontend` (`public/cctv/assets/`, `src/app/cctv/live-template.ts`, `public/cctv/assets/js/live-app.js`). Data lama diimpor dari dump MySQL lewat `npx tsx scripts/import-legacy-cctv.ts` (default `cctv-frontend/u936013138_cctv.sql`, file dump di-ignore).

## Akses Remote: Cloudflare Tunnel + CORS

- Cloudflare Tunnel hanya meneruskan HTTP/HTTPS/WebSocket — **media WebRTC (UDP) tidak bisa lewat tunnel**. Untuk hostname publik/tunnel, player otomatis memakai **HLS fMP4 lewat proxy app**.
- Frontend lintas-domain (mis. PHP di `https://cctv.saranganvision.com`) membaca HLS dari portal:
  ```
  https://<host-portal>/api/public/stream/<cameraId>/hls
  ```
  Portal menambahkan `Access-Control-Allow-Origin` hanya untuk origin di `CORS_ALLOWED_ORIGINS` (dan menangani preflight `OPTIONS`).
- URL stream yang dipakai frontend PHP harus HTTP(S), bukan `file:///` atau path lokal Windows.
- Lindungi `/admin` dengan **Cloudflare Access** (atau batasi akses) dan ganti password admin default.
- Cloudflare Tunnel gratis bukan jalur ideal untuk video banyak/beban besar. Untuk produksi skala besar, gunakan VPS dengan IP publik + UDP 8889 atau TURN server.

## Integrasi Frontend PHP Lama (CodeIgniter 3)

Lihat panduan lengkap + patch di [`docs/php-integration/README.md`](./docs/php-integration/README.md). Ringkasnya:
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
- WebRTC remote tidak didukung lewat Cloudflare Tunnel; gunakan HLS fMP4. H.265/HEVC hanya jalan di perangkat yang mendukungnya; ubah sub-stream NVR ke H.264 untuk kompatibilitas penuh.
- `hlsVariant` MediaMTX bersifat global dan kini `fmp4`; LL-HLS tidak dipakai lagi.
- `npm audit` masih melaporkan advisory pada Next.js 14; evaluasi upgrade major sebelum produksi jangka panjang.

## Dokumentasi

- [`docs/API.md`](./docs/API.md) — kontrak API & CORS/HLS
- [`docs/DECISIONS.md`](./docs/DECISIONS.md) — keputusan arsitektur
- [`docs/WINDOWS-SETUP.md`](./docs/WINDOWS-SETUP.md) — setup Windows native/Docker
- [`docs/php-integration/README.md`](./docs/php-integration/README.md) — integrasi CodeIgniter lama
- [`docs/ops/DEPLOYMENT.md`](./docs/ops/DEPLOYMENT.md) — deployment produksi
- [`docs/ops/RUNBOOK.md`](./docs/ops/RUNBOOK.md) — operasi & insiden
