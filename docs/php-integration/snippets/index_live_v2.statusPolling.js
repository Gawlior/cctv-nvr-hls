// Status kamera realtime untuk application/views/display/index_live_v2.php
// Backend: GET <origin-portal>/api/public/streams/status
//   -> envelope { data: { ts: number|null, stale: boolean, items: { "<cameraId-atau-slug>": "online"|"offline"|"unknown" } } }
// Snippet meng-unwrap body.data; items juga memuat alias slug (kunci = slug) untuk URL stream slug.
// cameraId diambil dari URL stream .../api/public/stream/<cameraId-atau-slug>/hls; origin ikut URL tsb.
// Polling 5 dtk, jeda saat document.hidden, timeout fetch 4 dtk (AbortController).
// Gagal / rate-limit: status terakhir dipertahankan; data awal = unknown (abu-abu).
// Dipakai bareng: createPinIcon(type, isActive, status), updateMarkerStates(), renderList(),
// modalCamStatus/modalCamStatusText (badge "Kamera Online/Offline/Unknown" di header modal).

    const cameraStatusMap = new Map(); // cameraId -> 'online' | 'offline' | 'unknown'
    const STATUS_POLL_INTERVAL_MS = 5000;
    const STATUS_FETCH_TIMEOUT_MS = 4000;
    let statusPollInFlight = false;

    function cameraIdFromUrl(url) {
        const m = String(url || '').match(/\/api\/public\/stream\/([^/?#]+)\/hls(?:[/?#]|$)/);
        if (!m) return null;
        try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
    }

    function portalOriginFromUrl(url) {
        try { return new URL(String(url || '')).origin; } catch (e) { return null; }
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
        updateMarkerStates(); // ikut memanggil renderList()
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
                    // jaringan gagal / timeout / abort: jangan ubah status yang sudah ada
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
