"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { formatLocaleNumber } from "@/lib/formatters";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { DhakaDateTime } from "@/components/domain/DhakaDateTime";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Operator Revenue & Seat Utilization Overview (`/operator/revenue`, `TASK-020`).
 */
export function OperatorRevenueView({ initialReport = null }) {
  const { locale, t } = useLocale();
  const [report, setReport] = useState(initialReport);
  const [loading, setLoading] = useState(!initialReport);
  const [error, setError] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const fetchReport = useCallback(
    async (dates = {}) => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams();
      if (dates.fromDate) params.set("fromDate", dates.fromDate);
      if (dates.toDate) params.set("toDate", dates.toDate);
      const qs = params.toString();
      try {
        const res = await apiClient.get(`/api/v1/operator/revenue${qs ? `?${qs}` : ""}`);
        setReport(res);
      } catch (err) {
        setError(err?.message || t("auth.genericError"));
      } finally {
        setLoading(false);
      }
    },
    [t]
  );

  useEffect(() => {
    if (initialReport) return;
    fetchReport({});
  }, [initialReport, fetchReport]);

  function handleFilterSubmit(event) {
    event.preventDefault();
    fetchReport({ fromDate, toDate });
  }

  const totals = report?.totals || {
    grossConfirmedBdt: 0,
    platformFeeBdt: 0,
    confirmedBookingsCount: 0,
    onlineSeatsSold: 0,
    counterBlockedSeats: 0,
    totalTrips: 0,
  };
  const byTrip = report?.byTrip || [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[var(--text-primary)]">{t("revenue.title")}</h2>
        <p className="text-sm text-[var(--text-secondary)]">{t("revenue.subtitle")}</p>
      </div>

      {error ? (
        <Alert variant="danger">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <form
        onSubmit={handleFilterSubmit}
        className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-3 sm:items-end"
      >
        <div className="space-y-1">
          <Label htmlFor="rev-from">{t("revenue.fromDate")}</Label>
          <Input
            id="rev-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="rev-to">{t("revenue.toDate")}</Label>
          <Input
            id="rev-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={loading}>
          {t("revenue.applyFilter")}
        </Button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-xs text-[var(--text-secondary)]">
              {t("revenue.grossSales")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <BdtPrice
              amount={totals.grossConfirmedBdt}
              className="text-2xl font-bold text-[var(--brand-primary)]"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-xs text-[var(--text-secondary)]">
              {t("revenue.onlineSeatsSold")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {formatLocaleNumber(totals.onlineSeatsSold, locale)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-xs text-[var(--text-secondary)]">
              {t("revenue.counterBlockedSeats")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-[var(--accent-warm)]">
              {formatLocaleNumber(totals.counterBlockedSeats, locale)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-xs text-[var(--text-secondary)]">
              {t("revenue.totalTrips")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatLocaleNumber(totals.totalTrips, locale)}</p>
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-[var(--text-secondary)]">{t("revenue.counterNote")}</p>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("revenue.byTripTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <PortalContentSkeleton variant="table" count={4} label={t("common.loading")} />
          ) : byTrip.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
              {t("revenue.noData")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <th className="py-2 pr-3">{t("adminOversight.corridorCol")}</th>
                    <th className="py-2 pr-3">{t("trips.departureDate")}</th>
                    <th className="py-2 pr-3">{t("revenue.bookingsCol")}</th>
                    <th className="py-2 pr-3">{t("revenue.onlineSoldCol")}</th>
                    <th className="py-2 pr-3">{t("revenue.blockedCol")}</th>
                    <th className="py-2 text-right">{t("revenue.grossBdtCol")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {byTrip.map((row) => {
                    const oName =
                      locale === "bn"
                        ? row.originNameBn || row.originNameEn
                        : row.originNameEn;
                    const dName =
                      locale === "bn"
                        ? row.destinationNameBn || row.destinationNameEn
                        : row.destinationNameEn;
                    return (
                      <tr key={row.tripId}>
                        <td className="py-2 pr-3">
                          <span className="font-semibold">
                            {oName} → {dName}
                          </span>{" "}
                          <Badge variant="outline">{row.coachNumber}</Badge>
                        </td>
                        <td className="py-2 pr-3 text-xs text-[var(--text-secondary)]">
                          <DhakaDateTime value={row.departureAt} />
                        </td>
                        <td className="py-2 pr-3">
                          {formatLocaleNumber(row.confirmedBookingsCount, locale)}
                        </td>
                        <td className="py-2 pr-3">
                          {formatLocaleNumber(row.onlineSeatsSold, locale)}
                        </td>
                        <td className="py-2 pr-3">
                          {formatLocaleNumber(row.counterBlockedSeats, locale)}
                        </td>
                        <td className="py-2 text-right font-semibold text-[var(--brand-primary)]">
                          <BdtPrice amount={row.grossConfirmedBdt} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
