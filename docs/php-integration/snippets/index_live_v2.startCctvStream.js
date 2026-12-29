// Ganti fungsi startCctvStream() di application/views/display/index_live_v2.php
// (sekitar baris 838-886) dengan blok ini.
// Perubahan:
// - validasi URL: tolak URL non http/https (mis. file:///...) sebelum hls.js memuatnya
// - timeout start 15000 -> 30000; frag/manifest/levelLoadingTimeOut -> 25000; retry -> 2
// - HLS fMP4 standar (lowLatencyMode: false); LL-HLS sudah dinonaktifkan di portal
// - guard streamSeq: callback dari instance Hls lama diabaikan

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

    // HLS fMP4 standar. LL-HLS sudah dinonaktifkan di portal (blocking reload
    // terlalu lambat lewat Cloudflare Tunnel).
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
