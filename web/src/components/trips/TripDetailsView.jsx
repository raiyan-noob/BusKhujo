"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Info } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { useAuth } from "@/components/domain/AuthProvider";
import { apiClient } from "@/lib/apiClient";
import { AppShell } from "@/components/domain/AppShell";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { DhakaDateTime } from "@/components/domain/DhakaDateTime";
import { SeatMapGrid } from "@/components/trips/SeatMapGrid";
import { PassengerStepForm } from "@/components/trips/PassengerStepForm";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { TripDetailsSkeleton } from "@/components/ui/loading";

/**
 * Trip details view with live seat map, stops & policy tab (Bangla fallback),
 * `?seats=` query persistence across auth redirect, and `409 SEAT_CONFLICT` recovery (`TASK-017`).
 */
export function TripDetailsView({ tripId, initialData = null }) {
  const { locale, t } = useLocale();
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialSeatsFromQuery = useMemo(() => {
    const raw = searchParams?.get("seats") || "";
    return raw
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 4);
  }, [searchParams]);

  const [tripData, setTripData] = useState(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState("");
  const [conflictBanner, setConflictBanner] = useState("");
  const [selectedCodes, setSelectedCodes] = useState(initialSeatsFromQuery);
  const [activeTab, setActiveTab] = useState("SEATS");
  const [step, setStep] = useState("SELECT"); // "SELECT" | "PASSENGER"
  const [submittingHold, setSubmittingHold] = useState(false);

  const loadTrip = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiClient.get(`/api/v1/trips/${tripId}`);
      setTripData(data);
      const seatMap = new Map((data.seats || []).map((s) => [s.seatCode, s]));
      setSelectedCodes((prev) => prev.filter((code) => seatMap.get(code)?.status === "AVAILABLE"));
    } catch (err) {
      setError(err?.message || t("tripDetail.notFound"));
    } finally {
      setLoading(false);
    }
  }, [tripId, t]);

  useEffect(() => {
    if (initialData) return;
    loadTrip();
  }, [initialData, loadTrip]);

  const selectedSeats = useMemo(() => {
    const map = new Map((tripData?.seats || []).map((s) => [s.seatCode, s]));
    return selectedCodes.map((code) => map.get(code)).filter(Boolean);
  }, [tripData, selectedCodes]);

  const totalFareBdt = selectedSeats.reduce((sum, s) => sum + s.fareBdt, 0);

  function handleContinueFromSeats() {
    if (selectedSeats.length === 0) return;
    const seatQuery = selectedSeats.map((s) => s.seatCode).join(",");

    if (!user) {
      const returnPath = `/trips/${tripId}?seats=${encodeURIComponent(seatQuery)}`;
      router.push(`/auth/login?redirect=${encodeURIComponent(returnPath)}`);
      return;
    }

    setConflictBanner("");
    setStep("PASSENGER");
  }

  async function handleHoldSubmit(payload) {
    setSubmittingHold(true);
    setConflictBanner("");
    try {
      const res = await apiClient.post("/api/v1/bookings/hold", {
        tripId,
        ...payload,
      });
      if (res?.booking?.id) {
        router.push(`/checkout/${res.booking.id}`);
      }
    } catch (err) {
      if (err?.status === 409 && err?.code === "SEAT_CONFLICT") {
        const takenSeat = err?.details?.[0]?.seatCode || "";
        setConflictBanner(
          takenSeat ? `${takenSeat} ${t("tripDetail.seatConflict")}` : err.message
        );
        setStep("SELECT");
        await loadTrip();
      } else {
        setConflictBanner(err?.message || t("auth.genericError"));
      }
    } finally {
      setSubmittingHold(false);
    }
  }

  const trip = tripData?.trip;
  const stops = trip?.route?.stops || [];
  const boardingStops = stops.filter((s) => s.stopType === "BOARDING" || s.stopType === "BOTH");
  const droppingStops = stops.filter((s) => s.stopType === "DROPPING" || s.stopType === "BOTH");

  function localizedName(obj) {
    if (!obj) return "";
    return locale === "bn" ? obj.nameBn || obj.nameEn : obj.nameEn;
  }

  return (
    <AppShell>
      <section className="mx-auto max-w-[1100px] space-y-5 px-4 py-6 pb-28 sm:py-8">
        <div>
          <Link
            href="/search"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--brand-primary)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("tripDetail.backToSearch")}
          </Link>
        </div>

        {loading && !trip ? (
          <TripDetailsSkeleton label={t("common.loading")} />
        ) : error && !trip ? (
          <Alert variant="danger">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : trip ? (
          <>
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-bold text-[var(--text-primary)] sm:text-xl">
                      {localizedName(trip.operator)}
                    </h1>
                    <Badge variant="outline">{trip.bus?.coachType}</Badge>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {trip.bus?.coachNumber}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[var(--text-secondary)]">
                    {localizedName(trip.route?.origin)} → {localizedName(trip.route?.destination)}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    <DhakaDateTime value={trip.departureAt} /> →{" "}
                    <DhakaDateTime value={trip.arrivalAt} />
                  </p>
                </div>

                <div className="text-right">
                  <BdtPrice
                    amount={trip.baseFareBdt}
                    className="text-xl text-[var(--brand-primary)]"
                  />
                  <p className="text-xs text-[var(--text-secondary)]">{t("app.noExtraFee")}</p>
                </div>
              </CardContent>
            </Card>

            {!trip.isBookingOpen ? (
              <Alert variant="warning">
                <AlertDescription>{t("tripDetail.bookingClosed")}</AlertDescription>
              </Alert>
            ) : null}

            {conflictBanner ? (
              <Alert variant="danger" role="alert">
                <AlertDescription>{conflictBanner}</AlertDescription>
              </Alert>
            ) : null}

            {step === "PASSENGER" ? (
              <PassengerStepForm
                stops={stops}
                selectedSeats={selectedSeats}
                user={user}
                submitting={submittingHold}
                onBack={() => setStep("SELECT")}
                onSubmitHold={handleHoldSubmit}
              />
            ) : (
              <>
                <Tabs
                  value={activeTab}
                  onValueChange={setActiveTab}
                  items={[
                    { value: "SEATS", label: t("tripDetail.seatMapTab") },
                    { value: "STOPS", label: t("tripDetail.stopsPolicyTab") },
                  ]}
                />

                {activeTab === "SEATS" ? (
                  <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
                    <SeatMapGrid
                      snapshot={trip.seatLayoutSnapshot}
                      seats={tripData.seats}
                      selectedCodes={selectedCodes}
                      onSelectionChange={setSelectedCodes}
                      disabled={!trip.isBookingOpen}
                    />

                    <Card className="hidden h-fit lg:block">
                      <CardContent className="space-y-4 p-5">
                        <h2 className="text-base font-bold">{t("tripDetail.selectedSeats")}</h2>
                        {selectedSeats.length === 0 ? (
                          <p className="text-sm text-[var(--text-secondary)]">
                            {t("tripDetail.noSeatsSelected")}
                          </p>
                        ) : (
                          <div className="space-y-2 text-sm">
                            {selectedSeats.map((s) => (
                              <div
                                key={s.seatCode}
                                className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-1.5"
                              >
                                <span className="font-mono font-semibold">{s.seatCode}</span>
                                <BdtPrice amount={s.fareBdt} />
                              </div>
                            ))}
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[var(--text-secondary)]">
                                {t("checkout.serviceFee")}
                              </span>
                              <BdtPrice amount={0} />
                            </div>
                            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-base font-bold">
                              <span>{t("tripDetail.totalFare")}</span>
                              <BdtPrice amount={totalFareBdt} className="text-[var(--brand-primary)]" />
                            </div>
                          </div>
                        )}

                        <Button
                          type="button"
                          className="w-full"
                          disabled={selectedSeats.length === 0 || !trip.isBookingOpen}
                          onClick={handleContinueFromSeats}
                        >
                          {t("tripDetail.continueCta")}
                        </Button>
                      </CardContent>
                    </Card>
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    <Card>
                      <CardContent className="space-y-3 p-5">
                        <h2 className="font-semibold">{t("tripDetail.boardingTitle")}</h2>
                        <ul className="space-y-2 text-sm">
                          {boardingStops.map((stop) => (
                            <li key={stop.id} className="flex items-center justify-between">
                              <span>{localizedName(stop)}</span>
                              <span className="text-xs text-[var(--text-secondary)]">
                                +{stop.offsetMinutes}m
                              </span>
                            </li>
                          ))}
                        </ul>

                        <h2 className="pt-3 font-semibold">{t("tripDetail.droppingTitle")}</h2>
                        <ul className="space-y-2 text-sm">
                          {droppingStops.map((stop) => (
                            <li key={stop.id} className="flex items-center justify-between">
                              <span>{localizedName(stop)}</span>
                              <span className="text-xs text-[var(--text-secondary)]">
                                +{stop.offsetMinutes}m
                              </span>
                            </li>
                          ))}
                        </ul>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardContent className="space-y-3 p-5 text-sm text-[var(--text-secondary)]">
                        <h2 className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                          <Info className="h-4 w-4 text-[var(--brand-primary)]" />
                          {t("tripDetail.policyTitle")}
                        </h2>
                        <p>{t("seatMap.nonCancellableNotice")}</p>
                        <p>{t("seatMap.maxSeatsNotice")}</p>
                        <p>{t("tripDetail.cutoffPolicy")}</p>
                      </CardContent>
                    </Card>
                  </div>
                )}
              </>
            )}
          </>
        ) : null}
      </section>

      {step === "SELECT" && trip ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-3 shadow-lg backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">
                {selectedSeats.length > 0
                  ? `${t("tripDetail.selectedSeats")}: ${selectedSeats.map((s) => s.seatCode).join(", ")}`
                  : t("tripDetail.noSeatsSelected")}
              </p>
              <BdtPrice
                amount={totalFareBdt}
                className="text-lg font-bold text-[var(--brand-primary)]"
              />
            </div>

            <Button
              type="button"
              disabled={selectedSeats.length === 0 || !trip.isBookingOpen}
              onClick={handleContinueFromSeats}
            >
              {t("tripDetail.continueCta")}
            </Button>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
