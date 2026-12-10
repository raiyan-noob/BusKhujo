"use client";

import Link from "next/link";
import { useLocale } from "@/i18n/LocaleProvider";
import { useAuth } from "@/components/domain/AuthProvider";
import { PortalShell } from "@/components/domain/PortalShell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { BusLoadingIndicator } from "@/components/ui/loading";

/**
 * Role-gated Admin shell wrapping /admin/* routes.
 */
export function AdminShell({ children }) {
  const { t } = useLocale();
  const { user, isLoading } = useAuth();

  const navItems = [
    { href: "/admin", label: t("admin.navDashboard") },
    { href: "/admin/operators", label: t("admin.navOperators") },
    { href: "/admin/locations", label: t("admin.navLocations") },
    { href: "/admin/bookings", label: t("admin.navBookings") },
    { href: "/admin/users", label: t("admin.navUsers") },
    { href: "/admin/analytics", label: t("admin.navAnalytics") },
  ];

  return (
    <PortalShell
      portalTitle={t("admin.title")}
      roleBadge={t("admin.roleBadge")}
      navItems={navItems}
    >
      {isLoading ? (
        <BusLoadingIndicator label={t("common.loading")} />
      ) : !user ? (
        <Alert variant="warning">
          <AlertTitle>{t("portal.signInRequired")}</AlertTitle>
          <AlertDescription className="mt-2">
            <Link href="/auth/login?redirect=%2Fadmin">
              <Button size="sm">{t("nav.signIn")}</Button>
            </Link>
          </AlertDescription>
        </Alert>
      ) : user.role !== "ADMIN" ? (
        <Alert variant="danger">
          <AlertTitle>{t("portal.accessDenied")}</AlertTitle>
        </Alert>
      ) : (
        children
      )}
    </PortalShell>
  );
}
