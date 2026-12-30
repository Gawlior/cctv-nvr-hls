# Deployment Produksi — Portal CCTV Publik (SQLite)

Dokumen ini untuk deployment produksi **single instance** dengan **SQLite** (tanpa database server). Untuk penggunaan di Windows tanpa Docker, lihat `docs/WINDOWS-SETUP.md`; prosedur insiden harian ada di `RUNBOOK.md`.

## 1. Arsitektur ringkas

```
                  Internet / Browser publik
                             |
                   80/443 TCP (HTTP/HTTPS)
                             |
                     +-------v--------+
                     |     caddy      |
                     |  reverse proxy |
                     +-------+--------+
                             | app:3000
                     +-------v--------+     +----------------+
                     |      app       |---->|    mediamtx    |
                     | Next.js + API  |proxy|   HLS fMP4     |
                     +---+---------+--+     +-------+--------+
                         |         |                ^ RTSP TCP (NVR)
                SQLite   |         | volume        |
                file     |    +----v---------+      |
             +-----------v-+  | snapshotter  |      |
             | sqlite_data |  | (ffmpeg)     |      |
             +-------------+  +--------------+      |
                                              NVR / kamera CCTV
```

- Browser hanya mengakses Caddy (80/443). Aplikasi adalah Next.js tunggal: halaman publik `/cctv` dan live admin `/admin/live` memakai HLS fMP4 same-origin yang diproxy app (`/api/public/stream/<slug>/hls`, status `/api/public/streams/status`); `GET /` redirect ke `/cctv`. Login admin di `/auth` (`/admin/login` redirect ke `/auth`); panel admin tema terang di `/admin/*` (Dashboard Monitoring, Daftar CCTV, Live CCTV, Group Wilayah, WiFi Gratis, Kamera, NVR, Pengaturan, Profile Perusahaan, User Management, Audit).
- WebRTC tidak dipakai UI/app: endpoint proxy WebRTC sudah dihapus. Config MediaMTX WebRTC (termasuk **UDP 8889**) dipertahankan tapi tidak dipakai; `8889/tcp` tidak dipublish.
- SQLite disimpan di volume/file; hanya **satu instance app** yang menulis DB.
- Control API (9997), HLS langsung (8888), dan RTSP (8554) hanya loopback/internal.

File infrastruktur utama:

| File | Fungsi |
|---|---|
| `Dockerfile` | Multi-stage Node 22 Alpine; target `runner` (app + snapshotter + ffmpeg), `builder` (tools). |
| `docker-compose.yml` | `mediamtx`, `app`, `snapshotter`, `caddy` (profil `edge`), `tools` (profil `tools`). |
| `docker-compose.windows.yml` | Overlay Docker Desktop Windows + WSL2 (opsional). |
| `infra/mediamtx/*.yml` | Config MediaMTX native dan container. |
| `scripts/setup.ps1` | Setup native Windows tanpa Docker. |
| `prisma/schema.prisma` | Skema SQLite; file DB dibuat lewat `prisma db push`. |

## 2. Prasyarat server

- Linux VPS (Ubuntu 22.04/24.04 LTS) dengan IP publik tetap, atau **Windows Server / Windows 10/11** untuk instalasi native single-server.
- 2–4 vCPU, RAM 4–8 GB, disk 40–80 GB SSD. Untuk 200 penonton konkuren, bandwidth keluar biasanya batas utama (sub-stream 500–800 kbps × 200 ≈ 100–160 Mbps).
- Domain/subdomain dengan DNS A/AAAA (untuk HTTPS otomatis).
- Docker Engine + Compose v2 (opsional, jalur termudah di Linux) **atau** Node 22+, MediaMTX, ffmpeg, Caddy native.

## 3. Firewall (host + cloud security group)

| Port | Protokol | Sumber | Tujuan |
|---|---|---|---|
| 22 | TCP | IP admin | SSH |
| 80 | TCP | publik | Caddy (HTTP challenge/redirect) |
| 443 | TCP | publik | Caddy (HTTPS) |

**Jangan buka** `8889/tcp`, `9997`, `8888`, `8554` ke publik. Tidak ada database server/port 3306.

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

> UI/app hanya memakai HLS lewat 80/443. UDP 8889 tidak perlu dibuka; hanya relevan bila config MediaMTX WebRTC dipakai manual (tidak dipakai UI/app).

## 4. Konfigurasi `.env` produksi

Salin `.env.example` → `.env`, lalu `chmod 600 .env`. Contoh bagian penting:

```dotenv
# Path native/dev relatif terhadap prisma/schema.prisma.
# Di Docker Compose, app/tools menimpa ini ke file:/app/data/cctv.db
DATABASE_URL="file:./dev.db"

JWT_SECRET="<acak base64 48 byte, minimal 32 karakter>"
CREDENTIAL_ENCRYPTION_KEY="<base64 32 byte>"

NEXT_PUBLIC_APP_URL="https://cctv.example.go.id"
NODE_ENV="production"

# Opsional: kandidat ICE WebRTC (tidak dipakai UI/app; HLS berjalan lewat Caddy)
MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS="203.0.113.10"

SITE_ADDRESS="cctv.example.go.id"
# ACME_EMAIL="ops@example.go.id"

SNAPSHOT_DIR="./snapshots"
SNAPSHOT_INTERVAL_SECONDS="45"
SNAPSHOT_CONCURRENCY="3"

SEED_ADMIN_EMAIL="admin@example.go.id"
SEED_ADMIN_PASSWORD="<password-admin-kuat-minimal-12>"
SEED_DEMO="false"

MEDIAMTX_IMAGE="bluenviron/mediamtx:1.23.0"
APP_IMAGE="portal-cctv-app:2026-12-29"
```

Catatan:
- `SEED_DEMO=false` di produksi. Seed akan **menolak** password admin default/pendek dan `SEED_DEMO=true` bila `NODE_ENV=production`.
- `CREDENTIAL_ENCRYPTION_KEY` wajib base64 32 byte atau hex 64 karakter. Kehilangan key = kredensial NVR tidak bisa didekripsi.
- `MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS` opsional; bila diisi, gunakan IP publik/LAN host (**bukan** `127.0.0.1` atau IP container `172.x`). UI/app memakai HLS sehingga tidak memerlukannya.
- Pin image di produksi (`MEDIAMTX_IMAGE`, `APP_IMAGE`) agar reproducible dan mudah rollback.

## 5. Deploy pertama kali (Docker, Linux)

```bash
cd /opt/portal-cctv
cp .env.example .env
nano .env                   # isi sesuai bagian 4
chmod 600 .env

# Build image app, snapshotter, tools
docker compose --profile tools --profile edge build

# Buat file SQLite di volume + seed admin
docker compose --profile tools run --rm tools
docker compose --profile tools run --rm tools npx tsx prisma/seed.ts

# Nyalakan app, MediaMTX, snapshotter, Caddy
docker compose --profile edge up -d

# Verifikasi
docker compose ps
curl -fsS https://cctv.example.go.id/api/health
```

Catatan:
- `tools` memakai target `builder`; jalankan ulang `docker compose --profile tools build` setelah mengubah schema/seed.
- Database berada di volume `sqlite_data`; **jangan** `docker compose down -v` di produksi karena menghapus data.
- Data legacy untuk halaman publik `/cctv` diimpor **opsional** dari dump MySQL lama via `npx tsx scripts/import-legacy-cctv.ts <path-dump.sql>` (dump SQL lama sudah dihapus dari repo; path wajib argumen). `LegacyCctv` hanya berisi 18 kamera ber-slug portal (12 kamera lama tanpa slug dihapus); setelah import `GET /api/admin/legacy/stats` melaporkan `totalCctv=18`. Jalankan di container `tools` bila dump tersedia di image/volume.
- Setelah deploy, login di `/auth` (`/admin/login` redirect ke `/auth`) lalu segera ganti password admin lewat menu **User Management**.
- MediaMTX path disinkronkan otomatis oleh app saat startup dan tiap ±60 detik.

## 6. Deploy native (Windows atau Linux tanpa Docker)

Windows: lihat `docs/WINDOWS-SETUP.md` (`scripts/setup.ps1` → jalankan MediaMTX + `npm run dev`).

Ringkasan umum:
```bash
npm ci
npx prisma generate
npx prisma db push          # membuat file SQLite sesuai DATABASE_URL
npx tsx prisma/seed.ts
npm run build
# Jalankan service app (mis. pm2/systemd) dan MediaMTX native.
# Next.js standalone: node .next/standalone/server.js (copy .next/static dan public).
```

- App production di belakang Caddy; konfigurasi Caddy setara `infra/caddy/Caddyfile` dengan upstream `127.0.0.1:3000` (native) atau `app:3000` (Docker).
- Snapshotter (opsional): `npx tsx scripts/snapshotter.ts` dengan `DATABASE_URL`, `CREDENTIAL_ENCRYPTION_KEY`, `SNAPSHOT_DIR` yang sama.
- Pastikan service app dan snapshotter auto-start setelah reboot (NSSM/Task Scheduler di Windows; systemd/pm2 di Linux).

## 7. DNS & TLS

1. Buat record A/AAAA `cctv.example.go.id` → IP server.
2. Set `SITE_ADDRESS="cctv.example.go.id"` dan `NEXT_PUBLIC_APP_URL="https://..."` di `.env`.
3. Buka port 80/443; Caddy mengurus sertifikat Let's Encrypt/ZeroSSL otomatis dan menyimpannya di volume `caddy_data`.
4. Verifikasi:
   ```bash
   curl -I https://cctv.example.go.id
   curl -fsS https://cctv.example.go.id/api/health
   ```

## 8. Backup & restore SQLite

### Prinsip
- Backup utama = **salin file database SQLite** (mis. `cctv.db` di volume `sqlite_data`, atau `prisma/dev.db` untuk native).
- Backup dilakukan saat app & snapshotter berhenti agar konsisten. Simpan `.env` (terutama `CREDENTIAL_ENCRYPTION_KEY`) di secret store terpisah.
- Thumbnail dapat dibuat ulang; sertifikat Caddy dapat diterbitkan ulang; file DB adalah data utama.

### Backup (Docker)

Contoh skrip harian `/usr/local/bin/cctv-backup.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="/opt/portal-cctv"
BACKUP_DIR="/var/backups/portal-cctv"
RETENTION_DAYS=14
TS="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
cd "$PROJECT_DIR"

# Hentikan writer sebentar agar file konsisten, lalu salin file DB.
docker compose stop app snapshotter
docker compose cp app:/app/data/cctv.db "$BACKUP_DIR/cctv_${TS}.db"
docker compose --profile edge start app snapshotter caddy

# Jika ada WAL, simpan juga (biasanya kosong/checkpoint setelah koneksi ditutup):
for ext in wal shm; do
  docker compose cp "app:/app/data/cctv.db-${ext}" "$BACKUP_DIR/cctv_${TS}.db-${ext}" 2>/dev/null || true
done

chmod 600 "$BACKUP_DIR/cctv_${TS}.db"
find "$BACKUP_DIR" -type f -name 'cctv_*.db*' -mtime +"$RETENTION_DAYS" -delete
echo "Backup OK: $BACKUP_DIR/cctv_${TS}.db"
```

Pasang cron harian 02:00 dan salin offsite terenkripsi:

```cron
0 2 * * * root /usr/local/bin/cctv-backup.sh >> /var/log/cctv-backup.log 2>&1
```

Native Windows: hentikan app & snapshotter, lalu:
```powershell
Copy-Item .\prisma\dev.db "D:\backup\cctv_$(Get-Date -Format yyyyMMdd-HHmmss).db"
```

### Restore (Docker)

> Restore menimpa data. Buat backup kondisi saat ini dulu.

```bash
cd /opt/portal-cctv
docker compose stop app snapshotter caddy

# Backup darurat
docker compose cp app:/app/data/cctv.db /var/backups/portal-cctv/pre-restore-$(date +%Y%m%d-%H%M%S).db

# Salin file backup ke volume via container app (pastikan pemilik sesuai)
docker compose cp /var/backups/portal-cctv/cctv_YYYYMMDD-HHMMSS.db app:/app/data/cctv.db

# Hapus file WAL lama agar SQLite tidak membaca state campuran (jika ada)
docker compose exec app sh -c 'rm -f /app/data/cctv.db-wal /app/data/cctv.db-shm' 2>/dev/null || true

docker compose --profile edge up -d
curl -fsS https://cctv.example.go.id/api/health
```

Setelah restore, resync path MediaMTX berjalan otomatis saat app start; cek log `[resync]`.

## 9. Rotasi secret

| Secret | Dampak / prosedur |
|---|---|
| `JWT_SECRET` | Semua sesi tidak valid. Generate baru, update `.env`, recreate app. |
| `CREDENTIAL_ENCRYPTION_KEY` | **Breaking**: kredensial NVR/rtspUrl lama tidak bisa didekripsi. Backup DB dulu; setelah ganti key, buka setiap NVR dan isi ulang password/simpan, lalu cek kamera/thumbnail. |
| `SEED_ADMIN_PASSWORD` | Hanya berpengaruh saat seed. Ganti password admin lewat UI (disarankan). |
| `MEDIAMTX_IMAGE` / `APP_IMAGE` | Pin versi, recreate service, cek `/api/health`. |

## 10. Monitoring & health

Minimal yang dipantau:

1. `GET https://<domain>/api/health` — selalu HTTP 200; monitor **isi JSON** harus `"status":"ok"` dan `"db":"ok"` (periksa DB SQLite bisa diakses).
2. `docker compose ps` — container `app` healthy; `mediamtx`, `snapshotter` running.
3. MediaMTX: `curl -fsS http://127.0.0.1:9997/v3/paths/list` dari server; perhatikan `ready`, `readers`, dan log app `[resync]`.
4. Snapshotter: log JSON `snapshot_saved`, pantau `ffmpeg_missing`, `capture_failed`, `camera_refresh_failed`.
5. Disk & file DB: ukuran `sqlite_data` / `prisma/dev.db`, volume snapshot, disk log.

Batasi log Docker di `/etc/docker/daemon.json`:
```json
{ "log-driver": "json-file", "log-opts": { "max-size": "20m", "max-file": "5" } }
```

## 11. Update & rollback

### Update
```bash
cd /opt/portal-cctv
cp prisma/dev.db /var/backups/portal-cctv/pre-deploy-$(date +%F).db 2>/dev/null || true
# Untuk Docker, backup volume sqlite_data (lihat bagian 8), bukan path host di atas.
docker tag portal-cctv-app:local portal-cctv-app:prev 2>/dev/null || true
docker compose --profile tools --profile edge build
docker compose --profile tools run --rm tools          # bila schema berubah
docker compose --profile edge up -d
curl -fsS https://cctv.example.go.id/api/health
```

### Rollback
- **Aplikasi**: set `APP_IMAGE=portal-cctv-app:prev` (atau tag rilis sebelumnya) lalu `docker compose --profile edge up -d --no-build --force-recreate app snapshotter`.
- **Database SQLite**: kembalikan file DB dari backup pra-deploy saat app/snapshotter berhenti (lihat bagian 8). `prisma db push` tidak otomatis reversible.
- **MediaMTX**: kembalikan `MEDIAMTX_IMAGE`, recreate; resync app akan memulihkan path otomatis.

## 12. Scaling & batas SQLite

- SQLite cocok untuk **satu instance app**. Jangan jalankan dua container app/snapshotter yang menulis file DB yang sama dari host berbeda atau NFS.
- Beban tulis rendah (CRUD, audit log), sedangkan beban baca API bisa dilayani SQLite dengan baik. Bottleneck 200 penonton ada di bandwidth dan MediaMTX (HLS).
- Bila perlu multi-instance/HA/penulisan audit tinggi: migrasikan ke database server seperti PostgreSQL (ubah `provider` Prisma + skema + migrasi data; ini upgrade path yang disengaja).
- Optimasi penonton: gunakan **sub-stream** untuk publik, HLS di belakang CDN bila perlu, dan banyak instance edge MediaMTX untuk skala lebih besar.

## 13. Checklist go-live

- [ ] DNS/domain + HTTPS aktif, 80/443 terbuka.
- [ ] Firewall: hanya 80/tcp, 443/tcp (dan SSH terbatas) terbuka; 8889/tcp+udp, 9997, 8888, 8554 tertutup dari publik.
- [ ] `.env` permission 600; `JWT_SECRET`, `CREDENTIAL_ENCRYPTION_KEY`, password admin kuat; `SEED_DEMO=false`.
- [ ] `MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS` opsional (hanya bila config WebRTC MediaMTX dipakai manual; UI/app memakai HLS).
- [ ] `MEDIAMTX_IMAGE` dan `APP_IMAGE` di-pin.
- [ ] `/api/health` → `"status":"ok"`, `"db":"ok"`; `docker compose ps` sehat.
- [ ] `/` redirect ke `/cctv`; halaman publik `/cctv` + HLS same-origin diuji dari jaringan luar (HP/data seluler); login admin di `/auth` berhasil; data legacy terimpor.
- [ ] SQLite backup harian berjalan + offsite; restore pernah diuji.
- [ ] Log `[resync]` bersih; monitoring disk, TLS, uptime aktif.
- [ ] Password admin default sudah diganti.
