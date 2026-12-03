const BD_PHONE_CANONICAL_REGEX = /^\+8801[3-9]\d{8}$/;

/**
 * Normalizes Bangladeshi mobile numbers (`01XXXXXXXXX`, `8801XXXXXXXXX`, `+8801XXXXXXXXX`,
 * or `1XXXXXXXXX` after +880 prefix) into canonical `+8801[3-9]XXXXXXXX` format.
 * Returns null if invalid.
 *
 * @param {string} rawPhone
 * @returns {string | null}
 */
export function normalizeBdPhone(rawPhone) {
  if (typeof rawPhone !== "string") return null;
  const cleaned = rawPhone.replace(/[\s\-()]/g, "").trim();
  if (!cleaned) return null;

  let normalized = cleaned;
  if (/^1[3-9]\d{8}$/.test(cleaned)) {
    normalized = `+880${cleaned}`;
  } else if (/^01[3-9]\d{8}$/.test(cleaned)) {
    normalized = `+88${cleaned}`;
  } else if (/^8801[3-9]\d{8}$/.test(cleaned)) {
    normalized = `+${cleaned}`;
  }

  return BD_PHONE_CANONICAL_REGEX.test(normalized) ? normalized : null;
}

/**
 * @param {string} rawPhone
 * @returns {boolean}
 */
export function isValidBdPhone(rawPhone) {
  return normalizeBdPhone(rawPhone) !== null;
}

/**
 * Ensures post-auth redirects stay strictly on relative internal paths (THREAT-01 / TC-045).
 *
 * @param {string | null | undefined} target
 * @param {string} [fallback]
 * @returns {string}
 */
export function sanitizeRedirectPath(target, fallback = "/") {
  if (typeof target !== "string") return fallback;
  const trimmed = target.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}
