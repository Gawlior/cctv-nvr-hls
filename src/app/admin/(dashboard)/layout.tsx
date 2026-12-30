"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { ApiClientError, errorMessage, getJson, postJson } from "@/lib/api-client";
import type { SessionUser } from "@/lib/types";
import { AdminShell } from "@/components/operator/AdminShell";
import { Alert } from "@/components/operator/Alert";
import { LoadingSpinner } from "@/components/operator/LoadingSpinner";
import { AdminSessionContext } from "@/features/operator/session-context";

type SessionStatus = "loading" | "ready" | "error";

export default function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const checkSession = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      const me = await getJson<SessionUser>("/api/auth/me");
      setUser(me);
      setStatus("ready");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/auth");
        return;
      }
      setError(errorMessage(err));
      setStatus("error");
    }
  }, [router]);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const handleLogout = useCallback(async () => {
    setLoggingOut(true);
    try {
      await postJson<void>("/api/auth/logout");
    } catch {
      // Cookie might already be invalid/expired; still send the user to login.
    } finally {
      setLoggingOut(false);
    }
    router.replace("/auth");
  }, [router]);

  if (status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <Alert tone="error" title="Gagal memeriksa sesi">
            {error ?? "Terjadi kesalahan saat menghubungi server."}
          </Alert>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={() => void checkSession()}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Coba Lagi
            </button>
            <Link href="/auth" className="btn-secondary">
              Ke Halaman Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (status === "loading" || !user) {
    return <LoadingSpinner fullscreen label="Memeriksa sesi..." />;
  }

  return (
    <AdminSessionContext.Provider value={user}>
      <AdminShell user={user} onLogout={() => void handleLogout()} loggingOut={loggingOut}>
        {children}
      </AdminShell>
    </AdminSessionContext.Provider>
  );
}
