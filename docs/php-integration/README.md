# Integrasi Frontend Lama (CodeIgniter 3) ke Portal CCTV Baru

> **Status terbaru:** portal Next sekarang punya halaman publik **`/cctv` versi 1:1** dari view PHP lama (same-origin: HLS `/api/public/stream/<slug>/hls`, status `/api/public/streams/status`), dengan data legacy diimpor ke SQLite via `npx tsx scripts/import-legacy-cctv.ts` (15 grup, 34 CCTV/30 aktif, 7 WiFi; 18 kamera terpetakan ke slug portal, 12 masih URL lama). Folder `cctv-frontend/` tetap disimpan sebagai arsip sumber 1:1 + file PHP. Integrasi/hosting PHP di dokumen ini **opsional**; langkah hosting lama tetap valid bila masih dipakai.
> Catatan: endpoint publik Next lama (`GET /api/public/cameras`, `/api/public/cameras/<id>`, `/api/public/cameras/<id>/thumbnail`, `POST/DELETE /api/public/stream/<id>/whep`) sudah dihapus. Endpoint publik yang tersisa: proxy HLS `/api/public/stream/<id-atau-slug>/hls` + subpath dan `GET /api/public/streams/status`.

Tanggal analisis: 2026-12-29
Sumber: `cctv.zip` (7597 file, diekstrak sementara ke `%TEMP%\opencode\cctv-php`), `prisma/dev.db` (lokal), kode portal di `src/`.
Tidak ada akses ke database hosting, tidak ada perubahan pada `cctv.zip` / source hosting.

Isi folder ini:

| File | Isi |
|---|---|
| `README.md` | Analisis, temuan, mapping, opsi integrasi, langkah penerapan, checklist |
| `mapping-kamera.csv` | Mapping dari dump `u936013138_cctv.sql`: 34 kamera cabang 1 (18 cocok, 12 TODO, 4 nonaktif) |
| `snippets/index_live_v2.startCctvStream.js` | Pengganti fungsi `startCctvStream()` untuk view publik |
| `snippets/index_leaflet.showCCTV.js` | Pengganti blok `setTimeout` di `showCCTV()` untuk view Leaflet lama |
| `snippets/index_live_v2.statusPolling.js` | Polling status kamera realtime (`/api/public/streams/status`) untuk `index_live_v2.php` |
| `sql/diagnose-url.sql` | Query read-only untuk membuktikan sumber `file:///` di DB lama |
| `sql/fix-option-a-template.sql` | Template SQL Opsi A (wajib backup + uji staging) |
| `sql/update-portal-2026-12.sql` | SQL final untuk 18 kamera cocok (domain id 1 + slug portal); backup dulu |

---

## 1. Analisis kode PHP lama

### 1.1 Routing dan controller

`application/config/routes.php`:

```php
$route['default_controller'] = 'display';
$route['cctvendekabgoid'] = 'display/cctvendekabgoid';
$route['term'] = 'display/term';
```

- `https://cctv.saranganvision.com/cctv` -> controller `Display`, method `index()` (dengan `index_page = ''` dan `.htaccess` rewrite).
- `Display::index()` melayani **cabang 1** (`$id_cabang = 1`) dan memuat view **`display/index_live_v2.php`**. **Inilah view publik yang dipakai saat ini.**
- `Display::cctvmagetankabgoid()` (cabang 2) -> `display/index_sub.php`.
- `Display::cctvendekabgoid()` (cabang 2) -> `display/index_cctvende.php`.
- `display/index_leaflet.php` dan `display/index.php` **tidak di-load oleh controller mana pun** (view lama/mati, hanya tersisa di zip; tetap disarankan dipatch agar tidak menyesatkan).
- `Display::index()` memanggil `save_visit()` ke tabel `web_visit` tiap request.
- `Cctv` (admin) butuh login (`is_logged_in()`): `live()` -> `cctv/live.php` (grid operator), `index()` -> `cctv/index.php` (daftar + preview), `add/edit`, `terminal()` -> script ffmpeg lokal.

### 1.2 Model dan alur data

`Cctv_model::getAllData()`:

```php
select a.*, b.id_group, b.nm, c.nm as nm_domain
from cctv a
left join `group` b on a.id_group = b.id_group
left join domain c on a.id_domain = c.id_domain
order by b.sort asc, a.sort asc
```

`Display::index()` memfilter `where_in('a.id_cabang', 1)` lalu loop `if ($row['stts'] == 1)`:

```php
$domain = trim((string) $row['nm_domain']);
$dir    = trim((string) $row['url_directory']);
$url    = $domain . $dir;
```

Data yang dikirim ke view:

| Variabel | Bentuk | Dipakai |
|---|---|---|
| `$dt_allCCTV` | array baris DB (`id_cctv`, `id_group`, `nm` = nama grup, `nm_cctv`, `id_cabang`, `id_domain`, `nm_domain`, `url_rtsp`, `url_directory`, `latitude`, `longitude`, `almt`, `stts`, `sort`, ...) | loop sidebar + data; `index.php`/`index_leaflet.php` legacy |
| `$dt_AllCCTVInit` | JSON array `[latitude, longitude, nm_cctv, url]` (format posisi) | **tidak dipakai** `index_live_v2.php`; dipakai `index.php`, `index_leaflet.php`, `index_sub.php` |
| `$dt_cctv_json` | JSON objek `{id, name, groupId, group, address, lat, lng, url}` | **dipakai `index_live_v2.php` sebagai `CCTV_DATA`** |
| `$dt_groups_json` | JSON `{id, name, count}` per grup | chip filter grup di `index_live_v2.php` |
| `$dt_wifi_json` / `$dt_AllWifiInit` | data WiFi (`ssid`, `password` ikut terkirim ke publik) | tab WiFi di `index_live_v2.php` |
| `$dt_setting` | baris `setting` cabang (`domain`, `url_xampp`, `running_text`, `nm`) | tidak dipakai untuk URL stream publik |

Catatan field:

- Tidak ada kolom `url` di tabel `cctv`; `data-url` di view selalu hasil concat **`nm_domain . url_directory`**.
- `nm_domain` = `domain.nm` (tabel `domain`: `id_domain`, `id_cabang`, `nm`, `stts`; dikelola `Domain.php`).
- `url_directory` = path relatif HLS lama (contoh di dump lama: `/stream3/file.m3u8`).
- `url_rtsp` = RTSP sumber (dipakai halaman admin `cctv/terminal` untuk generate perintah ffmpeg; tidak dipakai halaman publik).
- `stts = 1` = kamera aktif/ditampilkan; `stts != 1` = disembunyikan dari publik.
- `index_live_v2.php` memuat Leaflet 1.9.4 + **hls.js 1.5.17** dari CDN. Player hanya HLS (tidak ada WebRTC di frontend lama).
- `index_live_v2.php` memakai `escapeHtml(...)` saat merender daftar, tetapi **`CCTV_DATA` di-inject dengan `JSON_HEX_TAG|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_HEX_AMP`** (aman dari breakout `<script>`).
- `index.php` (legacy) memakai Google Maps; `index_leaflet.php` memakai Leaflet + array posisi `$dt_AllCCTVInit`.
- `cctv/index.php` (admin) menghitung `$m3u8Url = trim(nm_domain) . trim(url_directory)` juga; `cctv/live.php` memanggil `hls.loadSource("<?= $row['nm_domain'].$row['url_directory'] ?>")`.

---

## 2. Penyebab error `Security Error: Content at https://cctv.saranganvision.com/cctv may not load or link to file:///`

### 2.1 Hasil pencarian kode

- **Tidak ada literal `file:///`** di seluruh file teks zip (PHP, JS, CSS, HTML, SQL): 0 hit.
- Tidak ada `<video src="file://...">`, `<source>`, atau service worker yang memuat file lokal.
- Semua aset halaman memakai `base_url()` yang dibentuk dari `$_SERVER['HTTP_HOST']` (`config.php` baris 26), jadi selalu `https://cctv.saranganvision.com/...`.
- CDN pihak ketiga: `unpkg.com` (Leaflet), `cdn.jsdelivr.net` (hls.js), tile OSM. Semua https.

### 2.2 Satu-satunya path Windows di zip

`srg_cctv_app.sql` (dump lama, 22 Agu 2024, host 127.0.0.1) berisi:

```sql
INSERT INTO `setting` (`id_setting`, `domain`, `url_xampp`) VALUES
(1, 'https://saranganvision.my.id:842', 'C:\\xampp\\htdocs\\cctv');
```

`url_xampp` hanya dipakai `Cctv::createScript()` (halaman admin `cctv/terminal`) untuk output ffmpeg lokal, **bukan** oleh halaman publik. Ini bukti alur lama: HLS dihasilkan ffmpeg ke folder XAMPP lokal lalu dilayani web server lokal.

Dump lama juga hanya berisi 2 kamera demo (`cctv 1`, `kantor 2`, `url_directory = /stream3/file.m3u8`), tidak punya kolom `id_cabang`, `id_domain`, `sort`, dan tidak punya tabel `domain` — jadi dump ini **bukan** data live.

### 2.3 Kesimpulan penyebab

Error muncul dari **data runtime di DB MySQL live**, bukan dari kode view:

1. `Display::index()` membentuk `url = trim(nm_domain) . trim(url_directory)` tanpa validasi skema.
2. `nm_domain` berasal dari `domain.nm` yang diisi bebas lewat menu admin Domain; `url_directory` diisi bebas lewat form CCTV.
3. Bila salah satu baris kamera aktif (`stts=1`) berisi `domain.nm = 'file:///C:/xampp/htdocs/cctv'` (atau `url_directory = 'file:///...'` / `C:\...`), maka `CCTV_DATA[].url` = URL `file:///...` tersebut.
4. Saat kamera diklik, `hls.js` melakukan XHR ke `file:///...`; Firefox memblokir dan menampilkan pesan `Content at https://cctv.saranganvision.com/cctv may not load or link to file:///`. Chrome menampilkan pesan sejenis (`Not allowed to load local resource`).
5. Pesan muncul atas nama URL halaman (`/cctv`) karena console melaporkan halaman asal, bukan URL stream.

Kandidat paling kuat: baris `domain.nm` yang masih menyimpan path lokal hasil migrasi dari XAMPP (mis. `file:///C:/xampp/htdocs/cctv`), atau satu `cctv.url_directory` berisi path Windows/`file:///`. Karena `nm_domain` dipakai bersama, satu domain kotor dapat merusak banyak kamera sekaligus.

Catatan: jika error muncul **segera saat halaman dibuka tanpa mengklik kamera**, selain data di atas periksa juga ekstensi browser / cache service worker; kode zip tidak memuat sumber `file:///` lain.

### 2.4 Cara cek data MySQL lama

Jalankan `sql/diagnose-url.sql` (read-only) lewat phpMyAdmin/MySQL client. Inti query:

```sql
SELECT a.id_cctv, a.nm_cctv, a.stts, a.url_directory, c.nm AS nm_domain,
       CONCAT(IFNULL(c.nm,''), IFNULL(a.url_directory,'')) AS stream_url
FROM cctv a LEFT JOIN domain c ON a.id_domain = c.id_domain
WHERE a.stts = 1
  AND CONCAT(IFNULL(c.nm,''), IFNULL(a.url_directory,'')) NOT REGEXP '^https?://';

SELECT id_domain, id_cabang, stts, nm FROM domain
WHERE nm NOT LIKE 'https://%' OR nm LIKE '%file:%' OR nm LIKE '%xampp%';

SELECT id_cctv, nm_cctv, url_directory FROM cctv
WHERE url_directory LIKE '%:%' OR url_directory LIKE '%file://%' OR url_directory LIKE '%\\\\%';
```

Jangan menempelkan hasil query yang memuat kredensial (mis. `url_rtsp`) ke laporan publik. Jangan akses DB hosting dari sisi agent ini.

---

## 3. Mapping 23 kamera portal ke record PHP lama

Data lokal `prisma/dev.db` (via SQLite read-only, tanpa kolom `rtspUrl`/kredensial):

- Total kamera: **20** (semua `isPublic=1`, `isActive=1`), 1 NVR (`brand=dahua`).
- Semua `latitude` dan `longitude` **NULL**, `category` NULL.
- Produksi disebut 23 kamera; 3 kamera tidak ada di `dev.db` lokal. Ambil daftar final dari API admin portal (`GET /api/cameras`, butuh login) atau DB (`Camera`); endpoint publik `GET /api/public/cameras` sudah dihapus (catatan lama: dulu `GET https://cctv.saranganvision.my.id/api/public/cameras?pageSize=100`).
- Nama kamera lama (`cctv.nm_cctv`) tidak tersedia di zip (dump hanya 2 kamera demo), jadi pasangan `legacy_id_cctv` harus diisi manual dengan mencocokkan nama/lokasi/channel.

Template lengkap: `mapping-kamera.csv` (20 baris terisi + 3 baris slot kosong). Ringkas:

| # | Portal cameraId | Nama portal | Ch | HLS URL baru |
|---|---|---|---|---|
| 1 | `cmy8esljy001svctoikf3ukqi` | S4 Pasar Sayur | 1 | `https://cctv.saranganvision.my.id/api/public/stream/cmy8esljy001svctoikf3ukqi/hls` |
| 2 | `cmy8esllk001wvcto02byjhp8` | S4 Yos Sudarso | 3 | `.../cmy8esllk001wvcto02byjhp8/hls` |
| 3 | `cmy8eslmz0020vcto8dp0mnp1` | DR. Soetomo | 5 | `.../cmy8eslmz0020vcto8dp0mnp1/hls` |
| 4 | `cmy8esloh0024vctowln1uxw0` | S3 Mayjend Sukowati Asabri | 7 | `.../cmy8esloh0024vctowln1uxw0/hls` |
| 5 | `cmy8eslrg0028vctonsgkfhl4` | S4 Gubernur Surya | 8 | `.../cmy8eslrg0028vctonsgkfhl4/hls` |
| 6 | `cmy8eslsu002cvctoshx4p1tb` | S4 Jl Timor Lombok | 13 | `.../cmy8eslsu002cvctoshx4p1tb/hls` |
| 7 | `cmy8eslul002gvctobwlntcb9` | Terminal Maospati | 14 | `.../cmy8eslul002gvctobwlntcb9/hls` |
| 8 | `cmy8eslw2002kvctobau444yv` | S4 Parang | 15 | `.../cmy8eslw2002kvctobau444yv/hls` |
| 9 | `cmy8eslxi002ovctogeapd6t4` | S4 Pasar Plaosan | 16 | `.../cmy8eslxi002ovctogeapd6t4/hls` |
| 10 | `cmy8eslyx002svcto4xu52278` | S4 Kawedanan | 17 | `.../cmy8eslyx002svcto4xu52278/hls` |
| 11 | `cmy8esm0a002wvcto5xwwebnc` | S4 Cepoko | 18 | `.../cmy8esm0a002wvcto5xwwebnc/hls` |
| 12 | `cmy8esm1u0030vcto0sikm9is` | S4 Milangasri | 19 | `.../cmy8esm1u0030vcto0sikm9is/hls` |
| 13 | `cmy8esm3k0034vctodmy3ii6m` | S3 Sidorejo | 20 | `.../cmy8esm3k0034vctodmy3ii6m/hls` |
| 14 | `cmy8esm570038vctopubb8l15` | S3 Maospati Barat | 21 | `.../cmy8esm570038vctopubb8l15/hls` |
| 15 | `cmy8esm89003gvcto2kaf2h7d` | S3 Maospati Timur | 23 | `.../cmy8esm89003gvcto2kaf2h7d/hls` |
| 16 | `cmy8esm9x003kvctojkvl6rvz` | S3 Polsek PLaosan | 24 | `.../cmy8esm9x003kvctojkvl6rvz/hls` |
| 17 | `cmy8esmbn003ovcto3gm45r78` | S4 Ngariboyo | 25 | `.../cmy8esmbn003ovcto3gm45r78/hls` |
| 18 | `cmy8esmd7003svctoslxjxjd0` | S3 Carat | 26 | `.../cmy8esmd7003svctoslxjxjd0/hls` |
| 19 | `cmy8esmem003wvcto78h695ca` | S4 Terung | 27 | `.../cmy8esmem003wvcto78h695ca/hls` |
| 20 | `cmy8esmg10040vcto442zeopc` | S4 Polsek Takeran | 28 | `.../cmy8esmg10040vcto442zeopc/hls` |
| 21-23 | _(kosong)_ | _(ambil dari API produksi)_ | | |

Status mapping dari dump `u936013138_cctv.sql` (2026-12-29):

- Cabang 1: 34 kamera → **18 cocok** dipetakan ke slug portal (`sql/update-portal-2026-12.sql`), **12 aktif belum cocok** (id 7, 8, 13, 16, 17, 19, 20, 21, 22, 23, 26, 41), **4 nonaktif** dibiarkan.
- Portal lokal baru punya 20 kamera; 12 kamera lama belum ada di portal (atau ambigu: id 41 `S3_Maospati` vs portal `s3-maospati-barat` & `s3-maospati-timur`).
- Kamera yang belum dipetakan tetap memakai URL lama `server1..4.saranganvision.my.id/streamN/file.m3u8` sampai diputuskan: tambah ke portal + channel NVR, atau `stts=0`.
- Status impor terbaru ke SQLite portal (`npx tsx scripts/import-legacy-cctv.ts`): 15 grup, 34 CCTV (30 aktif), 7 WiFi; 18 kamera terpetakan ke slug portal, 12 kamera lama masih URL lama.

---

## 4. Patch view PHP

### 4.1 Prinsip

- URL stream tidak di-hardcode di view; tetap `domain.nm . cctv.url_directory`.
- Ganti basis URL lama di DB: `domain.nm = https://cctv.saranganvision.my.id`, `cctv.url_directory = /api/public/stream/<slug-atau-cameraId>/hls` (Opsi A), sehingga concat menghasilkan URL portal baru. Slug kamera bisa diatur di admin (mis. `s4-pasar-sayur`); URL berbasis `cameraId` lama tetap diterima.
- Portal sudah menyiapkan CORS (`src/lib/cors.ts`, `src/middleware.ts`, `.env.example` `CORS_ALLOWED_ORIGINS="https://cctv.saranganvision.com"`) dan meneruskan query HLS (`session`, `_HLS_msn`, `_HLS_part`, `_HLS_skip`) di route HLS. Pastikan `.env` produksi berisi origin persis `https://cctv.saranganvision.com` lalu restart/redeploy.
- HLS lintas-origin memakai `Origin: https://cctv.saranganvision.com`; preflight `OPTIONS` dijawab middleware. Jangan pakai wildcard `*`.

### 4.2 `display/index_live_v2.php` (view publik utama)

Lokasi asli: `startCctvStream(url)` baris ~838-886. Masalah:

- timeout overlay 15000 ms;
- `lowLatencyMode: true` dengan `fragLoadingTimeOut/manifestLoadingTimeOut: 12000`, retry hanya 1;
- fatal error langsung `error` tanpa fallback HLS biasa;
- tidak ada validasi skema URL (`file:///` ikut dimuat).

Ganti dengan `snippets/index_live_v2.startCctvStream.js` (blok lengkap siap tempel). Ringkasan perubahan:

| Sebelum | Sesudah |
|---|---|
| `}, 15000);` | `}, 30000);` |
| `fragLoadingTimeOut: 12000` | `fragLoadingTimeOut: 25000` |
| `manifestLoadingTimeOut: 12000` | `manifestLoadingTimeOut: 25000` (+ `levelLoadingTimeOut: 25000`) |
| `fragLoadingMaxRetry: 1`, `levelLoadingMaxRetry: 1` | retry 2 untuk frag/manifest/level |
| `lowLatencyMode: true` (LL-HLS) | `attachHls(url, seq)` dengan `lowLatencyMode: false` — frontend PHP selalu diakses lewat domain publik/tunnel, jadi HLS biasa lebih stabil |
| tanpa guard | `streamSeq` guard; validasi `/^https?:\/\//i` |

Catatan anti-loop: `attachHls` tidak melakukan retry otomatis; fatal error langsung menampilkan overlay error. `streamSeq` membuat event dari instance `Hls` lama diabaikan. (Retry manual tombol "Coba Lagi" memanggil `startCctvStream(activeCctv.url)`.) Player portal juga sudah memakai HLS fMP4 untuk semua host (LL-HLS dinonaktifkan).

Verifikasi cepat setelah tempel: buka `/cctv`, klik kamera, cek Network: playlist `/api/public/stream/<id>/hls` -> segmen; tidak ada request `file:///`; saat kamera offline muncul overlay error (tidak loop request).

#### Status kamera realtime di `index_live_v2.php`

Ditambahkan juga (lihat `snippets/index_live_v2.statusPolling.js`):

- Endpoint backend: `GET <origin-portal>/api/public/streams/status` (CORS aktif) → envelope `{ data: { ts: number|null, stale: boolean, items: { "<cameraId-atau-slug>": "online"|"offline"|"unknown" } } }`. Snippet melakukan unwrap `body.data` dan `items` kini memuat alias `slug` kamera (kunci = slug, status sama) sehingga URL slug cocok. Origin diambil dari URL stream kamera (`new URL(url).origin`), `cameraId` dari segmen `/api/public/stream/<cameraId>/hls`; tidak ada domain yang di-hardcode.
- Polling tiap 5000 ms, jeda saat `document.hidden`, `AbortController` timeout 4000 ms; fetch gagal/rate-limit mempertahankan status terakhir; sebelum ada data → `unknown`.
- Indikator: titik di daftar kamera (`.point-icon .cam-dot`), titik di marker peta (`.marker-status-dot`, gambar diredupkan bila offline, marker aktif tidak rusak), dan badge di header modal kamera (`#modalCamStatus`, "Kamera Online/Offline/Unknown").
- Kelas CSS: `cam-status-online` (hijau), `cam-status-offline` (merah), `cam-status-unknown` (abu-abu) di `cctv-frontend/assets/css/live-modern.css`.
- Tanpa backend `/api/public/streams/status`, indikator tetap `unknown` (abu-abu); pemutar HLS tidak terpengaruh. Logika `startCctvStream`/`attachHls` tidak diubah.

### 4.3 `display/index_leaflet.php` (lama, tidak di-load controller)

Lokasi asli: `showCCTV()` blok `setTimeout(...)` baris ~410-437. Masalah: `fragLoadingTimeOut: 10000`, `fragLoadingMaxRetry: 0`, tanpa `manifestLoadingTimeOut`, tanpa fallback, tanpa `lowLatencyMode`. Ganti dengan `snippets/index_leaflet.showCCTV.js`:

- validasi `http/https`;
- `lowLatencyMode: false` (HLS fMP4) dengan timeout lebih longgar;
- `fragLoadingTimeOut`, `manifestLoadingTimeOut`, `levelLoadingTimeOut` = 25000; retry = 2;
- guard `currentHls !== hls` agar event instance lama diabaikan; instance lama dihancurkan sebelum membuat yang baru.

Bila view ini tidak dipakai, patch tetap aman (tidak mengubah PHP). `index_leaflet.php` juga bisa diganti seluruhnya oleh `index_live_v2.php` bila nanti diperlukan, sehingga patch ini opsional.

### 4.4 View lain (opsional, konsistensi)

- `display/index.php` (Google Maps lama, mati): player `new Hls()` tanpa opsi + `fragLoadingTimeOut` di-set di dalam `FRAG_LOADED` (terlambat). Tidak dipakai; jika dihidupkan lagi, port logika `attachHls` dari snippet live_v2.
- `display/index_sub.php` dan `display/index_cctvende.php` (cabang 2): pola sama dengan `index.php`; bukan target `/cctv` cabang 1. Bila cabang 2 tetap dilayani, terapkan pola fallback yang sama.
- `cctv/live.php` (admin): `new Hls()` + `loadSource(nm_domain.url_directory)`; otomatis ikut URL baru setelah DB diperbaiki. Tidak perlu patch.
- `cctv/index.php` (admin): `m3u8Url = nm_domain.url_directory`; ikut URL baru. `new Hls({ fragLoadingTimeOut: 10000, fragLoadingMaxRetry: 1 })`; opsional naikkan timeout.
- `cctv/terminal.php` / `Cctv::createScript()`: masih memakai `setting.url_xampp` + `url_rtsp` untuk generate ffmpeg lokal. Tidak relevan dengan stream portal baru; jangan dijalankan untuk produksi.

### 4.5 Normalisasi URL di controller (sudah diterapkan di `cctv-frontend/`)

`Display::resolve_stream_url($domain, $dir)` di `cctv-frontend/application/controllers/Display.php` sekarang:
- menerima `url_directory` berupa URL absolut `http(s)://...` dan memakainya langsung;
- menormalkan backslash `\` menjadi `/` pada `url_directory` (data DB lama id 30: `\stream19\file.m3u8`);
- jika relatif, menggabungkan `nm_domain + '/' + url_directory`;
- menolak `file:///`/path lokal dan mengembalikan string kosong; kamera dengan URL kosong dilewati (`continue`).

(atau `http(s)://` untuk staging). Ini mencegah error `file:///` terulang walau DB belum bersih; perbaikan data tetap wajib.

---

## 5. Opsi integrasi data

### Opsi A — Ganti URL stream di DB lama (cepat, direkomendasikan untuk go-live)

Langkah:

1. Backup DB lama (`mysqldump` penuh) / snapshot hosting.
2. Jalankan `sql/diagnose-url.sql`; catat baris `domain` dan `cctv` yang kotor.
3. Siapkan `domain` baru: `id_cabang=1`, `nm='https://cctv.saranganvision.my.id'`, `stts=1`. Matikan/nonaktifkan domain lama yang kotor (jangan hapus sebelum yakin tidak dipakai cabang lain).
4. Mapping `legacy id_cctv -> slug portal` sudah diisi di `mapping-kamera.csv` untuk 18 kamera cocok; 12 kamera lain masih TODO.
5. Terapkan `sql/update-portal-2026-12.sql` di hosting (setelah backup): `domain` id 1 → `https://cctv.saranganvision.my.id`, `UPDATE cctv SET id_domain=1, url_directory='/api/public/stream/<slug>/hls'` untuk 18 kamera. `stts`, `latitude`, `longitude`, `nm_cctv`, `url_rtsp` tidak diubah.
6. Pastikan tidak ada kamera aktif yang URL-nya bukan `https://...` (query verifikasi di file SQL).
7. Patch `index_live_v2.php` (dan opsional `index_leaflet.php`) dengan snippet.
8. Pastikan CORS portal aktif (`CORS_ALLOWED_ORIGINS` berisi origin persis) dan endpoint HLS berfungsi.
9. Uji dari browser: buka `/cctv`, klik beberapa kamera, cek Network & console (tidak ada `file:///`, tidak ada error CORS, fallback tidak loop).
10. Rollback: restore backup atau `UPDATE` balik `id_domain`/`url_directory` dari tabel backup.

Kelebihan: perubahan data saja + 1 view; daftar kamera, nama, grup, koordinat, WiFi tetap dari DB lama. Kekurangan: data ganda (portal & DB lama), koordinat/nama tidak sinkron otomatis, mapping manual 23 baris.

### Opsi B — PHP fetch ke `/api/public/cameras` portal (sinkron daftar kamera/koordinat)

> **Usang:** `GET /api/public/cameras` sudah dihapus dari portal Next. Opsi ini hanya berlaku bila memakai versi portal lama; untuk arsitektur terbaru pakai tampilan Next `/cctv` 1:1 (data legacy SQLite) atau Opsi A.

Langkah:

1. Lengkapi `latitude`/`longitude` (dan `category`/`description`) 23 kamera di portal. Di `dev.db` lokal semuanya NULL; tanpa koordinat marker tidak muncul.
2. Pastikan halaman publik portal memakai origin yang diizinkan CORS, dan endpoint `GET /api/public/cameras?pageSize=100` mengembalikan `{ items: [{id,name,latitude,longitude,category,description,sortOrder,...}], total, page, pageSize }`. Catatan: `hlsUrl` di respons berupa **path relatif** `/api/public/stream/<id>/hls`; PHP harus menempelkan basis `https://cctv.saranganvision.my.id`.
3. Tambah method di `Display.php` (server-side fetch + cache file 60 dtk, fallback ke data DB lama bila gagal):

```php
private function get_portal_cameras()
{
    $cache = APPPATH . 'cache/portal_cameras.json';
    if (is_file($cache) && (time() - filemtime($cache)) < 60) {
        $json = json_decode(file_get_contents($cache), true);
        if (is_array($json)) return $json;
    }
    $ch = curl_init('https://cctv.saranganvision.my.id/api/public/cameras?pageSize=100');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 6,
        CURLOPT_HTTPHEADER => ['Accept: application/json'],
    ]);
    $raw = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code !== 200 || !is_string($raw)) return null;
    $data = json_decode($raw, true);
    $items = isset($data['items']) && is_array($data['items']) ? $data['items']
           : (is_array($data) ? $data : []);
    file_put_contents($cache, json_encode($items), LOCK_EX);
    return $items;
}
```

4. Di `Display::index()`, bila `$portal = $this->get_portal_cameras()` tidak kosong dan punya koordinat, bentuk ulang `$cctvStructured` / `$dt_cctv_json` / `$dt_groups_json` dari portal:

```php
$base = 'https://cctv.saranganvision.my.id';
foreach ($portal as $p) {
    if (!isset($p['latitude'], $p['longitude']) || $p['latitude'] === null || $p['longitude'] === null) continue;
    $cctvStructured[] = [
        'id' => (string) $p['id'],
        'name' => (string) $p['name'],
        'groupId' => 0,
        'group' => (string) ($p['category'] ?: 'CCTV Publik'),
        'address' => (string) ($p['description'] ?? ''),
        'lat' => (float) $p['latitude'],
        'lng' => (float) $p['longitude'],
        'url' => $base . '/api/public/stream/' . rawurlencode($p['id']) . '/hls',
    ];
}
```

Jika hasil kosong/gagal, pakai data DB lama (perilaku saat ini).

5. **Penting:** `id` portal berupa cuid string. `index_live_v2.php` baris ~749 memakai `const id = Number(btn.dataset.id); ... CCTV_DATA.find(c => c.id === id)`. Ganti menjadi:

```js
const id = btn.dataset.id;
const item = CCTV_DATA.find(c => String(c.id) === String(id));
```

(id WiFi tetap numerik; `String()` tetap cocok). Tanpa ini klik dari daftar sidebar untuk kamera hasil Opsi B tidak akan membuka modal.
6. Grup/wilayah: untuk mempertahankan chip grup lama, mapping `cameraId -> id_group` diperlukan; alternatif pakai `category` portal sebagai `group`.
7. Cache: file cache di `application/cache/` harus writable; TTL 60 dtk menghindari rate limit 120 req/menit per IP portal (semua pengunjung memakai IP server PHP yang sama).
8. Uji: matikan sementara akses portal atau kosongkan koordinat → halaman harus tetap menampilkan data DB lama.

Kelebihan: satu sumber data (portal), nama/koordinat/status ikut tersinkron. Kekurangan: butuh koordinat di portal, perubahan controller + JS, mapping grup, cache, dan ketergantungan uptime portal dari server PHP. WiFi & grup lama tetap terpisah.

### Rekomendasi

**Opsi A sekarang** (perubahan data + patch JS, risiko rendah, cocok dengan arsitektur view yang ada). **Opsi B tidak tersedia di portal Next terbaru** karena `GET /api/public/cameras` sudah dihapus; halaman Next `/cctv` kini memakai data legacy SQLite. Jangan jalankan keduanya sekaligus.

---

## 6. Keamanan

- **Kredensial plaintext di zip:** `cctv/application/config/database.php` memuat kredensial DB (host/user/password) dalam teks biasa; nilai tidak ditulis di laporan ini. Siapa pun yang memegang `cctv.zip` dapat membacanya. **Rotasi password user DB MySQL** dan batasi akses file config di hosting. Jangan commit `cctv.zip` / hasil ekstrak ke repo publik.
- **Kredensial NVR:** `cctv.url_rtsp` di DB lama umumnya memuat `user:pass@host` plaintext (dan `Cctv::createScript` mencetaknya ke halaman admin `cctv/terminal`). Rotasi password NVR, batasi akses ke halaman admin tersebut, dan pertimbangkan menutup route `cctv/terminal`.
- **Hash password lama:** `srg_cctv_app.sql` memuat hash bcrypt 2 akun lama (dan data profil/email). Reset password akun tersebut bila masih dipakai. Tidak ada kredensial yang ditampilkan di dokumen ini.
- **Kebocoran WiFi publik:** `Display::index()` mengirim `ssid`+`password` WiFi ke `WIFI_DATA` untuk semua pengunjung. Pastikan itu memang disengaja; jika tidak, kirim hanya SSID.
- **CSRF nonaktif** di `config.php` (`csrf_protection = FALSE`) dan `sess_cookie_secure = FALSE`, `cookie_httponly = FALSE`. Untuk halaman admin sebaiknya diaktifkan.
- **CORS:** hanya origin persis `https://cctv.saranganvision.com`; jangan `*`. Portal tidak mengirim `Access-Control-Allow-Credentials`.
- **URL validation:** patch JS menolak URL non-http(s); controller sebaiknya memfilter juga (bagian 4.5). Jangan pernah memasukkan kredensial ke URL stream publik.
- **Jangan** menjalankan query/SQL ke DB hosting tanpa persetujuan pemilik; semua template di sini harus diuji di staging dan backup dulu.

---

## 7. Langkah penerapan untuk user (ringkas, berurutan)

1. Backup DB lama dan file PHP lama (`application/views/display/index_live_v2.php`, opsional `index_leaflet.php`).
2. Siapkan daftar final 23 kamera dari portal (API admin `GET /api/cameras` atau DB; `GET /api/public/cameras` sudah dihapus) dan query kamera DB lama (`id_cctv`, `nm_cctv`, `url_directory`, `latitude`, `longitude`, `stts`, `id_group`, tanpa `url_rtsp`).
3. Isi `mapping-kamera.csv` (23 baris) dan cocokkan nama/lokasi.
4. Diagnosis DB dengan `sql/diagnose-url.sql`; temukan `domain.nm`/`url_directory` yang menyebabkan `file:///`.
5. Terapkan `sql/fix-option-a-template.sql` di staging, verifikasi URL = `https://cctv.saranganvision.my.id/api/public/stream/<cameraId>/hls`, lalu terapkan ke produksi dengan backup + transaksi.
6. Patch `index_live_v2.php` dengan `snippets/index_live_v2.startCctvStream.js` (timeout 30s, loading timeout 25s, HLS biasa `lowLatencyMode: false` untuk akses publik/tunnel, validasi URL). Controller & view sudah dipatch di folder `cctv-frontend/`; opsional patch `index_leaflet.php`.
7. Pastikan CORS portal di produksi: `CORS_ALLOWED_ORIGINS="https://cctv.saranganvision.com"`, redeploy, cek preflight `OPTIONS /api/public/stream/<id>/hls` dan `GET` dengan header `Origin`.
8. Uji browser dari `https://cctv.saranganvision.com/cctv`: console bersih, tidak ada `file:///`, semua kamera bisa dibuka, fallback tidak loop, stream offline menampilkan overlay error.
9. Rotasi kredensial DB/NVR/akun lama yang bocor di zip; simpan zip hanya di tempat aman.
10. Rencanakan Opsi B setelah koordinat & kategori 23 kamera terisi di portal.

## 8. Checklist

- [ ] Backup DB + file PHP sebelum perubahan
- [ ] 23 kamera final terdaftar di portal (termasuk 3 yang tidak ada di `dev.db`)
- [ ] Koordinat `latitude`/`longitude` 23 kamera terisi di portal
- [ ] Mapping `legacy id_cctv -> cameraId` lengkap (23 baris)
- [ ] Query diagnosis: 0 kamera aktif dengan URL non-`https://`
- [ ] `domain.nm = https://cctv.saranganvision.my.id`, `stts=1`
- [ ] `url_directory` semua kamera terpetakan = `/api/public/stream/<cameraId>/hls`
- [ ] `index_live_v2.php` dipatch (timeout 30s/25s, HLS biasa untuk publik/tunnel, validasi http/https)
- [ ] `index_leaflet.php` dipatch (opsional, view lama)
- [ ] `CORS_ALLOWED_ORIGINS` produksi berisi `https://cctv.saranganvision.com`
- [ ] Preflight `OPTIONS` + `GET` HLS lintas-origin lolos
- [ ] query HLS (`session`, `_HLS_msn`, `_HLS_part`, `_HLS_skip`) diteruskan portal
- [ ] Uji modal kamera: tidak ada `file:///`, tidak ada error CORS, tidak ada loop fallback
- [ ] Uji kamera offline: overlay error, tombol "Coba Lagi" berfungsi
- [ ] Rotasi kredensial DB `database.php`, NVR (`url_rtsp`), dan akun lama di SQL dump
- [ ] `cctv.zip` tidak dibagikan; akses `cctv/terminal` dibatasi
- [ ] Rollback plan: restore backup DB / file PHP
