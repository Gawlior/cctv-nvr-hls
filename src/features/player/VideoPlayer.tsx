"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type HlsType from "hls.js";
import {
  AlertTriangle,
  Loader2,
  Maximize,
  Minimize,
  RefreshCw,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import type { CameraStatus, CameraStreamLinks } from "@/lib/types";
import { cameraStreamLinks } from "@/lib/media";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/public/StatusBadge";
import { resolvePlaybackMode, type PlaybackMode } from "@/features/player/playback-mode";

export type PlayerMode = PlaybackMode;
export type PlayerPhase = "idle" | "connecting" | "playing" | "error" | "offline";

export interface VideoPlayerProps {
  cameraId: string;
  name?: string;
  stream?: CameraStreamLinks;
  status?: CameraStatus;
  muted?: boolean;
  controls?: boolean;
  autoPlay?: boolean;
  mode?: PlayerMode;
  className?: string;
  showStatus?: boolean;
}

const WEBRTC_CONNECT_TIMEOUT_MS = 10000;
// HLS on-demand butuh waktu untuk menarik RTSP dari NVR, membuat segmen pertama,
// lalu melewati tunnel/CDN; beri waktu lebih panjang sebelum menyerah.
const HLS_START_TIMEOUT_MS = 30000;
const ICE_GATHER_TIMEOUT_MS = 2500;

function parseSessionFromLocation(location: string | null): string | null {
  if (!location) return null;
  try {
    const url = new URL(location, window.location.origin);
    const sid = url.searchParams.get("session");
    if (sid) return sid;
  } catch {
    // fall through to regex
  }
  const match = /[?&]session=([^&#]+)/.exec(location);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function buildWhepSessionUrl(whepUrl: string, sessionId: string): string {
  const sep = whepUrl.includes("?") ? "&" : "?";
  return `${whepUrl}${sep}session=${encodeURIComponent(sessionId)}`;
}

function waitForIceGathering(conn: RTCPeerConnection, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    if (conn.iceGatheringState === "complete") {
      resolve();
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      conn.removeEventListener("icegatheringstatechange", onChange);
      conn.removeEventListener("icecandidate", onCandidate);
      window.clearTimeout(timer);
      resolve();
    };
    const onChange = () => {
      if (conn.iceGatheringState === "complete") finish();
    };
    const onCandidate = (event: RTCPeerConnectionIceEvent) => {
      if (!event.candidate) finish();
    };
    conn.addEventListener("icegatheringstatechange", onChange);
    conn.addEventListener("icecandidate", onCandidate);
    const timer = window.setTimeout(finish, timeoutMs);
    // Event bisa saja sudah selesai sebelum listener terpasang
    if ((conn.iceGatheringState as string) === "complete") finish();
  });
}

export function VideoPlayer({
  cameraId,
  name,
  stream,
  status,
  muted: mutedProp,
  controls = false,
  autoPlay = true,
  mode = "auto",
  className,
  showStatus = true,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const resolvedStream = useMemo<CameraStreamLinks>(
    () => stream ?? cameraStreamLinks(cameraId),
    [stream, cameraId],
  );
  const whepUrl = resolvedStream.whepUrl;
  const hlsUrl = resolvedStream.hlsUrl;

  const [phase, setPhase] = useState<PlayerPhase>("idle");
  const [activeMode, setActiveMode] = useState<"webrtc" | "hls" | null>(null);
  const [hlsVariant, setHlsVariant] = useState<"ll" | "standard" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [forcePlay, setForcePlay] = useState(false);
  const [muted, setMuted] = useState(mutedProp ?? true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const isOffline = status === "offline";
  const gatedOffline = isOffline && !forcePlay;

  // Reset opt-in "try anyway" when switching cameras
  useEffect(() => {
    setForcePlay(false);
  }, [cameraId]);

  // Keep muted in sync with prop
  useEffect(() => {
    if (mutedProp !== undefined) setMuted(mutedProp);
  }, [mutedProp]);

  // Apply muted to element
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    video.defaultMuted = muted;
    if (!muted) {
      const p = video.play();
      if (p && typeof p.catch === "function") p.catch(() => undefined);
    }
  }, [muted]);

  // Fullscreen state
  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    const videoNode = videoRef.current;
    if (!videoNode) return;
    // Tipe non-null eksplisit agar tetap aman di dalam function declaration (hoisted) di bawah.
    const video: HTMLVideoElement = videoNode;

    let cancelled = false;
    const ac = new AbortController();
    let pc: RTCPeerConnection | null = null;
    let sessionId: string | null = null;
    let hls: HlsType | null = null;
    let nativeHls = false;
    let currentMode: "webrtc" | "hls" | null = null;
    let watchdogId: number | null = null;
    let hlsVariant: "ll" | "standard" = "ll";
    let fellBackToStandard = false;
    let hlsGeneration = 0;
    // Host publik (Cloudflare Tunnel/domain) memakai HLS langsung karena media
    // WebRTC UDP tidak bisa melewati tunnel; host LAN tetap WebRTC lebih dulu.
    const playbackMode = resolvePlaybackMode(
      mode,
      typeof window !== "undefined" ? window.location.hostname : undefined,
    );

    video.srcObject = null;
    video.removeAttribute("src");

    if (gatedOffline) {
      clearWatchdog();
      setPhase("offline");
      setActiveMode(null);
      setErrorMessage(null);
      try {
        video.pause();
        video.load();
      } catch {
        // ignore
      }
      return () => {
        cancelled = true;
        ac.abort();
      };
    }

    setPhase("connecting");
    setActiveMode(null);
    setHlsVariant(null);
    setErrorMessage(null);

    function clearWatchdog() {
      if (watchdogId !== null) {
        window.clearTimeout(watchdogId);
        watchdogId = null;
      }
    }

    function armWatchdog(timeoutMs: number) {
      clearWatchdog();
      watchdogId = window.setTimeout(() => {
        if (cancelled) return;
        if (currentMode === "webrtc") {
          if (playbackMode === "hls") return;
          teardownWebRtc();
          if (playbackMode === "auto") void startHls();
          else fail("Waktu koneksi WebRTC habis. Silakan coba lagi.");
        } else if (currentMode === "hls") {
          if (!nativeHls && hlsVariant === "ll" && fallbackToStandardHls()) return;
          fail("Stream tidak merespons. Silakan coba lagi.");
        }
      }, timeoutMs);
    }

    function attemptPlay() {
      if (cancelled) return;
      const p = video.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          if (cancelled) return;
          if (!video.muted) {
            video.muted = true;
            setMuted(true);
            const retry = video.play();
            if (retry && typeof retry.catch === "function") retry.catch(() => undefined);
          }
        });
      }
    }

    function handleMediaReady() {
      if (cancelled || !currentMode) return;
      clearWatchdog();
      setActiveMode(currentMode);
      setPhase("playing");
      setErrorMessage(null);
    }

    function fail(message: string) {
      if (cancelled) return;
      clearWatchdog();
      teardownHls();
      setErrorMessage(message);
      setPhase("error");
    }

    function teardownHls() {
      hlsGeneration += 1;
      if (hls) {
        try {
          hls.destroy();
        } catch {
          // ignore
        }
        hls = null;
      }
      if (nativeHls) {
        nativeHls = false;
      }
    }

    // LL-HLS gagal/timeout -> HLS biasa pada URL yang sama, sekali per sesi pemutaran.
    function fallbackToStandardHls(): boolean {
      if (cancelled || currentMode !== "hls" || fellBackToStandard) return false;
      if (nativeHls) return false;
      fellBackToStandard = true;
      teardownHls();
      void startHls("standard");
      return true;
    }

    function teardownWebRtc() {
      const conn = pc;
      if (conn) {
        conn.ontrack = null;
        conn.onconnectionstatechange = null;
        conn.oniceconnectionstatechange = null;
        try {
          conn.close();
        } catch {
          // ignore
        }
        if (pc === conn) pc = null;
      }
      const sid = sessionId;
      sessionId = null;
      if (sid) {
        try {
          void fetch(buildWhepSessionUrl(whepUrl, sid), {
            method: "DELETE",
            keepalive: true,
            cache: "no-store",
          }).catch(() => undefined);
        } catch {
          // ignore
        }
      }
      if (currentMode === "webrtc") {
        const current = video.srcObject;
        if (current instanceof MediaStream) {
          current.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch {
              // ignore
            }
          });
        }
        video.srcObject = null;
      }
    }

    function handleWebRtcLost(message: string) {
      if (cancelled) return;
      teardownWebRtc();
      if (playbackMode === "webrtc") {
        fail(message);
        return;
      }
      if (playbackMode === "hls") return;
      void startHls();
    }

    function handleConnectionState(conn: RTCPeerConnection) {
      if (cancelled || pc !== conn) return;
      if (conn.connectionState === "failed") {
        handleWebRtcLost("Koneksi WebRTC gagal.");
      }
    }

    function handleIceState(conn: RTCPeerConnection) {
      if (cancelled || pc !== conn) return;
      if (conn.iceConnectionState === "failed") {
        handleWebRtcLost("Koneksi ICE WebRTC gagal.");
      }
    }

    async function startWebRtc() {
      if (cancelled) return;
      if (!whepUrl || typeof RTCPeerConnection === "undefined") {
        if (playbackMode === "webrtc") {
          fail("Browser tidak mendukung WebRTC.");
        } else {
          void startHls();
        }
        return;
      }
      currentMode = "webrtc";
      setActiveMode("webrtc");
      armWatchdog(WEBRTC_CONNECT_TIMEOUT_MS);

      const conn = new RTCPeerConnection({ iceServers: [] });
      pc = conn;
      const remoteStream = new MediaStream();

      conn.onconnectionstatechange = () => handleConnectionState(conn);
      conn.oniceconnectionstatechange = () => handleIceState(conn);
      conn.ontrack = (event: RTCTrackEvent) => {
        if (cancelled || pc !== conn) return;
        const inbound = event.streams[0];
        if (inbound) {
          video.srcObject = inbound;
        } else {
          remoteStream.addTrack(event.track);
          video.srcObject = remoteStream;
        }
        attemptPlay();
      };

      try {
        conn.addTransceiver("video", { direction: "recvonly" });
        conn.addTransceiver("audio", { direction: "recvonly" });

        const offer = await conn.createOffer();
        await conn.setLocalDescription(offer);
        await waitForIceGathering(conn, ICE_GATHER_TIMEOUT_MS);
        if (cancelled || pc !== conn) return;

        const offerSdp = conn.localDescription?.sdp ?? offer.sdp;
        if (!offerSdp) throw new Error("SDP offer kosong.");

        const res = await fetch(whepUrl, {
          method: "POST",
          headers: { "Content-Type": "application/sdp" },
          body: offerSdp,
          signal: ac.signal,
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(`WHEP gagal (${res.status}).`);
        }
        const answerSdp = await res.text();
        if (!answerSdp || !answerSdp.includes("v=0")) {
          throw new Error("SDP answer tidak valid.");
        }
        sessionId = parseSessionFromLocation(res.headers.get("Location"));
        if (cancelled || pc !== conn) return;

        await conn.setRemoteDescription({ type: "answer", sdp: answerSdp });
      } catch (err) {
        if (cancelled || ac.signal.aborted) return;
        if (pc !== conn) return;
        const message =
          err instanceof DOMException && err.name === "AbortError"
            ? "Koneksi dibatalkan."
            : err instanceof Error
              ? err.message
              : "Gagal menghubungkan WebRTC.";
        handleWebRtcLost(message);
      }
    }

    async function startHls(variant: "ll" | "standard" = "ll") {
      if (cancelled) return;
      const gen = ++hlsGeneration;
      currentMode = "hls";
      hlsVariant = variant;
      setActiveMode("hls");
      setHlsVariant(variant);
      setPhase("connecting");
      setErrorMessage(null);
      video.srcObject = null;
      video.removeAttribute("src");
      armWatchdog(HLS_START_TIMEOUT_MS);

      if (!hlsUrl) {
        fail("URL HLS tidak tersedia.");
        return;
      }

      try {
        const mod = await import("hls.js");
        if (cancelled || gen !== hlsGeneration) return;
        const Hls = mod.default;

        if (Hls.isSupported()) {
          let recoveredNetwork = false;
          let recoveredMedia = false;
          const instance = new Hls({
            lowLatencyMode: variant === "ll",
            enableWorker: true,
          });
          hls = instance;

          instance.on(Hls.Events.MANIFEST_PARSED, () => {
            if (cancelled || hls !== instance) return;
            attemptPlay();
          });
          instance.on(Hls.Events.ERROR, (_event, data) => {
            if (cancelled || hls !== instance || !data.fatal) return;
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !recoveredNetwork) {
              recoveredNetwork = true;
              try {
                instance.startLoad();
                return;
              } catch {
                // fall through
              }
            }
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recoveredMedia) {
              recoveredMedia = true;
              try {
                instance.recoverMediaError();
                return;
              } catch {
                // fall through
              }
            }
            if (variant === "ll" && fallbackToStandardHls()) return;
            fail("Stream HLS gagal diputar. Silakan coba lagi.");
          });

          instance.loadSource(hlsUrl);
          instance.attachMedia(video);
          attemptPlay();
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          // Native HLS (Safari): browser menangani sendiri, tanpa varian konfigurasi.
          nativeHls = true;
          hlsVariant = "standard";
          setHlsVariant(null);
          video.src = hlsUrl;
          attemptPlay();
        } else {
          fail("Browser tidak mendukung pemutaran HLS.");
        }
      } catch {
        if (!cancelled) fail("Gagal memuat pemutar HLS.");
      }
    }

    video.addEventListener("playing", handleMediaReady);
    video.addEventListener("loadeddata", handleMediaReady);

    if (playbackMode === "hls") {
      void startHls();
    } else {
      void startWebRtc();
    }

    return () => {
      cancelled = true;
      clearWatchdog();
      ac.abort();
      video.removeEventListener("playing", handleMediaReady);
      video.removeEventListener("loadeddata", handleMediaReady);
      teardownWebRtc();
      teardownHls();
      try {
        video.pause();
      } catch {
        // ignore
      }
      video.srcObject = null;
      video.removeAttribute("src");
      try {
        video.load();
      } catch {
        // ignore
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraId, whepUrl, hlsUrl, mode, retryToken, gatedOffline]);

  const handleRetry = useCallback(() => {
    setRetryToken((n) => n + 1);
  }, []);

  const handleTryOffline = useCallback(() => {
    setForcePlay(true);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        void document.exitFullscreen().catch(() => undefined);
      } else if (el.requestFullscreen) {
        void el.requestFullscreen().catch(() => undefined);
      }
    } catch {
      // ignore
    }
  }, []);

  const badgeLabel =
    activeMode === "webrtc"
      ? "WebRTC"
      : activeMode === "hls"
        ? hlsVariant === "ll"
          ? "HLS-LL"
          : "HLS"
        : null;
  const isPlaying = phase === "playing";

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black",
        className,
      )}
      role="region"
      aria-label={name ? `Pemutar video ${name}` : `Pemutar video kamera ${cameraId}`}
    >
      <video
        ref={videoRef}
        className="h-full w-full bg-black object-contain"
        controls={controls}
        autoPlay={autoPlay}
        playsInline
        muted={muted}
        preload="auto"
        aria-label={name ? `Stream ${name}` : "Stream kamera"}
      />

      {/* Top overlay: status + mode badge */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {showStatus && status && <StatusBadge status={status} className="bg-ink-950/70 backdrop-blur" />}
          {badgeLabel && (
            <span
              className={cn(
                "badge backdrop-blur",
                activeMode === "webrtc"
                  ? "border-accent/40 bg-accent/15 text-accent"
                  : "border-amber-400/30 bg-amber-400/10 text-amber-300",
              )}
              title={
                activeMode === "webrtc"
                  ? "Streaming latensi rendah via WebRTC"
                  : hlsVariant === "ll"
                    ? "Streaming latensi rendah via LL-HLS"
                    : "Streaming cadangan via HLS"
              }
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  activeMode === "webrtc" ? "bg-accent" : "bg-amber-300",
                  isPlaying && "animate-pulse",
                )}
                aria-hidden="true"
              />
              {badgeLabel}
            </span>
          )}
        </div>
        {name && (
          <span className="max-w-[65%] truncate rounded-md bg-ink-950/60 px-2 py-0.5 text-[11px] font-medium text-slate-200 backdrop-blur">
            {name}
          </span>
        )}
      </div>

      {/* Center state overlay */}
      {phase === "connecting" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-ink-950/60 px-4 text-center backdrop-blur-[2px]">
          <Loader2 className="h-8 w-8 animate-spin text-accent" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-200" role="status">
            Menghubungkan stream...
          </p>
          {activeMode && (
            <p className="text-[11px] uppercase tracking-wider text-slate-400">
              Mencoba {activeMode === "webrtc" ? "WebRTC" : hlsVariant === "ll" ? "HLS-LL" : "HLS"}
            </p>
          )}
        </div>
      )}

      {phase === "offline" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-ink-950/80 px-4 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-red-400/30 bg-red-500/10 text-red-300">
            <WifiOff className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-100" role="status">
              Kamera offline
            </p>
            <p className="text-xs text-slate-400">
              Kamera ini sedang tidak mengirim stream. Kamu tetap bisa mencoba memutar.
            </p>
          </div>
          <button type="button" onClick={handleTryOffline} className="btn-secondary text-xs">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Coba putar
          </button>
        </div>
      )}

      {phase === "error" && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-ink-950/85 px-4 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-amber-400/30 bg-amber-400/10 text-amber-300">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-100" role="alert">
              Stream tidak dapat diputar
            </p>
            <p className="max-w-xs text-xs text-slate-400">
              {errorMessage ?? "Terjadi kesalahan saat menghubungkan ke kamera."}
            </p>
            {activeMode === "hls" ? (
              <p className="max-w-sm text-[11px] leading-relaxed text-slate-500">
                Jika kamera memakai H.265/HEVC, ubah sub-stream NVR ke H.264 agar HLS kompatibel
                di semua perangkat. Untuk WebRTC, akses dari jaringan lokal lewat alamat IP LAN server.
              </p>
            ) : null}
          </div>
          <button type="button" onClick={handleRetry} className="btn-primary text-xs">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Coba lagi
          </button>
        </div>
      )}

      {/* Bottom-right custom controls */}
      <div className="absolute bottom-0 right-0 z-30 flex items-center gap-1.5 p-2.5">
        {phase === "error" && (
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-ink-950/70 text-slate-200 backdrop-blur transition hover:bg-ink-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
            aria-label="Ulangi koneksi stream"
            title="Coba lagi"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-ink-950/70 text-slate-200 backdrop-blur transition hover:bg-ink-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
          aria-label={muted ? "Aktifkan suara" : "Matikan suara"}
          aria-pressed={muted}
          title={muted ? "Aktifkan suara" : "Matikan suara"}
        >
          {muted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-ink-950/70 text-slate-200 backdrop-blur transition hover:bg-ink-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
          aria-label={isFullscreen ? "Keluar dari layar penuh" : "Tampilkan layar penuh"}
          title={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
        >
          {isFullscreen ? <Minimize className="h-4 w-4" aria-hidden="true" /> : <Maximize className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export default VideoPlayer;
