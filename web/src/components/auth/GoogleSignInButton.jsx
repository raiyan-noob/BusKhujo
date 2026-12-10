"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useLocale } from "@/i18n/LocaleProvider";
import { authClient } from "@/lib/authClient";
import { Button } from "@/components/ui/button";

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

/**
 * BetterAuth Google OAuth social sign-in button + visual divider.
 */
export function GoogleSignInSection({
  callbackURL = "/",
  errorCallbackURL = "/auth/login",
  disabled = false,
  onError,
}) {
  const { t } = useLocale();
  const [loading, setLoading] = useState(false);

  async function handleGoogleClick() {
    if (typeof onError === "function") onError("");
    setLoading(true);
    try {
      await authClient.signInWithGoogle({ callbackURL, errorCallbackURL });
    } catch (err) {
      if (typeof onError === "function") {
        const msg =
          err?.status === 404 || /not configured/i.test(err?.message || "")
            ? t("auth.googleNotConfigured")
            : err?.message || t("auth.genericError");
        onError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.99 }}>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || loading}
          onClick={handleGoogleClick}
          className="flex w-full items-center justify-center gap-2.5 border-[var(--border-default)] bg-[var(--surface-card)] py-2.5 font-medium text-[var(--text-primary)] shadow-xs hover:border-[var(--brand-primary)]/50 hover:bg-[var(--surface-muted)]"
        >
          <GoogleGlyph />
          <span>{t("auth.continueWithGoogle")}</span>
        </Button>
      </motion.div>

      <div className="relative flex items-center py-0.5">
        <div className="h-px flex-1 bg-[var(--border-default)]" />
        <span className="px-3 text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          {t("auth.orDivider")}
        </span>
        <div className="h-px flex-1 bg-[var(--border-default)]" />
      </div>
    </div>
  );
}
