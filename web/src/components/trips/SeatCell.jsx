"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Ban, Check, Clock, X } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { formatBdt } from "@/lib/formatters";
import { cn } from "@/lib/utils";

/**
 * Interactive tactile seat cell button (`>= 44x44px` tap target) with color + shape/icon distinction (`TC-051`).
 */
export function SeatCell({ seat, selected = false, disabled = false, onToggle }) {
  const { locale, t } = useLocale();
  const effectiveState = selected && seat.status === "AVAILABLE" ? "SELECTED" : seat.status;
  const isInteractive = seat.status === "AVAILABLE" && !disabled;

  const statusLabelMap = {
    AVAILABLE: t("seatMap.available"),
    SELECTED: t("seatMap.selected"),
    LOCKED: t("seatMap.locked"),
    BOOKED: t("seatMap.booked"),
    BLOCKED: t("seatMap.blocked"),
  };

  const fareLabel = formatBdt(seat.fareBdt, locale);
  const ariaLabel = `${seat.seatCode}, ${statusLabelMap[effectiveState] || effectiveState}, ${fareLabel}`;

  return (
    <motion.button
      type="button"
      disabled={!isInteractive}
      aria-label={ariaLabel}
      aria-pressed={effectiveState === "SELECTED"}
      onClick={() => isInteractive && onToggle?.(seat)}
      whileHover={isInteractive ? { scale: 1.06 } : undefined}
      whileTap={isInteractive ? { scale: 0.94 } : undefined}
      transition={{ type: "spring", stiffness: 420, damping: 24 }}
      className={cn(
        "flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-lg border px-1 py-1 text-[11px] font-mono font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]",
        effectiveState === "AVAILABLE" &&
          "border-emerald-600 bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer",
        effectiveState === "SELECTED" &&
          "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-sm cursor-pointer",
        effectiveState === "LOCKED" &&
          "border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300 cursor-not-allowed opacity-90",
        effectiveState === "BOOKED" &&
          "border-slate-300 bg-slate-200 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed",
        effectiveState === "BLOCKED" &&
          "border-dashed border-slate-500 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800/70 dark:text-slate-400 cursor-not-allowed"
      )}
    >
      <span className="leading-none">{seat.seatCode}</span>
      <span className="mt-0.5 flex h-3 items-center justify-center leading-none">
        <AnimatePresence mode="wait">
          {effectiveState === "SELECTED" ? (
            <motion.span
              key="check"
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <Check className="h-3 w-3" aria-hidden="true" />
            </motion.span>
          ) : null}
        </AnimatePresence>
        {effectiveState === "LOCKED" ? <Clock className="h-3 w-3" aria-hidden="true" /> : null}
        {effectiveState === "BOOKED" ? <X className="h-3 w-3" aria-hidden="true" /> : null}
        {effectiveState === "BLOCKED" ? <Ban className="h-3 w-3" aria-hidden="true" /> : null}
      </span>
    </motion.button>
  );
}
