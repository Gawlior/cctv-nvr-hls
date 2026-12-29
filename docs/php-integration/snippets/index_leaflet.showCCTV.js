// Ganti blok setTimeout(...) di dalam showCCTV() pada
// application/views/display/index_leaflet.php (sekitar baris 410-437) dengan blok ini.
// Perubahan: validasi http/https, timeout 10000 -> 25000, retry 0 -> 2,
// LL-HLS dulu lalu fallback sekali ke HLS biasa, tanpa loop.

        setTimeout(function () {
            const videoEl = document.getElementById(videoId);
            if (!videoEl) return;

            const url = String(loc[3] || '');
            if (!/^https?:\/\//i.test(url)) {
                console.error('URL stream CCTV tidak valid (harus http/https).');
                return;
            }

            if (Hls.isSupported()) {
                const attach = function (lowLatency) {
                    if (currentHls) {
                        try { currentHls.destroy(); } catch (e) {}
                        currentHls = null;
                    }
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

                    hls.on(Hls.Events.ERROR, function (_evt, data) {
                        if (!data || !data.fatal || currentHls !== hls) return;
                        if (lowLatency) {
                            attach(false); // fallback sekali, tanpa loop
                            return;
                        }
                        try { hls.destroy(); } catch (e) {}
                        currentHls = null;
                    });

                    hls.loadSource(url);
                    hls.attachMedia(videoEl);
                };
                attach(true);
            } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
                // Safari iOS
                videoEl.src = url;
                videoEl.play().catch(function () {});
            } else {
                console.error('HLS tidak didukung browser ini.');
            }
        }, 150);
