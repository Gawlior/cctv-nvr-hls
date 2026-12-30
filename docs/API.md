# API Contract — Portal CCTV Publik

Semua response sukses memakai envelope `{ "data": ... }`, error memakai
`{ "error": { "code", "message", "details?" } }`.

Auth memakai JWT di cookie `httpOnly` bernama `cctv_token` (default). Untuk klien
API, header `Authorization: Bearer <token>` juga diterima. Token juga
dikembalikan di body login (`data.token`) agar mudah diuji.

## Publik

| Method | Endpoint | Deskripsi |
|---|---|---|
| GET | `/api/health` | Health check aplikasi + status koneksi DB ringan |
| GET | `/api/public/streams/status` | Status online/offline kamera publik aktif (prober RTSP worker) -> `{ ts, stale, items }` |
| GET | `/api/public/stream/:id-atau-slug/hls` | Proxy HLS master playlist (rewrite URI ke `/api/public/stream/:id/hls/...`) |
| GET | `/api/public/stream/:id-atau-slug/hls/:file` | Proxy HLS playlist/segmen (query `session` + `_HLS_*` diteruskan ke MediaMTX) |
| GET | `/api/public/stream/:id-atau-slug/hls/:dir/:file` | Proxy HLS bersarang (mis. `video/seg.m4s`) |
| OPTIONS | `/api/public/*` | Preflight CORS (204). Hanya untuk origin di allowlist |

Endpoint publik lama (katalog kamera, thumbnail, proxy WebRTC) **sudah dihapus**. Endpoint publik yang tersisa hanya proxy HLS (`/api/public/stream/<id-atau-slug>/hls` + subpath) dan `GET /api/public/streams/status`.

Halaman:
- `GET /` → redirect `GET /cctv`.
- `GET /cctv` → tampilan publik 1:1 view lama; URL stream kamera portal relatif `/api/public/stream/<slug>/hls`, status same-origin `/api/public/streams/status`.
- `GET /auth` → halaman login admin; `GET /admin/login` → redirect `/auth`; setelah login → `/admin/*`; tanpa sesi admin diarahkan ke `/auth`.
- `GET /grid`, `GET /cameras/:id` → redirect `/cctv` (route publik Next lama).

Catatan stream:
- Path MediaMTX = `cam_<cameraId>`.
- Endpoint stream hanya melayani kamera dengan `isPublic=true && isActive=true`.
- Proxy HLS meneruskan query allowlist saja, urutan deterministik: `session` (regex `^[A-Za-z0-9._-]{1,128}$`, wajib untuk playlist turunan & segmen MediaMTX), lalu `_HLS_msn` (integer >= 0), `_HLS_part` (integer >= 0), `_HLS_skip` (`YES`|`NO`|`v2`). Tiga parameter terakhir dipertahankan demi kompatibilitas MediaMTX meski LL-HLS sudah dinonaktifkan (`hlsVariant: fmp4`). Query lain (mis. `token`, `foo`) dibuang.
- Playlist master/turunan di-rewrite ke path proxy, termasuk atribut `URI="..."` pada `#EXT-X-MAP`, `#EXT-X-MEDIA`, `#EXT-X-KEY`, `#EXT-X-PART`, `#EXT-X-PRELOAD-HINT`, `#EXT-X-RENDITION-REPORT`, dll. Query pada URI relatif dipertahankan.
- Proxy WebRTC lama sudah dihapus; config MediaMTX WebRTC tetap ada tapi UI/app tidak memakainya.
- Player `/cctv` dan modal player `/admin/live`: HLS fMP4 same-origin (`lowLatencyMode: false`) lewat URL relatif `/api/public/stream/<slug>/hls`, jadi tidak butuh CORS di localhost maupun domain publik. LL-HLS sudah dinonaktifkan.

### Status kamera realtime

`GET /api/public/streams/status` mengembalikan status kamera publik aktif hasil prober RTSP
langsung dari backend (bukan status MediaMTX; `sourceOnDemand` membuat path idle tidak ready).
Worker mengecek kamera berurutan (timeout ~3 dtk per kamera, jeda kecil, siklus ~18 dtk) sehingga
request tidak menunggu proses probe.

Respons sukses (`200`, envelope `{ "data": ... }`):

```json
{
  "data": {
    "ts": 1767000000000,
    "stale": false,
    "items": {
      "clx123cameraid": "online",
      "s4-pasar-sayur": "online",
      "clx456cameraid": "offline"
    }
  }
}
```

- `ts`: epoch milidetik siklus probe terakhir yang selesai; `null` bila belum pernah selesai.
- `stale`: `true` bila `ts` null atau lebih dari 45 detik sejak siklus terakhir selesai.
- `items`: map `cameraId -> "online" | "offline" | "unknown"`, hanya kamera `isActive && isPublic`. Kamera yang punya slug juga disertakan dengan alias `slug` (kunci = slug, status sama), agar polling yang memakai URL slug cocok.
  - `online`: DESCRIBE RTSP berhasil (200 OK, termasuk Digest/Basic auth).
  - `offline`: gagal koneksi/timeout/auth/path; detail error tidak diekspos di respons publik.
  - `unknown`: kamera belum selesai dicek (worker baru mulai/belum ada siklus) atau belum ada di map.
- Rate limit: 600 request / 60 detik per IP; header `X-RateLimit-Limit`, `X-RateLimit-Remaining`,
  `X-RateLimit-Reset`, `Cache-Control: no-store`; `429 RATE_LIMITED` + `Retry-After` bila lewat.
- CORS: mengikuti middleware `/api/public/*` (allowlist `CORS_ALLOWED_ORIGINS`).
- Polling disarankan tiap 5 detik dari klien polling (halaman `/cctv`). Kamera dengan status `unknown`/tidak ada di
  `items` perlakukan sebagai belum diketahui (jangan dianggap offline).

### CORS (lintas-origin)

Semua endpoint `/api/public/*` yang tersisa (`/api/public/streams/status`, proxy HLS master/turunan/init/segmen, termasuk respons error 404/429) bisa dipanggil lintas-origin sesuai allowlist, bila ada klien API dari origin lain. Halaman Next `/cctv` dan `/admin/live` memakai URL relatif same-origin sehingga tidak butuh CORS.

- Env `CORS_ALLOWED_ORIGINS`: daftar origin dipisah koma, contoh `CORS_ALLOWED_ORIGINS="https://portal.example.go.id"`. Tulis origin persis (`skema://host[:port]`); path seperti `/cctv` bukan bagian origin. Kosong/tidak ada → tidak ada header `Access-Control-Allow-Origin`. Wildcard `*` tidak didukung.
- Origin diizinkan: respons berisi `Access-Control-Allow-Origin: <origin persis>` + `Vary: Origin`. Tanpa `Access-Control-Allow-Credentials` (tidak butuh cookie).
- Preflight `OPTIONS`: `204` dengan `Access-Control-Allow-Methods: GET,HEAD,OPTIONS`, `Access-Control-Allow-Headers: Content-Type, Range, Accept, Origin`, `Access-Control-Max-Age: 86400`, plus ACAO+Vary.
- Origin asing/tidak ada header `Origin` → tanpa `Access-Control-Allow-Origin` (browser memblokir); `Vary: Origin` tetap diset. Middleware hanya aktif di `/api/public/:path*`; path `/api/*` lain (auth, operator, admin) tidak mendapat CORS.
- Implementasi: `src/middleware.ts` (matcher `/api/public/:path*`) + helper murni `src/lib/cors.ts`.

## Auth

| Method | Endpoint | Body | Deskripsi |
|---|---|---|---|
| POST | `/api/auth/login` | `{ email, password }` | Set cookie + `{ user, token }` |
| POST | `/api/auth/logout` | — | Hapus cookie |
| GET | `/api/auth/me` | — | `SessionUser` dari sesi aktif; 401 jika belum login |

## Operator (butuh login; role `operator`/`admin`)

| Method | Endpoint | Body/Query | Deskripsi |
|---|---|---|---|
| GET | `/api/cameras` | `q`, `nvrId`, `category`, `isPublic`, `isActive` | List semua kamera (admin view, termasuk privat/nonaktif) -> `CameraAdmin[]` |
| POST | `/api/cameras` | `CameraInput` | Tambah kamera; RTSP dibangun dari NVR bila `rtspUrl` kosong; daftarkan path ke MediaMTX |
| GET | `/api/cameras/:id` | — | Detail kamera admin |
| PUT | `/api/cameras/:id` | partial `CameraInput` | Update kamera + sinkronisasi path MediaMTX |
| DELETE | `/api/cameras/:id` | — | Hapus kamera + hapus path MediaMTX |
| GET | `/api/nvrs` | — | List NVR (tanpa password) -> `NvrAdmin[]` |
| POST | `/api/nvrs` | `NvrInput` | Tambah NVR (password dienkripsi) |
| GET | `/api/nvrs/:id` | — | Detail NVR |
| PUT | `/api/nvrs/:id` | partial `NvrInput` | Update NVR; password opsional (kosong = tidak diubah) |
| DELETE | `/api/nvrs/:id` | — | Hapus NVR (cascade kamera; hapus path MediaMTX) |
| POST | `/api/nvrs/test` | `{ host, port, brand, username?, password?, channel?, streamType?, nvrId? }` | Verifikasi login RTSP (DESCRIBE + Digest/Basic auth): `{ reachable, authenticated, statusCode, statusText, latencyMs, message, sampleRtspUrlMasked }`. Bila `nvrId` diisi & password kosong, backend memakai password NVR tersimpan. |
| POST | `/api/nvrs/discover` | `{ nvrId }` atau `{ host, port, brand, username, password }` + `{ maxChannels?: 1..64, streamType?: "sub"\|"main" }` | Scan channel RTSP 1..maxChannels untuk auto-detect kamera: `{ authenticated, reachable, statusCode, message, checkedChannels, found: [{ channel, streamType, suggestedName, rtspUrlMasked, tracks, alreadyRegistered }] }` |
| GET | `/api/health/streams` | — | Status semua kamera dari MediaMTX API -> `StreamHealthItem[]` |

## Admin (role `admin`)

| Method | Endpoint | Body/Query | Deskripsi |
|---|---|---|---|
| GET | `/api/users` | — | List user (tanpa password) -> `UserAdmin[]` |
| POST | `/api/users` | `UserInput` | Buat user |
| PUT | `/api/users/:id` | partial `UserInput` | Update user (password opsional) |
| DELETE | `/api/users/:id` | — | Hapus user (tidak boleh menghapus diri sendiri) |
| GET | `/api/audit-logs` | `page`, `pageSize`, `action`, `userId` | `{ items, total, page, pageSize }` |

## Admin/Operator — data legacy & live (butuh login; role `admin`/`operator`)

| Method | Endpoint | Body/Query | Deskripsi |
|---|---|---|---|
| GET | `/api/admin/legacy/stats` | — | Ringkasan dashboard -> `{ totalCctv, activeCctv, inactiveCctv, groups, wifiActive, visitsToday, visits30d, visitsTotal }`. Setelah cleanup `totalCctv=18` |
| GET | `/api/admin/legacy-cctv` | — | List 18 kamera legacy ber-slug (`LegacyCctv[]`) |
| PUT | `/api/admin/legacy-cctv/:id` | partial `{ name, groupId, groupName, address, latitude, longitude, isActive, sortOrder }` | Update kamera legacy; `groupId` harus ada (nama grup disinkronkan) |
| GET | `/api/admin/groups` | — | List grup wilayah (`LegacyGroup[]`) |
| POST | `/api/admin/groups` | `{ name, cabangId?, sortOrder? }` | Tambah grup (id = max+1) |
| PUT | `/api/admin/groups/:id` | partial `{ name, cabangId, sortOrder }` | Update grup |
| DELETE | `/api/admin/groups/:id` | — | Hapus grup (409 `CONFLICT` bila masih dipakai CCTV) |
| GET | `/api/admin/wifi` | — | List titik WiFi (`WifiSpot[]`) |
| POST | `/api/admin/wifi` | `{ name, ssid?, password?, address?, latitude, longitude }` | Tambah titik WiFi (id = max+1) |
| PUT | `/api/admin/wifi/:id` | partial `WifiInput` | Update titik WiFi |
| DELETE | `/api/admin/wifi/:id` | — | Hapus titik WiFi |
| GET | `/api/admin/settings` | — | `{ nm, running_text }` dari `SiteSetting` |
| PUT | `/api/admin/settings` | partial `{ nm, running_text }` | Upsert pengaturan situs |
| GET | `/api/admin/profile` | — | Profil perusahaan (`LegacyProfile`) |
| PUT | `/api/admin/profile` | partial `{ name, address, phone, email, logo, description, timeZone }` | Simpan profil perusahaan |
| GET | `/api/admin/live-cameras` | — | Kamera publik aktif ber-slug + status prober -> `{ items: [{ id, slug, name, status, hlsUrl }], ts, stale }`; `hlsUrl` = `/api/public/stream/<slug>/hls` untuk modal player HLS di `/admin/live` |

## Kode error standar

| HTTP | Code | Kapan |
|---|---|---|
| 400 | `BAD_REQUEST` / `INVALID_JSON` | Input tidak valid |
| 401 | `UNAUTHORIZED` | Belum login / token kadaluarsa |
| 403 | `FORBIDDEN` | Role tidak cukup |
| 404 | `NOT_FOUND` | Resource tidak ada / kamera tidak publik |
| 409 | `CONFLICT` | Duplikat (email, nvr+channel) |
| 422 | `VALIDATION_ERROR` | Gagal validasi zod |
| 429 | `RATE_LIMITED` | Melebihi rate limit |
| 502/503 | `STREAM_UNAVAILABLE` | MediaMTX tidak bisa dihubungi |

## Modul shared yang sudah tersedia (jangan diubah subagent)

- `src/lib/types.ts` — DTO & envelope
- `src/lib/validation.ts` — schema zod
- `src/lib/auth.ts` — JWT, hash password, cookie helper, `requireRole`
- `src/lib/http.ts` — `ok`, `created`, `fail`, `handleApiError`, `parseJsonBody`
- `src/lib/crypto.ts` — AES-256-GCM `encryptSecret` / `decryptSecret`
- `src/lib/rtsp.ts` — `buildRtspUrl`, `redactCredentials`
- `src/lib/media.ts` — `mediaMtxPath`, `cameraStreamLinks`, `MEDIAMTX_INTERNAL`
- `src/lib/api-client.ts` — `apiFetch`, `getJson`, `postJson`, `putJson`, `deleteJson`
- `src/lib/utils.ts` — `cn`, formatter, label maps
- `src/lib/prisma.ts` — Prisma singleton
