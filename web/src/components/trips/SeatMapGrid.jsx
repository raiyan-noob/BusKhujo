"use client";

import { useMemo, useState } from "react";
import { Ban, Check, Clock, X } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { MAX_SEATS_PER_BOOKING } from "@/lib/constants";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs } from "@/components/ui/tabs";
import { SeatCell } from "@/components/trips/SeatCell";

/**
 * Interactive right-hand-drive Bangladesh coach seat grid with Lower/Upper deck support and 4-seat cap (`TC-025`, `TC-051`).
 */
export function SeatMapGrid({
  snapshot,
  seats = [],
  selectedCodes = [],
  onSelectionChange,
  disabled = false,
}) {
  const { t } = useLocale();
  const decks = snapshot?.decks || [];
  const [activeDeck, setActiveDeck] = useState(decks[0]?.deckCode || "LOWER");
  const [capWarning, setCapWarning] = useState("");

  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);

  const liveSeatMap = useMemo(() => {
    const map = new Map();
    for (const s of seats) {
      map.set(s.seatCode, s);
    }
    return map;
  }, [seats]);

  const currentDeck = decks.find((d) => d.deckCode === activeDeck) || decks[0];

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

  function handleToggle(seat) {
    setCapWarning("");
    if (selectedSet.has(seat.seatCode)) {
      onSelectionChange?.(selectedCodes.filter((code) => code !== seat.seatCode));
      return;
    }
    if (selectedCodes.length >= MAX_SEATS_PER_BOOKING) {
      setCapWarning(t("seatMap.maxSeatsNotice"));
      return;
    }
    onSelectionChange?.([...selectedCodes, seat.seatCode]);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          {t("tripDetail.seatLegendTitle")}
        </p>
        <div className="flex flex-wrap gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-4 w-4 rounded border border-emerald-600 bg-[var(--bg-surface)]" />
            {t("seatMap.available")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[var(--brand-primary)] text-white">
              <Check className="h-3 w-3" />
            </span>
            {t("seatMap.selected")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-amber-400 bg-amber-100 text-amber-900">
              <Clock className="h-3 w-3" />
            </span>
            {t("seatMap.locked")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-slate-300 bg-slate-200 text-slate-600">
              <X className="h-3 w-3" />
            </span>
            {t("seatMap.booked")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-dashed border-slate-500 bg-slate-100 text-slate-600">
              <Ban className="h-3 w-3" />
            </span>
            {t("seatMap.blocked")}
          </span>
        </div>
      </div>

      {capWarning ? (
        <Alert variant="warning" role="alert">
          <AlertDescription>{capWarning}</AlertDescription>
        </Alert>
      ) : null}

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
            <span className="rounded bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] shadow-2xs">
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
                    return (
                      <SeatCell
                        key={seat.seatCode}
                        seat={seat}
                        selected={selectedSet.has(seat.seatCode)}
                        disabled={disabled}
                        onToggle={handleToggle}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
