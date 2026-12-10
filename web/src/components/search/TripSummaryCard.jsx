"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Bus, Clock } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { formatDuration, formatLocaleNumber } from "@/lib/formatters";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { DhakaDateTime } from "@/components/domain/DhakaDateTime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/**
 * Displays a single scheduled trip result with Dhaka times, coach badge, available seats, and BDT fare.
 */
export function TripSummaryCard({ trip }) {
  const { locale, t } = useLocale();
  const isSoldOut = trip.availableSeats <= 0;

  const operatorName =
    locale === "bn" ? trip.operator?.nameBn || trip.operator?.nameEn : trip.operator?.nameEn;
  const busTitle = locale === "bn" ? trip.bus?.titleBn || trip.bus?.titleEn : trip.bus?.titleEn;
  const originName =
    locale === "bn"
      ? trip.route?.origin?.nameBn || trip.route?.origin?.nameEn
      : trip.route?.origin?.nameEn;
  const destName =
    locale === "bn"
      ? trip.route?.destination?.nameBn || trip.route?.destination?.nameEn
      : trip.route?.destination?.nameEn;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.25 }}
    >
      <Card className="border-[var(--border-subtle)] transition-all hover:border-[var(--brand-primary)] hover:shadow-md">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-base font-bold text-[var(--text-primary)]">
              <Bus className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
              {operatorName}
            </span>
            <Badge variant="outline">{trip.bus?.coachType}</Badge>
            <span className="text-xs text-[var(--text-secondary)]">
              {busTitle} • {trip.bus?.coachNumber}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <div>
              <DhakaDateTime value={trip.departureAt} mode="time" className="text-base font-bold" />
              <p className="text-xs text-[var(--text-secondary)]">{originName}</p>
            </div>

            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="h-px w-5 bg-slate-300" />
              <Clock className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
              <span className="font-medium">{formatDuration(trip.durationMinutes, locale)}</span>
              <span className="h-px w-5 bg-slate-300" />
            </div>

            <div>
              <DhakaDateTime value={trip.arrivalAt} mode="time" className="text-base font-bold" />
              <p className="text-xs text-[var(--text-secondary)]">{destName}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant={isSoldOut ? "danger" : "success"}>
              {isSoldOut
                ? t("search.soldOut")
                : `${formatLocaleNumber(trip.availableSeats, locale)} ${t("passengerSearch.seatsLeft")}`}
            </Badge>
            <span className="text-[var(--text-secondary)]">{t("app.noExtraFee")}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
          <div className="text-left sm:text-right">
            <BdtPrice amount={trip.minFareBdt} className="text-xl text-[var(--brand-primary)]" />
            <p className="text-[11px] text-[var(--text-secondary)]">
              {t("passengerSearch.perSeat")}
            </p>
          </div>

          <Link href={`/trips/${trip.id}`}>
            <Button disabled={isSoldOut} size="sm">
              {isSoldOut ? t("search.soldOut") : t("passengerSearch.viewSeats")}
            </Button>
          </Link>
        </div>
      </CardContent>
      </Card>
    </motion.div>
  );
}
