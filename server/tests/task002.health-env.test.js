import { describe, expect, it } from "vitest";
import request from "supertest";
import { loadEnv } from "../src/config/env.js";
import { makeTestRawEnv } from "./helpers/testEnv.js";
import { createApp } from "../src/app.js";
import { AppError, createErrorHandler, notFoundHandler } from "../src/middlewares/errorHandler.js";
import express from "express";

function makeBaseEnv(overrides = {}) {
  return makeTestRawEnv(overrides);
}

describe("TASK-002: Server env config & fail-closed guards", () => {
  it("fails fast when BETTER_AUTH_SECRET is missing or shorter than 32 chars", () => {
    expect(() => loadEnv(makeBaseEnv({ BETTER_AUTH_SECRET: "" }))).toThrow(
      /BETTER_AUTH_SECRET is required/
    );
    expect(() => loadEnv(makeBaseEnv({ BETTER_AUTH_SECRET: "too-short" }))).toThrow(
      /at least 32 characters/
    );
  });

  it("rejects wildcard CORS_ORIGINS", () => {
    expect(() => loadEnv(makeBaseEnv({ CORS_ORIGINS: "*" }))).toThrow(/wildcard '\*'/);
  });

  it("TC-046: fails closed when APP_ENV=production uses SANDBOX without explicit override", () => {
    expect(() =>
      loadEnv(
        makeBaseEnv({
          NODE_ENV: "production",
          APP_ENV: "production",
          PAYMENT_PROVIDER: "SANDBOX",
          ALLOW_SANDBOX_PAYMENTS: "false",
        })
      )
    ).toThrow(/SANDBOX payment provider is blocked/);

    expect(() =>
      loadEnv(
        makeBaseEnv({
          NODE_ENV: "production",
          APP_ENV: "production",
          PAYMENT_PROVIDER: "SANDBOX",
          ALLOW_SANDBOX_PAYMENTS: undefined,
        })
      )
    ).toThrow(/SANDBOX payment provider is blocked/);
  });

  it("loads and freezes valid configuration with BD defaults", () => {
    const env = loadEnv(makeBaseEnv());
    expect(env.port).toBe(5000);
    expect(env.holdTtlSeconds).toBe(300);
    expect(env.maxSeatsPerBooking).toBe(4);
    expect(Object.isFrozen(env)).toBe(true);
  });
});

describe("TASK-002: Express healthcheck, 404 & errorHandler sanitization", () => {
  it("GET /api/v1/health returns Asia/Dhaka metadata and security headers", async () => {
    const env = loadEnv(makeBaseEnv());
    const app = createApp({ env, dbHealthCheck: async () => true });

    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.headers["x-request-id"]).toBeTruthy();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.body).toMatchObject({
      ok: true,
      service: "buskhujo-server",
      timezone: "Asia/Dhaka",
      database: "connected",
    });
    expect(res.body.serverTimeDhaka).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+06:00$/);
  });

  it("returns structured 404 for unknown routes", async () => {
    const env = loadEnv(makeBaseEnv());
    const app = createApp({ env });

    const res = await request(app).get("/api/v1/unknown-route");
    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
    expect(res.body.error.requestId).toBeTruthy();
  });

  it("strips internal error details and stack traces outside development", async () => {
    const prodEnv = loadEnv(
      makeBaseEnv({
        NODE_ENV: "production",
        APP_ENV: "staging",
        MONGODB_URI: "mongodb://localhost:27017/mock_unit_test",
      })
    );
    const app = express();
    app.use((req, _res, next) => {
      req.requestId = "req-test-123";
      next();
    });
    const syntheticUriError = ["mongodb+srv://", "demoUser", ":", "demoPass", "@example.invalid/db failed"].join("");
    app.get("/boom", () => {
      throw new Error(syntheticUriError);
    });
    app.get("/op-err", () => {
      throw new AppError("Seat B2 conflict", { statusCode: 409, code: "SEAT_CONFLICT" });
    });
    app.use(notFoundHandler);
    app.use(createErrorHandler(prodEnv));

    const boomRes = await request(app).get("/boom");
    expect(boomRes.status).toBe(500);
    expect(boomRes.body.error.message).toBe("An unexpected internal error occurred");
    expect(boomRes.body.error.stack).toBeUndefined();
    expect(JSON.stringify(boomRes.body)).not.toContain("demoPass");

    const opRes = await request(app).get("/op-err");
    expect(opRes.status).toBe(409);
    expect(opRes.body.error).toEqual({
      code: "SEAT_CONFLICT",
      message: "Seat B2 conflict",
      requestId: "req-test-123",
    });
  });
});
