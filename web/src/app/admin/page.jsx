"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminDashboardPage() {
  const { t } = useLocale();
  const [stats, setStats] = useState({ pending: 0, approved: 0, locations: 0 });

  useEffect(() => {
    Promise.all([
      apiClient.get("/api/v1/admin/operators").catch(() => ({ operators: [] })),
      apiClient.get("/api/v1/admin/locations").catch(() => ({ locations: [] })),
    ]).then(([opRes, locRes]) => {
      const ops = opRes.operators || [];
      const locs = locRes.locations || [];
      setStats({
        pending: ops.filter((o) => o.approvalStatus === "PENDING").length,
        approved: ops.filter((o) => o.approvalStatus === "APPROVED").length,
        locations: locs.filter((l) => l.isActive).length,
      });
    });
  }, []);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("admin.pendingOperators")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-[var(--accent-warm)]">{stats.pending}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("admin.approvedOperators")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-[var(--status-success)]">{stats.approved}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-[var(--text-secondary)]">
                {t("admin.activeLocations")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-[var(--brand-primary)]">{stats.locations}</p>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link href="/admin/operators">
            <Button>{t("admin.operatorsTitle")}</Button>
          </Link>
          <Link href="/admin/locations">
            <Button variant="outline">{t("admin.locationsTitle")}</Button>
          </Link>
        </div>
      </div>
    </AdminShell>
  );
}
