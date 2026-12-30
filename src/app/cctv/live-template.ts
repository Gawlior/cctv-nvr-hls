// Markup 1:1 dari view publik PHP lama (arsip: backup-lama di temp).
// Placeholder {{...}} diisi oleh src/app/cctv/page.tsx.
export const LIVE_TEMPLATE = `<div class="live-app" id="liveApp">
    <!-- Full Viewport Map -->
    <div id="liveMap" class="live-map" role="region" aria-label="Peta lokasi CCTV dan Free WiFi"></div>

    <!-- Top Floating Bar -->
    <header class="topbar" role="banner">
        <div class="topbar-brand">
            <div class="brand-logo-wrap">
                <img src="{{ASSET}}assets/img/logo-ssp.png" alt="Logo">
            </div>
            <div class="brand-text">
                <h1 class="brand-title">{{APP_TITLE}}</h1>
                <div class="brand-badges">
                    <span class="stat-pill is-live"><span class="live-dot" aria-hidden="true"></span>LIVE</span>
                    <span class="stat-pill"><i class="fas fa-video" aria-hidden="true"></i> {{CCTV_COUNT}} CCTV</span>
                    <span class="stat-pill hide-xs"><i class="fas fa-wifi" aria-hidden="true"></i> {{WIFI_COUNT}} WiFi</span>
                    <span class="stat-pill hide-xs"><i class="fas fa-users" aria-hidden="true"></i> {{ONLINE_COUNT}} Online</span>
                </div>
            </div>
        </div>

        <div class="topbar-actions">
            <!-- Map Layer Filter -->
            <div class="segmented" role="group" aria-label="Filter layer peta">
                <button type="button" class="seg-btn is-active" data-layer="all">
                    <i class="fas fa-layer-group" aria-hidden="true"></i>
                    <span>Semua</span>
                </button>
                <button type="button" class="seg-btn" data-layer="cctv">
                    <i class="fas fa-video" aria-hidden="true"></i>
                    <span>CCTV</span>
                </button>
                <button type="button" class="seg-btn" data-layer="wifi">
                    <i class="fas fa-wifi" aria-hidden="true"></i>
                    <span>WiFi</span>
                </button>
            </div>

            <!-- Basemap Switcher -->
            <div class="basemap-wrap">
                <button type="button" class="ctrl-btn" id="basemapBtn" aria-haspopup="true" aria-expanded="false" aria-label="Pilih gaya peta" title="Pilih gaya peta">
                    <i class="fas fa-map" aria-hidden="true"></i>
                    <span class="btn-label">Peta</span>
                </button>
                <div class="basemap-menu" id="basemapMenu" role="menu">
                    <button type="button" class="basemap-option is-active" data-basemap="street" role="menuitem">
                        <i class="fas fa-road" aria-hidden="true"></i>
                        <span>Street (OSM)</span>
                        <i class="fas fa-check" aria-hidden="true"></i>
                    </button>
                    <button type="button" class="basemap-option" data-basemap="light" role="menuitem">
                        <i class="fas fa-sun" aria-hidden="true"></i>
                        <span>Light Clean</span>
                        <i class="fas fa-check" aria-hidden="true"></i>
                    </button>
                    <button type="button" class="basemap-option" data-basemap="dark" role="menuitem">
                        <i class="fas fa-moon" aria-hidden="true"></i>
                        <span>Dark Night</span>
                        <i class="fas fa-check" aria-hidden="true"></i>
                    </button>
                </div>
            </div>

            <!-- Fit Bounds -->
            <button type="button" class="ctrl-btn is-icon-only" id="fitBoundsBtn" aria-label="Tampilkan semua titik" title="Tampilkan semua titik">
                <i class="fas fa-compress-arrows-alt" aria-hidden="true"></i>
            </button>

            <!-- Theme Toggle -->
            <button type="button" class="ctrl-btn is-icon-only" id="themeBtn" aria-label="Ganti tema terang/gelap" title="Ganti tema">
                <i class="fas fa-moon" id="themeIcon" aria-hidden="true"></i>
            </button>

            <!-- Toggle Sidebar / Bottom Sheet -->
            <button type="button" class="ctrl-btn is-primary" id="panelToggleBtn" aria-expanded="true" aria-controls="sidebarPanel" title="Buka atau tutup daftar titik">
                <i class="fas fa-bars" aria-hidden="true"></i>
                <span class="btn-label">Daftar</span>
            </button>
        </div>
    </header>

    <!-- Collapsible Sidebar (Desktop/Tablet) / Bottom Sheet (Mobile) -->
    <aside class="sidebar" id="sidebarPanel" aria-label="Daftar titik CCTV dan Free WiFi">
        <button type="button" class="sheet-handle-btn" id="sheetHandleBtn" aria-label="Ubah tinggi daftar">
            <span class="sheet-handle-bar"></span>
            <span class="sheet-handle-label" id="sheetHandleLabel">Ketuk untuk perbesar daftar</span>
        </button>

        <div class="sidebar-head">
            <div class="sidebar-tabs" role="tablist">
                <button type="button" class="tab-btn is-active" data-tab="cctv" role="tab" aria-selected="true">
                    <i class="fas fa-video" aria-hidden="true"></i>
                    <span>CCTV</span>
                    <span class="tab-count" id="tabCctvCount">{{CCTV_COUNT}}</span>
                </button>
                <button type="button" class="tab-btn" data-tab="wifi" role="tab" aria-selected="false">
                    <i class="fas fa-wifi" aria-hidden="true"></i>
                    <span>Free WiFi</span>
                    <span class="tab-count" id="tabWifiCount">{{WIFI_COUNT}}</span>
                </button>
            </div>

            <div class="search-field">
                <i class="fas fa-search search-ico" aria-hidden="true"></i>
                <input type="text" id="searchInput" class="search-input" placeholder="Cari nama CCTV, grup, atau lokasi..." autocomplete="off" aria-label="Cari titik">
                <button type="button" id="searchClearBtn" class="search-clear" aria-label="Hapus pencarian" title="Hapus">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>

            <div class="chip-row" id="groupChipRow" aria-label="Filter berdasarkan wilayah"></div>
        </div>

        <div class="list-meta">
            <span id="listMetaLabel">Menampilkan {{CCTV_COUNT}} CCTV</span>
            <span id="listActiveFilter">Semua Wilayah</span>
        </div>

        <div class="sidebar-list" id="pointList" role="list"></div>
    </aside>

    <!-- Mobile Floating Button to Re-open Daftar CCTV -->
    <button type="button" class="mobile-list-fab" id="mobileListFab" aria-label="Buka Daftar CCTV">
        <i class="fas fa-list" aria-hidden="true"></i>
        <span>Daftar CCTV</span>
    </button>

    <!-- Bottom Slim Info Bar -->
    <footer class="bottombar" role="contentinfo">
        <div class="clock-pill" id="clockPill" aria-label="Tanggal dan waktu WIB">
            <i class="far fa-clock" aria-hidden="true"></i>
            <span class="clock-date" id="clockDate">{{NOW}}</span>
            <span id="clockTime">--:--:-- WIB</span>
        </div>

        <div class="ticker-viewport" aria-label="Informasi berjalan">
            <div class="ticker-track" id="tickerTrack">
                <span>{{RUNNING_TEXT}}</span>
                <span aria-hidden="true">{{RUNNING_TEXT}}</span>
                <span aria-hidden="true">{{RUNNING_TEXT}}</span>
                <span aria-hidden="true">{{RUNNING_TEXT}}</span>
            </div>
        </div>

        <button type="button" class="info-toggle-btn" id="infoToggleBtn" aria-expanded="false" aria-controls="infoDrawer">
            <span>Info</span>
            <i class="fas fa-chevron-up" id="infoChevron" aria-hidden="true"></i>
        </button>
    </footer>

    <!-- Info / Sponsor & Social Drawer -->
    <section class="info-drawer" id="infoDrawer" aria-label="Informasi pendukung dan media sosial">
        <button type="button" class="info-close-btn" id="infoCloseBtn" aria-label="Tutup panel info" title="Tutup">
            <i class="fas fa-times" aria-hidden="true"></i>
        </button>

        <div class="info-drawer-head">
            <div class="info-org">
                <strong class="info-brand">Sarangan Vision</strong>
                <span class="info-company">PT. Sarangan Sukses Perkasa</span>
                <span class="stat-pill is-live info-online-pill"><span class="live-dot" aria-hidden="true"></span> {{ONLINE_COUNT}} Pengunjung Aktif</span>
            </div>
        </div>

        <div class="info-section">
            <div class="info-section-label">Didukung Oleh Pihak Terkait</div>
            <div class="partner-logos">
                <span class="partner-item"><img src="{{ASSET}}assets/img/kominfo-mgt.png" alt="Diskominfo Magetan"></span>
                <span class="partner-item"><img src="{{ASSET}}assets/img/dishub-mgt.png" alt="Dishub Magetan"></span>
                <span class="partner-item"><img src="{{ASSET}}assets/img/pupr-mgt.png" alt="PUPR Magetan"></span>
                <span class="partner-item"><img src="{{ASSET}}assets/img/pariwisata-mgt.png" alt="Pariwisata Magetan"></span>
                <span class="partner-item"><img src="{{ASSET}}assets/img/kab-mgt.png" alt="Pemerintah Kab. Magetan"></span>
                <span class="partner-item"><img src="{{ASSET}}assets/img/polres-mgt.png" alt="Polres Magetan"></span>
                <span class="partner-item"><img src="{{ASSET}}assets/img/logo-ssp.png" alt="PT Sarangan Sukses Perkasa"></span>
            </div>
        </div>

        <div class="info-section">
            <div class="info-section-label">Media Sosial</div>
            <div class="social-links">
                <a href="https://www.instagram.com/saranganwifi?igsh=MWk2bTRzOWN4ZDZyNA==" class="social-chip" target="_blank" rel="noopener noreferrer">
                    <img src="{{ASSET}}assets/img/icon/ig.png" alt="">
                    <span>Instagram</span>
                </a>
                <a href="https://www.facebook.com/profile.php?id=61563152632798&mibextid=ZbWKwL" class="social-chip" target="_blank" rel="noopener noreferrer">
                    <img src="{{ASSET}}assets/img/icon/fb.png" alt="">
                    <span>Facebook</span>
                </a>
                <a href="https://www.tiktok.com/@saranganwifi?_t=8qX1XkgdpaS&_r=1" class="social-chip" target="_blank" rel="noopener noreferrer">
                    <img src="{{ASSET}}assets/img/icon/tiktok.png" alt="">
                    <span>TikTok</span>
                </a>
            </div>
        </div>

        <div class="info-section">
            <a href="/admin" class="social-chip" style="width:max-content;">
                <i class="fas fa-user-shield" aria-hidden="true"></i>
                <span>Admin Panel</span>
            </a>
        </div>
    </section>

    <!-- Centered Persistent CCTV Video Modal (closes ONLY via large X button) -->
    <div class="modal-layer" id="videoModalLayer" aria-hidden="true">
        <div class="modal-card" id="videoModalCard" role="dialog" aria-modal="false" aria-labelledby="videoModalTitle">
            <div class="modal-head">
                <div class="modal-title-wrap">
                    <div class="modal-title-row">
                        <span class="stream-status" id="streamStatus">
                            <span class="status-dot" aria-hidden="true"></span>
                            <span id="streamStatusText">Menyambung...</span>
                        </span>
                        <span class="cam-status-badge cam-status-unknown" id="modalCamStatus" title="Status kamera realtime">
                            <span class="cam-dot" aria-hidden="true"></span>
                            <span id="modalCamStatusText">Kamera Unknown</span>
                        </span>
                        <h2 class="modal-title" id="videoModalTitle">Memuat CCTV...</h2>
                    </div>
                    <p class="modal-subtitle" id="videoModalGroup">Wilayah</p>
                </div>
                <button type="button" class="modal-close-btn" id="videoCloseBtn" aria-label="Tutup video CCTV" title="Tutup">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>

            <div class="video-stage" id="videoStage">
                <video id="cctvVideo" autoplay muted playsinline></video>
                <div class="video-overlay" id="videoOverlay">
                    <div class="spinner" id="videoSpinner" aria-hidden="true"></div>
                    <p id="videoOverlayText">Menghubungkan ke siaran langsung...</p>
                    <button type="button" class="action-btn is-accent" id="videoOverlayRetryBtn" style="display:none;">
                        <i class="fas fa-redo-alt" aria-hidden="true"></i>
                        <span>Coba Lagi</span>
                    </button>
                </div>
            </div>

            <div class="modal-foot">
                <div class="modal-address">
                    <i class="fas fa-map-marker-alt" aria-hidden="true"></i>
                    <span id="videoModalAddress">-</span>
                </div>
                <div class="modal-actions">
                    <button type="button" class="action-btn" id="videoReloadBtn" title="Muat ulang stream">
                        <i class="fas fa-sync-alt" aria-hidden="true"></i>
                        <span>Muat Ulang</span>
                    </button>
                    <button type="button" class="action-btn hide-mobile" id="videoTheaterBtn" title="Perbesar ukuran jendela">
                        <i class="fas fa-expand-alt" aria-hidden="true"></i>
                        <span id="videoTheaterLabel">Perbesar</span>
                    </button>
                    <button type="button" class="action-btn hide-mobile" id="videoCopyCoordBtn" title="Salin koordinat">
                        <i class="far fa-copy" aria-hidden="true"></i>
                        <span>Koordinat</span>
                    </button>
                    <a href="#" class="action-btn is-accent" id="videoMapsLink" target="_blank" rel="noopener noreferrer">
                        <i class="fas fa-directions" aria-hidden="true"></i>
                        <span>Maps</span>
                    </a>
                </div>
            </div>
        </div>
    </div>

    <!-- Centered Persistent WiFi Modal (closes ONLY via large X button) -->
    <div class="modal-layer" id="wifiModalLayer" aria-hidden="true">
        <div class="modal-card is-wifi" id="wifiModalCard" role="dialog" aria-modal="false" aria-labelledby="wifiModalTitle">
            <div class="modal-head">
                <div class="wifi-head-icon" aria-hidden="true">
                    <i class="fas fa-wifi"></i>
                </div>
                <div class="modal-title-wrap">
                    <h2 class="modal-title" id="wifiModalTitle">Free WiFi</h2>
                    <p class="modal-subtitle" id="wifiModalAddress">-</p>
                </div>
                <button type="button" class="modal-close-btn" id="wifiCloseBtn" aria-label="Tutup detail WiFi" title="Tutup">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>
            <div class="wifi-body">
                <div class="wifi-field">
                    <div class="wifi-field-meta">
                        <div class="wifi-field-label">Nama Jaringan (SSID)</div>
                        <div class="wifi-field-value" id="wifiSsidValue">-</div>
                    </div>
                    <div class="wifi-field-btns">
                        <button type="button" class="action-btn is-accent" id="copySsidBtn">
                            <i class="far fa-copy" aria-hidden="true"></i>
                            <span>Salin</span>
                        </button>
                    </div>
                </div>

                <div class="wifi-field">
                    <div class="wifi-field-meta">
                        <div class="wifi-field-label">Password</div>
                        <div class="wifi-field-value" id="wifiPassValue">••••••••</div>
                    </div>
                    <div class="wifi-field-btns">
                        <button type="button" class="action-btn" id="togglePassBtn" aria-label="Tampilkan atau sembunyikan password" title="Tampilkan">
                            <i class="far fa-eye" id="togglePassIcon" aria-hidden="true"></i>
                        </button>
                        <button type="button" class="action-btn is-accent" id="copyPassBtn">
                            <i class="far fa-copy" aria-hidden="true"></i>
                            <span>Salin</span>
                        </button>
                    </div>
                </div>

                <a href="#" class="action-btn is-accent" id="wifiMapsLink" target="_blank" rel="noopener noreferrer" style="width:100%; height:42px;">
                    <i class="fas fa-directions" aria-hidden="true"></i>
                    <span>Buka Rute di Google Maps</span>
                </a>
            </div>
        </div>
    </div>

    <!-- Toast Notification -->
    <div class="toast-msg" id="toastMsg" role="status" aria-live="polite"></div>
</div>`;
