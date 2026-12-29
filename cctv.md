# PRD — Portal CCTV Publik

| Field | Value |
|---|---|
| **Nama Produk** | Portal CCTV Publik |
| **Versi Dokumen** | 1.0 |
| **Status** | Draft |
| **Tanggal** | 2026-12-29 |
| **Referensi** | https://cctv.jogjakota.go.id/ |
| **Owner** | _(isi nama tim/PO)_ |

---

## 1. Latar Belakang

Pemerintah daerah / instansi membutuhkan portal publik untuk menampilkan stream CCTV dari kamera-kamera di titik strategis (jalan, simpang, fasilitas publik) yang dapat diakses masyarakat melalui browser **tanpa plugin**, dengan **latensi rendah** (sub-detik), dan **stabil** meskipun diakses banyak pengguna secara bersamaan.

Situs referensi `cctv.jogjakota.go.id` menggunakan pendekatan:
- Kamera → **NVR** (sumber RTSP per channel)
- **MediaMTX** sebagai media server (RTSP → WebRTC + HLS fallback)
- Backend + Frontend web untuk manajemen kamera, peta interaktif, dan player

Portal ini akan dibangun dengan arsitektur serupa.

---

## 2. Tujuan & Sasaran

### 2.1 Tujuan Bisnis
- Menyediakan akses publik ke CCTV kota secara transparan dan real-time.
- Meningkatkan kepercayaan publik terhadap layanan keamanan & ketertiban.
- Menjadi kanal informasi insiden (kemacetan, banjir, kecelakaan) berbasis visual.

### 2.2 Sasaran Teknis (Success Metrics)
| Metrik | Target |
|---|---|
| Latensi stream (WebRTC) | < 1 detik (ideal 0.3–0.5 s) |
| Waktu muat halaman awal | < 3 detik |
| Uptime layanan | ≥ 99.5% per bulan |
| Jumlah penonton konkuren | ≥ 200 (dengan 1 server MediaMTX) |
| Browser didukung | Chrome, Firefox, Safari, Edge (2 versi terakhir) |

---

## 3. Pengguna & Persona

| Persona | Deskripsi | Kebutuhan Utama |
|---|---|---|
| **Warga / Publik** | Pengunjung umum portal | Melihat kondisi lalu lintas/area publik, tanpa login |
| **Operator CCTV** | Petugas yang mengelola kamera | Menambah/mengubah/menonaktifkan kamera, memantau status stream |
| **Admin Sistem** | Pengelola infrastruktur | Manajemen user, konfigurasi NVR, monitoring server |
| **Instansi Terkait** | BPBD, Dishub, Polres | Akses ke kamera tertentu (opsional, butuh login) |

---

## 4. Ruang Lingkup

### 4.1 In Scope (MVP)
- Manajemen data kamera (CRUD) yang terhubung ke **NVR via RTSP**.
- Streaming video ke browser via **WebRTC** (prioritas) + **HLS** (fallback).
- Peta interaktif dengan penanda lokasi kamera.
- Halaman detail kamera (single view) dan grid multi-kamera.
- Klasifikasi kamera: **publik** (tanpa login) dan **privat** (butuh login).
- Autentikasi admin/operator (JWT).
- Dashboard monitoring status stream (online/offline).
- Thumbnail snapshot kamera untuk pratinjau.

### 4.2 Out of Scope (Fase Berikutnya)
- Rekaman & playback (DVR/NVR playback via web).
- Deteksi objek / AI analytics (people counting, ANPR).
- Fitur PTZ control dari web.
- Notifikasi/alert otomatis (misal: kamera offline → email/Telegram).
- Mobile app native (Android/iOS).
- Multi-tenant (beberapa instansi dalam satu portal).

---

## 5. Arsitektur Sistem

### 5.1 Diagram Komponen

```
┌─────────────┐    RTSP     ┌─────────────┐   RTSP/ch   ┌──────────────┐
│  Kamera IP  │────────────►│     NVR     │────────────►│   MediaMTX   │
│ (Hik/Dahua) │             │  (16–32ch)  │             │ (media server)│
└─────────────┘             └─────────────┘             └──────┬───────┘
                                                                │ WebRTC (WHEP)
                                                                │ HLS (fallback)
                                                                ▼
┌─────────────┐   HTTPS     ┌──────────────────────┐   proxy   ┌──────┐
│   Browser   │◄───────────►│  Backend (Next.js)   │◄─────────►│Media │
│  (React)    │             │  + Prisma + SQLite   │           │MTX   │
└─────────────┘             └──────────────────────┘           └──────┘
                                      │
                                      ▼
                              ┌──────────────┐
                              │   SQLite     │
                              └──────────────┘
```

### 5.2 Alur Data
1. Kamera mengirim RTSP ke NVR.
2. NVR menyediakan **satu URL RTSP per channel** (mis. `rtsp://nvr:554/cam/realmonitor?channel=1&subtype=1`).
3. **MediaMTX** menarik stream dari NVR (on-demand) dan meneruskannya sebagai **WebRTC** (port 8889) dan **HLS** (port 8888).
4. **Backend** menyimpan metadata kamera dan menyajikan API + proxy ke MediaMTX.
5. **Frontend** memutar stream menggunakan WebRTC player (WHEP), fallback ke HLS.js.

### 5.3 Prinsip Keamanan Jaringan
- MediaMTX **tidak** diekspos langsung ke publik; hanya listen di `127.0.0.1`.
- Backend yang melakukan **proxy** & **autentikasi**.
- Koneksi ke NVR melalui **VPN (WireGuard/Tailscale)** jika server di cloud.

---

## 6. Kebutuhan Fungsional

### 6.1 Modul Publik (Tanpa Login)

| ID | Fitur | Deskripsi | Prioritas |
|---|---|---|---|
| F-PUB-01 | Halaman Beranda | Menampilkan peta/daftar kamera publik | Must |
| F-PUB-02 | Peta Interaktif | Marker kamera di peta (Leaflet/Mapbox), klik → buka stream | Must |
| F-PUB-03 | Grid Multi-Kamera | Tampilkan 4/9/16 kamera sekaligus (sub-stream) | Must |
| F-PUB-04 | Single View Kamera | Fokus satu kamera, kualitas main stream | Must |
| F-PUB-05 | Player WebRTC | Latensi < 1 detik, auto-fallback ke HLS | Must |
| F-PUB-06 | Thumbnail Pratinjau | Snapshot terakhir kamera (refresh tiap 30–60 dtk) | Should |
| F-PUB-07 | Pencarian & Filter | Cari kamera berdasarkan nama/lokasi/kategori | Should |
| F-PUB-08 | Indikator Status | Online/Offline/Loading pada tiap kamera | Must |
| F-PUB-09 | Responsif Mobile | Layout adaptif untuk ponsel & tablet | Must |
| F-PUB-10 | Watermark Dinamis | Overlay IP + timestamp pada video | Could |

### 6.2 Modul Operator (Login)

| ID | Fitur | Deskripsi | Prioritas |
|---|---|---|---|
| F-OP-01 | Login / Logout | Autentikasi JWT, role-based (admin/operator) | Must |
| F-OP-02 | Manajemen Kamera (CRUD) | Tambah/edit/hapus kamera: nama, URL RTSP, lokasi (lat/lng), kategori, status publik | Must |
| F-OP-03 | Pemetaan Channel NVR | UI untuk memetakan NVR channel → path MediaMTX | Must |
| F-OP-04 | Pilih Stream Type | Main vs sub-stream per kamera (untuk hemat bandwidth) | Must |
| F-OP-05 | Monitoring Status | Dashboard status online/offline & bandwidth | Should |
| F-OP-06 | Manajemen User | CRUD user, reset password, role | Should |
| F-OP-07 | Log Akses | Audit log login, perubahan kamera | Could |

### 6.3 Modul Sistem

| ID | Fitur | Deskripsi | Prioritas |
|---|---|---|---|
| F-SYS-01 | Health Check | Endpoint `/health` untuk cek status backend & MediaMTX | Must |
| F-SYS-02 | Auto-reconnect | MediaMTX reconnect otomatis ke NVR jika putus | Must |
| F-SYS-03 | Source On-Demand | Stream hanya dibuka saat ada penonton | Must |
| F-SYS-04 | Rate Limiting | Batasi request per IP untuk API publik | Should |
| F-SYS-05 | Logging | Structured log (JSON) untuk backend & MediaMTX | Should |

---

## 7. Kebutuhan Non-Fungsional

### 7.1 Performa
- Latensi WebRTC < 1 detik (target 0.3–0.5 s).
- 200 penonton konkuren pada 1 instance MediaMTX (CPU 4 core, RAM 8 GB).
- Halaman awal < 3 detik pada koneksi 10 Mbps.
- Snapshot thumbnail di-cache minimal 30 detik.

### 7.2 Skalabilitas
- Arsitektur siap **horizontal scaling**: MediaMTX bisa di-scale, backend stateless (kecuali session).
- Konfigurasi `sourceOnDemand` untuk menghemat koneksi ke NVR.
- Batas koneksi NVR: gunakan **sub-stream** untuk grid, **main stream** hanya untuk single view.

### 7.3 Keandalan
- Uptime ≥ 99.5%/bulan.
- Auto-reconnect ke NVR maksimal 5 detik setelah putus.
- Graceful degradation: jika WebRTC gagal, otomatis fallback ke HLS.

### 7.4 Keamanan
- Semua komunikasi HTTPS (TLS 1.2+).
- Kredensial NVR disimpan **terenkripsi** di database (AES-256 / secret manager).
- MediaMTX listen di loopback saja; akses via backend proxy.
- Rate limiting & CORS whitelist pada API publik.
- JWT dengan expiry ≤ 24 jam untuk operator.
- Password user di-hash dengan bcrypt/argon2.

### 7.5 Kompatibilitas
- Browser: Chrome, Firefox, Safari, Edge (2 versi terakhir).
- Perangkat: desktop, tablet, ponsel (iOS/Android).
- Fallback HLS untuk browser tanpa WebRTC (mis. Safari lama).

### 7.6 Observability
- Metrics: jumlah koneksi aktif, bandwidth, error rate.
- Log terpusat (Loki / ELK / file JSON).
- Alert: kamera offline > 5 menit → notifikasi (opsional fase 2).

---

## 8. Stack Teknologi

| Layer | Teknologi | Alasan |
|---|---|---|
| **Media Server** | **MediaMTX** (Go) | Ringan, zero-dependency, RTSP→WebRTC/HLS sekaligus |
| **Alternatif Media Server** | go2rtc | Fallback jika butuh multi-protocol (HomeKit, dll) |
| **Backend** | **Next.js 14 (TypeScript)** + Prisma | SSR + API routes, ekosistem besar |
| **Database** | **SQLite** (single instance) | Zero-setup, file-based; cocok untuk MVP/portal satu server |
| **Frontend** | **React** + Tailwind + Leaflet/Mapbox | Peta interaktif ringan |
| **Player** | WebRTC WHEP + **HLS.js** (fallback) | Latensi rendah + kompatibilitas |
| **Auth** | JWT (NextAuth / jose) | Stateless, mudah di-scale |
| **Deployment** | Docker Compose → VPS / K8s | Fleksibel |
| **Reverse Proxy** | Nginx / Caddy | TLS, proxy ke backend & MediaMTX |
| **VPN** | WireGuard / Tailscale | Koneksi aman ke NVR |
| **Snapshot** | ffmpeg (cron) | Generate thumbnail berkala |

---

## 9. Data Model (Ringkas)

```prisma
model Camera {
  id          String   @id @default(cuid())
  name        String
  description String?
  nvrId       String
  channel     Int      // nomor channel di NVR
  streamType  String   @default("sub") // "main" | "sub"
  rtspUrl     String   // URL lengkap (dienkripsi saat disimpan)
  latitude    Float?
  longitude   Float?
  category    String?  // "lalu-lintas" | "fasilitas" | "lain"
  isPublic    Boolean  @default(true)
  isActive    Boolean  @default(true)
  thumbnailUrl String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  nvr         Nvr      @relation(fields: [nvrId], references: [id])
}

model Nvr {
  id        String   @id @default(cuid())
  name      String
  host      String
  port      Int      @default(554)
  username  String
  password  String   // terenkripsi
  brand     String   // "dahua" | "hikvision" | "generic"
  cameras   Camera[]
}

model User {
  id        String   @id @default(cuid())
  email     String   @unique
  password  String   // bcrypt hash
  role      String   @default("operator") // "admin" | "operator"
  createdAt DateTime @default(now())
}

model AccessLog {
  id        String   @id @default(cuid())
  userId    String?
  ip        String
  action    String
  resource  String?
  createdAt DateTime @default(now())
}
```

---

## 10. Desain API (Ringkas)

### 10.1 Publik
| Method | Endpoint | Deskripsi |
|---|---|---|
| GET | `/api/public/cameras` | Daftar kamera publik (filter: kategori, status) |
| GET | `/api/public/cameras/:id` | Detail satu kamera (termasuk URL stream) |
| GET | `/api/public/cameras/:id/thumbnail` | Snapshot terakhir (cached) |
| GET | `/api/public/stream/:id` | Proxy WebRTC signaling (WHEP) |
| GET | `/api/public/stream/:id/hls` | Proxy HLS playlist (fallback) |

### 10.2 Operator (JWT)
| Method | Endpoint | Deskripsi |
|---|---|---|
| POST | `/api/auth/login` | Login, return JWT |
| GET | `/api/cameras` | List semua kamera (termasuk privat) |
| POST | `/api/cameras` | Tambah kamera |
| PUT | `/api/cameras/:id` | Update kamera |
| DELETE | `/api/cameras/:id` | Hapus kamera |
| GET | `/api/nvrs` | List NVR |
| POST | `/api/nvrs` | Tambah NVR (dengan test koneksi RTSP) |
| GET | `/api/health/streams` | Status semua stream (dari MediaMTX API) |

---

## 11. Konfigurasi MediaMTX (Contoh)

```yaml
# mediamtx.yml — bagian penting
api: yes
apiAddress: 127.0.0.1:9997

rtspAddress: 127.0.0.1:8554
webrtcAddress: 127.0.0.1:8889
hlsAddress: 127.0.0.1:8888

paths:
  # Path dibuat dinamis oleh backend via API MediaMTX,
  # atau di-generate dari konfigurasi NVR.
  cam_1:
    source: rtsp://admin:PASSWORD@192.168.1.100:554/cam/realmonitor?channel=1&subtype=1
    sourceOnDemand: yes
    rtspTransport: tcp
  cam_2:
    source: rtsp://admin:PASSWORD@192.168.1.100:554/cam/realmonitor?channel=2&subtype=1
    sourceOnDemand: yes
    rtspTransport: tcp
```

> **Catatan**: Kredensial NVR di YAML idealnya di-generate oleh backend dari database (tidak hardcode). MediaMTX mendukung API `PATCH /v2/paths/add/...` untuk konfigurasi dinamis.

---

## 12. Rencana Rilis (Milestone)

| Fase | Durasi | Deliverable |
|---|---|---|
| **M0 — Setup** | 1 minggu | Server, Docker, MediaMTX, test RTSP dari NVR via VLC |
| **M1 — Core Streaming** | 2 minggu | MediaMTX + 1 kamera NVR → WebRTC di browser |
| **M2 — Backend & DB** | 2 minggu | CRUD kamera, auth, API publik |
| **M3 — Frontend MVP** | 2 minggu | Peta, grid, single view, WebRTC player + fallback HLS |
| **M4 — Hardening** | 1 minggu | Rate limit, HTTPS, monitoring, thumbnail cron |
| **M5 — Soft Launch** | 1 minggu | UAT dengan 20–50 pengguna, tuning NVR connection limit |
| **M6 — Publik** | — | Rilis ke publik, announcement |

Total estimasi: **~9 minggu** (1 dev fullstack + 1 infra, parallel).

---

## 13. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| NVR menolak banyak koneksi RTSP dari 1 IP | Stream gagal | `sourceOnDemand: yes`, gunakan sub-stream, atur limit di NVR, whitelist IP server |
| Bandwidth server habis (200 penonton) | Lag/buffering | Sub-stream default, WebRTC efisien, CDN opsional, kuota per sesi |
| NAT / firewall antara server & NVR | Tidak bisa connect | VPN WireGuard/Tailscale, port forwarding + IP whitelist |
| Browser tidak dukung WebRTC (kasus langka) | Tidak bisa nonton | Fallback HLS.js otomatis |
| Kredensial NVR bocor | Keamanan | Enkripsi di DB, secret manager, rotate password, tidak expose MediaMTX |
| Kamera / NVR offline | Konten kosong | Indikator status, auto-reconnect, alert operator |
| Latensi tinggi karena jaringan | UX buruk | Fiber optik, TCP transport, monitor RTT |

---

## 14. Pertanyaan Terbuka

1. Berapa jumlah kamera total dan NVR yang akan terhubung? (mempengaruhi sizing)
2. Apakah perlu **autentikasi untuk kamera tertentu** (mis. kamera internal)?
3. Apakah ada kebutuhan **watermark** atau **anti-screenshot**?
4. Infrastruktur: server on-premise (LAN yang sama dengan NVR) atau cloud?
5. SLA uptime yang diminta? (99.5%? 99.9%?)
6. Apakah perlu **rekaman** (playback) di fase berikutnya?
7. Bahasa & lokalisasi: hanya Indonesia atau multi-bahasa?
8. Siapa yang bertanggung jawab atas **operasional NVR** (instansi lain?) — perlu MoU akses?

---

## 15. Lampiran

### 15.1 Referensi
- WebRTC API: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API
- MediaMTX: https://github.com/bluenviron/mediamtx
- Contoh proyek: `mochlisin/cctv-monitoring`, `cevimaulana24/cctv`
- Referensi produk: https://cctv.jogjakota.go.id/

### 15.2 Format URL RTSP NVR (Referensi Cepat)
| Merek | Format |
|---|---|
| Dahua | `rtsp://user:pass@IP:554/cam/realmonitor?channel=N&subtype=0` (main) / `1` (sub) |
| Hikvision | `rtsp://user:pass@IP:554/Streaming/channels/N01` (main) / `N02` (sub) |
| Hanwha | `rtsp://IP:port/LiveChannel/N-1/media.smp/profile=2` (N mulai 1, URL mulai 0) |
| Generik | `rtsp://user:pass@IP:554/chID=N&streamType=main` |

### 15.3 Checklist Go-Live
- [ ] Semua kamera publik terdaftar & status online
- [ ] MediaMTX hanya listen di loopback
- [ ] HTTPS aktif (Let's Encrypt / sertifikat internal)
- [ ] Rate limiting aktif (mis. 60 req/menit per IP)
- [ ] Backup database harian
- [ ] Monitoring (uptime + resource) aktif
- [ ] Dokumentasi operator (cara tambah kamera) tersedia
- [ ] UAT lulus (200 penonton konkuren)
- [ ] Rencana rollback / incident response