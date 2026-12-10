"use client";

import { useLocale } from "@/i18n/LocaleProvider";
import { LOCALES } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * Bilingual EN | বাং switcher button updating active UI locale.
 */
export function LocaleSwitcher({ className }) {
  const { locale, setLocale, t } = useLocale();

  return (
    <div
      role="group"
      aria-label={t("nav.switchLanguage")}
      className={cn(
        "inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-slate-50 p-0.5 text-xs font-semibold dark:bg-slate-800/80",
        className
      )}
    >
      <button
        type="button"
        onClick={() => setLocale(LOCALES.EN)}
        aria-pressed={locale === LOCALES.EN}
        className={cn(
          "rounded-md px-2.5 py-1.5 transition-colors cursor-pointer",
          locale === LOCALES.EN
            ? "bg-[var(--brand-primary)] text-white"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        )}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLocale(LOCALES.BN)}
        aria-pressed={locale === LOCALES.BN}
        className={cn(
          "rounded-md px-2.5 py-1.5 transition-colors cursor-pointer",
          locale === LOCALES.BN
            ? "bg-[var(--brand-primary)] text-white"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        )}
      >
        বাং
      </button>
    </div>
  );
}
