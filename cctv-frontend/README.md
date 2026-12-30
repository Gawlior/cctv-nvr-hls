# Panduan Frontend CCTV (`cctv-frontend`)

Folder ini adalah salinan frontend PHP lama (CodeIgniter 3) yang dipasang di
`https://cctv.saranganvision.com/cctv`. Tugasnya hanya menampilkan peta, daftar
kamera, dan memutar video dari portal baru (`https://cctv.saranganvision.my.id`)
memakai pemutar HLS di browser.

> **Status terbaru:** portal Next sekarang menyajikan tampilan **`/cctv` versi 1:1** dari view PHP lama dengan aset dari `public/cctv/assets/` dan data legacy SQLite (impor via `npx tsx scripts/import-legacy-cctv.ts`). Tampilan Next `/cctv` memakai HLS same-origin relatif `/api/public/stream/<slug>/hls` + status same-origin `/api/public/streams/status` sehingga tanpa CORS. Folder `cctv-frontend/` tetap disimpan sebagai arsip sumber 1:1 + file PHP; langkah hosting PHP di bawah **opsional** dan tetap valid bila masih dipakai. Endpoint publik Next lama (termasuk `/api/public/cameras*`) sudah dihapus.

> Sebelumnya folder ini bernama `cctv`. Nama di hosting dan URL `/cctv` tidak
> berubah; hanya nama folder lokal yang diganti.

## 1. Bagian penting di folder ini

| Lokasi | Isi |
|---|---|
| `application/controllers/Display.php` | Mengambil daftar kamera dari database dan menyusun URL stream untuk halaman publik. |
| `application/views/display/index_live_v2.php` | Halaman publik yang dipakai (`/cctv`): peta, daftar kamera, modal video, dan pemutar HLS. |
| `application/views/display/index_leaflet.php` | Halaman lama, tidak dipakai controller. Tidak ikut diubah. |
| `application/config/database.php` | Kredensial database hosting. **Jangan di-commit atau dibagikan.** |
| `srg_cctv_app.sql` | Dump SQL lama berisi data produksi. **Jangan di-commit atau dibagikan.** |
| `assets/vendor/` | Library pihak ketiga (CKFinder/AWS SDK, ±68 MB). Tidak ikut di-commit. |

## 2. Perubahan yang sudah diterapkan (dan alasannya)

### 2.1 `Display.php` — URL stream dirapikan sebelum dikirim ke browser

Yang ditambahkan:

- Method `resolve_stream_url($domain, $dir)`:
  - kalau `url_directory` sudah berupa URL lengkap `http://` atau `https://`, dipakai langsung;
  - kalau relatif, digabung menjadi `nm_domain + '/' + url_directory`;
  - backslash `\` pada `url_directory` dinormalkan menjadi `/` (data DB lama id 30 berisi `\stream19\file.m3u8`);
  - hasil yang bukan `http(s)://` (misalnya `file:///`, path Windows `C:\...`, atau kosong) dianggap tidak valid dan mengembalikan string kosong.
- Semua perulangan yang membentuk URL (`index()` dan dua method lain) memakai method itu, lalu melewati kamera yang URL-nya kosong (`if ($url === '') { continue; }`).

Alasan:

- Data lama di DB hosting masih campur: ada alamat portal lama, URL lengkap, dan sisa `file:///`.
- Tanpa dirapikan, browser menerima URL kotor dan muncul error `Security Error ... file:///`, kamera tidak mau tampil.
- Data kotor disaring di server, jadi tidak pernah sampai ke browser.

### 2.2 `index_live_v2.php` — pemutar HLS dibuat lebih sabar dan aman

Yang diubah pada `startCctvStream(url)`:

| Sebelum | Sesudah | Alasan |
|---|---|---|
| `lowLatencyMode: true` (LL-HLS) | `lowLatencyMode: false` (HLS biasa, segmen fMP4) | LL-HLS mengirim banyak request kecil yang saling menunggu. Lewat Cloudflare Tunnel ini lambat dan mudah gagal, sehingga video terlihat berputar lama. HLS biasa jauh lebih stabil. |
| Timeout mulai 15 detik | 30 detik | Stream diambil on-demand dari NVR: tarik RTSP, buat segmen pertama, lalu lewat tunnel. 15 detik sering tidak cukup. |
| Timeout muat 12 detik, retry 1 | Timeout muat 25 detik, retry 2 | Memberi kesempatan kedua saat jaringan sedang lambat, tanpa menunggu selamanya. |
| Tanpa penjaga | `streamSeq` | Saat pengguna berpindah kamera, kejadian dari pemutar lama bisa menimpa status pemutar baru. Nomor urut mencegah itu. |
| Tanpa validasi URL | URL wajib `http(s)://` | `file:///` atau alamat aneh langsung ditolak dengan pesan jelas, tidak diteruskan ke hls.js. |
| Error fatal langsung diam | Tampil overlay error + tombol coba lagi | Pengguna tahu kamera bermasalah, dan tidak terjadi percobaan berulang tanpa henti. |

Perilaku sekarang: kamera dibuka → status "Menghubungkan..." → segmen pertama
masuk → status live. Kalau browser tidak mendukung hls.js tetapi mendukung HLS
native (Safari), URL diputar langsung oleh browser.

### 2.3 Status kamera realtime (online/offline) di `index_live_v2.php`

- Endpoint: `GET <origin-portal>/api/public/streams/status` (CORS aktif). Origin diambil dari URL stream masing-masing kamera (`new URL(url).origin`), tidak di-hardcode. `cameraId`/slug diambil dari pola URL `.../api/public/stream/<cameraId-atau-slug>/hls`.
- Respons: envelope `{ data: { ts: number|null, stale: boolean, items: { "<cameraId-atau-slug>": "online"|"offline"|"unknown" } } }`; kode polling meng-unwrap `body.data`, dan `items` memuat alias `slug` (kunci = slug) sehingga URL slug ikut terbaca.
- Polling tiap **5000 ms**, dijeda saat tab tidak aktif (`document.hidden`), `fetch` dibatalkan otomatis setelah **4000 ms** (`AbortController`).
- Jika fetch gagal / rate-limit / timeout: status terakhir dipertahankan (tidak semua jadi offline). Sebelum data pertama ada, status = `unknown`.
- Warna status: **hijau** = online, **merah** = offline, **abu-abu** = unknown. Kelas CSS: `cam-status-online`, `cam-status-offline`, `cam-status-unknown`.
- Ditampilkan di:
  - daftar kamera: titik `.cam-dot` di pojok ikon `.point-icon`;
  - marker peta: titik `.marker-status-dot` di marker + gambar diredupkan bila offline (marker aktif tetap utuh);
  - header modal kamera: badge `.cam-status-badge` ("Kamera Online / Offline / Unknown").
- Kode polling ada di `../docs/php-integration/snippets/index_live_v2.statusPolling.js`.
- **Catatan:** fitur ini butuh backend portal (`/api/public/streams/status`) berjalan dan origin frontend ada di `CORS_ALLOWED_ORIGINS`. Tanpa itu semua kamera tetap `unknown` (abu-abu), pemutar video tidak terpengaruh.

## 3. Cara stream bekerja

1. Controller membaca kamera milik cabang yang aktif (`id_cabang`). Hanya kamera dengan `stts = 1` yang ditampilkan.
2. URL dibentuk dari `domain.nm` + `cctv.url_directory`, misalnya:
   `https://cctv.saranganvision.my.id` + `/api/public/stream/<cameraId>/hls`.
3. Browser memuat master HLS dari portal, lalu hls.js mengambil playlist dan segmen video.
4. Portal mengizinkan origin `https://cctv.saranganvision.com` lewat env `CORS_ALLOWED_ORIGINS` (tanpa `*`).

## 4. Yang perlu diatur di hosting (opsional — bila masih memakai hosting PHP lama)

> Alternatif tanpa hosting: pakai halaman Next `/cctv` (1:1) yang sudah same-origin.

1. Backup dulu file dan database hosting.
2. Timpa dua file yang berubah di hosting:
   - `application/controllers/Display.php`
   - `application/views/display/index_live_v2.php`
3. Jangan upload `application/config/database.php` dari folder ini; pakai file yang sudah ada di hosting.
4. Perbarui data di DB hosting:
   - `domain.nm` → `https://cctv.saranganvision.my.id` (baris yang dipakai cabang 1);
   - `cctv.url_directory` tiap kamera → `/api/public/stream/<cameraId>/hls`, sesuai mapping di `../docs/php-integration/mapping-kamera.csv`;
   - bersihkan sisa `file:///` (lihat `../docs/php-integration/sql/`).
5. Pastikan portal baru sudah berjalan dan `.env`-nya berisi:
   `CORS_ALLOWED_ORIGINS="https://cctv.saranganvision.com"`
6. Uji dari browser: buka `/cctv`, klik kamera, cek tab Network di developer tools — playlist dan segmen `/api/public/stream/.../hls/...` harus status 200, tidak ada `file:///`. Catatan: endpoint status kini mengembalikan envelope `{ data: ... }` (snippet meng-unwrap) dan `items` memuat alias `slug`.

Contoh SQL yang mengubah semua kamera cabang 1 ke portal baru ada di
`../docs/php-integration/sql/fix-option-a-template.sql` (uji di staging dulu).

## 5. Kalau video tidak muncul

| Gejala | Cek |
|---|---|
| Layar hitam / "Menghubungkan..." lama | Buka URL HLS langsung di browser. Kalau lambat sekali, cek MediaMTX dan koneksi NVR. |
| Error "URL stream CCTV tidak valid" | Isi `domain.nm` atau `url_directory` di DB masih `file:///`, path lokal, atau kosong. Perbaiki datanya. |
| Error CORS di console | Origin belum ada di `CORS_ALLOWED_ORIGINS` portal, atau portal belum di-restart. |
| Video jalan di satu PC, tidak di PC lain | Kemungkinan stream NVR masih H.265/HEVC dan browser PC tersebut tidak mendukung. Ubah sub-stream NVR ke H.264 dengan GOP 1 detik. |
| Kamera tertentu tidak muncul sama sekali | Pastikan `stts = 1` dan `id_cabang` sesuai di tabel `cctv`. |

## 6. Keamanan

- `application/config/database.php` dan `srg_cctv_app.sql` sudah di-ignore oleh git root. Jangan pernah di-commit, dikirim lewat chat, atau di-upload ke tempat publik.
- Password DB yang pernah ada di arsip lama sebaiknya dirotasi.
- File ini hanya berisi panduan; dokumentasi teknis lengkap ada di `../docs/php-integration/README.md`.
