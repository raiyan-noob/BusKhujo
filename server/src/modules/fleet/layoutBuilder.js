import { AppError } from "../../middlewares/errorHandler.js";

const ROW_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function getRowLabel(rowIndexZeroBased) {
  if (rowIndexZeroBased < ROW_LETTERS.length) {
    return ROW_LETTERS[rowIndexZeroBased];
  }
  const first = ROW_LETTERS[Math.floor(rowIndexZeroBased / 26) - 1];
  const second = ROW_LETTERS[rowIndexZeroBased % 26];
  return `${first}${second}`;
}

/**
 * Generates standard Bangladesh intercity bus deck & seat grids for 2x2, 2x1, or SLEEPER_2x1.
 *
 * @param {{ layoutType: "2x2" | "2x1" | "SLEEPER_2x1", rows: number, deckCount?: number }} params
 */
export function buildPresetDecks({ layoutType, rows, deckCount }) {
  const effectiveDeckCount =
    deckCount ?? (layoutType === "SLEEPER_2x1" ? 2 : 1);

  if (layoutType === "SLEEPER_2x1") {
    const deckConfigs =
      effectiveDeckCount === 2
        ? [
            { deckCode: "LOWER", prefix: "L-", seatType: "SLEEPER_LOWER" },
            { deckCode: "UPPER", prefix: "U-", seatType: "SLEEPER_UPPER" },
          ]
        : [{ deckCode: "LOWER", prefix: "L-", seatType: "SLEEPER_LOWER" }];

    const seatCols = [1, 2, 4]; // col 3 is aisle
    const decks = deckConfigs.map((cfg) => {
      const seats = [];
      for (let r = 0; r < rows; r += 1) {
        const letter = getRowLabel(r);
        for (let idx = 0; idx < seatCols.length; idx += 1) {
          seats.push({
            seatCode: `${cfg.prefix}${letter}${idx + 1}`,
            rowNum: r + 1,
            colNum: seatCols[idx],
            seatType: cfg.seatType,
            fareMultiplier: 1,
          });
        }
      }
      return { deckCode: cfg.deckCode, rows, cols: 4, seats };
    });

    return { deckCount: decks.length, decks };
  }

  if (layoutType === "2x1") {
    const seatCols = [1, 2, 4]; // col 3 is aisle
    const seats = [];
    for (let r = 0; r < rows; r += 1) {
      const letter = getRowLabel(r);
      for (let idx = 0; idx < seatCols.length; idx += 1) {
        seats.push({
          seatCode: `${letter}${idx + 1}`,
          rowNum: r + 1,
          colNum: seatCols[idx],
          seatType: "REGULAR",
          fareMultiplier: 1,
        });
      }
    }
    return {
      deckCount: 1,
      decks: [{ deckCode: "LOWER", rows, cols: 4, seats }],
    };
  }

  // Default 2x2: cols 1, 2 | aisle col 3 | cols 4, 5
  const seatCols = [1, 2, 4, 5];
  const seats = [];
  for (let r = 0; r < rows; r += 1) {
    const letter = getRowLabel(r);
    for (let idx = 0; idx < seatCols.length; idx += 1) {
      seats.push({
        seatCode: `${letter}${idx + 1}`,
        rowNum: r + 1,
        colNum: seatCols[idx],
        seatType: "REGULAR",
        fareMultiplier: 1,
      });
    }
  }
  return {
    deckCount: 1,
    decks: [{ deckCode: "LOWER", rows, cols: 5, seats }],
  };
}

/**
 * Validates and normalizes decks geometry (either preset-generated or custom) and computes totalSeats.
 *
 * @param {Array<{ deckCode: string, rows: number, cols: number, seats: Array<any> }>} decks
 */
export function validateAndSummarizeDecks(decks) {
  if (!Array.isArray(decks) || decks.length < 1 || decks.length > 2) {
    throw new AppError("Seat layout must contain 1 or 2 decks", {
      statusCode: 400,
      code: "INVALID_LAYOUT",
    });
  }

  const seenDecks = new Set();
  const seenSeatCodes = new Set();
  let totalSeats = 0;

  const normalizedDecks = decks.map((deck) => {
    if (seenDecks.has(deck.deckCode)) {
      throw new AppError(`Duplicate deckCode '${deck.deckCode}'`, {
        statusCode: 400,
        code: "INVALID_LAYOUT",
      });
    }
    seenDecks.add(deck.deckCode);

    const seenCoords = new Set();
    const seats = deck.seats.map((seat) => {
      const code = seat.seatCode.trim().toUpperCase();
      if (seenSeatCodes.has(code)) {
        throw new AppError(`Duplicate seatCode '${code}' in layout`, {
          statusCode: 400,
          code: "INVALID_LAYOUT",
        });
      }
      seenSeatCodes.add(code);

      const coordKey = `${seat.rowNum}:${seat.colNum}`;
      if (seenCoords.has(coordKey)) {
        throw new AppError(`Duplicate seat coordinate (${coordKey}) on ${deck.deckCode} deck`, {
          statusCode: 400,
          code: "INVALID_LAYOUT",
        });
      }
      seenCoords.add(coordKey);
      totalSeats += 1;

      return {
        seatCode: code,
        rowNum: seat.rowNum,
        colNum: seat.colNum,
        seatType: seat.seatType,
        fareMultiplier: seat.fareMultiplier ?? 1,
      };
    });

    return {
      deckCode: deck.deckCode,
      rows: deck.rows,
      cols: deck.cols,
      seats,
    };
  });

  if (totalSeats < 10 || totalSeats > 80) {
    throw new AppError("Total seats in a bus layout must be between 10 and 80", {
      statusCode: 400,
      code: "INVALID_LAYOUT_SEAT_COUNT",
    });
  }

  return {
    deckCount: normalizedDecks.length,
    totalSeats,
    decks: normalizedDecks,
  };
}
