"use client";

import Link from "next/link";
import { ArrowRight, ShieldCheck, Ticket } from "lucide-react";
import { AppShell } from "@/components/domain/AppShell";
import { RouteSearchForm } from "@/components/search/RouteSearchForm";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useLocale } from "@/i18n/LocaleProvider";
import { getDhakaDateInput } from "@/lib/formatters";

const POPULAR_ROUTES = [
  { from: "dhaka", to: "coxs-bazar", labelEn: "Dhaka → Cox's Bazar", labelBn: "ঢাকা → কক্সবাজার" },
  { from: "dhaka", to: "chattogram", labelEn: "Dhaka → Chattogram", labelBn: "ঢাকা → চট্টগ্রাম" },
  { from: "dhaka", to: "sylhet", labelEn: "Dhaka → Sylhet", labelBn: "ঢাকা → সিলেট" },
  { from: "dhaka", to: "rajshahi", labelEn: "Dhaka → Rajshahi", labelBn: "ঢাকা → রাজশাহী" },
];

export default function HomePage() {
  const { locale, t } = useLocale();
  const tomorrowDate = getDhakaDateInput(1);

  return (
    <AppShell>
      <section className="bg-gradient-to-b from-emerald-50/70 to-[var(--bg-canvas)] px-4 py-10 sm:py-14">
        <div className="mx-auto max-w-[1200px] space-y-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge>{t("home.badge")}</Badge>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
              {t("home.heroTitle")}
            </h1>
            <p className="mt-3 text-base text-[var(--text-secondary)]">{t("home.heroSubtitle")}</p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-[var(--brand-primary)]">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-4 w-4" />
                {t("app.noExtraFee")}
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                <Ticket className="h-4 w-4" />
                {t("app.timezoneNote")}
              </span>
            </div>
          </div>

          <RouteSearchForm />

          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              {t("passengerSearch.popularRoutesTitle")}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {POPULAR_ROUTES.map((route) => (
                <Link
                  key={`${route.from}-${route.to}`}
                  href={`/search?from=${route.from}&to=${route.to}&date=${tomorrowDate}`}
                >
                  <Card className="transition hover:border-[var(--brand-primary)] hover:shadow-sm">
                    <CardContent className="flex items-center justify-between p-4">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {locale === "bn" ? route.labelBn : route.labelEn}
                      </span>
                      <ArrowRight className="h-4 w-4 text-[var(--brand-primary)]" />
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
