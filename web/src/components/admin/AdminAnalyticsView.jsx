"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { formatLocaleNumber } from "@/lib/formatters";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Platform Analytics View (`/admin/analytics`, `TASK-021`).
 */
export function AdminAnalyticsView({ initialAnalytics = null }) {
  const { locale, t } = useLocale();
  const [data, setData] = useState(initialAnalytics);
  const [loading, setLoading] = useState(!initialAnalytics);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialAnalytics) return;
    apiClient
      .get("/api/v1/admin/analytics")
      .then((res) => setData(res))
      .catch((err) => setError(err?.message || t("auth.genericError")))
      .finally(() => setLoading(false));
  }, [initialAnalytics, t]);

  const kpis = data?.kpis || {
    totalGrossBdt: 0,
    conversionRatePct: 0,
    totalUsers: 0,
    paidConfirmedCount: 0,
  };
  const topRoutes = data?.topRoutes || [];

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold">{t("adminOversight.analyticsTitle")}</h2>

      {error ? (
        <Alert variant="danger">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <PortalContentSkeleton variant="analytics" label={t("common.loading")} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-xs text-[var(--text-secondary)]">
                  {t("adminOversight.totalGrossBdt")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <BdtPrice
                  amount={kpis.totalGrossBdt}
                  className="text-2xl font-bold text-[var(--brand-primary)]"
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-xs text-[var(--text-secondary)]">
                  {t("adminOversight.conversionRate")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", {
                    maximumFractionDigits: 1,
                  }).format(kpis.conversionRatePct)}
                  %
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-xs text-[var(--text-secondary)]">
                  {t("adminOversight.totalUsers")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{formatLocaleNumber(kpis.totalUsers, locale)}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("adminOversight.topRoutesTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              {topRoutes.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  {t("adminOversight.noRoutesData")}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <th className="py-2 pr-3">{t("adminOversight.corridorCol")}</th>
                        <th className="py-2 pr-3">{t("revenue.bookingsCol")}</th>
                        <th className="py-2 pr-3">{t("adminOversight.seatsCol")}</th>
                        <th className="py-2 text-right">{t("revenue.grossBdtCol")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {topRoutes.map((r) => (
                        <tr key={r.corridor}>
                          <td className="py-2 pr-3 font-semibold">{r.corridor}</td>
                          <td className="py-2 pr-3">
                            {formatLocaleNumber(r.confirmedBookings, locale)}
                          </td>
                          <td className="py-2 pr-3">{formatLocaleNumber(r.seatsSold, locale)}</td>
                          <td className="py-2 text-right font-semibold text-[var(--brand-primary)]">
                            <BdtPrice amount={r.grossBdt} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
