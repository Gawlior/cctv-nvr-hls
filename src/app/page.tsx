import type { Metadata } from "next";
import PublicShell from "@/components/public/PublicShell";
import HomeView from "@/features/public/HomeView";

export const metadata: Metadata = {
  title: "Beranda",
  description:
    "Pantau kamera CCTV publik secara real-time: peta lokasi, pencarian kamera, dan streaming WebRTC dengan fallback HLS.",
};

export default function HomePage() {
  return (
    <PublicShell>
      <HomeView />
    </PublicShell>
  );
}
