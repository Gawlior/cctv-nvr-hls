import Link from "next/link";
import { Camera, Home } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
        <Camera className="h-8 w-8 text-accent" />
      </div>
      <p className="text-sm font-semibold uppercase tracking-widest text-accent">404</p>
      <h1 className="mt-2 text-3xl font-bold text-slate-50">Halaman tidak ditemukan</h1>
      <p className="mt-3 max-w-md text-sm text-slate-400">
        Kamera atau halaman yang kamu cari tidak tersedia, sudah dipindahkan, atau bersifat privat.
      </p>
      <Link href="/" className="btn-primary mt-8">
        <Home className="h-4 w-4" />
        Kembali ke Beranda
      </Link>
    </main>
  );
}
