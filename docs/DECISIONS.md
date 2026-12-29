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
mengeluarkan WebRTC (WHEP) + HLS. MediaMTX diset `hlsVariant: fmp4`
(`hlsSegmentDuration: 1s`): HLS standar dengan segmen fMP4 penuh.

Pemilihan jalur di player:
- Host publik/tunnel/Cloudflare → **HLS fMP4 langsung** (`lowLatencyMode: false`),
  tanpa WebRTC (UDP tidak lewat tunnel).
- LAN/localhost → WebRTC dulu; bila gagal → **HLS fMP4** lewat proxy app.

LL-HLS (`hlsVariant: lowLatency`) sudah dinonaktifkan: blocking reload-nya
terlalu lambat/fragile lewat Cloudflare Tunnel dan playlist-nya tidak stabil
untuk klien HLS biasa. Proxy HLS tetap meneruskan query allowlist (`session`,
`_HLS_msn`, `_HLS_part`, `_HLS_skip`) demi kompatibilitas MediaMTX; parameter
lain dibuang.

H.264 tetap pilihan paling kompatibel; H.265/HEVC hanya berjalan bila
browser/perangkat mendukung HEVC. Rekomendasi GOP NVR/kamera: 1 detik.

## ADR-03 — WebRTC di balik reverse proxy
Browser tidak mengakses MediaMTX langsung untuk signaling. Backend mem-proxy
WHEP lewat `/api/public/stream/:id/whep`. Yang dipublikasikan ke host hanya
media ICE **UDP 8889**; HTTP/WHEP `8889/tcp` MediaMTX sengaja tidak dipublish
agar kamera privat/nonaktif tidak bisa diakses langsung. Media WebRTC memakai
ICE host dari `MTX_WEBRTCADDITIONALHOSTS` (`MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS`).
Di Docker Desktop Windows, port UDP 8889 dipublikasikan dan host diisi IP LAN
mesin. Config native bind ICE UDP ke `0.0.0.0:8889` (WHEP/HTTP tetap loopback).
Jika UDP diblokir, player fallback ke HLS lewat proxy HTTPS app.

**Cloudflare Tunnel:** tunnel hanya meneruskan HTTP/HTTPS/WebSocket, bukan UDP.
Player otomatis memakai **HLS fMP4** (bukan WebRTC) saat diakses lewat
hostname publik/tunnel; WebRTC hanya untuk LAN atau server dengan UDP 8889 yang
bisa dijangkau langsung. Frontend PHP lama (selalu diakses lewat domain publik)
juga memakai HLS fMP4 langsung. Produksi utama: Linux + Caddy (atau VPS dengan
UDP publik).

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

## ADR-08 — Thumbnail
Service `snapshotter` (Node script / container) menjalankan ffmpeg 1 frame dari
sub-stream tiap interval (default 45 dtk), concurrency 3, resize lebar 480px,
disimpan di `SNAPSHOT_DIR/<cameraId>.jpg`, di-cache 30–60 dtk. Endpoint thumbnail
melayani file tersebut.
