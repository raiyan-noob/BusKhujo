"use client";

import { useLocale } from "@/i18n/LocaleProvider";
import { formatBdt } from "@/lib/formatters";
import { cn } from "@/lib/utils";

/**
 * Renders integer BDT fare formatted for active locale (`৳1,400` / `৳১,৪০০`).
 */
export function BdtPrice({ amount, className }) {
  const { locale } = useLocale();
  return (
    <span className={cn("font-mono tabular-nums font-bold", className)}>
      {formatBdt(amount, locale)}
    </span>
  );
}
