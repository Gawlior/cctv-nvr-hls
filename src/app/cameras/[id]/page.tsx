"use client";

import { useParams } from "next/navigation";
import PublicShell from "@/components/public/PublicShell";
import { CameraDetailView } from "@/features/public/CameraDetailView";

function readParam(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export default function CameraDetailPage() {
  const params = useParams<{ id: string | string[] }>();
  const id = readParam(params?.id);

  return (
    <PublicShell>
      {id ? (
        <CameraDetailView id={id} />
      ) : (
        <div className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold text-slate-50">Kamera tidak ditemukan</h1>
          <p className="mt-2 text-sm text-slate-400">ID kamera tidak valid.</p>
        </div>
      )}
    </PublicShell>
  );
}
