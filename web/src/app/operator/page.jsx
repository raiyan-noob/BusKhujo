"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { OperatorShell } from "@/components/operator/OperatorShell";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function OperatorDashboardPage() {
  const { t } = useLocale();
  const [counts, setCounts] = useState({ layouts: 0, buses: 0, routes: 0, trips: 0 });

  useEffect(() => {
    Promise.all([
      apiClient.get("/api/v1/operator/seat-layouts").catch(() => ({ layouts: [] })),
      apiClient.get("/api/v1/operator/buses").catch(() => ({ buses: [] })),
      apiClient.get("/api/v1/operator/routes").catch(() => ({ routes: [] })),
      apiClient.get("/api/v1/operator/trips").catch(() => ({ trips: [] })),
    ]).then(([l, b, r, tr]) => {
      setCounts({
        layouts: (l.layouts || []).length,
        buses: (b.buses || []).length,
        routes: (r.routes || []).length,
        trips: (tr.trips || []).length,
      });
    });
  }, []);

  return (
    <OperatorShell>
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("operator.layoutsCount")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{counts.layouts}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("operator.busesCount")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{counts.buses}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("operator.routesCount")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{counts.routes}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("operator.tripsCount")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-[var(--brand-primary)]">{counts.trips}</p>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link href="/operator/trips">
            <Button>{t("operator.quickSchedule")}</Button>
          </Link>
          <Link href="/operator/fleet">
            <Button variant="outline">{t("operator.quickFleet")}</Button>
          </Link>
        </div>
      </div>
    </OperatorShell>
  );
}
