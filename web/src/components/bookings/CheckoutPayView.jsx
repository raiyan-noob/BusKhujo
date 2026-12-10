"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, ShieldAlert } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { apiClient } from "@/lib/apiClient";
import { AppShell } from "@/components/domain/AppShell";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { HoldCountdownBanner } from "@/components/bookings/HoldCountdownBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Frontend-only Payment Screen (`TASK-018` / `TASK-015` manual SSLCommerz integration point).
 *
 * TODO(MANUAL-SSLCOMMERZ):
 * Once you finish implementing SSLCommerz inside `server/src/modules/payments/`:
 * 1. Keep `POST /api/v1/payments/initiate` returning `{ ok: true, gatewayUrl, transactionRef }`.
 * 2. In `handleStartSslCommerzPayment`, redirect `window.location.assign(res.gatewayUrl)`.
 * 3. SSLCommerz will redirect the browser back to `/tickets/[bookingId]` on success, or
 *    `/checkout/[bookingId]/pay?status=failed|cancelled` on failure/cancel.
 */
export function CheckoutPayView({ bookingId, initialBooking = null }) {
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
      // TODO(MANUAL-SSLCOMMERZ): After wiring `/api/v1/payments/initiate` on the server,
      // `res.gatewayUrl` will contain SSLCommerz's `GatewayPageURL` for external redirect:
      //   if (res?.gatewayUrl) window.location.assign(res.gatewayUrl);
      const res = await apiClient.post("/api/v1/payments/initiate", {
        bookingId: booking.id,
        locale,
      });

      if (res?.gatewayUrl && typeof window !== "undefined") {
        window.location.assign(res.gatewayUrl);
      }
    } catch (err) {
      setError(err?.message || t("bookingFlow.paymentManualNotice"));
    } finally {
      setSubmitting(false);
    }
  }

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

            <Alert variant="info">
              <ShieldAlert className="h-4 w-4" />
              <AlertTitle>{t("bookingFlow.paymentMethodTitle")}</AlertTitle>
              <AlertDescription>{t("bookingFlow.paymentManualNotice")}</AlertDescription>
            </Alert>

            {error ? (
              <Alert variant="warning" role="alert">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CreditCard className="h-4 w-4 text-[var(--brand-primary)]" />
                  {t("bookingFlow.paymentMethodTitle")}
                </CardTitle>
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
                    {t("bookingFlow.payViaSslcommerz")}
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
