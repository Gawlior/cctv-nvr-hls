-- OPSI A (TEMPLATE). JANGAN dijalankan apa adanya.
-- 1) BACKUP DB dulu (mysqldump / snapshot hosting).
-- 2) Isi tabel mapping di bawah dari mapping-kamera.csv (cocokkan nama & channel
--    dengan data live; koordinat tidak diubah).
-- 3) Uji di staging; jalankan per transaksi; cek hasil SELECT terakhir.
--
-- Tujuan: URL stream publik menjadi
--   domain.nm . cctv.url_directory
-- = https://cctv.saranganvision.my.id . /api/public/stream/<portalCameraId>/hls

-- langkah 0: lihat domain yang ada
SELECT id_domain, id_cabang, stts, nm FROM domain ORDER BY id_cabang, id_domain;

-- langkah 1: buat SATU domain bersih per cabang (contoh cabang 1) bila belum ada.
-- Ganti nilai id_cabang sesuai kebutuhan.
INSERT INTO domain (id_cabang, nm, stts)
SELECT 1, 'https://cctv.saranganvision.my.id', 1
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM domain
  WHERE id_cabang = 1 AND nm = 'https://cctv.saranganvision.my.id'
);

SET @dom := (
  SELECT id_domain FROM domain
  WHERE id_cabang = 1 AND nm = 'https://cctv.saranganvision.my.id'
  ORDER BY id_domain LIMIT 1
);

-- langkah 2: mapping legacy id_cctv -> portal camera id (ISI DARI mapping-kamera.csv).
-- portal_camera_id harus persis id cuid dari /api/public/cameras.
CREATE TEMPORARY TABLE map_camera (
  id_cctv INT NULL,              -- NULL hanya untuk baris contoh; dihapus di bawah
  camera_id VARCHAR(64) NOT NULL
);

INSERT INTO map_camera (id_cctv, camera_id) VALUES
  (NULL, 'cmy8esljy001svctoikf3ukqi'); -- contoh baris 1: ganti NULL dengan id_cctv lama yang cocok
  -- , (..., '...')
;

DELETE FROM map_camera WHERE id_cctv IS NULL; -- buang baris contoh yang belum diisi

-- langkah 3: preview (wajib dicek sebelum UPDATE)
SELECT a.id_cctv, a.nm_cctv, a.url_directory AS url_lama,
       CONCAT('https://cctv.saranganvision.my.id/api/public/stream/', m.camera_id, '/hls') AS url_baru
FROM map_camera m
JOIN cctv a ON a.id_cctv = m.id_cctv;

-- langkah 4: UPDATE dalam transaksi (hanya kamera yang terpetakan, stts tidak diubah)
START TRANSACTION;
UPDATE cctv a
JOIN map_camera m ON a.id_cctv = m.id_cctv
SET a.id_domain = @dom,
    a.url_directory = CONCAT('/api/public/stream/', m.camera_id, '/hls');

-- cek: harus 0 baris dengan URL non-https untuk kamera aktif cabang yg dipetakan
SELECT a.id_cctv, a.nm_cctv,
       CONCAT(IFNULL(c.nm, ''), IFNULL(a.url_directory, '')) AS stream_url
FROM cctv a LEFT JOIN domain c ON a.id_domain = c.id_domain
WHERE a.stts = 1
  AND CONCAT(IFNULL(c.nm, ''), IFNULL(a.url_directory, '')) NOT REGEXP '^https://';

-- COMMIT;  -- jalankan hanya setelah preview & cek hasil sesuai
-- ROLLBACK; -- pakai ini bila ada yang tidak sesuai
