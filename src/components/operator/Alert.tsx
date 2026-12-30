import type { ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type AlertTone = "success" | "error" | "warning" | "info";

const TONE_STYLES: Record<
  AlertTone,
  { box: string; icon: string; Icon: typeof Info }
> = {
  success: {
    box: "border-emerald-200 bg-emerald-50 text-emerald-800",
    icon: "text-emerald-600",
    Icon: CheckCircle2,
  },
  error: {
    box: "border-red-200 bg-red-50 text-red-800",
    icon: "text-red-600",
    Icon: AlertCircle,
  },
  warning: {
    box: "border-amber-200 bg-amber-50 text-amber-800",
    icon: "text-amber-600",
    Icon: AlertTriangle,
  },
  info: {
    box: "border-sky-200 bg-sky-50 text-sky-800",
    icon: "text-sky-600",
    Icon: Info,
  },
};

export interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  className?: string;
  onDismiss?: () => void;
}

export function Alert({ tone = "info", title, children, className, onDismiss }: AlertProps) {
  const styles = TONE_STYLES[tone];
  const Icon = styles.Icon;

  return (
    <div
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm", styles.box, className)}
    >
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", styles.icon)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn("break-words", title ? "mt-0.5 opacity-90" : "")}>{children}</div> : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pesan"
          className="rounded p-0.5 opacity-70 transition hover:bg-black/5 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
