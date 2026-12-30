import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatTone = "cyan" | "emerald" | "rose" | "amber" | "slate" | "sky";

const TONE_STYLES: Record<StatTone, { iconBox: string; value: string }> = {
  cyan: { iconBox: "border-blue-200 bg-blue-50 text-blue-600", value: "text-slate-900" },
  emerald: { iconBox: "border-emerald-200 bg-emerald-50 text-emerald-600", value: "text-emerald-700" },
  rose: { iconBox: "border-red-200 bg-red-50 text-red-600", value: "text-red-600" },
  amber: { iconBox: "border-amber-200 bg-amber-50 text-amber-600", value: "text-amber-600" },
  slate: { iconBox: "border-slate-200 bg-slate-50 text-slate-500", value: "text-slate-900" },
  sky: { iconBox: "border-sky-200 bg-sky-50 text-sky-600", value: "text-sky-600" },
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
    <div
      className={cn(
        "flex items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5",
        className,
      )}
    >
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className={cn("mt-2 text-3xl font-bold leading-none tracking-tight", styles.value)}>{value}</p>
        {hint ? <p className="mt-2 text-xs text-slate-500">{hint}</p> : null}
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
