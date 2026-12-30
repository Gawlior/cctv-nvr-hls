# Portal CCTV Publik

Portal publik untuk menampilkan stream CCTV lewat browser tanpa plugin. **Next.js 14 (App Router) adalah satu-satunya aplikasi** — tidak ada frontend PHP terpisah. **Semua host memakai HLS biasa (fMP4) same-origin lewat proxy app** (`/api/public/stream/<slug>/hls`). WebRTC tidak dipakai UI/app (config WebRTC MediaMTX dipertahankan). LL-HLS sudah dinonaktifkan karena blocking reload-nya terlalu lambat lewat Cloudflare Tunnel. Backend Next.js 14 + SQLite + MediaMTX; halaman publik (`/cctv`) mempertahankan tampilan 1:1 view lama dengan data legacy di SQLite; panel admin berada di `/admin` dengan tema terang.

- Dokumen produk: [`cctv.md`](./cctv.md)
- Repo: <https://github.com/Gawlior/cctv-nvr-hls>
- Panduan Windows: [`docs/WINDOWS-SETUP.md`](./docs/WINDOWS-SETUP.md)

## Fitur

- **Publik (`/cctv`)**: tampilan 1:1 view lama (Leaflet + daftar per grup + WiFi + modal HLS + status realtime), data dari tabel `LegacyGroup`/`LegacyCctv`/`WifiSpot`/`SiteSetting`; URL stream portal relatif `/api/public/stream/<slug>/hls`, status polling same-origin `/api/public/streams/status`. `GET /` redirect ke `/cctv`.
- **Admin (`/admin`, tema terang)**: login JWT + role (admin/operator) di `/auth`, **Dashboard Monitoring**, **Daftar CCTV** (`/admin/legacy-cctv`, 18 kamera legacy ber-slug), **Live CCTV** (`/admin/live`, player HLS langsung di admin dengan modal), **Group Wilayah** (`/admin/groups`), **WiFi Gratis** (`/admin/wifi`), **Pengaturan** (`/admin/settings`), **Profile Perusahaan** (`/admin/profile`), **Kamera** (`/admin/cameras`, CRUD + Test Koneksi RTSP + Scan channel NVR), **NVR** (`/admin/nvrs`), **User Management** (`/admin/users`), **Audit** (`/admin/audit`).
- **Streaming & konfigurasi**: MediaMTX (RTSP → HLS fMP4; config WebRTC dipertahankan tapi tidak dipakai UI), proxy HLS same-origin di backend, resync path otomatis saat startup & periodik, CORS allowlist opsional untuk klien API lintas-origin, kredensial NVR/RTSP terenkripsi AES-256-GCM.
- **Sistem**: SQLite (file DB, tanpa server database), impor data legacy opsional dari dump MySQL lama (dump tidak disimpan di repo), rate limit, health check, snapshotter ffmpeg opsional, Docker Compose + Caddy opsional.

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
src/app/              Halaman & API routes: / redirect -> /cctv, /cctv (view 1:1), /auth (login, /admin/login -> redirect), /admin/* (admin tema terang), /api/*
src/app/cctv/         live-template.ts (markup 1:1), LiveAppLoader.tsx, page.tsx (baca tabel legacy)
src/app/admin/        Dashboard Monitoring, legacy-cctv, live, groups, wifi, settings, profile, cameras, nvrs, users, audit
public/cctv/assets/   Aset view publik: css (live-modern), vendor (FontAwesome), img, js/live-app.js
src/components/       Komponen UI operator/admin
src/features/         UI fitur operator/admin (termasuk legacy: live, groups, wifi, dsb.)
src/lib/              Shared: types, validation, auth, crypto, rtsp, cors, api-client
src/server/           Server logic: auth, cameras, nvrs, users, audit, stream (MediaMTX/HLS/resync), status, legacy
src/middleware.ts     CORS allowlist untuk /api/public/*
prisma/               Schema SQLite (termasuk LegacyGroup/LegacyCctv/WifiSpot/SiteSetting/LegacyProfile/VisitStat/AccessLog) & seed (DB default: prisma/dev.db)
infra/                Config MediaMTX (native/Docker) & Caddyfile
scripts/              setup.ps1, start-mediamtx.ps1, start-snapshotter.ps1, snapshotter.ts, import-legacy-cctv.ts
tests/                Unit test
docs/                 API, keputusan arsitektur, setup Windows, runbook ops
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

# 5. (Opsional) Impor data legacy untuk /cctv jika punya dump MySQL lama.
#    Dump SQL lama TIDAK lagi disimpan di repo; berikan path dump sebagai argumen.
npx tsx scripts/import-legacy-cctv.ts C:\path\ke\dump-lama.sql
```

Buka:
- Portal publik: <http://localhost:3000> → redirect ke <http://localhost:3000/cctv>
- Login operator/admin: <http://localhost:3000/auth> (`/admin/login` redirect ke `/auth`; tanpa sesi admin diarahkan ke `/auth`)
- Panel admin: <http://localhost:3000/admin> (Dashboard Monitoring)

Kredensial admin default dari `.env` (`admin@example.com` / `admin12345`) — **ganti setelah login pertama**. File database: `prisma/dev.db`.

> Di Windows, tutup dan buka ulang PowerShell setelah `winget install` agar PATH terbaru terbaca. Wrapper `start-mediamtx.ps1` / `start-snapshotter.ps1` mencari executable di folder paket winget bila tidak ada di PATH.

## Konfigurasi `.env`

Variabel penting (lihat `.env.example`):

| Variabel | Fungsi |
|---|---|
| `DATABASE_URL` | SQLite, default `file:./dev.db` (file `prisma/dev.db`) |
| `JWT_SECRET` | Minimal 32 karakter acak; wajib di production |
| `CREDENTIAL_ENCRYPTION_KEY` | Base64 32 byte / hex 64 karakter untuk AES-256-GCM |
| `CORS_ALLOWED_ORIGINS` | Opsional: origin klien API lintas-origin yang boleh memanggil `/api/public/*` (pisah koma, tanpa path `/cctv`). Kosong = tidak ada CORS. Halaman `/cctv` same-origin tidak membutuhkannya |
| `MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS` | Khusus Docker/LAN: host/IP untuk kandidat ICE WebRTC |
| `SEED_ADMIN_*`, `SEED_DEMO` | Akun admin awal & data demo; production menolak password default dan `SEED_DEMO=true` |

## Panel Admin

Admin memakai tema terang (konten putih/abu-abu muda). Menu sidebar:

| Menu | Path | Fungsi |
|---|---|---|
| Dashboard / Monitoring | `/admin` | Ringkasan statistik (total/aktif CCTV, grup, WiFi, kunjungan) + status stream |
| Daftar CCTV | `/admin/legacy-cctv` | 18 kamera legacy ber-slug: edit nama, grup, koordinat, status aktif, urutan |
| Live CCTV | `/admin/live` | Pantau stream kamera portal langsung di admin; klik kamera membuka modal player HLS |
| Group Wilayah | `/admin/groups` | CRUD grup wilayah (`LegacyGroup`) |
| WiFi Gratis | `/admin/wifi` | CRUD titik WiFi (`WifiSpot`) |
| Kamera | `/admin/cameras` | CRUD kamera NVR/RTSP, Test Koneksi, Scan channel |
| NVR | `/admin/nvrs` | CRUD NVR, Test Koneksi RTSP, Scan kamera |
| Pengaturan | `/admin/settings` | Nama situs (`nm`) dan teks berjalan (`running_text`) |
| Profile Perusahaan | `/admin/profile` | Profil instansi (nama, alamat, telepon, email, logo, deskripsi, time zone) |
| User Management | `/admin/users` | CRUD user (khusus admin) |
| Audit | `/admin/audit` | Log akses (khusus admin) |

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
| `GET /cctv` | Tampilan publik 1:1 view lama (Leaflet + daftar per grup + WiFi + modal HLS + status realtime), data dari tabel `LegacyCctv`/`LegacyGroup`/`WifiSpot`/`SiteSetting`; URL stream kamera portal relatif same-origin `/api/public/stream/<slug>/hls` |
| `GET /api/public/stream/<id-atau-slug>/hls` (+ subpath) | Master HLS fMP4 same-origin (playlist turunan/segmen lewat proxy); slug bisa diatur di admin |
| `GET /api/public/streams/status` | Status online/offline realtime kamera publik, same-origin (worker prober RTSP 18 dtk; rate limit 600/menit; `items` memuat alias `slug`) |
| `GET /auth` | Halaman login admin (`/admin/login` redirect ke `/auth`; sesi admin membuka `/admin/*`) |
| `GET /grid`, `GET /cameras/<id>` | Route lama: sekarang redirect ke `/cctv` |

Endpoint publik yang tersisa hanya proxy HLS (`/api/public/stream/<id-atau-slug>/hls` + subpath) dan `GET /api/public/streams/status`.

- **HLS fMP4 (semua host, same-origin)**: MediaMTX `hlsVariant: fmp4`, `hlsSegmentDuration: 1s`; view `/cctv` memutar URL relatif `/api/public/stream/<slug>/hls` dan polling status same-origin `/api/public/streams/status`, jadi jalan di `http://localhost:3000/cctv` maupun domain publik tanpa CORS. LL-HLS (`lowLatency`) sudah dinonaktifkan: blocking reload-nya terlalu lambat/fragile lewat Cloudflare Tunnel.
- **WebRTC**: config MediaMTX (termasuk ICE UDP 8889) tidak dihapus, tetapi UI/app tidak memakainya.
- Path kamera MediaMTX = `cam_<cameraId>`, disinkronkan otomatis saat app start dan tiap ±60 detik; tidak perlu simpan ulang kamera setelah MediaMTX restart.
- **Halaman `/cctv` 1:1**: markup, CSS, font, ikon, dan logika JS dipertahankan di app (`public/cctv/assets/`, `src/app/cctv/live-template.ts`, `src/app/cctv/LiveAppLoader.tsx`); Leaflet + hls.js dari CDN. Data legacy diimpor opsional dari dump MySQL lama ke tabel `LegacyGroup`, `LegacyCctv`, `WifiSpot`, `SiteSetting`, `LegacyProfile`, `VisitStat`. `LegacyCctv` kini hanya berisi **18 kamera yang punya slug portal**; 12 kamera lama tanpa slug dihapus. Dump SQL lama sudah dihapus dari repo; backup arsip ada di folder temp (`C:\Users\NOC\AppData\Local\Temp\opencode\backup-lama\`).

## Akses Remote: Cloudflare Tunnel

- Cloudflare Tunnel hanya meneruskan HTTP/HTTPS/WebSocket. Halaman `/cctv` dan `/admin/live` selalu memakai **HLS fMP4 lewat proxy app** (same-origin, tanpa CORS).
- `CORS_ALLOWED_ORIGINS` (opsional) hanya diperlukan bila ada klien API lintas-origin yang membaca `/api/public/stream/<slug>/hls` atau `/api/public/streams/status` dari origin lain. Portal menambahkan `Access-Control-Allow-Origin` hanya untuk origin di allowlist (dan menangani preflight `OPTIONS`).
- Lindungi `/admin` dan `/auth` dengan **Cloudflare Access** (atau batasi akses) dan ganti password admin default.
- Cloudflare Tunnel gratis bukan jalur ideal untuk video banyak/beban besar. Untuk produksi skala besar, gunakan VPS dengan IP publik.

## Menjalankan dengan Docker (opsional, disarankan untuk produksi Linux)

```bash
cp .env.example .env   # isi JWT_SECRET, CREDENTIAL_ENCRYPTION_KEY, MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS (CORS_ALLOWED_ORIGINS opsional)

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

- `.env`, `prisma/*.db`, `snapshots/`, `node_modules/`, `.next/` sudah di-ignore; jangan pernah di-commit. Artefak PHP lama (frontend PHP, dump SQL, arsip zip berisi kredensial) sudah dihapus dari repo dan disk; rotasi password DB/NVR bila pernah terbagi.
- `CREDENTIAL_ENCRYPTION_KEY` wajib base64 32 byte/hex 64; kehilangannya membuat kredensial NVR tidak bisa didekripsi. Di production, `JWT_SECRET` tidak boleh placeholder.
- **SQLite** hanya untuk satu instance aplikasi (bukan multi-server/NFS). Untuk skala multi-instance, migrasikan ke PostgreSQL/MySQL.
- WebRTC tidak dipakai UI/app (config MediaMTX dipertahankan). Semua host memakai HLS fMP4. H.265/HEVC hanya jalan di perangkat yang mendukungnya; ubah sub-stream NVR ke H.264 untuk kompatibilitas penuh.
- `hlsVariant` MediaMTX bersifat global dan kini `fmp4`; LL-HLS tidak dipakai lagi.
- `npm audit` masih melaporkan advisory pada Next.js 14; evaluasi upgrade major sebelum produksi jangka panjang.

## Dokumentasi

- [`docs/API.md`](./docs/API.md) — kontrak API & CORS/HLS
- [`docs/DECISIONS.md`](./docs/DECISIONS.md) — keputusan arsitektur
- [`docs/WINDOWS-SETUP.md`](./docs/WINDOWS-SETUP.md) — setup Windows native/Docker
- [`docs/ops/DEPLOYMENT.md`](./docs/ops/DEPLOYMENT.md) — deployment produksi
- [`docs/ops/RUNBOOK.md`](./docs/ops/RUNBOOK.md) — operasi & insiden
