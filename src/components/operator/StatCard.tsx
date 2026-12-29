import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatTone = "cyan" | "emerald" | "rose" | "amber" | "slate" | "sky";

const TONE_STYLES: Record<StatTone, { iconBox: string; value: string }> = {
  cyan: { iconBox: "border-accent/25 bg-accent/10 text-accent", value: "text-slate-50" },
  emerald: { iconBox: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300", value: "text-emerald-300" },
  rose: { iconBox: "border-red-500/25 bg-red-500/10 text-red-300", value: "text-red-300" },
  amber: { iconBox: "border-amber-500/25 bg-amber-500/10 text-amber-300", value: "text-amber-300" },
  slate: { iconBox: "border-white/10 bg-white/5 text-slate-300", value: "text-slate-100" },
  sky: { iconBox: "border-sky-500/25 bg-sky-500/10 text-sky-300", value: "text-sky-300" },
};

export interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  hint?: string;
  tone?: StatTone;
  className?: string;
}

export function StatCard({ label, value, icon: Icon, hint, tone = "cyan", className }: StatCardProps) {
  const styles = TONE_STYLES[tone];
  return (
    <div className={cn("glass-card flex items-start justify-between gap-4 p-4 sm:p-5", className)}>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
        <p className={cn("mt-2 text-3xl font-bold leading-none tracking-tight", styles.value)}>{value}</p>
        {hint ? <p className="mt-2 text-xs text-slate-400">{hint}</p> : null}
      </div>
      <div
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border",
          styles.iconBox,
        )}
        aria-hidden="true"
      >
        <Icon className="h-5 w-5" />
      </div>
    </div>
  );
}
