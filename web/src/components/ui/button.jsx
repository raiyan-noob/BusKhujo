import { cn } from "@/lib/utils";

const VARIANTS = {
  default:
    "bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-hover)] shadow-xs hover:shadow-md hover:shadow-emerald-600/20",
  secondary:
    "bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700",
  outline:
    "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]/50 hover:bg-slate-50 dark:hover:bg-slate-800/80",
  ghost:
    "bg-transparent text-[var(--text-secondary)] hover:bg-slate-100 hover:text-[var(--text-primary)] dark:hover:bg-slate-800",
  destructive:
    "bg-[var(--status-danger)] text-white hover:bg-red-700 dark:hover:bg-red-600 shadow-xs hover:shadow-red-600/20",
};

const SIZES = {
  sm: "h-9 px-3 text-xs",
  md: "h-11 px-4 text-sm",
  lg: "h-12 px-6 text-base",
  icon: "h-11 w-11 p-0",
};

export function Button({
  className,
  variant = "default",
  size = "md",
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
        VARIANTS[variant] || VARIANTS.default,
        SIZES[size] || SIZES.md,
        className
      )}
      {...props}
    />
  );
}
