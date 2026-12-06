"use client";

import { Ban, Check, Clock, X } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { formatBdt } from "@/lib/formatters";
import { cn } from "@/lib/utils";

/**
 * Accessible seat cell button (`>= 44x44px` tap target) with color + shape/icon distinction (`TC-051`).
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
    <button
      type="button"
      disabled={!isInteractive}
      aria-label={ariaLabel}
      aria-pressed={effectiveState === "SELECTED"}
      onClick={() => isInteractive && onToggle?.(seat)}
      className={cn(
        "flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-lg border px-1 py-1 text-[11px] font-mono font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]",
        effectiveState === "AVAILABLE" &&
          "border-emerald-600 bg-white text-slate-900 hover:bg-emerald-50 cursor-pointer",
        effectiveState === "SELECTED" &&
          "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-xs cursor-pointer",
        effectiveState === "LOCKED" &&
          "border-amber-400 bg-amber-100 text-amber-900 cursor-not-allowed opacity-90",
        effectiveState === "BOOKED" &&
          "border-slate-300 bg-slate-200 text-slate-500 cursor-not-allowed",
        effectiveState === "BLOCKED" &&
          "border-dashed border-slate-500 bg-slate-100 text-slate-600 cursor-not-allowed"
      )}
    >
      <span className="leading-none">{seat.seatCode}</span>
      <span className="mt-0.5 flex items-center justify-center leading-none">
        {effectiveState === "SELECTED" ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
        {effectiveState === "LOCKED" ? <Clock className="h-3 w-3" aria-hidden="true" /> : null}
        {effectiveState === "BOOKED" ? <X className="h-3 w-3" aria-hidden="true" /> : null}
        {effectiveState === "BLOCKED" ? <Ban className="h-3 w-3" aria-hidden="true" /> : null}
      </span>
    </button>
  );
}
