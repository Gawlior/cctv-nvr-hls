# Runbook Operasional — Portal CCTV Publik (SQLite)

Panduan operasi harian untuk deployment **single instance** dengan database SQLite. Instalasi Windows native: `docs/WINDOWS-SETUP.md`; deployment: `docs/ops/DEPLOYMENT.md`.

Contoh di bawah memakai Docker Compose di Linux; untuk native Windows gunakan padanan perintah PowerShell (`npm run dev`, `prisma db push`, stop/start proses) dan file DB `prisma/dev.db`.

## 1. Peta cepat

| Komponen | Service/container | Port | Catatan |
|---|---|---|---|
| Reverse proxy + TLS | `caddy` (profil `edge`) | 80, 443 | Hanya ke `app:3000` |
| Aplikasi web + API | `app` | 3000 (internal) | Next.js standalone; healthcheck `/api/health` |
| Streaming | `mediamtx` | 9997 & 8888 loopback, 8554 internal; 8889 tidak dipublikasikan | RTSP NVR via TCP → HLS (config WebRTC dipertahankan, tidak dipakai UI) |
| Snapshotter | `snapshotter` | — | ffmpeg 1 frame/interval; volume `snapshots_data`; endpoint thumbnail publik sudah dihapus |
| Database | file SQLite | — | Volume `sqlite_data` (`/app/data/cctv.db`); native: `prisma/dev.db` |
| Helper admin | `tools` (profil `tools`) | — | `prisma db push` / seed; sekali jalan |

Alur penting:
- Browser → Caddy → app Next.js tunggal (`/` → redirect `/cctv`, `/cctv` publik, `/auth` login admin, `/admin/*` panel admin tema terang, `/api/...`).
- Halaman publik `/cctv` dan live admin `/admin/live` memutar HLS same-origin (`/api/public/stream/<slug>/hls/...`) dan polling status `/api/public/streams/status` (live admin lewat `/api/admin/live-cameras`).
- HLS: browser → app (`/api/public/stream/:id-atau-slug/hls/...`) → `http://mediamtx:8888/<path>/...`.
- WebRTC tidak dipakai UI/app: endpoint proxy WebRTC sudah dihapus; config MediaMTX WebRTC (ICE UDP 8889) dipertahankan tapi tidak dipakai.
- App → MediaMTX Control API: `http://mediamtx:9997/v3/...`.

## 2. Operasi rutin

```bash
# Nyalakan stack + Caddy
docker compose --profile edge up -d

# Status + health
docker compose ps

# Restart satu service
docker compose restart app
docker compose --profile edge up -d --force-recreate app   # memuat ulang .env

# Stop (data tetap)
docker compose --profile edge stop
docker compose --profile edge down

# JANGAN di produksi kecuali benar-benar ingin menghapus semua data (termasuk SQLite!):
# docker compose down -v
```

- `caddy` memakai profil `edge`; `tools` memakai profil `tools`.
- `docker compose restart` tidak memuat ulang environment `.env`; gunakan `up -d --force-recreate <service>`.
- Perubahan kode / `NEXT_PUBLIC_*` membutuhkan rebuild: `docker compose --profile edge build app snapshotter && docker compose --profile edge up -d`.

## 3. Log & pemeriksaan kesehatan

```bash
docker compose logs -f --tail=200 app
docker compose logs -f --tail=200 snapshotter
docker compose logs -f --tail=200 mediamtx
docker compose logs --tail=500 snapshotter | grep '"level":"error"'
docker compose logs --since=15m | grep -iE 'error|fatal|panic|failed' | tail -n 100
```

Cek harian:

```bash
# 1) Container hidup & sehat
docker compose ps

# 2) App + SQLite (HTTP selalu 200; periksa isi JSON)
curl -fsS https://<domain>/api/health
#    Sehat: "status":"ok" dan "db":"ok"
#    Degraded: "status":"degraded","db":"error"

# 3) TLS
curl -sS -o /dev/null -w 'HTTP %{http_code}, verify=%{ssl_verify_result}\n' https://<domain>/

# 4) MediaMTX Control API (loopback) + jumlah path siap
curl -fsS http://127.0.0.1:9997/v3/paths/list
curl -fsS http://127.0.0.1:9997/v3/paths/list | grep -o '"ready":true' | wc -l

# 5) Resync path MediaMTX
docker compose logs --since=10m app | grep '\[resync\]' | tail -n 10

# 6) Snapshotter & thumbnail
docker compose logs --since=10m snapshotter | grep -E 'snapshot_saved|capture_failed|ffmpeg_missing' | tail -n 10
docker compose exec app ls -la /app/snapshots | head

# 7) File SQLite (ukuran & waktu ubah)
docker compose exec app ls -la /app/data/cctv.db

# 8) Disk & memori
df -h / /var/lib/docker
free -m
```

Cek fungsional dari luar (HP/data seluler): `/` redirect ke `/cctv`, halaman publik `/cctv` tampil, HLS main, status kamera (`/api/public/streams/status`) ter-update, login admin di `/auth` berhasil.

| Sinyal | Sehat | Bermasalah |
|---|---|---|
| `/api/health` | `status="ok"`, `db="ok"` | `degraded` / `db:"error"` |
| `docker compose ps` | `app` healthy; lain running | restarting/unhealthy/exited |
| `/v3/paths/list` | ada `cam_*`; `ready:true` saat ditonton | kosong / error koneksi |
| Log app `[resync]` | sinkron / tidak ada error | `gagal`, `reason=...` berulang |
| Log snapshotter | `snapshotter_started`, `snapshot_saved` | `ffmpeg_missing`, `capture_failed` beruntun |
| Log caddy | TLS OK | error ACME berulang |
| Backup | file `.db` baru tiap hari | tidak ada file / ukuran 0 |

## 4. Skenario insiden

### 4.1 Situs tidak bisa diakses / Caddy 502
1. `docker compose ps` — cek `caddy`, `app` hidup/sehat.
2. `docker compose logs --tail=100 caddy app`.
3. Jika `app` tidak sehat: cek `/api/health` dari host:
   ```bash
   docker compose exec app node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>r.text()).then(console.log).catch(e=>{console.error(e.message);process.exit(1)})"
   ```
   `db:"error"` → lanjut 4.2. Fetch gagal → app crash; lihat log app (env wajib, port, permission file DB).
4. Recreate: `docker compose --profile edge up -d --force-recreate app`; tunggu healthcheck (start period 30 dtk).
5. TLS/domain bermasalah → 4.7.

### 4.2 Database SQLite bermasalah (`/api/health` degraded)
**Gejala:** `"status":"degraded","db":"error"`; login/CRUD gagal; log app memuat error Prisma/SQLite.

1. Cek disk penuh: `df -h` (penyebab paling umum).
2. Cek file & izin:
   ```bash
   docker compose exec app sh -c 'ls -la /app/data; ls -la /app/data/cctv.db*'
   ```
   Pastikan user container (`nextjs`, uid 1001) bisa menulis direktori `/app/data` dan file DB.
3. Cek log app: `docker compose logs --tail=200 app`.
   - **`database is locked`**: hanya boleh satu instance app & satu snapshotter menulis file yang sama. Pastikan tidak ada container/proses duplikat; restart app:
     ```bash
     docker compose restart app snapshotter
     ```
     Hindari menjalankan perintah tulis bersamaan (seed/db push) saat app sibuk.
   - **SQLITE_CORRUPT / file rusak**: pulihkan dari backup terakhir (4.10).
   - **database belum ada / tabel hilang**: jalankan `docker compose --profile tools run --rm tools` (db push), lalu seed bila perlu (seed tidak me-reset password admin yang ada).
4. Setelah file DB sehat, restart app: `docker compose restart app`; cek `/api/health` kembali `ok`.
5. Data rusak → restore backup di `DEPLOYMENT.md` bagian 8.

### 4.3 MediaMTX tidak dapat dihubungi / kamera offline
**Gejala:** log app `[mediamtx] ... tidak dapat dihubungi`; stream 502; status `offline`/`unknown`; `mediamtx` restarting.

1. `docker compose ps mediamtx` dan `docker compose logs --tail=150 mediamtx`.
   - Error parse YAML → periksa `infra/mediamtx/mediamtx.docker.yml`/override env `MTX_*`.
2. Dari host: `curl -i http://127.0.0.1:9997/v3/paths/list`.
   - Connection refused → MediaMTX mati/bind gagal.
   - 401/403 → panggil dari loopback.
3. Dari container app:
   ```bash
   docker compose exec app node -e "fetch('http://mediamtx:9997/v3/paths/list').then(async r=>{console.log(r.status, await r.text())}).catch(e=>{console.error(e.cause?.code||e.message);process.exit(1)})"
   ```
4. Path hilang setelah MediaMTX restart: app akan **resync otomatis** saat start dan tiap ±60 detik. Tunggu, atau `docker compose restart app`. Jika tetap kosong, lihat 4.9.
5. Path ada tapi `ready:false`:
   - Status `unknown` saat idle adalah **normal** untuk `sourceOnDemand` (stream belum ditarik). Saat ada penonton, `ready` jadi `true`.
   - Jika tetap gagal saat ditonton: cek NVR hidup & RTSP terjangkau dari server (`nc -vz <host-nvr> 554`), kredensial benar, dan simpan ulang NVR/kamera di admin.
6. Setelah sehat, cek ulang `/api/health/streams` di UI admin.

### 4.4 WebRTC/ICE (historis; UI/app tidak memakainya)
Halaman `/cctv` dan player admin memakai HLS fMP4 same-origin; langkah di bawah hanya relevan bila config MediaMTX WebRTC dipakai manual/di luar app.
1. Pastikan **UDP 8889** terbuka di firewall host + cloud security group.
2. `MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS` berisi IP publik VPS/domain (bukan `127.0.0.1`, bukan IP container `172.x`). Di Windows/Docker Desktop: IP LAN host.
3. Recreate MediaMTX setelah ubah env: `docker compose --profile edge up -d --force-recreate mediamtx` (path akan di-resync otomatis). Cek env: `docker compose config | grep -A2 MTX_WEBRTCADDITIONALHOSTS`.
4. Periksa kandidat ICE di `chrome://webrtc-internals`: ada `host` dengan IP publik/LAN server, port UDP 8889.
5. Beberapa jaringan memblokir UDP; HLS lewat HTTPS adalah jalur utama dan tidak terpengaruh.
6. Port bentrok: `ss -lunp | grep 8889` (Linux) atau `Get-NetUDPEndpoint -LocalPort 8889` (Windows). **TCP 8889 tidak dipublish** dan tidak perlu dibuka.

### 4.5 Stream gagal total / `502 STREAM_UNAVAILABLE`
1. Cek MediaMTX (4.3) dan path `cam_<cameraId>` ada.
2. `docker compose logs --since=5m app | grep -iE 'stream|mediamtx|hls'`.
3. Pastikan kamera `isPublic=true && isActive=true` (privat/nonaktif → 404).
4. HLS: coba langsung dari container app:
   ```bash
   docker compose exec app node -e "fetch('http://mediamtx:8888/cam_demo-cam-1/index.m3u8').then(r=>console.log(r.status, r.headers.get('content-type'))).catch(e=>console.error(e.message))"
   ```
5. NVR tidak bisa diakses/kredensial salah → perbaiki NVR (update kredensial akan rebuild RTSP + resync path) lalu cek stream.

### 4.6 Thumbnail tidak muncul / basi
1. `docker compose logs --tail=200 snapshotter` — cari event JSON terakhir.
2. `ffmpeg_missing`: image runner sudah berisi ffmpeg; kalau muncul di Docker, rebuild image. Native Windows: install ffmpeg / set `FFMPEG_PATH`, restart snapshotter.
3. `capture_failed` (stderr diredaksi): NVR tidak terjangkau, URL RTSP salah, timeout, atau format tidak didukung. Uji manual dengan ffmpeg (hati-hati kredensial).
4. `rtsp_decrypt_failed`: `CREDENTIAL_ENCRYPTION_KEY` tidak cocok dengan saat data disimpan → kembalikan key lama atau simpan ulang NVR/kamera.
5. Cek file & volume:
   ```bash
   docker compose exec app ls -la /app/snapshots | tail -n 10
   ```
   Pastikan app & snapshotter memakai volume `snapshots_data` yang sama.
6. Kamera nonaktif tidak di-snapshot; kamera baru muncul setelah refresh (maks ±interval).

### 4.7 TLS/ACME gagal
1. `SITE_ADDRESS` harus domain (bukan `:80`/`http://...`), lalu `docker compose --profile edge up -d --force-recreate caddy`.
2. Cek DNS A/AAAA → IP server; port 80/443 terbuka.
3. `docker compose logs --tail=200 caddy`; jangan recreate berulang saat kena rate limit Let's Encrypt.
4. Sertifikat tersimpan di volume `caddy_data`.

### 4.8 Disk penuh / performa menurun
1. `df -h`, `docker system df`, `du -sh /var/lib/docker /var/backups/portal-cctv 2>/dev/null`.
2. Aman: hapus backup lama di luar retensi, `docker image prune -f`, `docker builder prune -f` — **jangan** `docker system prune -a --volumes`.
3. Jangan hapus file volume manual; backup dulu, stop writer, lalu bersihkan.
4. Batasi log Docker (`/etc/docker/daemon.json`), restart saat maintenance.
5. Jika audit log SQLite membesar: backup DB, lalu hapus/arsipkan baris `AccessLog` lama lewat SQL terkontrol (atau nanti migrasi DB).

### 4.9 Path MediaMTX hilang setelah restart
**Penyebab:** path didaftarkan via Control API dan bersifat in-memory.

**Pemulihan otomatis:** app menjalankan `resyncCameraPaths` saat startup dan setiap ±60 detik:
- path hilang atau source RTSP berbeda → `add`/`patch` ulang;
- path kamera `cam_*` yang nonaktif/terhapus → dibersihkan;
- path di luar prefix `cam_*` tidak disentuh.

**Cek:**
```bash
curl -fsS http://127.0.0.1:9997/v3/paths/list | grep -o '"name":"cam_[^"]*"'
docker compose logs --tail=100 app | grep '\[resync\]'
```
Jika tidak ada log resync dan path kosong: pastikan app hidup, DB sehat, `MEDIAMTX_API_URL` benar. Restart app untuk memicu resync segera.

### 4.10 Restore database darurat
Ikuti `DEPLOYMENT.md` bagian 8. Ringkas:
```bash
docker compose stop app snapshotter caddy
docker compose cp /var/backups/portal-cctv/cctv_<timestamp>.db app:/app/data/cctv.db
docker compose exec app sh -c 'rm -f /app/data/cctv.db-wal /app/data/cctv.db-shm' 2>/dev/null || true
docker compose --profile edge up -d
curl -fsS https://<domain>/api/health
```
Setelah restore, resync path berjalan otomatis dan thumbnail akan diperbarui snapshotter.

### 4.11 Rotasi secret
- `JWT_SECRET` berubah → semua user logout; recreate app.
- `CREDENTIAL_ENCRYPTION_KEY` berubah → wajib isi ulang password NVR/kamera; tanpa itu stream & snapshot gagal (`rtsp_decrypt_failed`).
- `SEED_ADMIN_PASSWORD` → ganti password lewat UI; seed tidak me-reset password admin yang sudah ada.

### 4.12 Rollback rilis
- App/snapshotter: pakai `APP_IMAGE` sebelumnya, `docker compose --profile edge up -d --no-build --force-recreate app snapshotter`.
- DB SQLite: restore file backup pra-deploy saat writer berhenti.
- MediaMTX: pin `MEDIAMTX_IMAGE` lama, recreate; resync otomatis.

## 5. Backup & pemulihan

- Backup harian: `/usr/local/bin/cctv-backup.sh` (cron 02:00), retensi 14 hari, salin offsite terenkripsi.
- Verifikasi mingguan:
  ```bash
  ls -lh /var/backups/portal-cctv/ | tail -n 5
  ```
- Uji restore di staging secara berkala.
- `.env` (terutama `CREDENTIAL_ENCRYPTION_KEY`, `JWT_SECRET`) di secret store terenkripsi terpisah.

## 6. Maintenance window

1. Backup DB (app/snapshotter berhenti sementara) & tandai image.
2. Lakukan perubahan (kode, `.env`, config MediaMTX/Caddy).
3. Build/recreate:
   ```bash
   docker compose --profile tools --profile edge build
   docker compose --profile tools run --rm tools       # bila schema berubah
   docker compose --profile edge up -d
   ```
4. Verifikasi: `docker compose ps`, `/api/health`, `/cctv` + HLS dari luar, `/auth` login admin, log `[resync]`.

## 7. Batasan yang diketahui

- **SQLite single writer**: hanya untuk satu instance app; jangan multi-instance/NFS. Untuk skala besar/multi-server, migrasi ke database server seperti PostgreSQL.
- **Path MediaMTX in-memory**: hilang saat restart; dipulihkan otomatis oleh resync (4.9). Path `cam_*` yatim dibersihkan; path lain tidak disentuh.
- **Rotasi `CREDENTIAL_ENCRYPTION_KEY`** butuh re-enkripsi manual (simpan ulang NVR/kamera); key wajib base64 32 byte/hex 64.
- **`/api/health` selalu HTTP 200**: monitor harus cek isi JSON `data.status`/`data.db`.
- **`SITE_ADDRESS=:80`** hanya untuk development; produksi wajib domain + HTTPS.
- **UI/app hanya memakai HLS fMP4 same-origin**; WebRTC tidak dipakai (endpoint proxy WebRTC dihapus, config MediaMTX WebRTC dipertahankan). `MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS`/UDP 8889 hanya relevan bila WebRTC dipakai manual.
- **Docker Desktop Windows + WSL2 bukan untuk produksi 200 penonton**; Windows native cocok untuk single PC/LAN kecil.
- **Seed** idempoten; password admin existing tidak di-reset; production menolak password default/pendek dan `SEED_DEMO=true`.

## 8. Eskalasi

Isi kontak tim sebelum go-live:

| Level | Kondisi | Kontak |
|---|---|---|
| L1 Operator | Stream satu kamera mati, thumbnail basi, login gagal | On-call operator (…) |
| L2 Infra/Platform | Server down, DB error, Caddy/TLS gagal, disk penuh | On-call infra (…) |
| L3 Aplikasi/Dev | Bug aplikasi, perubahan schema, keamanan | Maintainer aplikasi (…) |
| Vendor | Gangguan NVR/jaringan/VPS | Penyedia NVR / VPS (…) |

Lampirkan saat eskalasi: waktu (WIB), gejala, output `docker compose ps`, log relevan (tanpa kredensial/URL RTSP), langkah yang sudah dicoba.
