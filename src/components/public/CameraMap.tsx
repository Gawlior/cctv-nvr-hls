"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { ExternalLink } from "lucide-react";
import type { CameraPublic, CameraStatus } from "@/lib/types";
import { categoryLabel } from "@/lib/utils";
import { StatusBadge, normalizeStatus, statusLabel } from "@/components/public/StatusBadge";

export interface CameraMapProps {
  cameras: CameraPublic[];
  className?: string;
  height?: number;
}

const STATUS_COLOR: Record<CameraStatus, string> = {
  online: "#34d399",
  offline: "#f87171",
  unknown: "#94a3b8",
};

const CAMERA_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>';

function markerIcon(status: CameraStatus) {
  const color = STATUS_COLOR[status];
  const offline = status === "offline";
  const html = `
    <span style="
      display:flex;align-items:center;justify-content:center;
      width:30px;height:30px;border-radius:9999px;
      background:${offline ? "rgba(248,113,113,0.18)" : color === STATUS_COLOR.online ? "rgba(52,211,153,0.18)" : "rgba(148,163,184,0.18)"};
      border:2px solid ${color};
      box-shadow:0 0 0 4px rgba(5,7,10,0.55), 0 0 14px ${color}55;
      ${status === "online" ? `animation: cctv-pulse 2s ease-in-out infinite;` : ""}
    ">${CAMERA_SVG.replace('stroke="white"', `stroke="${color}"`)}</span>
    <style>@keyframes cctv-pulse{0%,100%{box-shadow:0 0 0 4px rgba(5,7,10,.55),0 0 0 0 ${color}66}50%{box-shadow:0 0 0 4px rgba(5,7,10,.55),0 0 0 8px ${color}00}}</style>
  `;
  return L.divIcon({
    className: "camera-marker",
    html,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

function FitBounds({ cameras }: { cameras: CameraPublic[] }) {
  const map = useMap();

  const boundsKey = useMemo(
    () =>
      cameras
        .map((c) => `${c.id}:${c.latitude}:${c.longitude}`)
        .sort()
        .join("|"),
    [cameras],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => map.invalidateSize(), 150);
    return () => window.clearTimeout(timer);
  }, [map]);

  useEffect(() => {
    const points = cameras
      .filter((c) => c.latitude != null && c.longitude != null)
      .map((c) => L.latLng(c.latitude as number, c.longitude as number));
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }
    map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 14 });
    // boundsKey captures the relevant coordinates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, boundsKey]);

  return null;
}

export function CameraMap({ cameras, className, height = 420 }: CameraMapProps) {
  const markers = useMemo(
    () =>
      cameras.filter(
        (c): c is CameraPublic & { latitude: number; longitude: number } =>
          typeof c.latitude === "number" &&
          typeof c.longitude === "number" &&
          Number.isFinite(c.latitude) &&
          Number.isFinite(c.longitude),
      ),
    [cameras],
  );

  const icons = useMemo(() => {
    const map: Record<CameraStatus, L.DivIcon> = {
      online: markerIcon("online"),
      offline: markerIcon("offline"),
      unknown: markerIcon("unknown"),
    };
    return map;
  }, []);

  return (
    <div
      className={className}
      style={{ height }}
      role="application"
      aria-label="Peta interaktif lokasi kamera CCTV publik"
    >
      <div className="h-full w-full overflow-hidden rounded-2xl border border-white/10 bg-ink-950 shadow-xl shadow-black/30">
        <MapContainer
          center={[-2.5, 118]}
          zoom={5}
          minZoom={3}
          scrollWheelZoom
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
          {markers.map((camera) => {
            const status = normalizeStatus(camera.status);
            return (
              <Marker
                key={camera.id}
                position={[camera.latitude, camera.longitude]}
                icon={icons[status]}
                title={`${camera.name} — ${statusLabel(status)}`}
              >
                <Popup>
                  <div className="min-w-[190px] max-w-[240px] space-y-1.5">
                    <p className="text-sm font-semibold leading-snug text-slate-50">{camera.name}</p>
                    <p className="text-xs text-slate-400">
                      {categoryLabel(camera.category)} · <StatusBadge status={status} pulse={false} />
                    </p>
                    <Link
                      href={`/cameras/${encodeURIComponent(camera.id)}`}
                      className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-accent-soft"
                    >
                      Lihat Stream
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                </Popup>
              </Marker>
            );
          })}
          <FitBounds cameras={markers} />
        </MapContainer>
      </div>
    </div>
  );
}

export default CameraMap;
