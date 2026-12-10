import { Bus } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Base theme-aware shimmer block matching light and dark surfaces.
 */
export function Skeleton({ className }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-lg bg-slate-200/80 dark:bg-slate-800/80",
        className
      )}
    />
  );
}

/**
 * Branded BusKhujo loading indicator with accessible screen-reader status.
 */
export function BusLoadingIndicator({ label = "Loading...", compact = false, className }) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn(
        "flex flex-col items-center justify-center gap-3 text-center",
        compact ? "py-6" : "py-10",
        className
      )}
    >
      <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-[var(--brand-primary)] shadow-xs">
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-ping rounded-2xl bg-emerald-500/20"
        />
        <Bus className="relative h-5 w-5 animate-bounce" aria-hidden="true" />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-[var(--text-secondary)]">{label}</p>
        <div
          aria-hidden="true"
          className="mx-auto h-1 w-28 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
        >
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[var(--brand-primary)]" />
        </div>
      </div>
    </div>
  );
}

/**
 * Global App Router loading shell rendered during Next.js route transitions (`app/loading.jsx`).
 */
export function PageLoadingShell({ label = "Loading BusKhujo..." }) {
  return (
    <div
      aria-busy="true"
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-4 lg:h-16">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-5 w-24" />
          </div>
          <div className="hidden items-center gap-4 md:flex">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-8 w-16 rounded-lg" />
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[1200px] px-4 py-8">
        <BusLoadingIndicator label={label} />
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
            >
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

/**
 * Structured trip card skeletons for `/search` route suspense & async filtering.
 */
export function SearchResultsSkeleton({ count = 3, label = "Searching trips..." }) {
  return (
    <div role="status" aria-busy="true" className="space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center"
        >
          <div className="flex-1 space-y-2.5">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-4 w-64 max-w-full" />
            <div className="flex items-center gap-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-20" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Structured two-column skeleton for `/trips/[tripId]` seat map & booking sidebar.
 */
export function TripDetailsSkeleton({ label = "Loading trip..." }) {
  return (
    <div role="status" aria-busy="true" className="mx-auto max-w-[1200px] space-y-5 px-4 py-6">
      <span className="sr-only">{label}</span>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <Skeleton className="h-8 w-28 rounded-full" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <Skeleton className="h-5 w-40" />
          <div className="grid grid-cols-4 gap-2.5">
            {Array.from({ length: 16 }).map((_, idx) => (
              <Skeleton key={idx} className="h-11 w-full rounded-xl" />
            ))}
          </div>
        </div>
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/**
 * Uniform skeleton presets for dashboards, admin tables, analytics KPIs, checkout, and e-tickets.
 */
export function PortalContentSkeleton({
  variant = "cards",
  count = 3,
  label = "Loading...",
  className,
}) {
  if (variant === "analytics") {
    return (
      <div role="status" aria-busy="true" className={cn("space-y-5", className)}>
        <span className="sr-only">{label}</span>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
            >
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-28" />
            </div>
          ))}
        </div>
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (variant === "table") {
    return (
      <div
        role="status"
        aria-busy="true"
        className={cn(
          "space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4",
          className
        )}
      >
        <span className="sr-only">{label}</span>
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-20" />
        </div>
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 py-1.5">
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-48 max-w-full" />
              <Skeleton className="h-3.5 w-32" />
            </div>
            <Skeleton className="h-7 w-20 rounded-full" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === "checkout" || variant === "ticket") {
    return (
      <div
        aria-busy="true"
        className={cn(
          "space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5",
          className
        )}
      >
        <BusLoadingIndicator label={label} compact />
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-11 w-full rounded-xl" />
      </div>
    );
  }

  if (variant === "trip") {
    return <TripDetailsSkeleton label={label} />;
  }

  return (
    <div role="status" aria-busy="true" className={cn("space-y-3", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}
