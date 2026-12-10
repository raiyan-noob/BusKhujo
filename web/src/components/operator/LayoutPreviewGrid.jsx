"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { Badge } from "@/components/ui/badge";
import { Tabs } from "@/components/ui/tabs";

const ROW_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function buildClientPresetDecks({ layoutType = "2x2", rows = 9, deckCount = 1 }) {
  const safeRows = Math.max(3, Math.min(20, Number(rows) || 9));
  const effectiveDecks =
    layoutType === "SLEEPER_2x1" ? (Number(deckCount) === 1 ? 1 : 2) : 1;

  if (layoutType === "SLEEPER_2x1") {
    const configs =
      effectiveDecks === 2
        ? [
            { deckCode: "LOWER", prefix: "L-" },
            { deckCode: "UPPER", prefix: "U-" },
          ]
        : [{ deckCode: "LOWER", prefix: "L-" }];
    const seatCols = [1, 2, 4];
    return configs.map((cfg) => {
      const seats = [];
      for (let r = 0; r < safeRows; r += 1) {
        const letter = ROW_LETTERS[r] || `R${r + 1}`;
        seatCols.forEach((colNum, idx) => {
          seats.push({ seatCode: `${cfg.prefix}${letter}${idx + 1}`, rowNum: r + 1, colNum });
        });
      }
      return { deckCode: cfg.deckCode, rows: safeRows, cols: 4, seats };
    });
  }

  const seatCols = layoutType === "2x1" ? [1, 2, 4] : [1, 2, 4, 5];
  const cols = layoutType === "2x1" ? 4 : 5;
  const seats = [];
  for (let r = 0; r < safeRows; r += 1) {
    const letter = ROW_LETTERS[r] || `R${r + 1}`;
    seatCols.forEach((colNum, idx) => {
      seats.push({ seatCode: `${letter}${idx + 1}`, rowNum: r + 1, colNum });
    });
  }
  return [{ deckCode: "LOWER", rows: safeRows, cols, seats }];
}

/**
 * Live right-hand-drive Bangladesh coach seat layout preview (2x2, 2x1, SLEEPER_2x1).
 */
export function LayoutPreviewGrid({ layoutType = "2x2", rows = 9, deckCount = 1 }) {
  const { t } = useLocale();
  const decks = buildClientPresetDecks({ layoutType, rows, deckCount });
  const [activeDeck, setActiveDeck] = useState("LOWER");

  const currentDeck = decks.find((d) => d.deckCode === activeDeck) || decks[0];
  const totalSeats = decks.reduce((sum, d) => sum + d.seats.length, 0);

  const seatMap = new Map();
  for (const s of currentDeck.seats) {
    seatMap.set(`${s.rowNum}:${s.colNum}`, s.seatCode);
  }

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-slate-50 p-4 dark:bg-slate-900/60">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{t("fleet.previewTitle")}</span>
        <Badge data-testid="layout-total-seats">
          {t("fleet.totalSeatsLabel")}: {totalSeats}
        </Badge>
      </div>

      {decks.length > 1 ? (
        <Tabs
          value={currentDeck.deckCode}
          onValueChange={setActiveDeck}
          items={[
            { value: "LOWER", label: t("seatMap.lowerDeck") },
            { value: "UPPER", label: t("seatMap.upperDeck") },
          ]}
        />
      ) : null}

      <div className="mx-auto max-w-[260px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="mb-2 flex justify-end border-b border-dashed border-[var(--border-subtle)] pb-2">
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] dark:bg-slate-800">
            🛞 {t("fleet.driverLabel")}
          </span>
        </div>

        <div className="space-y-1.5">
          {Array.from({ length: currentDeck.rows }, (_, rIdx) => {
            const rowNum = rIdx + 1;
            return (
              <div
                key={rowNum}
                className="grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${currentDeck.cols}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: currentDeck.cols }, (__, cIdx) => {
                  const colNum = cIdx + 1;
                  const code = seatMap.get(`${rowNum}:${colNum}`);
                  if (!code) {
                    return <div key={colNum} className="h-8" aria-hidden="true" />;
                  }
                  return (
                    <div
                      key={code}
                      className="flex h-8 items-center justify-center rounded border border-emerald-600 bg-[var(--bg-surface)] text-[11px] font-mono font-semibold text-[var(--text-primary)]"
                    >
                      {code}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
