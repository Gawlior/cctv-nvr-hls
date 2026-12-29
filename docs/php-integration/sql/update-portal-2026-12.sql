-- UPDATE FINAL frontend PHP -> portal baru (cabang 1, 18 kamera yang cocok).
-- Jalankan di hosting SETELAH backup database (mysqldump / snapshot hosting).
-- Tidak mengubah stts, koordinat, nama, grup, atau kamera yang belum dipetakan.
--
-- Hasil URL stream:
--   https://cctv.saranganvision.my.id + /api/public/stream/<slug>/hls
--
-- Kamera yang BELUM dipetakan (12 kamera aktif lama + kamera nonaktif) tidak disentuh;
-- lihat mapping-kamera.csv kolom status.

-- 0) Backup manual dulu. Lihat kondisi awal:
SELECT id_domain, id_cabang, stts, nm, LENGTH(nm) AS panjang FROM domain ORDER BY id_cabang, id_domain;
SELECT id_cctv, id_cabang, id_domain, stts, nm_cctv, url_directory FROM cctv WHERE id_cabang = 1 ORDER BY id_cctv;

START TRANSACTION;

-- 1) Domain id 1 milik cabang 1 diarahkan ke portal (sekaligus membuang spasi di depan/belakang).
UPDATE domain
SET nm = 'https://cctv.saranganvision.my.id'
WHERE id_domain = 1 AND id_cabang = 1;

-- Rapikan spasi domain cabang 1 lain (tidak dipakai kamera terpetakan setelah UPDATE di bawah).
UPDATE domain SET nm = TRIM(nm) WHERE id_cabang = 1;

-- 2) Mapping legacy id_cctv -> slug portal (hanya yang cocok berdasar nama/lokasi).
CREATE TEMPORARY TABLE map_camera (
  id_cctv INT NOT NULL PRIMARY KEY,
  slug VARCHAR(64) NOT NULL
);

INSERT INTO map_camera (id_cctv, slug) VALUES
  (2, 's4-yos-sudarso'),  -- S4 Jl. Yos Sudarso
  (9, 's4-gubernur-surya'),  -- JL. Basuki Rahmat Barat - S4_Gubernur Suryo Alun-Alun 
  (11, 's4-pasar-sayur'),  -- Jl. Mayjend Sungkono - S4_Pasar Sayur
  (12, 'dr-soetomo'),  -- Jl. Dr. Soetomo - S3
  (14, 's3-mayjend-sukowati-asabri'),  -- Jl. Mayjend Sukowati - S3_KPR Asabri
  (25, 's4-jl-timor-lombok'),  -- S4_Jl Timor-Lombok
  (28, 'terminal-maospati'),  -- Terminal Maospati
  (29, 's4-cepoko'),  -- S4_Cepoko
  (30, 's4-milangasri'),  -- S4_Milangasri
  (31, 's4-parang'),  -- S4_Parang
  (36, 's4-pasar-plaosan'),  -- S3_Pasar Plaosan
  (37, 's3-sidorejo'),  -- S3_Sidorejo
  (39, 's3-polsek-plaosan'),  -- S3_Polsek Plaosan 
  (40, 's4-ngariboyo'),  -- S4_Ngariboyo
  (42, 's3-carat'),  -- S3_Carat
  (43, 's4-terung'),  -- S4_Terung
  (44, 's4-polsek-takeran'),  -- S3_Polsek Takeran
  (45, 's4-kawedanan');  -- S4_Kawedanan

-- 3) Preview wajib: URL baru tiap kamera (pastikan nama cocok sebelum lanjut).
SELECT a.id_cctv, a.nm_cctv, a.url_directory AS url_lama,
       CONCAT('https://cctv.saranganvision.my.id/api/public/stream/', m.slug, '/hls') AS url_baru
FROM map_camera m
JOIN cctv a ON a.id_cctv = m.id_cctv
ORDER BY a.id_cctv;

-- 4) Update hanya kamera cabang 1 yang terpetakan (stts tidak diubah).
UPDATE cctv a
JOIN map_camera m ON a.id_cctv = m.id_cctv
SET a.id_domain = 1,
    a.url_directory = CONCAT('/api/public/stream/', m.slug, '/hls')
WHERE a.id_cabang = 1;

-- 5) Verifikasi: harus 0 baris untuk 18 kamera terpetakan yang URL-nya tidak diawali https://
SELECT a.id_cctv, a.nm_cctv,
       CONCAT(IFNULL(d.nm, ''), IFNULL(a.url_directory, '')) AS stream_url
FROM cctv a
JOIN map_camera m ON a.id_cctv = m.id_cctv
LEFT JOIN domain d ON a.id_domain = d.id_domain
WHERE CONCAT(IFNULL(d.nm, ''), IFNULL(a.url_directory, '')) NOT LIKE 'https://%';

-- 6) Verifikasi: semua kamera aktif cabang 1 yang masih memakai domain/server lama (sisa yang belum dipetakan).
SELECT a.id_cctv, a.nm_cctv, a.stts, d.nm AS domain_lama, a.url_directory
FROM cctv a
LEFT JOIN domain d ON a.id_domain = d.id_domain
WHERE a.id_cabang = 1 AND a.stts = 1
  AND CONCAT(IFNULL(d.nm, ''), IFNULL(a.url_directory, '')) NOT LIKE 'https://cctv.saranganvision.my.id/%'
ORDER BY a.id_cctv;

-- Cek hasil di atas. Jika sesuai: COMMIT; Jika ada yang salah: ROLLBACK;
-- COMMIT;
