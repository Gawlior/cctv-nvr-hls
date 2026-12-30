import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LoadingSpinnerProps {
  label?: string;
  /** Center inside a full-viewport container (used while checking session). */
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
      <Loader2 className="h-7 w-7 animate-spin text-blue-600" aria-hidden="true" />
      <span className="text-sm text-slate-500">{label}</span>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        {content}
      </div>
    );
  }

  return content;
}
