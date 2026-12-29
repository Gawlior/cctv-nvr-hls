"use client";

import { useEffect } from "react";

export interface LiveCctvItem {
  id: number;
  name: string;
  groupId: number;
  group: string;
  address: string;
  lat: number;
  lng: number;
  url: string;
}

export interface LiveWifiItem {
  id: number;
  name: string;
  ssid: string;
  password: string;
  address: string;
  lat: number;
  lng: number;
}

export interface LiveGroupItem {
  id: number;
  name: string;
  count: number;
}

export interface LiveCctvData {
  cctv: LiveCctvItem[];
  wifi: LiveWifiItem[];
  groups: LiveGroupItem[];
  assetsBase: string;
}

type LiveWindow = Window & {
  __CCTV_LIVE__?: LiveCctvData;
  __cctvScriptPromises?: Map<string, Promise<void>>;
};

/**
 * Memuat Leaflet, hls.js, lalu live-app.js (logika 1:1 dari view PHP) secara berurutan.
 * ponytail: hanya untuk route /cctv; IIFE live-app memasang listener global sekali.
 * Kalau nanti ada >1 tampilan live, pindahkan listener ke cleanup.
 */
export default function LiveAppLoader({ data }: { data: LiveCctvData }) {
  useEffect(() => {
    const w = window as LiveWindow;
    w.__CCTV_LIVE__ = data;
    const promises = (w.__cctvScriptPromises ??= new Map<string, Promise<void>>());

    function loadScript(src: string): Promise<void> {
      const existing = promises.get(src);
      if (existing) return existing;
      const promise = new Promise<void>((resolve, reject) => {
        const el = document.createElement("script");
        el.src = src;
        el.async = false;
        el.dataset.liveSrc = src;
        el.onload = () => resolve();
        el.onerror = () => reject(new Error(`Gagal memuat ${src}`));
        document.head.appendChild(el);
      });
      promises.set(src, promise);
      return promise;
    }

    void (async () => {
      try {
        await loadScript("https://unpkg.com/leaflet@1.9.4/dist/leaflet.js");
        await loadScript("https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js");
        await loadScript("/cctv/assets/js/live-app.js?v=2");
      } catch (err) {
        console.error("[cctv] gagal memuat skrip live:", err);
      }
    })();
  }, [data]);

  return null;
}
