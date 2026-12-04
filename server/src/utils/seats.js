import { DEFAULT_MAX_SEATS_PER_BOOKING } from "../config/constants.js";
import { AppError } from "../middlewares/errorHandler.js";

/**
 * Deterministically sorts seat codes ascending to prevent lock-order deadlocks (NFR-003 / TC-006).
 *
 * @param {string[]} seatCodes
 * @returns {string[]}
 */
export function sortSeatCodes(seatCodes) {
  return [...seatCodes].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Validates uniqueness, max seat cap (BR-003), and returns sorted uppercase seat codes.
 *
 * @param {string[]} seatCodes
 * @param {number} [maxSeats]
 * @returns {string[]}
 */
export function normalizeAndSortSeatCodes(seatCodes, maxSeats = DEFAULT_MAX_SEATS_PER_BOOKING) {
  if (!Array.isArray(seatCodes) || seatCodes.length === 0) {
    throw new AppError("At least 1 seat must be selected", {
      statusCode: 400,
      code: "INVALID_SEATS",
    });
  }
  if (seatCodes.length > maxSeats) {
    throw new AppError(`Maximum ${maxSeats} seats allowed per booking`, {
      statusCode: 400,
      code: "MAX_SEATS_EXCEEDED",
    });
  }

  const normalized = seatCodes.map((code) => {
    if (typeof code !== "string" || !code.trim()) {
      throw new AppError("Seat code must be a non-empty string", {
        statusCode: 400,
        code: "INVALID_SEATS",
      });
    }
    return code.trim().toUpperCase();
  });

  const unique = new Set(normalized);
  if (unique.size !== normalized.length) {
    throw new AppError("Duplicate seat codes are not allowed", {
      statusCode: 400,
      code: "DUPLICATE_SEATS",
    });
  }

  return sortSeatCodes(normalized);
}
