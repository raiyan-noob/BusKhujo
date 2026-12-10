"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { useAuth } from "@/components/domain/AuthProvider";
import { PortalShell } from "@/components/domain/PortalShell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/**
 * Operator Portal shell enforcing PENDING/SUSPENDED verification gates (FR-015).
 */
export function OperatorShell({ children, initialOperator = undefined }) {
  const { locale, t } = useLocale();
  const { user, isLoading: authLoading } = useAuth();
  const [operator, setOperator] = useState(
    initialOperator === undefined ? null : initialOperator
  );
  const [loadingOp, setLoadingOp] = useState(initialOperator === undefined);

  useEffect(() => {
    if (initialOperator !== undefined) return;
    if (authLoading) return;
    if (!user) {
      setLoadingOp(false);
      return;
    }

    let cancelled = false;
    setLoadingOp(true);
    apiClient
      .get("/api/v1/operators/me")
      .then((res) => {
        if (!cancelled) setOperator(res.operator || null);
      })
      .catch(() => {
        if (!cancelled) setOperator(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingOp(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, initialOperator, user]);

  const navItems =
    operator?.approvalStatus === "APPROVED"
      ? [
          { href: "/operator", label: t("operator.navDashboard") },
          { href: "/operator/fleet", label: t("operator.navFleet") },
          { href: "/operator/routes", label: t("operator.navRoutes") },
          { href: "/operator/trips", label: t("operator.navTrips") },
          { href: "/operator/revenue", label: t("operator.navRevenue") },
        ]
      : [{ href: "/operator", label: t("operator.navDashboard") }];

  const operatorDisplayName =
    locale === "bn" && operator?.nameBn
      ? operator.nameBn
      : operator?.nameEn || t("operator.roleBadge");

  return (
    <PortalShell
      portalTitle={t("operator.title")}
      roleBadge={operatorDisplayName}
      navItems={navItems}
    >
      {authLoading || loadingOp ? (
        <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
          {t("common.loading")}
        </p>
      ) : !user ? (
        <Alert variant="warning">
          <AlertTitle>{t("portal.signInRequired")}</AlertTitle>
          <AlertDescription className="mt-2">
            <Link href="/auth/login?redirect=%2Foperator">
              <Button size="sm">{t("nav.signIn")}</Button>
            </Link>
          </AlertDescription>
        </Alert>
      ) : !operator ? (
        <Alert variant="warning">
          <AlertTitle>{t("operator.applyPrompt")}</AlertTitle>
          <AlertDescription className="mt-2">
            <Link href="/auth/apply-operator">
              <Button size="sm">{t("operator.goToApply")}</Button>
            </Link>
          </AlertDescription>
        </Alert>
      ) : operator.approvalStatus === "PENDING" ? (
        <Alert variant="warning" data-testid="operator-pending-gate">
          <AlertTitle>{t("operator.pendingBannerTitle")}</AlertTitle>
          <AlertDescription>{t("operator.pendingBannerBody")}</AlertDescription>
        </Alert>
      ) : operator.approvalStatus === "SUSPENDED" ? (
        <Alert variant="danger" data-testid="operator-suspended-gate">
          <AlertTitle>{t("operator.suspendedBannerTitle")}</AlertTitle>
          <AlertDescription>{t("operator.suspendedBannerBody")}</AlertDescription>
        </Alert>
      ) : (
        children
      )}
    </PortalShell>
  );
}
