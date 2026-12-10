"use client";

import Link from "next/link";
import { ArrowRight, Bus, Clock, Printer, ShieldCheck, Ticket } from "lucide-react";
import { AppShell } from "@/components/domain/AppShell";
import { RouteSearchForm } from "@/components/search/RouteSearchForm";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  FadeInUp,
  HoverLiftCard,
  StaggerContainer,
  StaggerItem,
} from "@/components/ui/motion";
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

  const steps = [
    { icon: Bus, title: t("home.step1Title"), body: t("home.step1Body"), badge: "01" },
    { icon: Clock, title: t("home.step2Title"), body: t("home.step2Body"), badge: "02" },
    { icon: Printer, title: t("home.step3Title"), body: t("home.step3Body"), badge: "03" },
  ];

  return (
    <AppShell>
      <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50/90 via-white to-[var(--bg-canvas)] px-4 py-10 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-emerald-200/35 blur-3xl sm:h-96 sm:w-[32rem]"
        />

        <div className="relative mx-auto max-w-[1200px] space-y-10">
          <FadeInUp className="mx-auto max-w-2xl text-center">
            <Badge className="shadow-xs">{t("home.badge")}</Badge>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl">
              {t("home.heroTitle")}
            </h1>
            <p className="mt-3 text-base text-[var(--text-secondary)] sm:text-lg">
              {t("home.heroSubtitle")}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-[var(--brand-primary)]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/70 px-3 py-1">
                <ShieldCheck className="h-4 w-4" />
                {t("app.noExtraFee")}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[var(--text-secondary)]">
                <Ticket className="h-4 w-4 text-[var(--accent-warm)]" />
                {t("app.timezoneNote")}
              </span>
            </div>
          </FadeInUp>

          <FadeInUp delay={0.08}>
            <RouteSearchForm />
          </FadeInUp>

          <div className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              {t("passengerSearch.popularRoutesTitle")}
            </h2>
            <StaggerContainer className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {POPULAR_ROUTES.map((route) => (
                <StaggerItem key={`${route.from}-${route.to}`}>
                  <Link href={`/search?from=${route.from}&to=${route.to}&date=${tomorrowDate}`}>
                    <HoverLiftCard>
                      <Card className="group border-[var(--border-subtle)] transition-colors hover:border-[var(--brand-primary)] hover:shadow-md">
                        <CardContent className="flex items-center justify-between p-4">
                          <span className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-primary)]">
                            {locale === "bn" ? route.labelBn : route.labelEn}
                          </span>
                          <ArrowRight className="h-4 w-4 text-[var(--brand-primary)] transition-transform group-hover:translate-x-1" />
                        </CardContent>
                      </Card>
                    </HoverLiftCard>
                  </Link>
                </StaggerItem>
              ))}
            </StaggerContainer>
          </div>

          <div className="space-y-4 pt-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              {t("home.stepsTitle")}
            </h2>
            <StaggerContainer className="grid gap-4 md:grid-cols-3">
              {steps.map((step) => {
                const Icon = step.icon;
                return (
                  <StaggerItem key={step.badge}>
                    <HoverLiftCard className="h-full">
                      <Card className="h-full border-[var(--border-subtle)] bg-white/90">
                        <CardContent className="space-y-2.5 p-5">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[var(--brand-primary)]">
                              <Icon className="h-5 w-5" />
                            </span>
                            <span className="font-mono text-xs font-bold text-slate-400">
                              {step.badge}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-[var(--text-primary)]">
                            {step.title}
                          </h3>
                          <p className="text-sm text-[var(--text-secondary)]">{step.body}</p>
                        </CardContent>
                      </Card>
                    </HoverLiftCard>
                  </StaggerItem>
                );
              })}
            </StaggerContainer>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
