import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ForbiddenPanelProps {
  title?: string;
  description?: string;
  className?: string;
}

export function ForbiddenPanel({
  title = "Akses ditolak",
  description = "Anda tidak memiliki izin untuk membuka halaman ini. Halaman ini hanya dapat diakses oleh admin.",
  className,
}: ForbiddenPanelProps) {
  return (
    <div className={cn("glass-card flex flex-col items-center px-6 py-12 text-center", className)}>
      <div
        className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10 text-red-300"
        aria-hidden="true"
      >
        <ShieldAlert className="h-7 w-7" />
      </div>
      <p className="text-xs font-semibold uppercase tracking-widest text-red-300">403 · Forbidden</p>
      <h2 className="mt-2 text-xl font-bold text-slate-50">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-slate-400">{description}</p>
      <Link href="/admin" className="btn-secondary mt-6">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Kembali ke Dashboard
      </Link>
    </div>
  );
}
