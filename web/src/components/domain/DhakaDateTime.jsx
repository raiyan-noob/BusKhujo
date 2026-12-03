"use client";

import { useLocale } from "@/i18n/LocaleProvider";
import { formatDhakaDate, formatDhakaDateTime, formatDhakaTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";

/**
 * Renders a UTC date/timestamp strictly in Asia/Dhaka timezone.
 */
export function DhakaDateTime({ value, mode = "datetime", className }) {
  const { locale } = useLocale();

  let formatted = "";
  if (mode === "date") {
    formatted = formatDhakaDate(value, locale);
  } else if (mode === "time") {
    formatted = formatDhakaTime(value, locale);
  } else {
    formatted = formatDhakaDateTime(value, locale);
  }

  return <time dateTime={typeof value === "string" ? value : undefined} className={cn("tabular-nums", className)}>{formatted}</time>;
}
