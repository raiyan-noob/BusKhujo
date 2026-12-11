"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, Lock, ShieldCheck } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { apiClient } from "@/lib/apiClient";
import { AppShell } from "@/components/domain/AppShell";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { HoldCountdownBanner } from "@/components/bookings/HoldCountdownBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * SSLCommerz Hosted Payment Initiation & Gateway Return Handler (`TASK-018` / `TASK-015`).
 */
export function CheckoutPayView({ bookingId, initialBooking = null, paymentStatus = "" }) {
  const { locale, t } = useLocale();
  const router = useRouter();

  const [booking, setBooking] = useState(initialBooking);
  const [loading, setLoading] = useState(!initialBooking);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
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
        } else if (
          res.booking?.status === "EXPIRED" ||
          res.booking?.status === "FAILED" ||
          res.booking?.status === "EXPIRED_PAYMENT_CONFLICT"
        ) {
          setExpired(true);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err?.status === 401) {
          router.replace(
            `/auth/login?redirect=${encodeURIComponent(`/checkout/${bookingId}/pay`)}`
          );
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

  async function handleStartSslCommerzPayment() {
    if (!booking || expired) return;
    setError("");
    setSubmitting(true);

    try {
      const res = await apiClient.post("/api/v1/payments/initiate", {
        bookingId: booking.id,
        locale,
      });

      if (res?.alreadyConfirmed) {
        router.replace(`/tickets/${booking.id}?payment=success`);
        return;
      }

      if (res?.gatewayUrl && typeof window !== "undefined") {
        window.location.assign(res.gatewayUrl);
      } else {
        setError(t("auth.genericError"));
      }
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSubmitting(false);
    }
  }

  const normalizedStatus = String(paymentStatus || "").toLowerCase();
  const isHoldActive = booking?.status === "PENDING_PAYMENT" && !expired;

  return (
    <AppShell>
      <section className="mx-auto max-w-[720px] space-y-5 px-4 py-6 sm:py-8">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          {t("bookingFlow.payTitle")}
        </h1>

        {loading ? (
          <PortalContentSkeleton variant="checkout" label={t("common.loading")} />
        ) : booking ? (
          <>
            <HoldCountdownBanner
              holdExpiresAt={booking.holdExpiresAt}
              tripId={booking.tripId}
              status={booking.status}
              onExpire={handleExpire}
            />

            {normalizedStatus === "cancelled" ? (
              <Alert variant="warning" role="alert">
                <AlertDescription>{t("bookingFlow.statusCancelled")}</AlertDescription>
              </Alert>
            ) : normalizedStatus === "failed" || booking.status === "FAILED" ? (
              <Alert variant="danger" role="alert">
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                  <span>{t("bookingFlow.statusFailed")}</span>
                  <Link href={`/trips/${booking.tripId}`}>
                    <Button type="button" size="sm" variant="outline">
                      {t("bookingFlow.reselectSeatsCta")}
                    </Button>
                  </Link>
                </AlertDescription>
              </Alert>
            ) : normalizedStatus === "conflict" ||
              booking.status === "EXPIRED_PAYMENT_CONFLICT" ? (
              <Alert variant="danger" role="alert">
                <AlertDescription>{t("bookingFlow.statusConflict")}</AlertDescription>
              </Alert>
            ) : null}

            <Alert variant="info">
              <ShieldCheck className="h-4 w-4" />
              <AlertTitle>{t("bookingFlow.paymentMethodTitle")}</AlertTitle>
              <AlertDescription>{t("bookingFlow.paymentManualNotice")}</AlertDescription>
            </Alert>

            {error ? (
              <Alert variant="danger" role="alert">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CreditCard className="h-4 w-4 text-[var(--brand-primary)]" />
                    {t("bookingFlow.paymentMethodTitle")}
                  </CardTitle>
                  <Badge variant="outline">{t("bookingFlow.supportedChannels")}</Badge>
                </div>
                <CardDescription>
                  {t("bookingFlow.seatsLabel")}: {(booking.tripSnapshot?.seatCodes || []).join(", ")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-slate-50 p-4 dark:bg-slate-900/60">
                  <div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {t("checkout.totalPayable")}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">{t("app.noExtraFee")}</p>
                  </div>
                  <BdtPrice
                    amount={booking.totalAmountBdt}
                    className="text-2xl text-[var(--brand-primary)]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Link href={`/checkout/${booking.id}`}>
                    <Button type="button" variant="outline">
                      {t("bookingFlow.backToReview")}
                    </Button>
                  </Link>

                  <Button
                    type="button"
                    disabled={!isHoldActive || submitting}
                    onClick={handleStartSslCommerzPayment}
                  >
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    {submitting
                      ? t("bookingFlow.redirectingGateway")
                      : t("bookingFlow.payViaSslcommerz")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </>
        ) : error ? (
          <Alert variant="danger">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </section>
    </AppShell>
  );
}
