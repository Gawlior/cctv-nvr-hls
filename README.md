# Portal CCTV Publik

Portal publik untuk menampilkan stream CCTV dari kamera di titik strategis (jalan, simpang, fasilitas publik) lewat browser tanpa plugin, dengan latensi rendah (WebRTC) dan fallback HLS.

Dokumen produk: [`cctv.md`](./cctv.md).

## Fitur (MVP)

- **Publik**: beranda dengan peta interaktif + daftar kamera, pencarian/filter, grid 4/9/16 kamera, single view, player WebRTC (WHEP) dengan fallback HLS otomatis, indikator status, thumbnail.
- **Operator**: login JWT, dashboard monitoring stream, CRUD kamera & NVR, test koneksi RTSP (verifikasi login Digest/Basic), scan otomatis channel kamera lalu impor sekaligus, manajemen user (admin), audit log.
- **Sistem**: MediaMTX (RTSP → WebRTC + HLS), proxy stream lewat backend, SQLite (file DB, tanpa server), kredensial terenkripsi AES-256-GCM, rate limiting, health check, snapshotter ffmpeg opsional. Docker/Caddy opsional untuk produksi.

## Stack

| Layer | Teknologi |
|---|---|
| Backend/Frontend | Next.js 14 (App Router, TypeScript) + Prisma + SQLite |
| Media server | MediaMTX (WebRTC WHEP + HLS) |
| Peta & Player | Leaflet + React-Leaflet, WHEP native, hls.js |
| Auth | JWT HS256 (`jose`), cookie httpOnly, bcrypt |
| Reverse proxy | Caddy |
| Thumbnail | ffmpeg (service `snapshotter`, opsional) |

## Struktur Folder

```
src/app/            Halaman & API routes (Next.js App Router)
src/features/       UI fitur: public, operator, player
src/components/     Komponen UI: public, operator
src/server/         Logic server: auth, cameras, nvrs, users, audit, stream
src/lib/            Shared: types, validation, auth, crypto, rtsp, media, api-client
prisma/             Schema & seed
infra/              MediaMTX, Caddy, konfigurasi Docker
scripts/            setup.ps1, snapshotter.ts
tests/              Unit test
docs/               API, keputusan arsitektur, setup Windows, operasional
```

## Mulai Cepat (Development di Windows)

Prasyarat: **Node.js 22+** (disarankan versi LTS), **MediaMTX** untuk streaming, ffmpeg (opsional, untuk thumbnail). **Tidak perlu database server atau Docker** — database SQLite berupa file dan dibuat otomatis.

```powershell
# 1. Siapkan .env, dependency, Prisma SQLite, dan seed
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1

# 2. Terminal 1 - MediaMTX (native, loopback; wrapper cari exe winget/PATH)
powershell -ExecutionPolicy Bypass -File .\scripts\start-mediamtx.ps1

# 3. Terminal 2 - aplikasi
npm run dev
```

Buka http://localhost:3000. Login operator: http://localhost:3000/admin/login.

Kredensial admin default dari `.env` (`admin@example.com` / `admin12345`) — **ganti setelah login pertama**. File database: `prisma/dev.db` (bisa diubah lewat `DATABASE_URL`).

Panduan lengkap Windows: [`docs/WINDOWS-SETUP.md`](./docs/WINDOWS-SETUP.md).

## Menjalankan dengan Docker (opsional)

```bash
cp .env.example .env   # isi JWT_SECRET, CREDENTIAL_ENCRYPTION_KEY, MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS

docker compose --profile tools --profile edge build
docker compose --profile tools run --rm tools                    # prisma db push (SQLite di volume sqlite_data)
docker compose --profile tools run --rm tools npx tsx prisma/seed.ts
docker compose --profile edge up -d
```

Di Windows tambahkan overlay: `docker compose -f docker-compose.yml -f docker-compose.windows.yml ...` (atau set `$env:COMPOSE_FILE = "docker-compose.yml;docker-compose.windows.yml"`).

Deploy produksi Linux, TLS, backup, dan scaling: [`docs/ops/DEPLOYMENT.md`](./docs/ops/DEPLOYMENT.md).

## Kontrak & Keputusan Teknis

- [`docs/API.md`](./docs/API.md)
- [`docs/DECISIONS.md`](./docs/DECISIONS.md)

## Testing

```bash
npm run typecheck
npm test
npm run build
```

## Akses remote (Cloudflare Tunnel / HTTPS)

- **Cloudflare Tunnel tidak membawa UDP**, jadi media WebRTC tidak bisa lewat tunnel. Untuk hostname publik/tunnel, player otomatis memakai **HLS melalui proxy app** (tidak mencoba WebRTC).
- HLS memakai **LL-HLS** (`hlsVariant: lowLatency`) sebagai mode utama, dengan fallback otomatis satu kali ke **HLS biasa** (`lowLatencyMode: false`) di URL yang sama bila LL-HLS gagal/timeout. Playlist LL-HLS tetap memuat segmen penuh. Untuk kompatibilitas paling luas di semua perangkat, ubah **sub-stream NVR ke H.264**.
- Disarankan menjalankan production build (`npm run build` lalu `npm run start`) di belakang tunnel, bukan dev server.
- Lindungi `/admin` dengan **Cloudflare Access** atau batasi akses karena tunnel membuka panel admin ke internet. Ganti password admin default.
- Cloudflare Tunnel gratis bukan jalur ideal untuk video banyak/beban besar; untuk produksi skala besar gunakan VPS dengan IP publik + UDP 8889 atau TURN server.

## Catatan WebRTC (LAN) & HLS

- Browser lokal/LAN memakai WebRTC lebih dulu lewat proxy `/api/public/stream/<id>/whep`; bila gagal (UDP diblokir), fallback otomatis ke HLS `/api/public/stream/<id>/hls`.
- Media WebRTC butuh **UDP 8889** ke MediaMTX. Config native bind ICE UDP ke `0.0.0.0:8889` (izinkan UDP 8889 di firewall Private untuk perangkat LAN). WHEP/HTTP `8889/tcp` tetap loopback/internal dan tidak dipublish.
- Di Docker Desktop Windows, publish `8889/udp` dan set `MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS` ke IP LAN mesin.
- Path kamera MediaMTX disinkronkan otomatis saat aplikasi start dan periodik (resync); tidak perlu simpan ulang kamera manual setelah MediaMTX restart.
- ffmpeg hanya untuk thumbnail (service `snapshotter`); mematikan service ini tidak memengaruhi live streaming.
