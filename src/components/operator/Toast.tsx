"use client";

import { useEffect, useRef } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastTone = "success" | "error" | "info";

export interface ToastState {
  id: number;
  tone: ToastTone;
  message: string;
}

const TONE_STYLES: Record<ToastTone, { box: string; icon: typeof Info }> = {
  success: { box: "border-emerald-500/30 bg-emerald-950/90 text-emerald-100", icon: CheckCircle2 },
  error: { box: "border-red-500/30 bg-red-950/90 text-red-100", icon: AlertCircle },
  info: { box: "border-sky-500/30 bg-sky-950/90 text-sky-100", icon: Info },
};

const TONE_ICON: Record<ToastTone, string> = {
  success: "text-emerald-300",
  error: "text-red-300",
  info: "text-sky-300",
};

export interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
  /** Auto-dismiss delay in ms. */
  duration?: number;
}

export function Toast({ toast, onDismiss, duration = 4500 }: ToastProps) {
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => dismissRef.current(), duration);
    return () => window.clearTimeout(timer);
  }, [toast, duration]);

  if (!toast) return null;

  const styles = TONE_STYLES[toast.tone];
  const Icon = styles.icon;

  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-4 z-[70] flex justify-center px-4 sm:justify-end sm:px-6"
    >
      <div
        className={cn(
          "pointer-events-auto flex max-w-md items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-xl shadow-black/40 backdrop-blur",
          styles.box,
        )}
      >
        <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", TONE_ICON[toast.tone])} aria-hidden="true" />
        <p className="min-w-0 flex-1 break-words">{toast.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi"
          className="rounded p-0.5 opacity-70 transition hover:bg-white/10 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
