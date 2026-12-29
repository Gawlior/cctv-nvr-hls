<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no">
    <meta name="description" content="CCTV SARANGANVISION MAGETAN - Layanan Internet dan TV Digital">
    <meta name="keywords" content="CCTV Magetan, Live CCTV Magetan, CCTV Online Magetan">
    <meta name="robots" content="index, follow">
    <meta name="author" content="">
    <link rel="icon" type="image/png" sizes="16x16" href="<?= base_url('assets/img/icon/'); ?>favicon-16x16.png">
    <meta name="msapplication-TileColor" content="#ffffff">
    <meta name="theme-color" content="#ffffff">
    <title><?= $title; ?></title>

    <!-- Fonts & Template CSS -->
    <link href="<?= base_url('assets/'); ?>vendor/fontawesome-free/css/all.min.css" rel="stylesheet" type="text/css">
    <link href="https://fonts.googleapis.com/css?family=Nunito:200,200i,300,300i,400,400i,600,600i,700,700i,800,800i,900,900i" rel="stylesheet">
    <link href="<?= base_url('assets/'); ?>css/sb-admin-2.min.css" rel="stylesheet">
    <link href="<?= base_url('assets/'); ?>css/css-display.css" rel="stylesheet">

    <!-- HLS.js -->
    <script src="https://cdn.jsdelivr.net/npm/hls.js@latest"></script>

    <!-- ===== Leaflet (Pengganti Google Maps, TANPA API KEY) ===== -->
    <link rel="stylesheet" href="https://unpkg.com/leaflet/dist/leaflet.css"/>
    <script src="https://unpkg.com/leaflet/dist/leaflet.js"></script>

    <style>
        /* --- style kamu yang sudah ada --- */
        .map_canvas { width: 100%; height: 80vh; }
        .tanggal_hari_ini { width: 16.66%; height: 6vh; }
        .berita { width: 83.33%; height: 6vh; }
        .pencarian {
            border:2px solid #4e73df;
            display:none;
            position:absolute;
            top:80px;
            left:275px;
            transform:translateX(-50%);
            z-index:1000;
            background:#fff;
            width:90%;
            max-width:500px;
            border-radius:10px;
            padding:10px;
        }

        #search-icon {
            justify-content:center; align-items:center; width:200px; height:50px;
            border-radius:25px; background:#4e73df; color:#fff; font-size:1.2rem; font-weight:bold;
            box-shadow:0 4px 6px rgba(0,0,0,.1); cursor:pointer; transition:.3s; text-transform:uppercase; padding:0 15px;
            display:flex; gap:8px;
        }
        #search-icon:hover { background:#0056b3; box-shadow:0 6px 8px rgba(0,0,0,.2); transform:scale(1.05); }

        @media (max-width: 992px) {
            .map_canvas { height: 80vh; }
            .tanggal_hari_ini { width:25%; height:6vh; }
            .berita { width:75%; height:6vh; }
            #search-icon { width:150px; height:40px; font-size:.8rem; }
            .pencarian {
                border:2px solid #4e73df;
                display:none;
                position:absolute;
                top:80px;
                left:50%;
                transform:translateX(-50%);
                z-index:1000;
                background:#fff;
                width:90%;
                max-width:500px;
                border-radius:10px;
                padding:10px;
            }
        }
        @media (max-width: 768px) {
            .map_canvas { height:80vh; }
            .tanggal_hari_ini { width:33.33%; height:5vh; }
            .berita { width:66.66%; height:5vh; }
            #search-icon { width:150px; height:40px; font-size:.8rem; }
            .pencarian {
                border:2px solid #4e73df;
                display:none;
                position:absolute;
                top:80px;
                left:50%;
                transform:translateX(-50%);
                z-index:1000;
                background:#fff;
                width:90%;
                max-width:500px;
                border-radius:10px;
                padding:10px;
            }
        }
        @media (max-width: 450px) {
            .map_canvas { height:61vh; }
            .tanggal_hari_ini { width:33.33%; height:4vh; }
            .berita { width:66.66%; height:4vh; }
            .pencarian {
                border:2px solid #4e73df;
                display:none;
                position:absolute;
                top:80px;
                left:50%;
                transform:translateX(-50%);
                z-index:1000;
                background:#fff;
                width:90%;
                max-width:500px;
                border-radius:10px;
                padding:10px;
            }
        }

        /* Popup video biar nyaman */
        /* Popup khusus video CCTV */
        .popup-video {
            width: 480px;       /* default desktop */
            max-width: 85vw;    /* agar menyesuaikan layar kecil */
        }
        .popup-video video {
            width: 100%;
            height: auto;
            max-height: 50vh;   /* jangan sampai melebihi setengah layar */
            object-fit: cover;
        }

        /*.popup-video { width: 60vh; max-width: 80vw; }*/
        /*.popup-video video { width: 100%; height: 50vh; object-fit: cover; }*/
        .leaflet-container a { cursor: pointer; }
    </style>
</head>
<body class="bg-gradient-white">

<!-- ========================= Content Wrapper ========================= -->
<div id="content-wrapper">
<div id="content">
    <!-- Tombol Daftar CCTV -->
    <div id="search-icon">
      <i class="fas fa-search" style="margin-top:2px;"></i>
      <span>Daftar CCTV</span>
    </div>
    
    <!-- Panel Daftar CCTV -->
    <div class="pencarian shadow bg-white">
      
      <button class="close-btn" aria-label="Close"
              style="position:absolute; top:5px; right:10px;
                     font-size:20px; background:none; border:none; cursor:pointer;">&times;</button>
    
      <div style="display:flex; flex-direction:column; align-items:left; margin-top:20px;">
        <div style="display:flex; align-items:center; margin-bottom:2vh;">
          <div style="display:flex; flex-direction:column;">
            <h5 class="font-weight-bold text-primary text-left nm-perusahaan">SARANGAN VISION</h5>
          </div>
        </div>
        <h5 class="font-weight-bold text-primary text-left jml-cctv">(<?= $jml_cctv_online; ?> CCTV Aktif)</h5>
      </div>
    
      <div class="input-group mb-2">
        <input type="text" class="form-control" placeholder="Pencarian CCTV..." 
               id="search-box" style="font-size:2vh; padding:1vh;">
      </div>
      <small class="text-primary">*berdasarkan nama cctv</small>
    
      <div style="max-height:26vh; overflow-y:auto;">
        <ul id="cctv-list" class="mt-2 list-group">
          <?php foreach($dt_allCCTV as $row) {
            if($row['stts'] == 1) { ?>
            <a href="#" class="cctv-link" style="text-decoration:none;"
               data-latitude="<?= $row['latitude']; ?>"
               data-longitude="<?= $row['longitude']; ?>"
               data-name="<?= $row['nm_cctv']; ?>"
               data-url="<?= $row['nm_domain'].$row['url_directory'] ?>">
              <li class="list-group-item">
                <img src="<?= base_url('assets/img/icon/icon-marker-cctv-blue.png') ?>"
                     alt="CCTV Icon" style="width:20px; margin-right:10px; float:left;">
                <span style="display:block; overflow:hidden;"><?= $row['nm_cctv']; ?></span>
              </li>
            </a>
          <?php } } ?>
          <li class="no-results">CCTV tidak ditemukan</li>
        </ul>
      </div>
    </div>


    <!-- Map -->
    <div class="row" style="height:auto; position:relative;">
        <div id="map_canvas" class="map_canvas" style="width:100%;"></div>
    </div>

    <!-- Running text + tanggal -->
    <div style="height:auto; position:relative;" class="row shadow bg-white justify-content-center">
        <div class="bg-secondary text-center tanggal_hari_ini">
            <span class="h5 mb-0 font-weight-bold text-white tgl-hari-ini"><?= $now; ?></span>
        </div>
        <div class="bg-white text-center berita">
            <marquee class="h5 mb-0 font-weight-bold text-gray-800 mt-0 text-berjalan"><?= $dt_setting['running_text']; ?></marquee>
        </div>
    </div>

    <!-- Footer -->
    <div class="row bg-primary text-white pt-1">
        <div class="container-fluid">
            <div class="row mb-1">
                <div class="col-sm-4 text-center mb-1">
                    <span class="font-weight-bold nm-perusahaan-footer" style="font-size:18px;">PT. SARANGAN SUKSES PERKASA</span><br>
                    <span class="badge badge-success">( <?= $online_users.' Pengunjung '; ?> Sedang Aktif )</span>
                </div>
                <div class="col-sm-4 text-center mb-1">
                    <span class="font-weight-bold mb-1" style="font-size:18px;">Didukung Oleh:</span>
                    <div class="mt-2">
                        <a href="#" class="text-white mx-2"><img src="<?= base_url('assets/img/kominfo-mgt.png'); ?>" style="height:35px;"></a>
                        <a href="#" class="text-white mx-2"><img src="<?= base_url('assets/img/dishub-mgt.png'); ?>" style="height:35px;"></a>
                        <a href="#" class="text-white mx-2"><img src="<?= base_url('assets/img/pupr-mgt.png'); ?>" style="height:35px;"></a>
                        <a href="#" class="text-white mx-2"><img src="<?= base_url('assets/img/pariwisata-mgt.png'); ?>" style="height:35px;"></a>
                        <a href="#" class="text-white mx-2"><img src="<?= base_url('assets/img/kab-mgt.png'); ?>" style="height:35px;"></a>
                        <img src="<?= base_url('assets/img/polres-mgt.png'); ?>" style="height:35px;">
                        <a href="#" class="text-white mx-2"><img src="<?= base_url('assets/img/logo-ssp.png'); ?>" style="height:35px;"></a>
                    </div>
                </div>
                <div class="col-sm-4 text-center mb-1" style="text-decoration:none;">
                    <span class="font-weight-bold mb-1" style="font-size:18px;">Media Sosial</span>
                    <div class="mt-2">
                        <a href="https://www.instagram.com/saranganwifi?igsh=MWk2bTRzOWN4ZDZyNA==" class="text-white mx-2" target="_BLANK"><img src="<?= base_url('assets/img/icon/ig.png'); ?>" style="height:30px;"></a>
                        <a href="https://www.facebook.com/profile.php?id=61563152632798&mibextid=ZbWKwL" class="text-white mx-2" target="_BLANK"><img src="<?= base_url('assets/img/icon/fb.png'); ?>" style="height:30px;"></a>
                        <a href="https://www.tiktok.com/@saranganwifi?_t=8qX1XkgdpaS&_r=1" class="text-white mx-2" target="_BLANK"><img src="<?= base_url('assets/img/icon/tiktok.png'); ?>" style="height:30px;"></a>
                    </div>
                </div>
            </div>
        </div>
    </div>

</div> <!-- /#content -->
</div> <!-- /#content-wrapper -->
<!-- ========================= /Content Wrapper ========================= -->

<!-- Vendor JS -->
<script src="<?= base_url('assets/'); ?>vendor/jquery/jquery.min.js"></script>
<script src="<?= base_url('assets/'); ?>vendor/bootstrap/js/bootstrap.bundle.min.js"></script>
<script src="<?= base_url('assets/'); ?>vendor/jquery-easing/jquery.easing.min.js"></script>
<script src="<?= base_url('assets/'); ?>js/sb-admin-2.min.js"></script>
<script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
<script src="https://www.youtube.com/iframe_api"></script>

<!-- ====== LOGIKA PETA: Leaflet + OSM (tanpa API key) ====== -->
<script>
    let map;
    let infoPopup = null;
    let currentHls = null;
    const cctvMarkers = [];
    const wifiMarkers = [];

    // Custom icons (pakai aset kamu)
    const iconCCTV = L.icon({
        iconUrl: "<?= base_url('assets/img/icon/icon-marker-cctv-blue.png') ?>",
        iconSize: [33, 44],
        iconAnchor: [17, 35],
        popupAnchor: [0, -30]
    });
    const iconWifi = L.icon({
        iconUrl: "<?= base_url('assets/img/icon/icon_marker_free_wifi.png') ?>",
        iconSize: [33, 44],
        iconAnchor: [17, 35],
        popupAnchor: [0, -30]
    });

    function initLeafletMap() {
        // Center awal sama seperti sebelumnya
        map = L.map('map_canvas', { zoomControl: true })
            .setView([-7.6561073, 111.3256078], 16);

        // OSM tiles (gratis)
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 20,
            attribution: '© OpenStreetMap contributors'
        }).addTo(map);

        // Satu popup global biar gampang destroy HLS saat close
        infoPopup = L.popup({ 
            closeButton: true, 
            autoPan: true, 
            maxWidth: "80%", 
            autoPanPaddingTopLeft: L.point(0, 150),   // geser map lebih jauh ke bawah
            autoPanPaddingBottomRight: L.point(0, 50),
        });

        // Ketika popup ditutup → hentikan HLS
        map.on('popupclose', function () {
            if (currentHls) {
                try { currentHls.destroy(); } catch(e){}
                currentHls = null;
            }
        });

        // Muat data dari PHP (format array: [lat, lng, name, url] untuk CCTV; & [lat, lng, name, ssid, pass] untuk wifi)
        loadCCTVLocations(<?= $dt_AllCCTVInit; ?>);
        loadWifiLocations(<?= $dt_AllWifiInit; ?>);

        // Klik pada daftar CCTV di sidebar
        setupCCTVLinks();
    }

    function loadCCTVLocations(locations) {
        locations.forEach(function (loc, i) {
            const lat = parseFloat(loc[0]);
            const lng = parseFloat(loc[1]);
            const name = String(loc[2]);
            const url  = String(loc[3]); // M3U8

            const marker = L.marker([lat, lng], { icon: iconCCTV })
                .addTo(map)
                .on('click', function () {
                    showCCTV([lat, lng, name, url], i, marker);
                });

            // Simpan marker + data untuk pencarian by daftar
            cctvMarkers.push({ marker, lat, lng, name, url, index: i });
        });
    }

    function loadWifiLocations(locations) {
        locations.forEach(function (loc) {
            const lat = parseFloat(loc[0]);
            const lng = parseFloat(loc[1]);
            const name = String(loc[2]);
            const ssid = String(loc[3] ?? '');
            const pass = String(loc[4] ?? '');

            const marker = L.marker([lat, lng], { icon: iconWifi })
                .addTo(map)
                .on('click', function () {
                    showWifi([lat, lng, name, ssid, pass], marker);
                });

            wifiMarkers.push({ marker, lat, lng, name, ssid, pass });
        });
    }

    function showWifi(loc, marker) {
        const content = `
            <div style="width:500px; max-width:85vw;">
                <div style="font-weight:700; margin-bottom:6px;">${loc[2]}</div>
                <div>SSID : ${loc[3] || '-'}</div>
                <div>Password : ${loc[4] || '-'}</div>
            </div>
        `;
    
        infoPopup
            .setLatLng(marker.getLatLng())
            .setContent(content)
            .openOn(map);
    
        // Ambil posisi marker
        const targetLatLng = marker.getLatLng();
    
        map.flyTo(targetLatLng, 16, { animate: true, duration: 1.2 });
    }
    
    function smoothPanTo(targetLatLng, zoomLevel) {
        const currentCenter = map.getCenter();
        const steps = 20; // semakin banyak, semakin halus
        let currentStep = 0;
    
        const stepLat = (targetLatLng.lat - currentCenter.lat) / steps;
        const stepLng = (targetLatLng.lng - currentCenter.lng) / steps;
        const stepZoom = (zoomLevel - map.getZoom()) / steps;
    
        function animate() {
            if (currentStep < steps) {
                currentStep++;
                const lat = currentCenter.lat + stepLat * currentStep;
                const lng = currentCenter.lng + stepLng * currentStep;
                const z = map.getZoom() + stepZoom;
    
                map.setView([lat, lng], z, { animate: false });
                requestAnimationFrame(animate);
            }
        }
        animate();
    }

    function showCCTV(loc, index, marker) {
        // Hentikan stream sebelumnya
        if (currentHls) {
            try { currentHls.destroy(); } catch(e){}
            currentHls = null;
        }

        const videoId = 'video_' + index;
        const content = `
            <div class="popup-video" style="border:3px solid #4e73df; position:relative;">
                <div style="position:absolute; top:0; left:0; right:0; background:#fff; font-weight:700; font-size:14px; text-align:center; padding:6px;">
                    ${loc[2]}
                </div>
                <div style="padding-top:28px;">
                    <video id="${videoId}" autoplay muted controls type="application/x-mpegURL"></video>
                </div>
            </div>
        `;

        infoPopup
            .setLatLng(marker.getLatLng())
            .setContent(content)
            .openOn(map);

        // Setelah popup terpasang di DOM, attach HLS
        setTimeout(function () {
            const videoEl = document.getElementById(videoId);
            if (!videoEl) return;

            if (Hls.isSupported()) {
                currentHls = new Hls({
                    // opsi ringan anti buffer lama
                    fragLoadingTimeOut: 10000,
                    fragLoadingMaxRetry: 0
                });
                currentHls.loadSource(loc[3]); // URL M3U8
                currentHls.attachMedia(videoEl);
            } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
                // Safari iOS
                videoEl.src = loc[3];
                videoEl.play().catch(()=>{});
            } else {
                console.error('HLS tidak didukung browser ini.');
            }
        }, 150);

        // Smooth pan (flyTo)
        
        
        // Ambil posisi marker
        const targetLatLng = marker.getLatLng();
    
        // Geser latitude sedikit (supaya marker turun ke bawah layar)
        const latOffset = 0.0040; // negatif = geser peta ke atas
        const newLatLng = L.latLng(
            targetLatLng.lat + latOffset,
            targetLatLng.lng
        );
        
        smoothPanTo(newLatLng, 16);
        // map.flyTo(newLatLng, 16, { animate: true, duration: 1.2 });
    }

    // === Integrasi dengan daftar CCTV yang sudah ada di halaman ===
    function setupCCTVLinks() {
        document.querySelectorAll('.cctv-link').forEach(function (link) {
            const pencarianDiv = document.querySelector('.pencarian');
            const searchIcon = document.getElementById('search-icon');

            link.addEventListener('click', function (e) {
                e.preventDefault();

                // Tutup panel daftar biar map fokus
                if (pencarianDiv) pencarianDiv.style.display = 'none';
                if (searchIcon) searchIcon.style.display = 'flex';

                const lat = parseFloat(this.getAttribute('data-latitude'));
                const lng = parseFloat(this.getAttribute('data-longitude'));
                const name = this.getAttribute('data-name');
                const url  = this.getAttribute('data-url');

                // Cari marker yang cocok
                const found = cctvMarkers.find(m =>
                    Math.abs(m.lat - lat) < 1e-9 && Math.abs(m.lng - lng) < 1e-9
                );

                if (found) {
                    showCCTV([lat, lng, name, url], found.index, found.marker);
                } else {
                    // Jika belum ada markernya (skenario edge), buat sementara
                    const temp = L.marker([lat, lng], { icon: iconCCTV }).addTo(map);
                    showCCTV([lat, lng, name, url], Date.now(), temp);
                }
            });
        });
    }

    // === UI: buka/tutup panel daftar, dan pencarian list ===
    document.addEventListener('DOMContentLoaded', function () {
        const closeBtn = document.querySelector('.close-btn');
        const pencarianDiv = document.querySelector('.pencarian');
        const searchIcon = document.getElementById('search-icon');

        if (searchIcon) {
            searchIcon.addEventListener('click', function () {
                if (pencarianDiv) pencarianDiv.style.display = 'block';
                searchIcon.style.display = 'none';
            });
        }
        if (closeBtn) {
            closeBtn.addEventListener('click', function () {
                if (pencarianDiv) pencarianDiv.style.display = 'none';
                if (searchIcon) searchIcon.style.display = 'flex';
            });
        }

        const searchBox = document.getElementById('search-box');
        if (searchBox) {
            searchBox.addEventListener('input', function () {
                const filter = searchBox.value.toLowerCase();
                const listItems = document.querySelectorAll('#cctv-list .list-group-item');
                let found = false;

                listItems.forEach(function (item) {
                    if (item.textContent.toLowerCase().indexOf(filter) > -1) {
                        item.style.display = '';
                        found = true;
                    } else if (!item.classList.contains('no-results')) {
                        item.style.display = 'none';
                    }
                });
                const nores = document.querySelector('.no-results');
                if (nores) nores.style.display = found ? 'none' : 'block';
            });
        }

        // Init peta Leaflet
        initLeafletMap();

        // Sembunyikan panel daftar saat item diklik (sudah di-setup di setupCCTVLinks juga)
        document.querySelectorAll('.cctv-link').forEach(function (link) {
            const pencarianDiv = document.querySelector('.pencarian');
            const searchIcon = document.getElementById('search-icon');
            link.addEventListener('click', function () {
                if (pencarianDiv) pencarianDiv.style.display = 'none';
                if (searchIcon) searchIcon.style.display = 'flex';
            });
        });
    });
</script>
</body>
</html>
