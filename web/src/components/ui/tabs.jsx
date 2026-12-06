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
        "inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-slate-100 p-1",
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
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer",
              active
                ? "bg-white text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
