"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Ban, Check, Clock, Printer, RefreshCw, X } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { formatLocaleNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { DhakaDateTime } from "@/components/domain/DhakaDateTime";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs } from "@/components/ui/tabs";

/**
 * Operator Live Counter Seat Sync & Printable Confirmed Passenger Manifest (`/operator/trips/[tripId]`).
 */
export function OperatorTripControlView({
  tripId,
  initialDetail = null,
  initialManifest = null,
}) {
  const { locale, t } = useLocale();
  const [detail, setDetail] = useState(initialDetail);
  const [manifestData, setManifestData] = useState(initialManifest);
  const [loading, setLoading] = useState(!initialDetail || !initialManifest);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mutating, setMutating] = useState(false);

  const [activeTab, setActiveTab] = useState("SEATS");
  const [activeDeck, setActiveDeck] = useState("LOWER");
  const [blockSelection, setBlockSelection] = useState([]);
  const [unblockSelection, setUnblockSelection] = useState([]);
  const [reason, setReason] = useState("");

  const loadAll = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    setError("");
    try {
      const [detailRes, manifestRes] = await Promise.all([
        apiClient.get(`/api/v1/operator/trips/${tripId}`),
        apiClient.get(`/api/v1/operator/trips/${tripId}/manifest`),
      ]);
      setDetail(detailRes);
      setManifestData(manifestRes);
      setBlockSelection([]);
      setUnblockSelection([]);
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setLoading(false);
    }
  }, [tripId, t]);

  useEffect(() => {
    if (initialDetail && initialManifest) return;
    loadAll();
  }, [initialDetail, initialManifest, loadAll]);

  const trip = detail?.trip;
  const seats = useMemo(() => detail?.seats || [], [detail]);
  const decks = useMemo(() => trip?.seatLayoutSnapshot?.decks || [], [trip]);
  const currentDeck = decks.find((d) => d.deckCode === activeDeck) || decks[0];

  const liveSeatMap = useMemo(() => {
    const map = new Map();
    for (const s of seats) {
      map.set(s.seatCode, s);
    }
    return map;
  }, [seats]);

  const coordSeatMap = useMemo(() => {
    const map = new Map();
    if (!currentDeck) return map;
    for (const templateSeat of currentDeck.seats || []) {
      const live = liveSeatMap.get(templateSeat.seatCode) || {
        ...templateSeat,
        status: "AVAILABLE",
      };
      map.set(`${templateSeat.rowNum}:${templateSeat.colNum}`, live);
    }
    return map;
  }, [currentDeck, liveSeatMap]);

  function toggleSeat(seat) {
    setNotice("");
    if (seat.status === "AVAILABLE") {
      setUnblockSelection([]);
      setBlockSelection((prev) =>
        prev.includes(seat.seatCode)
          ? prev.filter((c) => c !== seat.seatCode)
          : [...prev, seat.seatCode]
      );
      return;
    }
    if (seat.status === "BLOCKED") {
      setBlockSelection([]);
      setUnblockSelection((prev) =>
        prev.includes(seat.seatCode)
          ? prev.filter((c) => c !== seat.seatCode)
          : [...prev, seat.seatCode]
      );
    }
  }

  async function handleBlockSelected() {
    if (blockSelection.length === 0) return;
    setMutating(true);
    setError("");
    setNotice("");
    try {
      const res = await apiClient.patch(`/api/v1/operator/trips/${tripId}/seats/block`, {
        seatCodes: blockSelection,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setDetail(res);
      setBlockSelection([]);
      setReason("");
      setNotice(t("counterSync.syncSuccess"));
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
      setBlockSelection([]);
      try {
        const refreshed = await apiClient.get(`/api/v1/operator/trips/${tripId}`);
        setDetail(refreshed);
      } catch {
        // Keep visible retryable error banner if refresh also fails (`TC-039`).
      }
    } finally {
      setMutating(false);
    }
  }

  async function handleUnblockSelected() {
    if (unblockSelection.length === 0) return;
    setMutating(true);
    setError("");
    setNotice("");
    try {
      const res = await apiClient.patch(`/api/v1/operator/trips/${tripId}/seats/unblock`, {
        seatCodes: unblockSelection,
      });
      setDetail(res);
      setUnblockSelection([]);
      setNotice(t("counterSync.syncSuccess"));
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
      setUnblockSelection([]);
    } finally {
      setMutating(false);
    }
  }

  const routeLabel = trip?.routeSummary
    ? `${locale === "bn" ? trip.routeSummary.originNameBn || trip.routeSummary.originNameEn : trip.routeSummary.originNameEn} → ${locale === "bn" ? trip.routeSummary.destinationNameBn || trip.routeSummary.destinationNameEn : trip.routeSummary.destinationNameEn}`
    : trip?.routeId || "";

  const manifestRows = manifestData?.manifest || [];
  const counts = trip?.seatCounts || { available: 0, locked: 0, booked: 0, blocked: 0 };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/operator/trips"
          className="text-sm font-medium text-[var(--brand-primary)] hover:underline"
        >
          ← {t("counterSync.backToTrips")}
        </Link>

        <Button type="button" variant="outline" size="sm" onClick={loadAll} disabled={loading}>
          <RefreshCw className="h-3.5 w-3.5" />
          {t("counterSync.syncErrorRetry")}
        </Button>
      </div>

      {loading && !trip ? (
        <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
          {t("common.loading")}
        </p>
      ) : trip ? (
        <>
          <Card className="print:border-slate-300 print:shadow-none">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  {t("counterSync.pageTitle")}
                </p>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">{routeLabel}</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  <DhakaDateTime value={trip.departureAt} /> • {trip.busSummary?.coachNumber || ""}{" "}
                  ({trip.busSummary?.coachType || ""})
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="success">
                  {t("seatMap.available")}: {formatLocaleNumber(counts.available, locale)}
                </Badge>
                <Badge variant="warning">
                  {t("counterSync.onlineLocked")}: {formatLocaleNumber(counts.locked, locale)}
                </Badge>
                <Badge variant="outline">
                  {t("counterSync.confirmedSeats")}: {formatLocaleNumber(counts.booked, locale)}
                </Badge>
                <Badge variant="outline">
                  {t("counterSync.counterBlocked")}: {formatLocaleNumber(counts.blocked, locale)}
                </Badge>
              </div>
            </CardContent>
          </Card>

          {error ? (
            <Alert variant="danger" role="alert" className="print:hidden">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>{error}</span>
                <Button type="button" size="sm" variant="outline" onClick={loadAll}>
                  {t("counterSync.syncErrorRetry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          {notice ? (
            <Alert variant="info" className="print:hidden">
              <AlertDescription>{notice}</AlertDescription>
            </Alert>
          ) : null}

          <div className="print:hidden">
            <Tabs
              value={activeTab}
              onValueChange={setActiveTab}
              items={[
                { value: "SEATS", label: t("counterSync.seatsTab") },
                {
                  value: "MANIFEST",
                  label: `${t("counterSync.manifestTab")} (${manifestRows.length})`,
                },
              ]}
            />
          </div>

          {activeTab === "SEATS" ? (
            <div className="grid gap-6 lg:grid-cols-[1fr_340px] print:hidden">
              <Card>
                <CardContent className="space-y-4 p-4 sm:p-5">
                  <p className="text-xs text-[var(--text-secondary)]">
                    {t("counterSync.selectToBlockHint")}
                  </p>

                  {decks.length > 1 ? (
                    <Tabs
                      value={currentDeck?.deckCode || "LOWER"}
                      onValueChange={setActiveDeck}
                      items={decks.map((d) => ({
                        value: d.deckCode,
                        label: d.deckCode === "UPPER" ? t("seatMap.upperDeck") : t("seatMap.lowerDeck"),
                      }))}
                    />
                  ) : null}

                  {currentDeck ? (
                    <div className="mx-auto max-w-[340px] rounded-2xl border border-[var(--border-subtle)] bg-slate-50 p-4 dark:bg-slate-900/60">
                      <div className="mb-3 flex justify-end border-b border-dashed border-[var(--border-subtle)] pb-2">
                        <span className="rounded bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
                          🛞 {t("fleet.driverLabel")}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {Array.from({ length: currentDeck.rows }, (_, rIdx) => {
                          const rowNum = rIdx + 1;
                          return (
                            <div
                              key={rowNum}
                              className="grid gap-2"
                              style={{ gridTemplateColumns: `repeat(${currentDeck.cols}, minmax(0, 1fr))` }}
                            >
                              {Array.from({ length: currentDeck.cols }, (__, cIdx) => {
                                const colNum = cIdx + 1;
                                const seat = coordSeatMap.get(`${rowNum}:${colNum}`);
                                if (!seat) {
                                  return <div key={colNum} className="min-h-[44px]" aria-hidden="true" />;
                                }
                                const isSelBlock = blockSelection.includes(seat.seatCode);
                                const isSelUnblock = unblockSelection.includes(seat.seatCode);
                                const isInteractive =
                                  (seat.status === "AVAILABLE" || seat.status === "BLOCKED") &&
                                  !mutating;

                                return (
                                  <button
                                    key={seat.seatCode}
                                    type="button"
                                    disabled={!isInteractive}
                                    onClick={() => toggleSeat(seat)}
                                    aria-label={`${seat.seatCode} ${seat.status}`}
                                    aria-pressed={isSelBlock || isSelUnblock}
                                    className={cn(
                                      "flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-lg border px-1 py-1 text-[11px] font-mono font-semibold transition",
                                      isSelBlock || isSelUnblock
                                        ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white"
                                        : seat.status === "AVAILABLE"
                                          ? "border-emerald-600 bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer"
                                          : seat.status === "BLOCKED"
                                            ? "border-dashed border-slate-600 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-500 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                                            : seat.status === "LOCKED"
                                              ? "border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300 cursor-not-allowed"
                                              : "border-slate-300 bg-slate-200 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed"
                                    )}
                                  >
                                    <span className="leading-none">{seat.seatCode}</span>
                                    <span className="mt-0.5 leading-none">
                                      {isSelBlock || isSelUnblock ? (
                                        <Check className="h-3 w-3" />
                                      ) : seat.status === "LOCKED" ? (
                                        <Clock className="h-3 w-3" />
                                      ) : seat.status === "BOOKED" ? (
                                        <X className="h-3 w-3" />
                                      ) : seat.status === "BLOCKED" ? (
                                        <Ban className="h-3 w-3" />
                                      ) : null}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <Card className="h-fit">
                <CardHeader>
                  <CardTitle className="text-base">{t("counterSync.seatsTab")}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="counter-reason">{t("counterSync.blockReasonLabel")}</Label>
                    <Input
                      id="counter-reason"
                      placeholder={t("counterSync.blockReasonPlaceholder")}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      disabled={mutating}
                    />
                  </div>

                  <Button
                    type="button"
                    className="w-full"
                    disabled={blockSelection.length === 0 || mutating}
                    onClick={handleBlockSelected}
                  >
                    {t("counterSync.blockSelected")} ({blockSelection.length})
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={unblockSelection.length === 0 || mutating}
                    onClick={handleUnblockSelected}
                  >
                    {t("counterSync.unblockSelected")} ({unblockSelection.length})
                  </Button>
                </CardContent>
              </Card>
            </div>
          ) : (
            <Card className="print:border-slate-300 print:shadow-none">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-base">
                  {t("counterSync.manifestTab")} ({formatLocaleNumber(manifestRows.length, locale)})
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="print:hidden"
                  onClick={() => window.print()}
                >
                  <Printer className="h-4 w-4" />
                  {t("counterSync.printManifest")}
                </Button>
              </CardHeader>
              <CardContent>
                {manifestRows.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                    {t("counterSync.noConfirmedPassengers")}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                          <th className="py-2 pr-3">{t("counterSync.pnrCol")}</th>
                          <th className="py-2 pr-3">{t("counterSync.seatCol")}</th>
                          <th className="py-2 pr-3">{t("counterSync.passengerCol")}</th>
                          <th className="py-2 pr-3">{t("counterSync.phoneCol")}</th>
                          <th className="py-2 pr-3">{t("counterSync.stopsCol")}</th>
                          <th className="py-2 text-right">{t("counterSync.fareCol")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {manifestRows.map((row) => {
                          const bName =
                            locale === "bn"
                              ? row.boardingStopNameBn || row.boardingStopNameEn
                              : row.boardingStopNameEn;
                          const dName =
                            locale === "bn"
                              ? row.droppingStopNameBn || row.droppingStopNameEn
                              : row.droppingStopNameEn;
                          return (
                            <tr key={`${row.bookingId}-${row.seatCode}`}>
                              <td className="py-2 pr-3 font-mono font-semibold text-[var(--brand-primary)]">
                                {row.pnrCode || "—"}
                              </td>
                              <td className="py-2 pr-3 font-mono font-bold">{row.seatCode}</td>
                              <td className="py-2 pr-3">{row.passengerName}</td>
                              <td className="py-2 pr-3 font-mono text-xs">
                                {row.passengerPhone || row.contactPhone}
                              </td>
                              <td className="py-2 pr-3 text-xs text-[var(--text-secondary)]">
                                {bName} → {dName}
                              </td>
                              <td className="py-2 text-right">
                                <BdtPrice amount={row.fareBdt} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      ) : error ? (
        <Alert variant="danger">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
