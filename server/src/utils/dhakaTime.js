import {
  DEFAULT_BOOKING_CUTOFF_MINUTES,
  DHAKA_UTC_OFFSET,
  TIMEZONE,
} from "../config/constants.js";
import { AppError } from "../middlewares/errorHandler.js";

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Validates that a YYYY-MM-DD string represents an actual calendar date (e.g., rejects 2026-02-30).
 *
 * @param {unknown} dateStr
 * @returns {string}
 */
export function assertValidDateString(dateStr) {
  if (typeof dateStr !== "string") {
    throw new AppError("Date must be a YYYY-MM-DD string", {
      statusCode: 400,
      code: "INVALID_DATE",
    });
  }
  const match = DATE_REGEX.exec(dateStr.trim());
  if (!match) {
    throw new AppError("Date must match YYYY-MM-DD format", {
      statusCode: 400,
      code: "INVALID_DATE",
    });
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new AppError(`Invalid calendar date: ${dateStr}`, {
      statusCode: 400,
      code: "INVALID_DATE",
    });
  }
  return dateStr.trim();
}

/**
 * Converts an Asia/Dhaka wall-clock date (`YYYY-MM-DD`) and time (`HH:MM`) to a UTC Date,
 * completely independent of host OS timezone.
 *
 * @param {string} dateStr
 * @param {string} timeStr
 * @returns {Date}
 */
export function parseDhakaDateTimeToUtc(dateStr, timeStr) {
  const validDate = assertValidDateString(dateStr);
  if (typeof timeStr !== "string" || !TIME_REGEX.test(timeStr.trim())) {
    throw new AppError("Time must match 24-hour HH:MM format", {
      statusCode: 400,
      code: "INVALID_TIME",
    });
  }
  return new Date(`${validDate}T${timeStr.trim()}:00.000${DHAKA_UTC_OFFSET}`);
}

/**
 * Returns the exact UTC start/end bounds for a calendar day in Asia/Dhaka (`UTC+06:00`).
 *
 * @param {string} dateStr
 * @returns {{ startUtc: Date, endUtc: Date }}
 */
export function getDhakaDateWindowUtc(dateStr) {
  const validDate = assertValidDateString(dateStr);
  return {
    startUtc: new Date(`${validDate}T00:00:00.000${DHAKA_UTC_OFFSET}`),
    endUtc: new Date(`${validDate}T23:59:59.999${DHAKA_UTC_OFFSET}`),
  };
}

/**
 * Returns today's `YYYY-MM-DD` calendar date in Asia/Dhaka regardless of host OS timezone.
 *
 * @param {Date} [now]
 * @returns {string}
 */
export function getTodayDhakaDateString(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Checks whether a `YYYY-MM-DD` date is strictly before today in Asia/Dhaka.
 *
 * @param {string} dateStr
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isPastDhakaDate(dateStr, now = new Date()) {
  const validDate = assertValidDateString(dateStr);
  return validDate < getTodayDhakaDateString(now);
}

/**
 * Checks if `now` has reached or passed `departureAt - cutoffMinutes`.
 *
 * @param {Date | string} departureAt
 * @param {number} [cutoffMinutes]
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isWithinBookingCutoff(
  departureAt,
  cutoffMinutes = DEFAULT_BOOKING_CUTOFF_MINUTES,
  now = new Date()
) {
  const depTime = departureAt instanceof Date ? departureAt.getTime() : new Date(departureAt).getTime();
  if (Number.isNaN(depTime)) {
    throw new AppError("Invalid departure timestamp", { statusCode: 400, code: "INVALID_DATE" });
  }
  const safeCutoff = Number.isInteger(cutoffMinutes) && cutoffMinutes >= 0 ? cutoffMinutes : 0;
  return now.getTime() >= depTime - safeCutoff * 60_000;
}

/**
 * Extracts the 0..23 hour in Asia/Dhaka for time-window search filters.
 *
 * @param {Date | string} value
 * @returns {number}
 */
export function getDhakaHour(value) {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hourStr = parts.find((p) => p.type === "hour")?.value || "00";
  const hour = Number(hourStr);
  return hour === 24 ? 0 : hour;
}

/**
 * Formats a Date as ISO-8601 string with explicit `+06:00` Asia/Dhaka offset.
 *
 * @param {Date} [date]
 * @returns {string}
 */
export function formatDhakaIso(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === "24" ? "00" : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}:${map.second}${DHAKA_UTC_OFFSET}`;
}
