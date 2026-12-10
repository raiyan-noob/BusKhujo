"use client";

import { Navbar } from "@/components/domain/Navbar";
import { useLocale } from "@/i18n/LocaleProvider";

/**
 * Shared public/passenger shell with responsive header, subtle background pattern, and Bangladesh timezone footer.
 */
export function AppShell({ children }) {
  const { t } = useLocale();

  return (
    <div className="bg-buskhujo-grid flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200">
      <Navbar />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-5 text-center text-xs text-[var(--text-secondary)] print:hidden">
        <div className="mx-auto max-w-[1200px] px-4">
          <p className="font-medium text-[var(--text-primary)]">
            {t("app.name")} — {t("app.tagline")}
          </p>
          <p className="mt-1">{t("app.timezoneNote")}</p>
        </div>
      </footer>
    </div>
  );
}
