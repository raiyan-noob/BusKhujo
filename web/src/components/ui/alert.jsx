import { cn } from "@/lib/utils";

const ALERT_VARIANTS = {
  default: "border-[var(--border-subtle)] bg-slate-50 text-[var(--text-primary)]",
  success: "border-green-200 bg-green-50 text-green-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  danger: "border-red-200 bg-red-50 text-red-900",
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
