import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LoadingSpinnerProps {
  label?: string;
  /** Center inside a full-viewport dark container (used while checking session). */
  fullscreen?: boolean;
  className?: string;
}

export function LoadingSpinner({
  label = "Memuat...",
  fullscreen = false,
  className,
}: LoadingSpinnerProps) {
  const content = (
    <div
      role="status"
      aria-live="polite"
      className={cn("flex flex-col items-center justify-center gap-3 text-center", className)}
    >
      <Loader2 className="h-7 w-7 animate-spin text-accent" aria-hidden="true" />
      <span className="text-sm text-slate-400">{label}</span>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink-950 px-6">
        {content}
      </div>
    );
  }

  return content;
}
