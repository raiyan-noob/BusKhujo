"use client";

import { useState } from "react";
import Link from "next/link";
import { Bus, LogOut, Menu, User } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { useAuth } from "@/components/domain/AuthProvider";
import { LocaleSwitcher } from "@/components/domain/LocaleSwitcher";
import { ThemeToggle } from "@/components/domain/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";

/**
 * Responsive mobile-first navigation header with role-aware links, bilingual switcher, and drawer.
 * Shows "My Bookings" strictly to registered passenger users (never guests, operators, or admins).
 */
export function Navbar() {
  const { t } = useLocale();
  const { user, operatorProfile, signOut } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isAdmin = user?.role === "ADMIN";
  const isOperator = user?.role === "OPERATOR" || Boolean(operatorProfile);
  const isRegisteredCustomer = Boolean(user) && !isAdmin && !isOperator;

  const profileHref = isOperator ? "/operator" : isAdmin ? "/admin" : "/dashboard";

  const navLinks = [
    { href: "/", label: t("nav.searchBuses") },
    ...(isRegisteredCustomer ? [{ href: "/dashboard", label: t("nav.myBookings") }] : []),
    ...(isOperator
      ? [{ href: "/operator", label: t("auth.operatorPortal") }]
      : isAdmin
        ? [{ href: "/admin", label: t("auth.adminPortal") }]
        : [{ href: "/auth/apply-operator", label: t("nav.forOperators") }]),
  ];

  async function handleSignOut() {
    setDrawerOpen(false);
    await signOut();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-white/85 backdrop-blur-md transition-colors dark:bg-slate-900/85 print:hidden">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-4 lg:h-16">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={t("nav.menu")}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/" className="group flex items-center gap-2 font-bold text-[var(--text-primary)]">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-white shadow-xs transition-transform group-hover:scale-105">
              <Bus className="h-4 w-4" />
            </span>
            <span className="text-lg tracking-tight">{t("app.name")}</span>
          </Link>
        </div>

        <nav className="hidden items-center gap-6 md:flex">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative py-1 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--brand-primary)] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:scale-x-0 after:rounded-full after:bg-[var(--brand-primary)] after:transition-transform hover:after:scale-x-100"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LocaleSwitcher />
          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <Link href={profileHref}>
                <Button variant="outline" size="sm">
                  <User className="h-4 w-4" />
                  <span className="max-w-28 truncate">{user.name || user.email}</span>
                </Button>
              </Link>
              <Button variant="ghost" size="sm" onClick={handleSignOut} aria-label={t("auth.signOut")}>
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link href="/auth/login">
                <Button variant="ghost" size="sm">
                  {t("nav.signIn")}
                </Button>
              </Link>
              <Link href="/auth/register">
                <Button size="sm">{t("nav.register")}</Button>
              </Link>
            </div>
          )}
        </div>
      </div>

      <Sheet
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={t("app.name")}
        closeLabel={t("nav.close")}
      >
        <nav className="flex flex-col gap-1">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {item.label}
            </Link>
          ))}
          <hr className="my-3 border-[var(--border-subtle)]" />
          {user ? (
            <>
              <Link
                href={profileHref}
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg px-3 py-2 text-xs font-semibold text-[var(--brand-primary)] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {user.name || user.email}
              </Link>
              <Button variant="outline" className="mt-1 w-full justify-center" onClick={handleSignOut}>
                <LogOut className="h-4 w-4" />
                {t("auth.signOut")}
              </Button>
            </>
          ) : (
            <>
              <Link href="/auth/login" onClick={() => setDrawerOpen(false)}>
                <Button variant="outline" className="w-full justify-center">
                  {t("nav.signIn")}
                </Button>
              </Link>
              <Link href="/auth/register" onClick={() => setDrawerOpen(false)} className="mt-2">
                <Button className="w-full justify-center">{t("nav.register")}</Button>
              </Link>
            </>
          )}
        </nav>
      </Sheet>
    </header>
  );
}
