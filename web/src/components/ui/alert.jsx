import { cn } from "@/lib/utils";

const ALERT_VARIANTS = {
  default:
    "border-[var(--border-subtle)] bg-slate-50 text-[var(--text-primary)] dark:bg-slate-900/70",
  info:
    "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200",
  success:
    "border-green-200 bg-green-50 text-green-900 dark:border-green-800 dark:bg-green-950/50 dark:text-green-200",
  warning:
    "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200",
  danger:
    "border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200",
};

export function Alert({ className, variant = "default", ...props }) {
  return (
    <div
      role="alert"
      className={cn(
        "w-full rounded-lg border p-4 text-sm",
        ALERT_VARIANTS[variant] || ALERT_VARIANTS.default,
        className
      )}
      {...props}
    />
  );
}

export function AlertTitle({ className, ...props }) {
  return <h4 className={cn("mb-1 font-semibold leading-none", className)} {...props} />;
}

export function AlertDescription({ className, ...props }) {
  return <p className={cn("text-sm leading-relaxed", className)} {...props} />;
}
