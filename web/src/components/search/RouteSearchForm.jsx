"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeftRight, Calendar, MapPin, Search } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { apiClient } from "@/lib/apiClient";
import { getDhakaDateInput } from "@/lib/formatters";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

/**
 * Bilingual Bangladesh intercity route search bar with city swap and Asia/Dhaka date quick-picks.
 */
export function RouteSearchForm({
  initialFrom = "dhaka",
  initialTo = "coxs-bazar",
  initialDate = "",
  initialLocations = null,
  onSubmitSearch = null,
}) {
  const { locale, t } = useLocale();
  const router = useRouter();

  const todayStr = getDhakaDateInput(0);
  const tomorrowStr = getDhakaDateInput(1);

  const [locations, setLocations] = useState(Array.isArray(initialLocations) ? initialLocations : []);
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [date, setDate] = useState(initialDate || tomorrowStr);
  const [swapCount, setSwapCount] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (Array.isArray(initialLocations)) return;
    let active = true;
    apiClient
      .get("/api/v1/locations")
      .then((res) => {
        if (active && Array.isArray(res?.locations)) {
          setLocations(res.locations);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialLocations]);

  function handleSwap() {
    setFrom(to);
    setTo(from);
    setSwapCount((c) => c + 1);
    setError("");
  }

  function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!from || !to) {
      setError(t("passengerSearch.selectOrigin"));
      return;
    }
    if (from === to) {
      setError(t("passengerSearch.sameCityError"));
      return;
    }
    if (!date || date < todayStr) {
      setError(t("passengerSearch.pastDateError"));
      return;
    }

    const params = new URLSearchParams({ from, to, date });
    if (typeof onSubmitSearch === "function") {
      onSubmitSearch({ from, to, date });
      return;
    }
    router.push(`/search?${params.toString()}`);
  }

  const locationOptions = locations.map((loc) => ({
    value: loc.slug || loc.id,
    label: locale === "bn" ? loc.nameBn || loc.nameEn : loc.nameEn,
  }));

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-4 shadow-lg shadow-slate-900/5 backdrop-blur-md transition-colors dark:shadow-emerald-950/20 sm:p-6"
    >
      {error ? (
        <Alert variant="danger" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_1fr_auto] md:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="search-from" className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
            {t("search.from")}
          </Label>
          <Select
            id="search-from"
            aria-label={t("search.from")}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          >
            <option value="">{t("passengerSearch.selectOrigin")}</option>
            {locationOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex justify-center md:pb-0.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSwap}
            aria-label={t("passengerSearch.swapCities")}
            title={t("passengerSearch.swapCities")}
            className="h-10 w-10 rounded-full p-0 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]"
          >
            <motion.span
              animate={{ rotate: swapCount * 180 }}
              transition={{ type: "spring", stiffness: 280, damping: 20 }}
              className="inline-flex"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </motion.span>
          </Button>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="search-to" className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[var(--brand-secondary)]" />
            {t("search.to")}
          </Label>
          <Select
            id="search-to"
            aria-label={t("search.to")}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          >
            <option value="">{t("passengerSearch.selectDestination")}</option>
            {locationOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="search-date" className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
              {t("search.travelDate")}
            </Label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDate(todayStr)}
                className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition ${
                  date === todayStr
                    ? "bg-[var(--brand-primary)] text-white"
                    : "bg-slate-100 text-[var(--text-secondary)] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
                }`}
              >
                {t("search.today")}
              </button>
              <button
                type="button"
                onClick={() => setDate(tomorrowStr)}
                className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition ${
                  date === tomorrowStr
                    ? "bg-[var(--brand-primary)] text-white"
                    : "bg-slate-100 text-[var(--text-secondary)] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
                }`}
              >
                {t("search.tomorrow")}
              </button>
            </div>
          </div>
          <Input
            id="search-date"
            type="date"
            min={todayStr}
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>

        <Button type="submit" className="h-10 w-full md:w-auto">
          <Search className="h-4 w-4" />
          {t("search.searchCta")}
        </Button>
      </div>
    </form>
  );
}
