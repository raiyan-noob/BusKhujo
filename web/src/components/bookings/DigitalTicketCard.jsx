"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Printer, QrCode } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { apiClient } from "@/lib/apiClient";
import { AppShell } from "@/components/domain/AppShell";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { DhakaDateTime } from "@/components/domain/DhakaDateTime";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FadeInUp } from "@/components/ui/motion";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Printable single-page Digital E-Ticket (`TC-040`, `TC-050`, zero self-cancel UI per `BR-006`).
 */
export function DigitalTicketCard({ bookingId, initialBooking = null, paymentSuccess = false }) {
  const { locale, t } = useLocale();
  const router = useRouter();

  const [booking, setBooking] = useState(initialBooking);
  const [loading, setLoading] = useState(!initialBooking);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialBooking) return;
    let active = true;
    setLoading(true);
    apiClient
      .get(`/api/v1/bookings/${bookingId}`)
      .then((res) => {
        if (active) setBooking(res.booking);
      })
      .catch((err) => {
        if (!active) return;
        if (err?.status === 401) {
          router.replace(`/auth/login?redirect=${encodeURIComponent(`/tickets/${bookingId}`)}`);
          return;
        }
        setError(err?.message || t("auth.genericError"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId, initialBooking, router, t]);

  const snap = booking?.tripSnapshot || {};
  const origin = locale === "bn" ? snap.originNameBn || snap.originNameEn : snap.originNameEn;
  const dest =
    locale === "bn" ? snap.destinationNameBn || snap.destinationNameEn : snap.destinationNameEn;
  const operator =
    locale === "bn" ? snap.operatorNameBn || snap.operatorNameEn : snap.operatorNameEn;
  const boarding =
    locale === "bn" ? snap.boardingStopNameBn || snap.boardingStopNameEn : snap.boardingStopNameEn;
  const dropping =
    locale === "bn" ? snap.droppingStopNameBn || snap.droppingStopNameEn : snap.droppingStopNameEn;

  return (
    <AppShell>
      <section className="mx-auto max-w-[760px] space-y-5 px-4 py-6 print:max-w-none print:p-0 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link
            href="/dashboard"
            className="text-sm font-medium text-[var(--brand-primary)] hover:underline"
          >
            ← {t("ticket.backToDashboard")}
          </Link>

          <Button type="button" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            {t("ticket.printCta")}
          </Button>
        </div>

        {loading ? (
          <PortalContentSkeleton variant="ticket" label={t("common.loading")} />
        ) : error ? (
          <Alert variant="danger">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : booking ? (
          <>
            {paymentSuccess ? (
              <Alert variant="success" className="print:hidden">
                <CheckCircle2 className="h-4 w-4" />
                <AlertDescription>{t("ticket.paymentConfirmedBanner")}</AlertDescription>
              </Alert>
            ) : null}
            <FadeInUp className="print:transform-none">
            <Card className="overflow-hidden border-2 border-[var(--border-subtle)] shadow-sm print:border-slate-300 print:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--brand-primary)] px-5 py-4 text-white">
              <div>
                <p className="text-xs uppercase tracking-wider opacity-85">{t("app.name")}</p>
                <h1 className="text-xl font-bold">{t("ticket.title")}</h1>
              </div>

              <div className="text-right">
                <Badge className="bg-white text-[var(--brand-primary)]">
                  {booking.status === "CONFIRMED"
                    ? t("ticket.confirmedBadge")
                    : booking.status}
                </Badge>
              </div>
            </div>

            <CardContent className="space-y-5 p-5 sm:p-6">
              <div className="grid gap-4 rounded-xl border border-dashed border-[var(--border-subtle)] bg-slate-50 p-4 dark:bg-slate-900/60 print:bg-slate-50 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
                <div>
                  <p className="text-xs text-[var(--text-secondary)]">{t("ticket.pnrLabel")}</p>
                  <p className="font-mono text-lg font-bold text-[var(--text-primary)]">
                    {booking.pnrCode || "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {t("ticket.verificationLabel")}
                  </p>
                  <p className="font-mono text-lg font-bold text-[var(--brand-primary)]">
                    {booking.verificationCode || booking.id.slice(-6).toUpperCase()}
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2">
                  <QrCode className="h-8 w-8 text-slate-800" />
                  <span className="font-mono text-[10px] text-slate-500">
                    {booking.pnrCode || booking.id.slice(-8)}
                  </span>
                </div>
              </div>

              <div className="grid gap-4 text-sm sm:grid-cols-2">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    {t("bookingFlow.routeSummary")}
                  </p>
                  <p className="text-base font-bold text-[var(--text-primary)]">
                    {origin} → {dest}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    {operator} • {snap.coachType} ({snap.coachNumber})
                  </p>
                  <p className="text-xs">
                    <DhakaDateTime value={snap.departureAt} />
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    {t("bookingFlow.contactLabel")}
                  </p>
                  <p className="font-semibold text-[var(--text-primary)]">{booking.contactName}</p>
                  <p className="font-mono text-xs text-[var(--text-secondary)]">
                    {booking.contactPhone}
                  </p>
                  <p className="text-xs">
                    <span className="font-medium">{t("bookingFlow.boardingPoint")}:</span>{" "}
                    {boarding}
                  </p>
                  <p className="text-xs">
                    <span className="font-medium">{t("bookingFlow.droppingPoint")}:</span>{" "}
                    {dropping}
                  </p>
                </div>
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  {t("bookingFlow.seatsLabel")}
                </p>
                <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
                  {(booking.passengers || []).map((p) => (
                    <div
                      key={p.seatCode}
                      className="flex items-center justify-between px-3 py-2 text-xs sm:text-sm"
                    >
                      <div>
                        <span className="mr-2 font-mono font-bold text-[var(--brand-primary)]">
                          {p.seatCode}
                        </span>
                        <span>{p.passengerName}</span>
                      </div>
                      <BdtPrice amount={p.fareBdt} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
                <div className="text-xs text-[var(--text-secondary)]">
                  <p>{t("app.noExtraFee")}</p>
                  <p>{t("ticket.nonCancellableFooter")}</p>
                </div>

                <div className="text-right">
                  <p className="text-xs text-[var(--text-secondary)]">{t("checkout.totalPayable")}</p>
                  <BdtPrice
                    amount={booking.totalAmountBdt}
                    className="text-xl font-bold text-[var(--brand-primary)]"
                  />
                </div>
              </div>
            </CardContent>
            </Card>
          </FadeInUp>
          </>
        ) : null}
      </section>
    </AppShell>
  );
}
