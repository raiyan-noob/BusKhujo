"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { formatLocaleNumber } from "@/lib/formatters";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

function computeRemainingSeconds(holdExpiresAt) {
  if (!holdExpiresAt) return 0;
  const diffMs = new Date(holdExpiresAt).getTime() - Date.now();
  return Math.max(0, Math.floor(diffMs / 1000));
}

function formatCountdown(seconds, locale) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  if (locale === "bn") {
    return `${formatLocaleNumber(mins, "bn").padStart(2, "০")}:${formatLocaleNumber(secs, "bn").padStart(2, "০")}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Live seat hold timer banner (`MM:SS`). Blocks checkout/pay when expired (`00:00`, `TC-031`).
 */
export function HoldCountdownBanner({ holdExpiresAt, tripId, status, onExpire }) {
  const { locale, t } = useLocale();
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    status === "EXPIRED" ? 0 : computeRemainingSeconds(holdExpiresAt)
  );

  useEffect(() => {
    if (status === "EXPIRED") {
      setRemainingSeconds(0);
      onExpire?.();
      return undefined;
    }

    const initial = computeRemainingSeconds(holdExpiresAt);
    setRemainingSeconds(initial);
    if (initial <= 0) {
      onExpire?.();
      return undefined;
    }

    const timer = setInterval(() => {
      const next = computeRemainingSeconds(holdExpiresAt);
      setRemainingSeconds(next);
      if (next <= 0) {
        clearInterval(timer);
        onExpire?.();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [holdExpiresAt, status, onExpire]);

  const isExpired = status === "EXPIRED" || remainingSeconds <= 0;

  if (isExpired) {
    return (
      <Alert variant="danger" role="alert">
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>{t("checkout.holdExpired")}</span>
          {tripId ? (
            <Link href={`/trips/${tripId}`}>
              <Button type="button" size="sm" variant="outline">
                {t("bookingFlow.reselectSeats")}
              </Button>
            </Link>
          ) : null}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant={remainingSeconds <= 60 ? "warning" : "info"}>
      <Clock className="h-4 w-4" />
      <AlertDescription className="flex items-center justify-between gap-3 font-medium">
        <span>{t("checkout.holdExpiresIn")}</span>
        <span data-testid="hold-countdown" className="font-mono text-base font-bold">
          {formatCountdown(remainingSeconds, locale)}
        </span>
      </AlertDescription>
    </Alert>
  );
}
