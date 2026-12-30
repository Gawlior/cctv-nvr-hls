# Panduan Setup Windows — Portal CCTV Publik (SQLite, tanpa Docker)

Portal ini berjalan **native di Windows**: Node.js + SQLite (file DB, tanpa server database) + MediaMTX + ffmpeg (opsional untuk snapshotter; endpoint thumbnail publik sudah dihapus). Docker **tidak diperlukan**.

## 0. Ringkasan komponen

| Komponen | Wajib? | Fungsi | Port |
|---|---|---|---|
| Node.js 22+ | Wajib | Menjalankan Next.js & script | 3000 (app) |
| SQLite | Wajib (tanpa install) | Database file `prisma/dev.db` | — |
| MediaMTX | Wajib untuk streaming | RTSP → HLS (proxy app; config WebRTC dipertahankan, tidak dipakai UI) | 8889/tcp+udp (loopback), 9997, 8888 |
| ffmpeg | Opsional | Snapshotter (endpoint thumbnail publik sudah dihapus) | — |
| Caddy | Opsional | HTTPS/reverse proxy | 80/443 |

Tidak ada database server, tidak ada port 3306, tidak ada Docker.

## 1. Instal prasyarat

Buka PowerShell baru (setelah install, tutup & buka ulang PowerShell agar PATH ter-refresh):

```powershell
winget install --id OpenJS.NodeJS.LTS -e
winget install --id bluenviron.mediamtx -e
winget install --id Gyan.FFmpeg -e
```

Cek:

```powershell
node -v          # v22 atau lebih baru (v26 LTS juga OK)
npm -v
mediamtx --version
ffmpeg -version
```

> **Kalau `mediamtx` / `ffmpeg` tidak dikenali di PATH:** winget menyimpannya di folder paket. Cari path lengkapnya:
> ```powershell
> Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter mediamtx.exe | Select-Object -ExpandProperty FullName
> Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter ffmpeg.exe | Select-Object -ExpandProperty FullName
> ```
> Gunakan path lengkap tersebut (atau tambahkan foldernya ke PATH / salin ke `.tools\`).

## 2. Siapkan `.env` dan dependency

Dari root proyek:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
```

Script akan:
1. Cek Node 22+ dan npm (ffmpeg hanya dicek opsional).
2. Membuat `.env` dari `.env.example` **hanya jika belum ada**, lalu mengisi `JWT_SECRET` dan `CREDENTIAL_ENCRYPTION_KEY` acak. **`.env` yang sudah ada tidak ditimpa.**
3. `npm install` → `prisma generate` → `prisma db push` (membuat `prisma/dev.db`) → `npm run db:seed`.

Isi `.env` yang penting:

```dotenv
DATABASE_URL="file:./dev.db"
JWT_SECRET="<acak minimal 32 karakter>"
CREDENTIAL_ENCRYPTION_KEY="<base64 32 byte>"
SEED_ADMIN_EMAIL="admin@example.com"
SEED_ADMIN_PASSWORD="admin12345"
SEED_DEMO="true"
```

Generate manual bila perlu:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"  # JWT_SECRET
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"  # CREDENTIAL_ENCRYPTION_KEY
```

- `CREDENTIAL_ENCRYPTION_KEY` **wajib** base64 32 byte (atau hex 64 karakter). Tidak ada fallback.
- Di production, `JWT_SECRET` tidak boleh placeholder; seed menolak password admin default/pendek dan `SEED_DEMO=true`.

## 3. Jalankan (native)

**Terminal 1 — MediaMTX (config native, semua listener loopback):**

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-mediamtx.ps1
```

Wrapper ini otomatis mencari `mediamtx.exe` di PATH atau folder paket winget. Alternatif manual:

```powershell
mediamtx .\infra\mediamtx\mediamtx.yml
# Jika belum di PATH, pakai path lengkap:
# & "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\bluenviron.mediamtx_Microsoft.Winget.Source_8wekyb3d8bbwe\mediamtx.exe" .\infra\mediamtx\mediamtx.yml
```

**Terminal 2 — aplikasi:**

```powershell
npm run dev
```

Impor data legacy untuk halaman `/cctv` **opsional** (hanya bila punya dump MySQL lama). Dump SQL lama sudah dihapus dari repo; path dump wajib diberikan sebagai argumen. `LegacyCctv` hanya menyimpan 18 kamera yang punya slug portal (12 kamera lama tanpa slug dihapus):

```powershell
npx tsx scripts\import-legacy-cctv.ts C:\path\ke\dump-lama.sql
```

Buka:
- Portal publik: <http://localhost:3000> → redirect ke <http://localhost:3000/cctv> (HLS + status same-origin, tanpa CORS)
- Login operator/admin: <http://localhost:3000/auth> (`/admin/login` redirect ke `/auth`; tanpa sesi admin diarahkan ke `/auth`; setelah login → `/admin/*`)
- Panel admin (tema terang): Dashboard Monitoring (`/admin`), Daftar CCTV (`/admin/legacy-cctv`), Live CCTV (`/admin/live`), Group Wilayah (`/admin/groups`), WiFi Gratis (`/admin/wifi`), Kamera (`/admin/cameras`), NVR (`/admin/nvrs`), Pengaturan (`/admin/settings`), Profile Perusahaan (`/admin/profile`), User Management (`/admin/users`), Audit (`/admin/audit`).
- Kredensial awal: `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` di `.env` (default `admin@example.com` / `admin12345`) — **ganti sebelum produksi** (menu User Management).

**Terminal 3 (opsional) — thumbnail:**

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-snapshotter.ps1
```

Wrapper ini mencari `ffmpeg.exe` di PATH atau folder paket winget dan set `FFMPEG_PATH` otomatis. Alternatif manual:

```powershell
$env:FFMPEG_PATH = "C:\path\ke\ffmpeg.exe"
npx tsx scripts\snapshotter.ts
```

Tanpa snapshotter, portal dan streaming tetap jalan (endpoint thumbnail publik Next sudah dihapus).

## 4. Cek cepat

```powershell
# 1. Aplikasi + DB SQLite
Invoke-RestMethod http://localhost:3000/api/health
# Harus: status = "ok", db = "ok"

# 2. MediaMTX Control API
Invoke-RestMethod http://127.0.0.1:9997/v3/paths/list

# 3. File SQLite
Get-Item .\prisma\dev.db | Select-Object FullName, Length, LastWriteTime
```

Setelah login, buka menu **NVR** → tambah NVR (host/user/password/brand) → **Test Koneksi** (sekarang benar-benar login RTSP; gagal 401 berarti username/password/brand salah) → **Scan** untuk auto-detect channel kamera 1–N lalu impor sekaligus. Kamera juga bisa ditambah manual di menu **Kamera**. Backend otomatis membentuk URL RTSP dan mendaftarkan path ke MediaMTX. Data legacy (grup, daftar CCTV, WiFi, pengaturan, profil) dikelola lewat menu **Group Wilayah**, **Daftar CCTV**, **WiFi Gratis**, **Pengaturan**, **Profile Perusahaan**; menu **Live CCTV** memutar stream langsung di admin.

## 5. HLS / WebRTC

- Halaman `/cctv` dan `/admin/live` (live CCTV langsung di admin, modal player HLS) memutar HLS fMP4 **same-origin** lewat proxy app (`/api/public/stream/<slug>/hls`) dan polling status same-origin (`/api/public/streams/status`), jadi jalan di `http://localhost:3000/cctv` maupun domain publik tanpa CORS.
- Config native MediaMTX (HTTP `8889/tcp`, HLS `8888`, API `9997` loopback; ICE UDP `0.0.0.0:8889`) tidak dihapus, tetapi UI/app **tidak memakai WebRTC**; endpoint proxy WebRTC sudah dihapus. Firewall UDP 8889 tidak diperlukan untuk UI.
- **Akses internet via Cloudflare Tunnel:** UDP tidak bisa lewat tunnel; semua host memakai HLS lewat proxy app. Pastikan sub-stream NVR memakai **H.264** agar kompatibel di semua perangkat (H.265 hanya jalan di perangkat yang mendukung HEVC).
- Akses LAN (perangkat lain di Wi-Fi yang sama): buka `http://<IP_LAN_PC>:3000/cctv`; stream tetap lewat HLS proxy app di port 3000.

## 6. Docker (opsional, tidak diperlukan)

Kalau suatu saat mau pakai Docker Desktop + WSL2 (database tetap SQLite di volume):

```powershell
$env:COMPOSE_FILE = "docker-compose.yml;docker-compose.windows.yml"
docker compose --profile tools --profile edge build
docker compose --profile tools run --rm tools                      # prisma db push
docker compose --profile tools run --rm tools npx tsx prisma/seed.ts
docker compose --profile edge up -d
```

Di Docker Desktop: publish `8889/udp` dan isi `MEDIAMTX_WEBRTC_ADDITIONAL_HOSTS` dengan IP LAN mesin di `.env` (bukan `127.0.0.1` / IP container).

## 7. Troubleshooting

### `node` / `npm` / `mediamtx` / `ffmpeg` tidak dikenali
- Buka PowerShell **baru** setelah install.
- Node biasanya di `C:\Program Files\nodejs`; tambahkan ke PATH atau panggil full path.
- MediaMTX/ffmpeg: pakai path lengkap hasil pencarian di bagian 1, atau tambahkan foldernya ke PATH.

### Error `CREDENTIAL_ENCRYPTION_KEY tidak valid` / `JWT_SECRET`
- Pastikan `.env` berisi base64 32 byte untuk encryption key dan JWT minimal 32 karakter acak (lihat bagian 2). Hapus placeholder.

### Port 3000 dipakai
```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
npm run dev -- -p 3001
```
Sesuaikan `NEXT_PUBLIC_APP_URL` bila perlu.

### MediaMTX tidak bisa dihubungi / stream 502
```powershell
Invoke-RestMethod http://127.0.0.1:9997/v3/paths/list
```
Pastikan terminal MediaMTX masih jalan dan YAML valid. Path kamera bersifat in-memory: aplikasi otomatis melakukan **resync** saat startup dan tiap ±60 detik (lihat log `[resync]`).

### Snapshotter / thumbnail
- Endpoint thumbnail publik sudah dihapus; snapshotter bersifat opsional.
- Pastikan `ffmpeg -version` jalan atau set `$env:FFMPEG_PATH`.
- Snapshotter hanya mengambil dari kamera aktif; NVR/RTSP harus bisa dijangkau dari PC ini.
- File muncul di `.\snapshots\<cameraId>.jpg`.

### SQLite terkunci / `database is locked`
- Jalankan **satu instance** aplikasi dan satu snapshotter pada file DB yang sama.
- Jangan taruh `prisma/dev.db` di folder jaringan/OneDrive.
- Backup dilakukan saat aplikasi berhenti (lihat `docs/ops/RUNBOOK.md`).

### Lupa password admin / mau reset
Hentikan aplikasi, hapus `prisma/dev.db`, jalankan ulang `npx prisma db push` + `npm run db:seed` (data lama hilang), atau ubah lewat menu **Manajemen User** bila masih ada admin lain.
