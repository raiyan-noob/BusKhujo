import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { TIMEZONE } from "./config/constants.js";
import { createErrorHandler, notFoundHandler } from "./middlewares/errorHandler.js";

function formatDhakaTimestamp(date) {
  // Format instant explicitly in Asia/Dhaka (UTC+06:00) regardless of host OS timezone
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
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}:${map.second}+06:00`;
}

/**
 * Creates and configures the Express application.
 * BetterAuth routes (TASK-005) will be mounted before express.json().
 *
 * @param {{ env: ReturnType<import('./config/env.js').loadEnv>, dbHealthCheck?: () => Promise<boolean> }} options
 */
export function createApp({ env, dbHealthCheck = null }) {
  const app = express();

  app.set("trust proxy", env.trustProxy);
  app.disable("x-powered-by");

  // Assign correlation requestId for diagnostics and audit trails
  app.use((req, res, next) => {
    const incomingId = req.headers["x-request-id"];
    const requestId =
      typeof incomingId === "string" && incomingId.trim().length > 0 && incomingId.length <= 64
        ? incomingId.trim()
        : crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    next();
  });

  app.use(helmet());

  const allowedOriginSet = new Set(env.corsOrigins);
  app.use(
    cors({
      origin(origin, callback) {
        // Allow server-to-server/same-origin requests without Origin header or exact allowlisted origins
        if (!origin || allowedOriginSet.has(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  // NOTE (TASK-005): BetterAuth handler (`app.all("/api/auth/*splat", ...)`) must mount BEFORE express.json().

  app.use(express.json({ limit: "100kb" }));

  app.get("/api/v1/health", async (_req, res, next) => {
    try {
      const now = new Date();
      let dbStatus = "not_configured";
      if (typeof dbHealthCheck === "function") {
        const healthy = await dbHealthCheck();
        dbStatus = healthy ? "connected" : "disconnected";
      }

      res.status(200).json({
        ok: true,
        service: "buskhujo-server",
        environment: env.appEnv,
        timezone: TIMEZONE,
        serverTimeUtc: now.toISOString(),
        serverTimeDhaka: formatDhakaTimestamp(now),
        database: dbStatus,
      });
    } catch (err) {
      next(err);
    }
  });

  app.use(notFoundHandler);
  app.use(createErrorHandler(env));

  return app;
}
