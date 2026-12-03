"use client";

import { useState } from "react";
import { AppShell } from "@/components/domain/AppShell";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { DhakaDateTime } from "@/components/domain/DhakaDateTime";
import { BdPhoneInput } from "@/components/domain/BdPhoneInput";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocale } from "@/i18n/LocaleProvider";

export default function HomePage() {
  const { t } = useLocale();
  const [phoneInput, setPhoneInput] = useState("");
  const [normalizedPhone, setNormalizedPhone] = useState(null);

  return (
    <AppShell>
      <section className="mx-auto max-w-[1200px] px-4 py-10 sm:py-14">
        <div className="mx-auto max-w-2xl text-center">
          <Badge>{t("home.badge")}</Badge>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            {t("home.heroTitle")}
          </h1>
          <p className="mt-3 text-base text-[var(--text-secondary)]">{t("home.heroSubtitle")}</p>
          <p className="mt-2 text-xs font-medium text-[var(--brand-primary)]">
            {t("app.noExtraFee")}
          </p>
        </div>

        <div className="mx-auto mt-8 grid max-w-3xl gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("home.previewTitle")}</CardTitle>
              <CardDescription>{t("home.sampleRoute")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <span className="text-[var(--text-secondary)]">{t("home.sampleDepartureLabel")}</span>
                <DhakaDateTime value="2026-12-10T16:30:00.000Z" className="font-medium" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">{t("home.sampleFareLabel")}</span>
                <BdtPrice amount={1400} className="text-lg text-[var(--brand-primary)]" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("phone.label")}</CardTitle>
              <CardDescription>{t("seatMap.maxSeatsNotice")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <BdPhoneInput
                value={phoneInput}
                onValueChange={({ raw, normalized }) => {
                  setPhoneInput(raw);
                  setNormalizedPhone(normalized);
                }}
              />
              {normalizedPhone ? (
                <p className="text-xs font-mono text-[var(--status-success)]">
                  Normalized: {normalizedPhone}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </section>
    </AppShell>
  );
}
