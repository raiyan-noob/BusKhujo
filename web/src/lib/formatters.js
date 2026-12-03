import { CURRENCY_SYMBOL, TIMEZONE } from "./constants.js";

/**
 * Formats an integer BDT amount with locale-appropriate numerals and Taka symbol (`৳1,400` / `৳১,৪০০`).
 *
 * @param {number} amountBdt
 * @param {"en" | "bn"} [locale]
 * @returns {string}
 */
export function formatBdt(amountBdt, locale = "en") {
  const safeInt = Number.isFinite(amountBdt) ? Math.round(amountBdt) : 0;
  const intlLocale = locale === "bn" ? "bn-BD" : "en-BD";
  const formattedNumber = new Intl.NumberFormat(intlLocale, {
    maximumFractionDigits: 0,
  }).format(safeInt);
  return `${CURRENCY_SYMBOL}${formattedNumber}`;
}

/**
 * Computes exact booking total from seat fares with zero platform convenience fee (BR-005).
 *
 * @param {number[]} seatFaresBdt
 * @returns {{ subtotalBdt: number, serviceFeeBdt: number, totalAmountBdt: number }}
 */
export function calculateBookingTotal(seatFaresBdt) {
  const subtotalBdt = Array.isArray(seatFaresBdt)
    ? seatFaresBdt.reduce((sum, fare) => sum + (Number.isInteger(fare) ? fare : 0), 0)
    : 0;
  return {
    subtotalBdt,
    serviceFeeBdt: 0,
    totalAmountBdt: subtotalBdt,
  };
}

function toDate(value) {
  if (value instanceof Date) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formats a UTC date/timestamp strictly in Asia/Dhaka calendar date.
 *
 * @param {string | number | Date} value
 * @param {"en" | "bn"} [locale]
 * @returns {string}
 */
export function formatDhakaDate(value, locale = "en") {
  const date = toDate(value);
  if (!date) return "";
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-BD", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/**
 * Formats a UTC date/timestamp strictly in Asia/Dhaka clock time.
 *
 * @param {string | number | Date} value
 * @param {"en" | "bn"} [locale]
 * @returns {string}
 */
export function formatDhakaTime(value, locale = "en") {
  const date = toDate(value);
  if (!date) return "";
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-BD", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/**
 * Formats both date and time strictly in Asia/Dhaka timezone.
 *
 * @param {string | number | Date} value
 * @param {"en" | "bn"} [locale]
 * @returns {string}
 */
export function formatDhakaDateTime(value, locale = "en") {
  const date = toDate(value);
  if (!date) return "";
  return `${formatDhakaDate(date, locale)} • ${formatDhakaTime(date, locale)}`;
}
