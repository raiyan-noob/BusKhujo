import { cn } from "@/lib/utils";

const BADGE_VARIANTS = {
  default: "bg-emerald-50 text-emerald-800 border-emerald-200",
  secondary: "bg-slate-100 text-slate-700 border-slate-200",
  success: "bg-green-50 text-green-800 border-green-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-red-50 text-red-800 border-red-200",
  outline: "bg-white text-slate-700 border-[var(--border-subtle)]",
};

export function Badge({ className, variant = "default", ...props }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.default,
        className
      )}
      {...props}
    />
  );
}
