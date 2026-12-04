import { AppError } from "../middlewares/errorHandler.js";

export const BD_PHONE_CANONICAL_REGEX = /^\+8801[3-9]\d{8}$/;

/**
 * Normalizes a Bangladeshi mobile number into `+8801[3-9]XXXXXXXX` format.
 * Returns `null` when invalid instead of throwing.
 *
 * @param {unknown} rawPhone
 * @returns {string | null}
 */
export function tryNormalizeBdPhone(rawPhone) {
  if (typeof rawPhone !== "string") return null;
  const cleaned = rawPhone.replace(/[\s\-()]/g, "").trim();
  if (!cleaned) return null;

  let candidate = cleaned;
  if (/^01[3-9]\d{8}$/.test(cleaned)) {
    candidate = `+88${cleaned}`;
  } else if (/^8801[3-9]\d{8}$/.test(cleaned)) {
    candidate = `+${cleaned}`;
  }

  return BD_PHONE_CANONICAL_REGEX.test(candidate) ? candidate : null;
}

/**
 * Normalizes a Bangladeshi mobile number or throws an operational 400 AppError.
 *
 * @param {unknown} rawPhone
 * @returns {string}
 */
export function normalizeBdPhone(rawPhone) {
  const normalized = tryNormalizeBdPhone(rawPhone);
  if (!normalized) {
    throw new AppError(
      "Invalid Bangladeshi mobile number. Expected +8801[3-9]XXXXXXXX format.",
      { statusCode: 400, code: "INVALID_BD_PHONE" }
    );
  }
  return normalized;
}

/**
 * @param {unknown} rawPhone
 * @returns {boolean}
 */
export function isValidBdPhone(rawPhone) {
  return tryNormalizeBdPhone(rawPhone) !== null;
}

/**
 * Masks middle digits of a phone number for PII-safe logging (`+88017****5678`).
 *
 * @param {unknown} phone
 * @returns {string}
 */
export function maskPhoneForLog(phone) {
  if (typeof phone !== "string") return "[redacted-phone]";
  const normalized = tryNormalizeBdPhone(phone) || phone.trim();
  if (normalized.length < 8) return "[redacted-phone]";
  return `${normalized.slice(0, 6)}****${normalized.slice(-4)}`;
}
