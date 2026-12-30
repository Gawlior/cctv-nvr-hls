// Di-generate dari cctv-frontend/application/views/display/index_live_v2.php (logika 1:1).
// Data disuntik lewat window.__CCTV_LIVE__ sebelum file ini dimuat.
(function () {
    'use strict';

    // Data injected safely from Display::index()
    const LIVE = window.__CCTV_LIVE__ || { cctv: [], wifi: [], groups: [], assetsBase: '/cctv/assets/' };
    const CCTV_DATA = LIVE.cctv || [];
    const WIFI_DATA = LIVE.wifi || [];
    const GROUP_DATA = LIVE.groups || [];
    const ASSET_ICON_CCTV = (LIVE.assetsBase || '/cctv/assets/') + 'img/icon/icon-marker-cctv-blue.png';
    const ASSET_ICON_WIFI = (LIVE.assetsBase || '/cctv/assets/') + 'img/icon/icon_marker_free_wifi.png';

    const DEFAULT_CENTER = [-7.6561073, 111.3256078];
    const DEFAULT_ZOOM = 14;

    const OSM_TILE = {
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        options: { maxZoom: 20, maxNativeZoom: 19, attribution: '&copy; OpenStreetMap contributors' }
    };

    const BASEMAPS = {
        street: { label: 'Street (OSM)' },
        light: { label: 'Light Clean' },
        dark: { label: 'Dark Night' }
    };

    // State
    let map = null;
    let activeTileLayer = null;
    let cctvLayerGroup = null;
    let wifiLayerGroup = null;
    let currentHls = null;
    let streamTimeout = null;
    let activeCctv = null;
    let activeWifi = null;
    let showWifiPass = false;
    let toastTimer = null;

    let currentLayerMode = 'all'; // 'all' | 'cctv' | 'wifi'
    let currentTab = 'cctv';      // 'cctv' | 'wifi'
    let selectedGroupId = 'all';
    let searchQuery = '';
    let currentBasemap = 'street';
    let mobileSheetState = 'half'; // 'mini' | 'half' | 'full'

    const cctvMarkerMap = new Map();
    const wifiMarkerMap = new Map();

    // Status kamera realtime (dari GET <origin-portal>/api/public/streams/status)
    // key: cameraId, value: 'online' | 'offline' | 'unknown'
    const cameraStatusMap = new Map();
    const STATUS_POLL_INTERVAL_MS = 5000;
    const STATUS_FETCH_TIMEOUT_MS = 4000;
    let statusPollInFlight = false;

    // DOM References
    const appEl = document.getElementById('liveApp');
    const sidebarEl = document.getElementById('sidebarPanel');
    const panelToggleBtn = document.getElementById('panelToggleBtn');
    const mobileListFab = document.getElementById('mobileListFab');
    const sheetHandleBtn = document.getElementById('sheetHandleBtn');
    const sheetHandleLabel = document.getElementById('sheetHandleLabel');
    const groupChipRow = document.getElementById('groupChipRow');
    const pointListEl = document.getElementById('pointList');
    const listMetaLabel = document.getElementById('listMetaLabel');
    const listActiveFilter = document.getElementById('listActiveFilter');
    const searchInput = document.getElementById('searchInput');
    const searchClearBtn = document.getElementById('searchClearBtn');

    const basemapBtn = document.getElementById('basemapBtn');
    const basemapMenu = document.getElementById('basemapMenu');
    const fitBoundsBtn = document.getElementById('fitBoundsBtn');
    const themeBtn = document.getElementById('themeBtn');
    const themeIcon = document.getElementById('themeIcon');

    const infoToggleBtn = document.getElementById('infoToggleBtn');
    const infoDrawer = document.getElementById('infoDrawer');
    const infoCloseBtn = document.getElementById('infoCloseBtn');
    const infoChevron = document.getElementById('infoChevron');

    // Video Modal Elements
    const videoModalLayer = document.getElementById('videoModalLayer');
    const videoModalCard = document.getElementById('videoModalCard');
    const videoModalTitle = document.getElementById('videoModalTitle');
    const videoModalGroup = document.getElementById('videoModalGroup');
    const videoModalAddress = document.getElementById('videoModalAddress');
    const videoEl = document.getElementById('cctvVideo');
    const videoOverlay = document.getElementById('videoOverlay');
    const videoSpinner = document.getElementById('videoSpinner');
    const videoOverlayText = document.getElementById('videoOverlayText');
    const videoOverlayRetryBtn = document.getElementById('videoOverlayRetryBtn');
    const streamStatus = document.getElementById('streamStatus');
    const streamStatusText = document.getElementById('streamStatusText');
    const modalCamStatus = document.getElementById('modalCamStatus');
    const modalCamStatusText = document.getElementById('modalCamStatusText');
    const videoCloseBtn = document.getElementById('videoCloseBtn');
    const videoReloadBtn = document.getElementById('videoReloadBtn');
    const videoTheaterBtn = document.getElementById('videoTheaterBtn');
    const videoTheaterLabel = document.getElementById('videoTheaterLabel');
    const videoCopyCoordBtn = document.getElementById('videoCopyCoordBtn');
    const videoMapsLink = document.getElementById('videoMapsLink');

    // WiFi Modal Elements
    const wifiModalLayer = document.getElementById('wifiModalLayer');
    const wifiModalTitle = document.getElementById('wifiModalTitle');
    const wifiModalAddress = document.getElementById('wifiModalAddress');
    const wifiSsidValue = document.getElementById('wifiSsidValue');
    const wifiPassValue = document.getElementById('wifiPassValue');
    const wifiCloseBtn = document.getElementById('wifiCloseBtn');
    const copySsidBtn = document.getElementById('copySsidBtn');
    const copyPassBtn = document.getElementById('copyPassBtn');
    const togglePassBtn = document.getElementById('togglePassBtn');
    const togglePassIcon = document.getElementById('togglePassIcon');
    const wifiMapsLink = document.getElementById('wifiMapsLink');

    const toastMsg = document.getElementById('toastMsg');

    // Utilities
    function isMobileView() {
        return window.innerWidth < 768;
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function showToast(message) {
        toastMsg.textContent = message;
        toastMsg.classList.add('is-show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toastMsg.classList.remove('is-show');
        }, 2200);
    }

    function copyText(text, successMsg) {
        if (!text) {
            showToast('Tidak ada teks untuk disalin');
            return;
        }
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(() => showToast(successMsg)).catch(() => fallbackCopy(text, successMsg));
        } else {
            fallbackCopy(text, successMsg);
        }
    }

    function fallbackCopy(text, successMsg) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            showToast(successMsg);
        } catch (e) {
            showToast('Gagal menyalin');
        }
        document.body.removeChild(ta);
    }

    // Theme Management (instant CSS filter on OSM tiles — zero reload & no API key)
    function applyTheme(theme, syncBasemap) {
        const next = theme === 'dark' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        themeIcon.className = next === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
        try { localStorage.setItem('cctv_live_theme', next); } catch (e) {}
        if (syncBasemap) {
            setBasemap(next === 'dark' ? 'dark' : 'street');
        }
    }

    function setBasemap(key) {
        const validKey = BASEMAPS[key] ? key : 'street';
        currentBasemap = validKey;
        if (map && !activeTileLayer) {
            activeTileLayer = L.tileLayer(OSM_TILE.url, OSM_TILE.options).addTo(map);
        }
        appEl.setAttribute('data-basemap', validKey);
        try { localStorage.setItem('cctv_live_basemap', validKey); } catch (e) {}

        basemapMenu.querySelectorAll('.basemap-option').forEach(btn => {
            btn.classList.toggle('is-active', btn.dataset.basemap === validKey);
        });
    }

    // Custom Marker Icons
    function createPinIcon(type, isActive, status) {
        const src = type === 'wifi' ? ASSET_ICON_WIFI : ASSET_ICON_CCTV;
        const isCctv = type !== 'wifi';
        const st = isCctv ? (status || 'unknown') : '';
        const cls = 'marker-pin' + (type === 'wifi' ? ' wifi-pin' : '') + (isActive ? ' is-active' : '') + (isCctv ? ' cam-status-' + st : '');
        const dot = isCctv ? '<span class="marker-status-dot" aria-hidden="true"></span>' : '';
        return L.divIcon({
            className: 'marker-pin-wrap',
            html: '<div class="' + cls + '">' + dot + '<img src="' + src + '" alt=""></div>',
            iconSize: [38, 46],
            iconAnchor: [19, 40]
        });
    }

    function updateMarkerStates() {
        cctvMarkerMap.forEach((marker, id) => {
            const item = CCTV_DATA.find(c => c.id === id);
            const st = item ? cameraStatusOf(item) : 'unknown';
            const isActive = Boolean(activeCctv && activeCctv.id === id);
            marker.options.title = (item ? item.name : 'CCTV') + ' — Kamera ' + statusLabel(st);
            marker.setIcon(createPinIcon('cctv', isActive, st));
            marker.setZIndexOffset(isActive ? 600 : 0);
        });
        wifiMarkerMap.forEach((marker, id) => {
            marker.setIcon(createPinIcon('wifi', Boolean(activeWifi && activeWifi.id === id)));
            marker.setZIndexOffset(activeWifi && activeWifi.id === id ? 600 : 0);
        });
        renderList();
    }

    // Map Initialization
    function initMap() {
        map = L.map('liveMap', {
            zoomControl: false,
            center: DEFAULT_CENTER,
            zoom: DEFAULT_ZOOM
        });

        L.control.zoom({ position: 'bottomright' }).addTo(map);

        // Saved theme & basemap
        let savedTheme = 'light';
        let savedBasemap = 'street';
        try {
            savedTheme = localStorage.getItem('cctv_live_theme') || 'light';
            savedBasemap = localStorage.getItem('cctv_live_basemap') || (savedTheme === 'dark' ? 'dark' : 'street');
        } catch (e) {}

        applyTheme(savedTheme, false);
        setBasemap(BASEMAPS[savedBasemap] ? savedBasemap : 'street');

        cctvLayerGroup = L.layerGroup().addTo(map);
        wifiLayerGroup = L.layerGroup().addTo(map);

        // Populate CCTV markers
        CCTV_DATA.forEach(item => {
            if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return;
            const marker = L.marker([item.lat, item.lng], {
                icon: createPinIcon('cctv', false),
                title: item.name
            });
            marker.on('click', () => openCctvModal(item, true));
            marker.addTo(cctvLayerGroup);
            cctvMarkerMap.set(item.id, marker);
        });

        // Populate WiFi markers
        WIFI_DATA.forEach(item => {
            if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return;
            const marker = L.marker([item.lat, item.lng], {
                icon: createPinIcon('wifi', false),
                title: item.name
            });
            marker.on('click', () => openWifiModal(item, true));
            marker.addTo(wifiLayerGroup);
            wifiMarkerMap.set(item.id, marker);
        });

        fitAllPoints(false);
    }

    function fitAllPoints(animate) {
        const coords = [];
        if (currentLayerMode === 'all' || currentLayerMode === 'cctv') {
            CCTV_DATA.forEach(i => { if (Number.isFinite(i.lat) && Number.isFinite(i.lng)) coords.push([i.lat, i.lng]); });
        }
        if (currentLayerMode === 'all' || currentLayerMode === 'wifi') {
            WIFI_DATA.forEach(i => { if (Number.isFinite(i.lat) && Number.isFinite(i.lng)) coords.push([i.lat, i.lng]); });
        }
        if (coords.length > 0) {
            const bounds = L.latLngBounds(coords);
            const padLeft = (!isMobileView() && !sidebarEl.classList.contains('is-collapsed')) ? 370 : 30;
            map.fitBounds(bounds, {
                paddingTopLeft: [padLeft, 95],
                paddingBottomRight: [40, 70],
                maxZoom: 16,
                animate: animate !== false
            });
        } else {
            map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
        }
    }

    function setLayerMode(mode) {
        currentLayerMode = mode;
        document.querySelectorAll('.seg-btn').forEach(btn => {
            btn.classList.toggle('is-active', btn.dataset.layer === mode);
        });
        if (mode === 'all') {
            if (!map.hasLayer(cctvLayerGroup)) cctvLayerGroup.addTo(map);
            if (!map.hasLayer(wifiLayerGroup)) wifiLayerGroup.addTo(map);
        } else if (mode === 'cctv') {
            if (!map.hasLayer(cctvLayerGroup)) cctvLayerGroup.addTo(map);
            if (map.hasLayer(wifiLayerGroup)) map.removeLayer(wifiLayerGroup);
            if (currentTab !== 'cctv') switchTab('cctv');
        } else if (mode === 'wifi') {
            if (map.hasLayer(cctvLayerGroup)) map.removeLayer(cctvLayerGroup);
            if (!map.hasLayer(wifiLayerGroup)) wifiLayerGroup.addTo(map);
            if (currentTab !== 'wifi') switchTab('wifi');
        }
    }

    // Group Chips & List Rendering
    function renderGroupChips() {
        if (currentTab !== 'cctv') {
            groupChipRow.style.display = 'none';
            return;
        }
        groupChipRow.style.display = 'flex';
        const chips = [
            '<button type="button" class="group-chip' + (selectedGroupId === 'all' ? ' is-active' : '') + '" data-group="all">Semua <span class="chip-num">' + CCTV_DATA.length + '</span></button>'
        ];
        GROUP_DATA.forEach(g => {
            const activeCls = String(selectedGroupId) === String(g.id) ? ' is-active' : '';
            chips.push(
                '<button type="button" class="group-chip' + activeCls + '" data-group="' + escapeHtml(g.id) + '">' +
                escapeHtml(g.name) + ' <span class="chip-num">' + g.count + '</span></button>'
            );
        });
        groupChipRow.innerHTML = chips.join('');

        groupChipRow.querySelectorAll('.group-chip').forEach(btn => {
            btn.addEventListener('click', () => {
                selectedGroupId = btn.dataset.group;
                renderGroupChips();
                renderList();
            });
        });
    }

    function renderList() {
        const q = searchQuery.trim().toLowerCase();

        if (currentTab === 'cctv') {
            const filtered = CCTV_DATA.filter(item => {
                const matchGroup = selectedGroupId === 'all' || String(item.groupId) === String(selectedGroupId);
                if (!matchGroup) return false;
                if (!q) return true;
                return (
                    item.name.toLowerCase().includes(q) ||
                    item.group.toLowerCase().includes(q) ||
                    item.address.toLowerCase().includes(q)
                );
            });

            const grpObj = GROUP_DATA.find(g => String(g.id) === String(selectedGroupId));
            listMetaLabel.textContent = 'Menampilkan ' + filtered.length + ' CCTV';
            listActiveFilter.textContent = grpObj ? grpObj.name : 'Semua Wilayah';

            if (filtered.length === 0) {
                pointListEl.innerHTML = '<div class="empty-state"><i class="fas fa-video-slash"></i><p>CCTV tidak ditemukan</p></div>';
                return;
            }

            pointListEl.innerHTML = filtered.map(item => {
                const isActive = activeCctv && activeCctv.id === item.id;
                const camSt = cameraStatusOf(item);
                return (
                    '<button type="button" class="point-card' + (isActive ? ' is-active' : '') + '" data-type="cctv" data-id="' + escapeHtml(item.id) + '" role="listitem">' +
                        '<span class="point-icon">' +
                            '<i class="fas fa-video" aria-hidden="true"></i>' +
                            '<span class="cam-dot cam-status-' + camSt + '" title="Kamera ' + statusLabel(camSt) + '" aria-label="Kamera ' + statusLabel(camSt) + '"></span>' +
                        '</span>' +
                        '<span class="point-info">' +
                            '<span class="point-name">' + escapeHtml(item.name) + '</span>' +
                            '<span class="point-sub">' + escapeHtml(item.group || item.address || 'Magetan') + '</span>' +
                        '</span>' +
                        '<span class="point-badge">' + (isActive ? 'DIPUTAR' : 'LIVE') + '</span>' +
                    '</button>'
                );
            }).join('');
        } else {
            const filtered = WIFI_DATA.filter(item => {
                if (!q) return true;
                return (
                    item.name.toLowerCase().includes(q) ||
                    item.ssid.toLowerCase().includes(q) ||
                    item.address.toLowerCase().includes(q)
                );
            });

            listMetaLabel.textContent = 'Menampilkan ' + filtered.length + ' WiFi';
            listActiveFilter.textContent = 'Free WiFi';

            if (filtered.length === 0) {
                pointListEl.innerHTML = '<div class="empty-state"><i class="fas fa-wifi"></i><p>Titik WiFi tidak ditemukan</p></div>';
                return;
            }

            pointListEl.innerHTML = filtered.map(item => {
                const isActive = activeWifi && activeWifi.id === item.id;
                return (
                    '<button type="button" class="point-card wifi-card' + (isActive ? ' is-active' : '') + '" data-type="wifi" data-id="' + escapeHtml(item.id) + '" role="listitem">' +
                        '<span class="point-icon" aria-hidden="true"><i class="fas fa-wifi"></i></span>' +
                        '<span class="point-info">' +
                            '<span class="point-name">' + escapeHtml(item.name) + '</span>' +
                            '<span class="point-sub">SSID: ' + escapeHtml(item.ssid || '-') + '</span>' +
                        '</span>' +
                        '<span class="point-badge">WIFI</span>' +
                    '</button>'
                );
            }).join('');
        }

        pointListEl.querySelectorAll('.point-card').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = Number(btn.dataset.id);
                if (btn.dataset.type === 'cctv') {
                    const item = CCTV_DATA.find(c => c.id === id);
                    if (item) openCctvModal(item, true);
                } else {
                    const item = WIFI_DATA.find(w => w.id === id);
                    if (item) openWifiModal(item, true);
                }
            });
        });
    }

    function switchTab(tab) {
        currentTab = tab;
        document.querySelectorAll('.tab-btn').forEach(btn => {
            const active = btn.dataset.tab === tab;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', String(active));
        });
        searchInput.placeholder = tab === 'cctv'
            ? 'Cari nama CCTV, grup, atau lokasi...'
            : 'Cari nama WiFi, SSID, atau alamat...';
        renderGroupChips();
        renderList();
    }

    // Sidebar / Bottom Sheet Toggle
    function setSidebarCollapsed(collapsed) {
        sidebarEl.classList.toggle('is-collapsed', collapsed);
        appEl.classList.toggle('sidebar-is-hidden', collapsed);
        panelToggleBtn.setAttribute('aria-expanded', String(!collapsed));
    }

    function cycleMobileSheet() {
        if (!isMobileView()) return;
        sidebarEl.classList.remove('sheet-mini', 'sheet-full');
        if (mobileSheetState === 'half') {
            mobileSheetState = 'full';
            sidebarEl.classList.add('sheet-full');
            sheetHandleLabel.textContent = 'Ketuk untuk perkecil daftar';
        } else if (mobileSheetState === 'full') {
            mobileSheetState = 'mini';
            sidebarEl.classList.add('sheet-mini');
            sheetHandleLabel.textContent = 'Ketuk untuk buka daftar';
        } else {
            mobileSheetState = 'half';
            sheetHandleLabel.textContent = 'Ketuk untuk perbesar daftar';
        }
    }

    // =================================================================
    // Centered Persistent Video Modal (ONLY closes via X button!)
    // =================================================================
    function destroyHls() {
        clearTimeout(streamTimeout);
        streamTimeout = null;
        if (currentHls) {
            try { currentHls.destroy(); } catch (e) {}
            currentHls = null;
        }
        try {
            videoEl.pause();
            videoEl.removeAttribute('src');
            videoEl.load();
        } catch (e) {}
    }

    function setStreamState(state, message) {
        streamStatus.className = 'stream-status';
        if (state === 'live') {
            streamStatus.classList.add('is-live');
            streamStatusText.textContent = 'LIVE';
            videoOverlay.classList.remove('is-visible');
        } else if (state === 'error') {
            streamStatus.classList.add('is-error');
            streamStatusText.textContent = 'OFFLINE';
            videoSpinner.style.display = 'none';
            videoOverlayRetryBtn.style.display = 'inline-flex';
            videoOverlayText.textContent = message || 'Siaran sedang tidak tersedia atau gagal dimuat.';
            videoOverlay.classList.add('is-visible');
        } else {
            streamStatusText.textContent = 'MENYAMBUNG';
            videoSpinner.style.display = 'block';
            videoOverlayRetryBtn.style.display = 'none';
            videoOverlayText.textContent = message || 'Menghubungkan ke siaran langsung...';
            videoOverlay.classList.add('is-visible');
        }
    }

    let streamSeq = 0;

    function startCctvStream(url) {
        destroyHls();
        const seq = ++streamSeq;
        if (!url) {
            setStreamState('error', 'URL stream CCTV belum tersedia.');
            return;
        }
        if (!/^https?:\/\//i.test(url)) {
            setStreamState('error', 'URL stream CCTV tidak valid (harus http/https).');
            return;
        }

        setStreamState('loading', 'Menghubungkan ke siaran langsung...');

        streamTimeout = setTimeout(() => {
            if (seq !== streamSeq) return;
            if (!videoEl.readyState || videoEl.readyState < 2) {
                setStreamState('error', 'Koneksi ke kamera terlalu lama. Coba muat ulang stream.');
            }
        }, 30000);

        if (window.Hls && Hls.isSupported()) {
            attachHls(url, seq);
        } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
            videoEl.src = url;
            videoEl.play().catch(() => {});
        } else {
            clearTimeout(streamTimeout);
            setStreamState('error', 'Browser Anda tidak mendukung pemutaran HLS.');
        }
    }

    // Akses frontend PHP selalu lewat domain publik/tunnel: HLS biasa lebih stabil
    // dibanding LL-HLS (banyak blocking request kecil). LL-HLS hanya untuk LAN di portal utama.
    function attachHls(url, seq) {
        const hls = new Hls({
            lowLatencyMode: false,
            fragLoadingTimeOut: 25000,
            manifestLoadingTimeOut: 25000,
            levelLoadingTimeOut: 25000,
            fragLoadingMaxRetry: 2,
            manifestLoadingMaxRetry: 2,
            levelLoadingMaxRetry: 2
        });
        currentHls = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (seq === streamSeq) videoEl.play().catch(() => {});
        });

        hls.on(Hls.Events.FRAG_LOADED, () => {
            if (seq !== streamSeq) return;
            clearTimeout(streamTimeout);
            setStreamState('live');
        });

        hls.on(Hls.Events.ERROR, (_evt, data) => {
            if (seq !== streamSeq || !data || !data.fatal) return;
            clearTimeout(streamTimeout);
            setStreamState('error', 'Stream CCTV sedang offline atau tidak dapat dijangkau.');
        });

        hls.loadSource(url);
        hls.attachMedia(videoEl);
    }

    // =================================================================
    // Status kamera realtime (polling /api/public/streams/status)
    // =================================================================
    function cameraIdFromUrl(url) {
        const m = String(url || '').match(/\/api\/public\/stream\/([^/?#]+)\/hls(?:[/?#]|$)/);
        if (!m) return null;
        try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
    }

    function portalOriginFromUrl(url) {
        try { return new URL(String(url || ''), window.location.origin).origin; } catch (e) { return null; }
    }

    function cameraStatusOf(item) {
        const id = cameraIdFromUrl(item && item.url);
        const st = id ? cameraStatusMap.get(id) : null;
        return st === 'online' || st === 'offline' ? st : 'unknown';
    }

    function statusLabel(status) {
        return status === 'online' ? 'Online' : status === 'offline' ? 'Offline' : 'Unknown';
    }

    function updateModalCamStatus(item) {
        const st = cameraStatusOf(item);
        modalCamStatus.className = 'cam-status-badge cam-status-' + st;
        modalCamStatusText.textContent = 'Kamera ' + statusLabel(st);
    }

    function updateCameraStatusUi() {
        updateMarkerStates();
        if (activeCctv) updateModalCamStatus(activeCctv);
    }

    async function pollStreamStatusOnce() {
        if (document.hidden || statusPollInFlight) return;

        const byOrigin = new Map();
        CCTV_DATA.forEach(item => {
            const cid = cameraIdFromUrl(item && item.url);
            const origin = cid ? portalOriginFromUrl(item.url) : null;
            if (!cid || !origin) return;
            if (!byOrigin.has(origin)) byOrigin.set(origin, []);
            byOrigin.get(origin).push(cid);
        });
        if (byOrigin.size === 0) return;

        statusPollInFlight = true;
        try {
            await Promise.all(Array.from(byOrigin.keys()).map(async (origin) => {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), STATUS_FETCH_TIMEOUT_MS);
                try {
                    const res = await fetch(origin + '/api/public/streams/status', {
                        method: 'GET',
                        cache: 'no-store',
                        signal: ctrl.signal
                    });
                    if (!res.ok) return; // rate-limit / error: pertahankan status terakhir
                    const body = await res.json();
                    const payload = body && body.data ? body.data : body;
                    const items = payload && payload.items;
                    if (!items || typeof items !== 'object') return;
                    let changed = false;
                    Object.keys(items).forEach(cid => {
                        const val = items[cid] === 'online' || items[cid] === 'offline' ? items[cid] : 'unknown';
                        if (cameraStatusMap.get(cid) !== val) {
                            cameraStatusMap.set(cid, val);
                            changed = true;
                        }
                    });
                    if (changed) updateCameraStatusUi();
                } catch (e) {
                    // Jaringan gagal / timeout / abort: jangan ubah status yang sudah ada
                } finally {
                    clearTimeout(timer);
                }
            }));
        } finally {
            statusPollInFlight = false;
        }
    }

    function startStatusPolling() {
        pollStreamStatusOnce();
        setInterval(pollStreamStatusOnce, STATUS_POLL_INTERVAL_MS);
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) pollStreamStatusOnce();
        });
    }

    function openCctvModal(item, panMap) {
        // Close WiFi modal if open so modals don't stack on top of each other
        if (activeWifi) closeWifiModal();

        activeCctv = item;
        updateModalCamStatus(item);
        videoModalTitle.textContent = item.name;
        videoModalGroup.textContent = item.group ? 'Wilayah: ' + item.group : 'CCTV Publik';
        videoModalAddress.textContent = item.address || (item.lat + ', ' + item.lng);
        videoMapsLink.href = 'https://www.google.com/maps?q=' + encodeURIComponent(item.lat + ',' + item.lng);

        videoModalLayer.classList.add('is-open');
        videoModalLayer.setAttribute('aria-hidden', 'false');

        // Collapse mobile bottom sheet slightly so modal sits cleanly on small screens
        if (isMobileView() && !sidebarEl.classList.contains('is-collapsed')) {
            setSidebarCollapsed(true);
        }

        if (panMap && map && Number.isFinite(item.lat) && Number.isFinite(item.lng)) {
            map.flyTo([item.lat, item.lng], Math.max(map.getZoom(), 16), { animate: true, duration: 0.7 });
        }

        updateMarkerStates();
        startCctvStream(item.url);
    }

    function closeCctvModal() {
        destroyHls();
        activeCctv = null;
        videoModalCard.classList.remove('is-theater');
        videoTheaterLabel.textContent = 'Perbesar';
        videoModalLayer.classList.remove('is-open');
        videoModalLayer.setAttribute('aria-hidden', 'true');
        updateMarkerStates();
    }

    // Video element native listeners
    videoEl.addEventListener('playing', () => {
        clearTimeout(streamTimeout);
        setStreamState('live');
    });
    videoEl.addEventListener('waiting', () => {
        if (activeCctv && !videoOverlay.classList.contains('is-visible')) {
            setStreamState('loading', 'Buffering siaran...');
        }
    });
    videoEl.addEventListener('error', () => {
        if (activeCctv && !window.Hls) {
            setStreamState('error', 'Stream gagal dimuat.');
        }
    });

    // =================================================================
    // Centered Persistent WiFi Modal (ONLY closes via X button!)
    // =================================================================
    function openWifiModal(item, panMap) {
        activeWifi = item;
        showWifiPass = false;

        wifiModalTitle.textContent = item.name;
        wifiModalAddress.textContent = item.address || 'Titik Free WiFi Publik';
        wifiSsidValue.textContent = item.ssid || '-';
        renderWifiPassword();
        wifiMapsLink.href = 'https://www.google.com/maps?q=' + encodeURIComponent(item.lat + ',' + item.lng);

        // If CCTV modal is open, keep CCTV modal persistent? No, avoid overlap by closing only if user opens WiFi detail on same center spot?
        // Actually per requirement "diklik lainnya tidak hilang" for CCTV modal, let's keep WiFi modal cleanly separate & only close CCTV if user clicked X.
        // Better: close WiFi modal when CCTV opens; if CCTV is currently open and user clicks WiFi, stack WiFi cleanly inside view or show brief toast — actually closing WiFi on X only is preserved.
        wifiModalLayer.classList.add('is-open');
        wifiModalLayer.setAttribute('aria-hidden', 'false');

        if (panMap && map && Number.isFinite(item.lat) && Number.isFinite(item.lng)) {
            map.flyTo([item.lat, item.lng], Math.max(map.getZoom(), 16), { animate: true, duration: 0.7 });
        }

        updateMarkerStates();
    }

    function renderWifiPassword() {
        if (!activeWifi || !activeWifi.password) {
            wifiPassValue.textContent = '(Tanpa Password)';
            togglePassBtn.style.display = 'none';
            copyPassBtn.style.display = 'none';
            return;
        }
        togglePassBtn.style.display = 'inline-flex';
        copyPassBtn.style.display = 'inline-flex';
        wifiPassValue.textContent = showWifiPass ? activeWifi.password : '•'.repeat(Math.min(Math.max(activeWifi.password.length, 6), 14));
        togglePassIcon.className = showWifiPass ? 'far fa-eye-slash' : 'far fa-eye';
    }

    function closeWifiModal() {
        activeWifi = null;
        wifiModalLayer.classList.remove('is-open');
        wifiModalLayer.setAttribute('aria-hidden', 'true');
        updateMarkerStates();
    }

    // Live WIB Clock
    function startClock() {
        const dateEl = document.getElementById('clockDate');
        const timeEl = document.getElementById('clockTime');
        function tick() {
            const now = new Date();
            try {
                const dateFmt = new Intl.DateTimeFormat('id-ID', {
                    timeZone: 'Asia/Jakarta',
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric'
                }).format(now);
                const timeFmt = new Intl.DateTimeFormat('id-ID', {
                    timeZone: 'Asia/Jakarta',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: false
                }).format(now).replace(/\./g, ':');
                dateEl.textContent = dateFmt;
                timeEl.textContent = timeFmt + ' WIB';
            } catch (e) {
                timeEl.textContent = now.toTimeString().slice(0, 8) + ' WIB';
            }
        }
        tick();
        setInterval(tick, 1000);
    }

    // Bind UI Events
    function bindEvents() {
        // Layer buttons
        document.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => setLayerMode(btn.dataset.layer));
        });

        // Sidebar tabs
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        });

        // Search
        searchInput.addEventListener('input', () => {
            searchQuery = searchInput.value;
            searchClearBtn.classList.toggle('is-visible', searchQuery.length > 0);
            renderList();
        });
        searchClearBtn.addEventListener('click', () => {
            searchInput.value = '';
            searchQuery = '';
            searchClearBtn.classList.remove('is-visible');
            renderList();
            searchInput.focus();
        });

        // Basemap dropdown
        basemapBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const open = basemapMenu.classList.toggle('is-open');
            basemapBtn.setAttribute('aria-expanded', String(open));
        });
        basemapMenu.querySelectorAll('.basemap-option').forEach(btn => {
            btn.addEventListener('click', () => {
                setBasemap(btn.dataset.basemap);
                basemapMenu.classList.remove('is-open');
                basemapBtn.setAttribute('aria-expanded', 'false');
            });
        });
        document.addEventListener('click', (e) => {
            if (!basemapBtn.contains(e.target) && !basemapMenu.contains(e.target)) {
                basemapMenu.classList.remove('is-open');
                basemapBtn.setAttribute('aria-expanded', 'false');
            }
        });

        // Fit Bounds
        fitBoundsBtn.addEventListener('click', () => fitAllPoints(true));

        // Theme toggle
        themeBtn.addEventListener('click', () => {
            const current = document.documentElement.getAttribute('data-theme');
            applyTheme(current === 'dark' ? 'light' : 'dark', true);
        });

        // Panel / Bottom Sheet toggle
        panelToggleBtn.addEventListener('click', () => {
            const collapsed = sidebarEl.classList.contains('is-collapsed');
            setSidebarCollapsed(!collapsed);
            if (isMobileView() && collapsed) {
                mobileSheetState = 'half';
                sidebarEl.classList.remove('sheet-mini', 'sheet-full');
                sheetHandleLabel.textContent = 'Ketuk untuk perbesar daftar';
            }
        });
        if (mobileListFab) {
            mobileListFab.addEventListener('click', () => {
                setSidebarCollapsed(false);
                mobileSheetState = 'half';
                sidebarEl.classList.remove('sheet-mini', 'sheet-full');
                sheetHandleLabel.textContent = 'Ketuk untuk perbesar daftar';
            });
        }
        sheetHandleBtn.addEventListener('click', cycleMobileSheet);

        // Info drawer
        infoToggleBtn.addEventListener('click', () => {
            const open = infoDrawer.classList.toggle('is-open');
            infoToggleBtn.setAttribute('aria-expanded', String(open));
            infoChevron.className = open ? 'fas fa-chevron-down' : 'fas fa-chevron-up';
        });
        infoCloseBtn.addEventListener('click', () => {
            infoDrawer.classList.remove('is-open');
            infoToggleBtn.setAttribute('aria-expanded', 'false');
            infoChevron.className = 'fas fa-chevron-up';
        });

        // Video modal buttons (ONLY close button closes modal!)
        videoCloseBtn.addEventListener('click', closeCctvModal);
        videoReloadBtn.addEventListener('click', () => {
            if (activeCctv) startCctvStream(activeCctv.url);
        });
        videoOverlayRetryBtn.addEventListener('click', () => {
            if (activeCctv) startCctvStream(activeCctv.url);
        });
        videoTheaterBtn.addEventListener('click', () => {
            const isTheater = videoModalCard.classList.toggle('is-theater');
            videoTheaterLabel.textContent = isTheater ? 'Normal' : 'Perbesar';
        });
        videoCopyCoordBtn.addEventListener('click', () => {
            if (activeCctv) copyText(activeCctv.lat + ', ' + activeCctv.lng, 'Koordinat disalin!');
        });

        // WiFi modal buttons (ONLY close button closes modal!)
        wifiCloseBtn.addEventListener('click', closeWifiModal);
        copySsidBtn.addEventListener('click', () => {
            if (activeWifi) copyText(activeWifi.ssid, 'SSID disalin!');
        });
        copyPassBtn.addEventListener('click', () => {
            if (activeWifi) copyText(activeWifi.password, 'Password WiFi disalin!');
        });
        togglePassBtn.addEventListener('click', () => {
            showWifiPass = !showWifiPass;
            renderWifiPassword();
        });

        // Default mobile sheet collapsed? Start in 'mini' on mobile so map is clearly visible!
        if (isMobileView()) {
            mobileSheetState = 'mini';
            sidebarEl.classList.add('sheet-mini');
            sheetHandleLabel.textContent = 'Daftar CCTV · Ketuk untuk buka';
        }

        window.addEventListener('resize', () => {
            if (!isMobileView()) {
                sidebarEl.classList.remove('sheet-mini', 'sheet-full');
            }
            if (map) map.invalidateSize();
        });
    }

    // Boot
    function bootLiveApp() {
        initMap();
        renderGroupChips();
        renderList();
        bindEvents();
        startClock();
        startStatusPolling();
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootLiveApp);
    } else {
        bootLiveApp();
    }
})();