import {
  DEFAULT_HOLD_TTL_SECONDS,
  DEFAULT_MAX_ACTIVE_HOLDS_PER_USER,
  DEFAULT_MAX_SEATS_PER_BOOKING,
  PAYMENT_PROVIDERS,
} from "./constants.js";

const ALLOWED_NODE_ENVS = new Set(["development", "test", "production"]);
const ALLOWED_APP_ENVS = new Set(["development", "test", "staging", "production"]);
const ALLOWED_PAYMENT_PROVIDERS = new Set(Object.values(PAYMENT_PROVIDERS));

function parsePositiveInt(rawValue, fallback, name, errors) {
  if (rawValue === undefined || rawValue === "") {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    errors.push(`${name} must be a positive integer`);
    return fallback;
  }
  return parsed;
}

function parseNonNegativeInt(rawValue, fallback, name, errors) {
  if (rawValue === undefined || rawValue === "") {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed < 0) {
    errors.push(`${name} must be a non-negative integer`);
    return fallback;
  }
  return parsed;
}

/**
 * Validates and normalizes server environment variables using zero external schema dependencies.
 * Fails closed on missing secrets or unsafe SANDBOX payment configuration in production (TC-046).
 *
 * @param {Record<string, string | undefined>} [rawEnv]
 */
export function loadEnv(rawEnv = process.env) {
  const errors = [];

  const nodeEnv = (rawEnv.NODE_ENV || "development").trim();
  if (!ALLOWED_NODE_ENVS.has(nodeEnv)) {
    errors.push(`NODE_ENV must be one of: ${Array.from(ALLOWED_NODE_ENVS).join(", ")}`);
  }

  const appEnv = (rawEnv.APP_ENV || nodeEnv).trim();
  if (!ALLOWED_APP_ENVS.has(appEnv)) {
    errors.push(`APP_ENV must be one of: ${Array.from(ALLOWED_APP_ENVS).join(", ")}`);
  }

  const port = parsePositiveInt(rawEnv.PORT, 5000, "PORT", errors);
  const mongodbUri = (rawEnv.MONGODB_URI || "").trim();
  if (appEnv !== "test" && !mongodbUri) {
    errors.push("MONGODB_URI is required");
  }

  const betterAuthSecret = (rawEnv.BETTER_AUTH_SECRET || "").trim();
  if (!betterAuthSecret) {
    errors.push("BETTER_AUTH_SECRET is required");
  } else if (betterAuthSecret.length < 32) {
    errors.push("BETTER_AUTH_SECRET must be at least 32 characters long");
  } else if (
    appEnv === "production" &&
    betterAuthSecret.includes("replace-with-at-least-32")
  ) {
    errors.push("BETTER_AUTH_SECRET must not use the example placeholder in production");
  }

  const betterAuthUrl = (rawEnv.BETTER_AUTH_URL || `http://localhost:${port}`).trim();
  try {
    new URL(betterAuthUrl);
  } catch {
    errors.push("BETTER_AUTH_URL must be a valid URL");
  }

  const rawOrigins = (rawEnv.CORS_ORIGINS || "http://localhost:3000").trim();
  const corsOrigins = rawOrigins
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (corsOrigins.includes("*")) {
    errors.push("CORS_ORIGINS must not contain wildcard '*' when credentials are enabled");
  }
  for (const origin of corsOrigins) {
    try {
      new URL(origin);
    } catch {
      errors.push(`CORS_ORIGINS contains invalid URL: ${origin}`);
    }
  }

  const trustProxy = parseNonNegativeInt(rawEnv.TRUST_PROXY, 1, "TRUST_PROXY", errors);

  const paymentProvider = (rawEnv.PAYMENT_PROVIDER || PAYMENT_PROVIDERS.SANDBOX)
    .trim()
    .toUpperCase();
  if (!ALLOWED_PAYMENT_PROVIDERS.has(paymentProvider)) {
    errors.push(
      `PAYMENT_PROVIDER must be one of: ${Array.from(ALLOWED_PAYMENT_PROVIDERS).join(", ")}`
    );
  }

  const allowSandboxPayments = rawEnv.ALLOW_SANDBOX_PAYMENTS === "true";

  // Fail-closed production guard (THREAT-05 / TC-046):
  // Refuse to boot in production with SANDBOX payments enabled unless explicitly overridden for controlled staging smoke tests.
  if (
    appEnv === "production" &&
    paymentProvider === PAYMENT_PROVIDERS.SANDBOX &&
    !allowSandboxPayments
  ) {
    errors.push(
      "SANDBOX payment provider is blocked when APP_ENV=production unless ALLOW_SANDBOX_PAYMENTS=true"
    );
  }

  if (
    appEnv === "production" &&
    paymentProvider === PAYMENT_PROVIDERS.SANDBOX &&
    rawEnv.ALLOW_SANDBOX_PAYMENTS === undefined
  ) {
    errors.push("Explicit PAYMENT_PROVIDER configuration is required in production");
  }

  const holdTtlSeconds = parsePositiveInt(
    rawEnv.HOLD_TTL_SECONDS,
    DEFAULT_HOLD_TTL_SECONDS,
    "HOLD_TTL_SECONDS",
    errors
  );
  const maxSeatsPerBooking = parsePositiveInt(
    rawEnv.MAX_SEATS_PER_BOOKING,
    DEFAULT_MAX_SEATS_PER_BOOKING,
    "MAX_SEATS_PER_BOOKING",
    errors
  );
  const maxActiveHoldsPerUser = parsePositiveInt(
    rawEnv.MAX_ACTIVE_HOLDS_PER_USER,
    DEFAULT_MAX_ACTIVE_HOLDS_PER_USER,
    "MAX_ACTIVE_HOLDS_PER_USER",
    errors
  );

  if (errors.length > 0) {
    const err = new Error(`Invalid server environment configuration:\n- ${errors.join("\n- ")}`);
    err.code = "ENV_VALIDATION_ERROR";
    err.details = errors;
    throw err;
  }

  return Object.freeze({
    nodeEnv,
    appEnv,
    port,
    mongodbUri,
    betterAuthSecret,
    betterAuthUrl,
    corsOrigins,
    trustProxy,
    paymentProvider,
    allowSandboxPayments,
    sslcommerzStoreId: (rawEnv.SSLCOMMERZ_STORE_ID || "").trim(),
    sslcommerzStorePassword: (
      rawEnv.SSLCOMMERZ_STORE_PASS ||
      rawEnv.SSLCOMMERZ_STORE_PASSWORD ||
      ""
    ).trim(),
    sslcommerzIsLive:
      (rawEnv.SSLCOMMERZ_STORE_IS_LIVE || rawEnv.SSLCOMMERZ_IS_LIVE || "false")
        .trim()
        .toLowerCase() === "true",
    holdTtlSeconds,
    maxSeatsPerBooking,
    maxActiveHoldsPerUser,
    googleClientId: (rawEnv.GOOGLE_CLIENT_ID || "").trim(),
    googleClientSecret: (rawEnv.GOOGLE_CLIENT_SECRET || "").trim(),
    seedAdminEmail: (rawEnv.SEED_ADMIN_EMAIL || "").trim(),
    seedAdminPassword: rawEnv.SEED_ADMIN_PASSWORD || "",
    seedAdminPhone: (rawEnv.SEED_ADMIN_PHONE || "").trim(),
  });
}
