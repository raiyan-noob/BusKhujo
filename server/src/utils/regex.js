import { AppError } from "../middlewares/errorHandler.js";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

/**
 * Escapes regex metacharacters and caps length to prevent ReDoS on admin search filters (THREAT-07).
 *
 * @param {unknown} input
 * @param {number} [maxLength]
 * @returns {string}
 */
export function escapeRegex(input, maxLength = 64) {
  if (typeof input !== "string") {
    throw new AppError("Search query must be a string", {
      statusCode: 400,
      code: "INVALID_SEARCH_QUERY",
    });
  }
  const trimmed = input.trim();
  if (trimmed.length > maxLength) {
    throw new AppError(`Search query must not exceed ${maxLength} characters`, {
      statusCode: 400,
      code: "SEARCH_QUERY_TOO_LONG",
    });
  }
  return trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidObjectIdHex(value) {
  return typeof value === "string" && OBJECT_ID_REGEX.test(value.trim());
}
