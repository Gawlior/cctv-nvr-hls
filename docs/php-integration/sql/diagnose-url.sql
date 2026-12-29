-- DIAGNOSTIK SAJA (read-only). Jalankan di DB lama lewat phpMyAdmin/MySQL client.
-- Jangan menempelkan hasil yang memuat kredensial ke tiket/laporan publik.
-- Skema mengacu pada kode: cctv(id_cctv,id_group,id_cabang,id_domain,nm_cctv,
-- url_rtsp,url_directory,latitude,longitude,almt,stts,sort,date_created),
-- domain(id_domain,id_cabang,nm,stts), setting(id_setting,id_cabang,domain,url_xampp).

-- 1) Semua domain. Nilai nm harus https://... (bukan file:///, bukan C:\...).
--    URL stream publik = nm (domain.nm) . url_directory (cctv.url_directory).
SELECT id_domain, id_cabang, stts, nm
FROM domain
ORDER BY id_cabang, id_domain;

-- 2) Kamera aktif yang URL gabungannya BUKAN http(s): inilah kandidat penyebab
--    "may not load or link to file:///".
SELECT a.id_cctv, a.id_cabang, a.nm_cctv, a.stts, a.id_domain,
       c.nm AS nm_domain, a.url_directory,
       CONCAT(IFNULL(c.nm, ''), IFNULL(a.url_directory, '')) AS stream_url
FROM cctv a
LEFT JOIN domain c ON a.id_domain = c.id_domain
WHERE a.stts = 1
  AND CONCAT(IFNULL(c.nm, ''), IFNULL(a.url_directory, '')) NOT REGEXP '^https?://';

-- 3) Nilai mencurigakan di url_directory: mengandung ':' (file:, C:) atau '\' (path Windows).
SELECT id_cctv, id_cabang, nm_cctv, stts, id_domain, url_directory
FROM cctv
WHERE url_directory LIKE '%:%'
   OR url_directory LIKE '%file://%'
   OR url_directory LIKE '%\\\\%';

-- 4) Domain yang bukan https (mis. file:///C:/xampp/htdocs/cctv atau http://localhost).
SELECT id_domain, id_cabang, stts, nm
FROM domain
WHERE nm NOT LIKE 'https://%'
   OR nm LIKE '%file:%'
   OR nm LIKE '%xampp%';

-- 5) Setting lama (url_xampp hanya dipakai halaman admin cctv/terminal untuk ffmpeg,
--    tidak dipakai halaman publik, tapi menunjukkan asal path Windows).
SELECT id_setting, id_cabang, domain, url_xampp
FROM setting;

-- 6) Ringkasan cepat: jumlah kamera aktif per id_domain.
SELECT a.id_cabang, a.id_domain, c.nm AS nm_domain, COUNT(*) AS jml_aktif
FROM cctv a
LEFT JOIN domain c ON a.id_domain = c.id_domain
WHERE a.stts = 1
GROUP BY a.id_cabang, a.id_domain, c.nm;
