"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/domain/ThemeProvider";
import { useLocale } from "@/i18n/LocaleProvider";
import { cn } from "@/lib/utils";

/**
 * Animated Light / Dark mode toggle button persisted in localStorage.
 */
export function ThemeToggle({ className }) {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLocale();
  const isDark = theme === "dark";

  return (
    <motion.button
      type="button"
      onClick={toggleTheme}
      whileHover={{ scale: 1.07 }}
      whileTap={{ scale: 0.92 }}
      aria-label={isDark ? t("nav.lightMode") : t("nav.darkMode")}
      aria-pressed={isDark}
      title={isDark ? t("nav.lightMode") : t("nav.darkMode")}
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs transition-colors hover:border-[var(--brand-primary)] hover:bg-emerald-50 hover:text-[var(--brand-primary)] dark:hover:bg-emerald-950/50 cursor-pointer",
        className
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="sun"
            initial={{ rotate: -90, scale: 0.6, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 90, scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <Sun className="h-4 w-4 text-amber-400" />
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            initial={{ rotate: 90, scale: 0.6, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: -90, scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <Moon className="h-4 w-4 text-slate-700" />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
