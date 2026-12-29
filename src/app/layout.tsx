import type { Metadata, Viewport } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Portal CCTV Publik",
    template: "%s — Portal CCTV Publik",
  },
  description:
    "Pantau kondisi lalu lintas dan area publik secara real-time melalui portal CCTV publik dengan streaming latensi rendah.",
  applicationName: "Portal CCTV Publik",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#05070a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark">
      <body>{children}</body>
    </html>
  );
}
