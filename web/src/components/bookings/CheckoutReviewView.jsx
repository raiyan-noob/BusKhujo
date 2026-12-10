"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/LocaleProvider";
import { apiClient } from "@/lib/apiClient";
import { AppShell } from "@/components/domain/AppShell";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { DhakaDateTime } from "@/components/domain/DhakaDateTime";
import { HoldCountdownBanner } from "@/components/bookings/HoldCountdownBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Checkout booking review view (`BR-006` non-cancellable acceptance, `৳0` fee summary, active countdown).
 */
export function CheckoutReviewView({ bookingId, initialBooking = null }) {
  const { locale, t } = useLocale();
  const router = useRouter();

  const [booking, setBooking] = useState(initialBooking);
  const [loading, setLoading] = useState(!initialBooking);
  const [error, setError] = useState("");
  const [acceptedNonCancellable, setAcceptedNonCancellable] = useState(false);
  const [expired, setExpired] = useState(initialBooking?.status === "EXPIRED");

  useEffect(() => {
    if (initialBooking) return;
    let active = true;
    setLoading(true);
    apiClient
      .get(`/api/v1/bookings/${bookingId}`)
      .then((res) => {
        if (!active) return;
        setBooking(res.booking);
        if (res.booking?.status === "CONFIRMED") {
          router.replace(`/tickets/${bookingId}`);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err?.status === 401) {
          router.replace(`/auth/login?redirect=${encodeURIComponent(`/checkout/${bookingId}`)}`);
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

  const handleExpire = useCallback(() => {
    setExpired(true);
  }, []);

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

  const isHoldActive = booking?.status === "PENDING_PAYMENT" && !expired;

  return (
    <AppShell>
      <section className="mx-auto max-w-[820px] space-y-5 px-4 py-6 sm:py-8">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          {t("bookingFlow.checkoutTitle")}
        </h1>

        {loading ? (
          <PortalContentSkeleton variant="checkout" label={t("common.loading")} />
        ) : error ? (
          <Alert variant="danger">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : booking ? (
          <>
            <HoldCountdownBanner
              holdExpiresAt={booking.holdExpiresAt}
              tripId={booking.tripId}
              status={booking.status}
              onExpire={handleExpire}
            />

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">{t("bookingFlow.routeSummary")}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p className="font-semibold text-[var(--text-primary)]">
                    {origin} → {dest}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    {operator} • {snap.coachType} ({snap.coachNumber})
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    <DhakaDateTime value={snap.departureAt} />
                  </p>
                  <div className="border-t border-[var(--border-subtle)] pt-2 text-xs">
                    <p>
                      <span className="font-medium">{t("bookingFlow.boardingPoint")}:</span>{" "}
                      {boarding}
                    </p>
                    <p>
                      <span className="font-medium">{t("bookingFlow.droppingPoint")}:</span>{" "}
                      {dropping}
                    </p>
                    <p className="mt-1">
                      <span className="font-medium">{t("bookingFlow.seatsLabel")}:</span>{" "}
                      <span className="font-mono font-semibold">
                        {(snap.seatCodes || []).join(", ")}
                      </span>
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">{t("checkout.totalPayable")}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">{t("bookingFlow.subtotal")}</span>
                    <BdtPrice amount={booking.subtotalBdt} />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">{t("checkout.serviceFee")}</span>
                    <BdtPrice amount={booking.serviceFeeBdt} />
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-base font-bold">
                    <span>{t("checkout.totalPayable")}</span>
                    <BdtPrice
                      amount={booking.totalAmountBdt}
                      className="text-lg text-[var(--brand-primary)]"
                    />
                  </div>
                  <p className="pt-2 text-xs text-[var(--text-secondary)]">
                    {t("checkout.noSmsNotice")}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardContent className="space-y-4 p-5">
                <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={acceptedNonCancellable}
                    onChange={(e) => setAcceptedNonCancellable(e.target.checked)}
                    disabled={!isHoldActive}
                    className="mt-1 h-4 w-4 rounded border-slate-300 accent-[var(--brand-primary)]"
                  />
                  <span>{t("bookingFlow.nonCancellableAccept")}</span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Link href={`/trips/${booking.tripId}`}>
                    <Button type="button" variant="outline">
                      {t("bookingFlow.reselectSeats")}
                    </Button>
                  </Link>

                  <Button
                    type="button"
                    disabled={!acceptedNonCancellable || !isHoldActive}
                    onClick={() => router.push(`/checkout/${booking.id}/pay`)}
                  >
                    {t("bookingFlow.proceedToPayment")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}
      </section>
    </AppShell>
  );
}
