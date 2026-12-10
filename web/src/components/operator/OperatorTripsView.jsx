"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { DhakaDateTime } from "@/components/domain/DhakaDateTime";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Operator Trip Scheduler & Upcoming Schedules List (/operator/trips).
 */
export function OperatorTripsView({
  initialRoutes = null,
  initialBuses = null,
  initialTrips = null,
}) {
  const { locale, t } = useLocale();
  const [routes, setRoutes] = useState(initialRoutes || []);
  const [buses, setBuses] = useState(initialBuses || []);
  const [trips, setTrips] = useState(initialTrips || []);
  const [loading, setLoading] = useState(initialTrips === null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    routeId: initialRoutes?.[0]?.id || "",
    busId: initialBuses?.[0]?.id || "",
    departureDate: "",
    departureTime: "22:30",
    arrivalDate: "",
    arrivalTime: "08:30",
    baseFareBdt: "1400",
    bookingCutoffMinutes: "30",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [rRes, bRes, tRes] = await Promise.all([
        apiClient.get("/api/v1/operator/routes"),
        apiClient.get("/api/v1/operator/buses"),
        apiClient.get("/api/v1/operator/trips"),
      ]);
      const loadedRoutes = rRes.routes || [];
      const loadedBuses = bRes.buses || [];
      setRoutes(loadedRoutes);
      setBuses(loadedBuses);
      setTrips(tRes.trips || []);
      setForm((prev) => ({
        ...prev,
        routeId: prev.routeId || loadedRoutes[0]?.id || "",
        busId: prev.busId || loadedBuses[0]?.id || "",
      }));
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (initialTrips === null) {
      loadAll();
    }
  }, [initialTrips, loadAll]);

  async function handlePublishTrip(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await apiClient.post("/api/v1/operator/trips", {
        routeId: form.routeId,
        busId: form.busId,
        departureDate: form.departureDate,
        departureTime: form.departureTime,
        arrivalDate: form.arrivalDate,
        arrivalTime: form.arrivalTime,
        baseFareBdt: Number(form.baseFareBdt),
        bookingCutoffMinutes: Number(form.bookingCutoffMinutes),
      });
      await loadAll();
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelTrip(tripId) {
    setError("");
    try {
      await apiClient.patch(`/api/v1/operator/trips/${tripId}/cancel`, {});
      await loadAll();
    } catch (err) {
      if (err?.code === "TRIP_HAS_CONFIRMED_BOOKINGS" && typeof window !== "undefined") {
        if (window.confirm(t("trips.confirmBookingsWarning"))) {
          try {
            await apiClient.patch(`/api/v1/operator/trips/${tripId}/cancel`, {
              confirmWithBookings: true,
            });
            await loadAll();
            return;
          } catch (innerErr) {
            setError(innerErr?.message || t("auth.genericError"));
            return;
          }
        }
      }
      setError(err?.message || t("auth.genericError"));
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold">{t("trips.title")}</h2>

      {error ? (
        <Alert variant="danger">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("trips.scheduleTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePublishTrip} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="trip-route">{t("trips.selectRoute")}</Label>
              <Select
                id="trip-route"
                required
                value={form.routeId}
                onChange={(e) => setForm((f) => ({ ...f, routeId: e.target.value }))}
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.routeCode}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="trip-bus">{t("trips.selectBus")}</Label>
              <Select
                id="trip-bus"
                required
                value={form.busId}
                onChange={(e) => setForm((f) => ({ ...f, busId: e.target.value }))}
              >
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.coachNumber} • {b.titleEn} ({b.coachType})
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="trip-dep-date">{t("trips.departureDate")}</Label>
              <Input
                id="trip-dep-date"
                type="date"
                required
                value={form.departureDate}
                onChange={(e) => setForm((f) => ({ ...f, departureDate: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="trip-dep-time">{t("trips.departureTime")}</Label>
              <Input
                id="trip-dep-time"
                type="time"
                required
                value={form.departureTime}
                onChange={(e) => setForm((f) => ({ ...f, departureTime: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="trip-arr-date">{t("trips.arrivalDate")}</Label>
              <Input
                id="trip-arr-date"
                type="date"
                required
                value={form.arrivalDate}
                onChange={(e) => setForm((f) => ({ ...f, arrivalDate: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="trip-arr-time">{t("trips.arrivalTime")}</Label>
              <Input
                id="trip-arr-time"
                type="time"
                required
                value={form.arrivalTime}
                onChange={(e) => setForm((f) => ({ ...f, arrivalTime: e.target.value }))}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="trip-fare">{t("trips.baseFareBdt")}</Label>
              <Input
                id="trip-fare"
                type="number"
                min={1}
                required
                value={form.baseFareBdt}
                onChange={(e) => setForm((f) => ({ ...f, baseFareBdt: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="trip-cutoff">{t("trips.cutoffMinutes")}</Label>
              <Input
                id="trip-cutoff"
                type="number"
                min={0}
                max={360}
                required
                value={form.bookingCutoffMinutes}
                onChange={(e) => setForm((f) => ({ ...f, bookingCutoffMinutes: e.target.value }))}
              />
            </div>

            <div className="flex items-end sm:col-span-2">
              <Button
                type="submit"
                disabled={submitting || routes.length === 0 || buses.length === 0}
                className="w-full"
              >
                {t("trips.publishTrip")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h3 className="text-lg font-semibold">{t("trips.upcomingList")}</h3>
        {loading ? (
          <PortalContentSkeleton variant="cards" count={3} label={t("common.loading")} />
        ) : trips.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{t("trips.noTrips")}</p>
        ) : (
          trips.map((trip) => (
            <Card key={trip.id}>
              <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {trip.routeSummary
                        ? `${locale === "bn" ? trip.routeSummary.originNameBn || trip.routeSummary.originNameEn : trip.routeSummary.originNameEn} → ${locale === "bn" ? trip.routeSummary.destinationNameBn || trip.routeSummary.destinationNameEn : trip.routeSummary.destinationNameEn}`
                        : trip.routeId}
                    </span>
                    <Badge
                      variant={trip.status === "SCHEDULED" ? "success" : "danger"}
                    >
                      {trip.status === "SCHEDULED" ? t("trips.scheduled") : t("trips.cancelled")}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    <DhakaDateTime value={trip.departureAt} /> •{" "}
                    {trip.busSummary?.coachNumber || ""} ({trip.busSummary?.coachType || ""})
                  </p>
                  {trip.seatCounts ? (
                    <p className="text-xs text-[var(--text-secondary)]">
                      {t("trips.availableSeats")}: {trip.seatCounts.available} /{" "}
                      {trip.seatLayoutSnapshot?.totalSeats}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <BdtPrice amount={trip.baseFareBdt} className="text-lg text-[var(--brand-primary)]" />
                  <Link href={`/operator/trips/${trip.id}`}>
                    <Button size="sm" variant="outline">
                      {t("counterSync.manageButton")}
                    </Button>
                  </Link>
                  {trip.status === "SCHEDULED" ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleCancelTrip(trip.id)}
                    >
                      {t("trips.cancelTrip")}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
