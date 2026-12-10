"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Bus, LogOut, Menu } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { useAuth } from "@/components/domain/AuthProvider";
import { LocaleSwitcher } from "@/components/domain/LocaleSwitcher";
import { ThemeToggle } from "@/components/domain/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * Shared responsive sidebar + topbar shell for Operator & Super-Admin portals (DESIGN_SYSTEM §3.2).
 */
export function PortalShell({ portalTitle, roleBadge, navItems = [], children }) {
  const pathname = usePathname();
  const { t } = useLocale();
  const { user, signOut } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  function renderNavLinks(onNavigate) {
    return (
      <nav className="flex flex-col gap-1">
        {navItems.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-emerald-50 text-[var(--brand-primary)] dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "text-[var(--text-secondary)] hover:bg-slate-100 hover:text-[var(--text-primary)] dark:hover:bg-slate-800"
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:flex">
        <div className="flex h-16 items-center gap-2 border-b border-[var(--border-subtle)] px-4">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-white">
              <Bus className="h-4 w-4" />
            </span>
            <span>{t("app.name")}</span>
          </Link>
        </div>

        <div className="p-4">
          <Badge variant="outline" className="mb-3 w-full justify-center py-1">
            {roleBadge}
          </Badge>
          {renderNavLinks(undefined)}
        </div>

        <div className="mt-auto space-y-2 border-t border-[var(--border-subtle)] p-4 text-xs">
          <Link
            href="/"
            className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("portal.passengerView")}
          </Link>
          {user ? (
            <div className="flex items-center justify-between pt-2">
              <span className="truncate font-medium text-[var(--text-primary)]">
                {user.name || user.email}
              </span>
              <Button variant="ghost" size="sm" onClick={signOut} aria-label={t("auth.signOut")}>
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : null}
        </div>
      </aside>

      {/* Main Column */}
      <div className="bg-buskhujo-grid flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-4 backdrop-blur-md lg:h-16">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t("nav.menu")}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-base font-bold sm:text-lg">{portalTitle}</h1>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LocaleSwitcher />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {/* Mobile Drawer */}
      <Sheet
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={portalTitle}
        closeLabel={t("nav.close")}
      >
        <Badge variant="outline" className="mb-3 w-full justify-center py-1">
          {roleBadge}
        </Badge>
        {renderNavLinks(() => setDrawerOpen(false))}
        <hr className="my-4 border-[var(--border-subtle)]" />
        <Link
          href="/"
          onClick={() => setDrawerOpen(false)}
          className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("portal.passengerView")}
        </Link>
        {user ? (
          <Button
            variant="outline"
            className="mt-3 w-full justify-center"
            onClick={async () => {
              await signOut();
              setDrawerOpen(false);
            }}
          >
            <LogOut className="h-4 w-4" />
            {t("auth.signOut")}
          </Button>
        ) : null}
      </Sheet>
    </div>
  );
}
