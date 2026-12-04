import crypto from "node:crypto";
import { getTodayDhakaDateString } from "./dhakaTime.js";

// Unambiguous uppercase alphanumeric alphabet (omits 0, O, 1, I)
const PNR_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const PNR_REGEX = /^BK-\d{6}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;

/**
 * Generates a human-readable Bangladesh e-ticket PNR (`BK-YYMMDD-XXXX`) using Asia/Dhaka date
 * and cryptographically random suffix characters (TC-008).
 *
 * @param {Date} [now]
 * @returns {string}
 */
export function generatePnr(now = new Date()) {
  const dhakaDate = getTodayDhakaDateString(now); // YYYY-MM-DD
  const yymmdd = dhakaDate.replaceAll("-", "").slice(2); // YYMMDD

  let suffix = "";
  const randomBytes = crypto.randomBytes(4);
  for (let i = 0; i < 4; i += 1) {
    suffix += PNR_ALPHABET[randomBytes[i] % PNR_ALPHABET.length];
  }

  return `BK-${yymmdd}-${suffix}`;
}
