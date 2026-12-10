"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { formatLocaleNumber } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminDashboardPage() {
  const { locale, t } = useLocale();
  const [kpis, setKpis] = useState({
    pendingOperators: 0,
    approvedOperators: 0,
    activeLocations: 0,
    pendingConflictsCount: 0,
    totalGrossBdt: 0,
  });

  useEffect(() => {
    apiClient
      .get("/api/v1/admin/analytics")
      .then((res) => {
        if (res?.kpis) setKpis(res.kpis);
      })
      .catch(() => {});
  }, []);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("admin.pendingOperators")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-[var(--accent-warm)]">
                {formatLocaleNumber(kpis.pendingOperators, locale)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("admin.approvedOperators")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-[var(--status-success)]">
                {formatLocaleNumber(kpis.approvedOperators, locale)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("admin.activeLocations")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-[var(--brand-primary)]">
                {formatLocaleNumber(kpis.activeLocations, locale)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("admin.pendingConflicts")}
              </CardTitle>
              {kpis.pendingConflictsCount > 0 ? <Badge variant="danger">ALERT</Badge> : null}
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-[var(--status-danger)]">
                {formatLocaleNumber(kpis.pendingConflictsCount, locale)}
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-[var(--text-secondary)]">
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

        <div className="flex flex-wrap gap-3">
          <Link href="/admin/operators">
            <Button>{t("admin.operatorsTitle")}</Button>
          </Link>
          <Link href="/admin/locations">
            <Button variant="outline">{t("admin.locationsTitle")}</Button>
          </Link>
          <Link href="/admin/bookings">
            <Button variant="outline">{t("admin.navBookings")}</Button>
          </Link>
          <Link href="/admin/users">
            <Button variant="outline">{t("admin.navUsers")}</Button>
          </Link>
          <Link href="/admin/analytics">
            <Button variant="outline">{t("admin.navAnalytics")}</Button>
          </Link>
        </div>
      </div>
    </AdminShell>
  );
}
