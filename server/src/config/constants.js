/**
 * Core Bangladesh & booking domain constants for BusKhujo server.
 */

export const TIMEZONE = "Asia/Dhaka";
export const DHAKA_UTC_OFFSET = "+06:00";
export const CURRENCY = "BDT";

export const DEFAULT_HOLD_TTL_SECONDS = 300; // 5 minutes (BR-004)
export const DEFAULT_MAX_SEATS_PER_BOOKING = 4; // BR-003
export const DEFAULT_MAX_ACTIVE_HOLDS_PER_USER = 2; // OQ-006
export const DEFAULT_BOOKING_CUTOFF_MINUTES = 30; // OQ-001

export const ROLES = Object.freeze({
  PASSENGER: "PASSENGER",
  OPERATOR: "OPERATOR",
  ADMIN: "ADMIN",
});

export const PAYMENT_PROVIDERS = Object.freeze({
  SANDBOX: "SANDBOX",
  SSLCOMMERZ: "SSLCOMMERZ",
});
