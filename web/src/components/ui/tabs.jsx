"use client";

import { cn } from "@/lib/utils";

/**
 * Accessible horizontal tabs control.
 */
export function Tabs({ items = [], value, onValueChange, className }) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-slate-100 p-1 dark:bg-slate-800/80",
        className
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onValueChange(item.value)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-all cursor-pointer",
              active
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-secondary)] hover:bg-white/60 hover:text-[var(--text-primary)] dark:hover:bg-slate-700/60"
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
