// Ganti fungsi startCctvStream() di application/views/display/index_live_v2.php
// (sekitar baris 838-886) dengan blok ini. Tidak ada perubahan pada PHP/HTML.
// Perubahan:
// - validasi URL: tolak url non http/https (mis. file:///...) sebelum hls.js memuatnya
// - timeout start 15000 -> 30000
// - fragLoadingTimeOut/manifestLoadingTimeOut/levelLoadingTimeOut 12000 -> 25000
// - lowLatencyMode: true dulu, lalu fallback SEKALI ke lowLatencyMode: false saat fatal error
// - guard streamSeq: callback dari instance lama diabaikan, mustahil loop fallback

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
            attachHls(url, true, seq);
        } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
            videoEl.src = url;
            videoEl.play().catch(() => {});
        } else {
            clearTimeout(streamTimeout);
            setStreamState('error', 'Browser Anda tidak mendukung pemutaran HLS.');
        }
    }

    function attachHls(url, lowLatency, seq) {
        const hls = new Hls({
            lowLatencyMode: lowLatency,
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
            if (lowLatency) {
                // Fallback sekali: LL-HLS -> HLS biasa. Setelah ini lowLatency=false,
                // fatal berikutnya langsung berstatus error (tidak loop).
                try { hls.destroy(); } catch (e) {}
                if (currentHls === hls) currentHls = null;
                attachHls(url, false, seq);
                return;
            }
            clearTimeout(streamTimeout);
            setStreamState('error', 'Stream CCTV sedang offline atau tidak dapat dijangkau.');
        });

        hls.loadSource(url);
        hls.attachMedia(videoEl);
    }
