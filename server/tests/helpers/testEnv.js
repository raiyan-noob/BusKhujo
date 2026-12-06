import crypto from "node:crypto";
import { loadEnv } from "../../src/config/env.js";

/**
 * Builds an isolated test environment config using an ephemeral runtime secret
 * so no static secret strings or real connection URIs are stored in test files.
 */
export function makeTestRawEnv(overrides = {}) {
  return {
    NODE_ENV: "test",
    APP_ENV: "test",
    PORT: "5000",
    BETTER_AUTH_SECRET: crypto.randomBytes(32).toString("hex"),
    BETTER_AUTH_URL: "http://localhost:5000",
    CORS_ORIGINS: "http://localhost:3000",
    TRUST_PROXY: "1",
    PAYMENT_PROVIDER: "SANDBOX",
    ALLOW_SANDBOX_PAYMENTS: "true",
    ...overrides,
  };
}

export function loadTestEnv(overrides = {}) {
  return loadEnv(makeTestRawEnv(overrides));
}
