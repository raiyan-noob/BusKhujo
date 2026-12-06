"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Filter, RefreshCw } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { apiClient } from "@/lib/apiClient";
import { COACH_TYPES } from "@/lib/constants";
import { formatLocaleNumber, getDhakaDateInput } from "@/lib/formatters";
import { AppShell } from "@/components/domain/AppShell";
import { RouteSearchForm } from "@/components/search/RouteSearchForm";
import { TripSummaryCard } from "@/components/search/TripSummaryCard";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";

function FilterControls({ coachType, setCoachType, windowFilter, setWindowFilter, onClear, t }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="filter-coach-type">{t("passengerSearch.coachType")}</Label>
        <Select
          id="filter-coach-type"
          value={coachType}
          onChange={(e) => setCoachType(e.target.value)}
        >
          <option value="">{t("passengerSearch.allCoaches")}</option>
          {COACH_TYPES.map((ct) => (
            <option key={ct} value={ct}>
              {ct}
            </option>
          ))}
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="filter-window">{t("passengerSearch.departureWindow")}</Label>
        <Select
          id="filter-window"
          value={windowFilter}
          onChange={(e) => setWindowFilter(e.target.value)}
        >
          <option value="">{t("passengerSearch.allWindows")}</option>
          <option value="MORNING">{t("passengerSearch.windowMorning")}</option>
          <option value="AFTERNOON">{t("passengerSearch.windowAfternoon")}</option>
          <option value="EVENING">{t("passengerSearch.windowEvening")}</option>
          <option value="NIGHT">{t("passengerSearch.windowNight")}</option>
        </Select>
      </div>

      <Button type="button" variant="outline" size="sm" onClick={onClear} className="w-full">
        {t("passengerSearch.clearFilters")}
      </Button>
    </div>
  );
}

/**
 * Search results view with desktop sidebar filters, mobile Sheet drawer, sorting, and live empty/error states.
 */
export function SearchResultsView({
  initialFrom = "dhaka",
  initialTo = "coxs-bazar",
  initialDate = "",
  initialLocations = null,
  initialTrips = null,
}) {
  const { locale, t } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();

  const from = searchParams?.get("from") || initialFrom;
  const to = searchParams?.get("to") || initialTo;
  const date = searchParams?.get("date") || initialDate || getDhakaDateInput(1);

  const [coachType, setCoachType] = useState(searchParams?.get("coachType") || "");
  const [windowFilter, setWindowFilter] = useState(searchParams?.get("window") || "");
  const [sort, setSort] = useState(searchParams?.get("sort") || "departure_asc");
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [trips, setTrips] = useState(Array.isArray(initialTrips) ? initialTrips : []);
  const [loading, setLoading] = useState(!Array.isArray(initialTrips));
  const [error, setError] = useState("");

  const fetchTrips = useCallback(async () => {
    if (!from || !to || !date) return;
    setLoading(true);
    setError("");

    const params = new URLSearchParams({ from, to, date, sort });
    if (coachType) params.set("coachType", coachType);
    if (windowFilter) params.set("window", windowFilter);

    try {
      const data = await apiClient.get(`/api/v1/trips/search?${params.toString()}`);
      setTrips(Array.isArray(data?.trips) ? data.trips : []);
    } catch (err) {
      setError(err?.message || t("passengerSearch.errorTitle"));
      setTrips([]);
    } finally {
      setLoading(false);
    }
  }, [from, to, date, coachType, windowFilter, sort, t]);

  useEffect(() => {
    if (Array.isArray(initialTrips)) return;
    fetchTrips();
  }, [fetchTrips, initialTrips]);

  function handleSearchSubmit({ from: nextFrom, to: nextTo, date: nextDate }) {
    const params = new URLSearchParams({ from: nextFrom, to: nextTo, date: nextDate, sort });
    if (coachType) params.set("coachType", coachType);
    if (windowFilter) params.set("window", windowFilter);
    router.push(`/search?${params.toString()}`);
  }

  function handleClearFilters() {
    setCoachType("");
    setWindowFilter("");
  }

  return (
    <AppShell>
      <section className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 sm:py-8">
        <RouteSearchForm
          initialFrom={from}
          initialTo={to}
          initialDate={date}
          initialLocations={initialLocations}
          onSubmitSearch={handleSearchSubmit}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              {t("passengerSearch.resultsTitle")}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {formatLocaleNumber(trips.length, locale)} {t("passengerSearch.resultsCount")} •{" "}
              {t("app.timezoneNote")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="lg:hidden"
              onClick={() => setMobileFilterOpen(true)}
            >
              <Filter className="h-4 w-4" />
              {t("passengerSearch.filters")}
            </Button>

            <div className="flex items-center gap-2">
              <Label htmlFor="search-sort" className="hidden text-xs sm:inline">
                {t("passengerSearch.sortBy")}
              </Label>
              <Select
                id="search-sort"
                aria-label={t("passengerSearch.sortBy")}
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="w-44"
              >
                <option value="departure_asc">{t("passengerSearch.sortDepartureAsc")}</option>
                <option value="fare_asc">{t("passengerSearch.sortFareAsc")}</option>
                <option value="fare_desc">{t("passengerSearch.sortFareDesc")}</option>
                <option value="seats_desc">{t("passengerSearch.sortSeatsDesc")}</option>
              </Select>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          <aside className="hidden lg:block">
            <Card>
              <CardContent className="p-4">
                <h2 className="mb-3 text-sm font-semibold">{t("passengerSearch.filters")}</h2>
                <FilterControls
                  coachType={coachType}
                  setCoachType={setCoachType}
                  windowFilter={windowFilter}
                  setWindowFilter={setWindowFilter}
                  onClear={handleClearFilters}
                  t={t}
                />
              </CardContent>
            </Card>
          </aside>

          <div className="min-w-0 space-y-4">
            {error ? (
              <Alert variant="danger">
                <AlertTitle>{t("passengerSearch.errorTitle")}</AlertTitle>
                <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span>{error}</span>
                  <Button type="button" size="sm" variant="outline" onClick={fetchTrips}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    {t("passengerSearch.retry")}
                  </Button>
                </AlertDescription>
              </Alert>
            ) : loading ? (
              <div className="space-y-3" aria-busy="true">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-32 animate-pulse rounded-xl border border-[var(--border-subtle)] bg-slate-100"
                  />
                ))}
              </div>
            ) : trips.length === 0 ? (
              <Card>
                <CardContent className="space-y-3 py-10 text-center">
                  <p className="text-base font-semibold text-[var(--text-primary)]">
                    {t("search.noResults")}
                  </p>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {t("passengerSearch.noResultsHint")}
                  </p>
                  <Button type="button" variant="outline" size="sm" onClick={handleClearFilters}>
                    {t("passengerSearch.clearFilters")}
                  </Button>
                </CardContent>
              </Card>
            ) : (
              trips.map((trip) => <TripSummaryCard key={trip.id} trip={trip} />)
            )}
          </div>
        </div>

        <Sheet
          open={mobileFilterOpen}
          onOpenChange={setMobileFilterOpen}
          title={t("passengerSearch.filters")}
          closeLabel={t("nav.close")}
        >
          <FilterControls
            coachType={coachType}
            setCoachType={setCoachType}
            windowFilter={windowFilter}
            setWindowFilter={setWindowFilter}
            onClear={() => {
              handleClearFilters();
              setMobileFilterOpen(false);
            }}
            t={t}
          />
        </Sheet>
      </section>
    </AppShell>
  );
}
