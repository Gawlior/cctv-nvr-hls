"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from "lucide-react";
import { ApiClientError, errorMessage, getJson, postJson } from "@/lib/api-client";
import type { SessionUser } from "@/lib/types";
import { Alert } from "@/components/operator/Alert";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Already authenticated? Go straight to the dashboard.
  useEffect(() => {
    let active = true;
    getJson<SessionUser>("/api/auth/me")
      .then(() => {
        if (active) router.replace("/admin");
      })
      .catch(() => {
        // Not logged in (401) or network issue: stay on the login form.
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      setError("Email dan password wajib diisi.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await postJson<{ user: SessionUser; token?: string }>("/api/auth/login", {
        email: trimmedEmail,
        password,
      });
      router.replace("/admin");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 429) {
        setError(err.message || "Terlalu banyak percobaan login. Coba lagi beberapa saat lagi.");
      } else {
        setError(errorMessage(err));
      }
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div
        className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-accent/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative w-full max-w-md">
        <div className="glass-card p-6 sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <div
              className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/30 bg-accent/10 text-accent shadow-glow"
              aria-hidden="true"
            >
              <ShieldCheck className="h-7 w-7" />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">
              Portal CCTV Publik
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-50">Masuk Panel Operator</h1>
            <p className="mt-2 text-sm text-slate-400">
              Kelola kamera, NVR, dan pantau status stream dari satu tempat.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {error ? <Alert tone="error">{error}</Alert> : null}

            <div>
              <label htmlFor="login-email" className="label-base">
                Email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="admin@example.com"
                  className="input-base pl-9"
                  disabled={submitting}
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="label-base">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Masukkan password"
                  className="input-base pl-9 pr-11"
                  disabled={submitting}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary w-full py-2.5" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              )}
              {submitting ? "Memproses..." : "Masuk"}
            </button>
          </form>

          <p className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs leading-relaxed text-slate-400">
            Gunakan akun operator/admin yang dibuat oleh admin sistem. Kredensial awal
            diatur lewat <span className="font-mono text-slate-300">SEED_ADMIN_*</span> di{" "}
            <span className="font-mono text-slate-300">.env</span> dan wajib diganti sebelum produksi.
          </p>
        </div>

        <div className="mt-4 flex justify-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded text-sm text-slate-400 transition hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke portal publik
          </Link>
        </div>
      </div>
    </main>
  );
}
