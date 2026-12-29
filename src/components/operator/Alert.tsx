import type { ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type AlertTone = "success" | "error" | "warning" | "info";

const TONE_STYLES: Record<
  AlertTone,
  { box: string; icon: string; Icon: typeof Info }
> = {
  success: {
    box: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
    icon: "text-emerald-300",
    Icon: CheckCircle2,
  },
  error: {
    box: "border-red-500/30 bg-red-500/10 text-red-200",
    icon: "text-red-300",
    Icon: AlertCircle,
  },
  warning: {
    box: "border-amber-500/30 bg-amber-500/10 text-amber-200",
    icon: "text-amber-300",
    Icon: AlertTriangle,
  },
  info: {
    box: "border-sky-500/30 bg-sky-500/10 text-sky-200",
    icon: "text-sky-300",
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
          className="rounded p-0.5 opacity-70 transition hover:bg-white/10 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
