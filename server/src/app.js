import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { toNodeHandler } from "better-auth/node";
import { TIMEZONE } from "./config/constants.js";
import { createErrorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { createAuthMiddlewares } from "./middlewares/auth.js";
import { createProfileRouter } from "./modules/users/profile.routes.js";
import {
  createAdminLocationsRouter,
  createPublicLocationsRouter,
} from "./modules/locations/locations.routes.js";
import {
  createAdminOperatorsRouter,
  createOperatorsRouter,
} from "./modules/operators/operators.routes.js";
import { createOperatorFleetRouter } from "./modules/fleet/fleet.routes.js";
import { createOperatorRoutesRouter } from "./modules/routes/routes.routes.js";
import { createOperatorTripsRouter } from "./modules/trips/operatorTrips.routes.js";
import { createOperatorRevenueRouter } from "./modules/trips/operatorRevenue.routes.js";
import { createPublicTripsRouter } from "./modules/trips/publicTrips.routes.js";
import { createBookingsRouter } from "./modules/bookings/bookings.routes.js";
import { createPaymentsRouter } from "./modules/payments/payments.routes.js";
import { createAdminOversightRouter } from "./modules/admin/adminOversight.routes.js";
import { formatDhakaIso } from "./utils/dhakaTime.js";

/**
 * Creates and configures the Express application.
 * BetterAuth routes are mounted BEFORE express.json() so raw request streams are preserved.
 *
 * @param {{
 *   env: ReturnType<import('./config/env.js').loadEnv>,
 *   dbHealthCheck?: () => Promise<boolean>,
 *   auth?: ReturnType<import('./auth/betterAuth.js').createAuth>,
 *   db?: import('mongodb').Db,
 *   client?: import('mongodb').MongoClient,
 *   configureRoutes?: (app: import('express').Express, ctx: { authMiddlewares: ReturnType<typeof createAuthMiddlewares> | null }) => void
 * }} options
 */
export function createApp({
  env,
  dbHealthCheck = null,
  auth = null,
  db = null,
  client = null,
  configureRoutes = null,
}) {
  const app = express();

  app.set("trust proxy", env.trustProxy);
  app.disable("x-powered-by");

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
        if (!origin || allowedOriginSet.has(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  // Mount BetterAuth BEFORE express.json()
  if (auth) {
    const authLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: env.nodeEnv === "test" ? 1000 : 60,
      standardHeaders: "draft-7",
      legacyHeaders: false,
    });
    app.all("/api/auth/*splat", authLimiter, toNodeHandler(auth));
  }

  app.use(express.json({ limit: "100kb" }));
  // Parse application/x-www-form-urlencoded payloads used by SSLCommerz POST/IPN callbacks
  app.use(express.urlencoded({ extended: false, limit: "100kb" }));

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
        serverTimeDhaka: formatDhakaIso(now),
        database: dbStatus,
      });
    } catch (err) {
      next(err);
    }
  });

  if (db) {
    app.use("/api/v1/locations", createPublicLocationsRouter({ db }));
    app.use("/api/v1/trips", createPublicTripsRouter({ db }));
  }

  let authMiddlewares = null;
  if (auth && db) {
    authMiddlewares = createAuthMiddlewares({ auth, db });
    app.locals.authMiddlewares = authMiddlewares;
    app.use("/api/v1/users", createProfileRouter({ db, requireAuth: authMiddlewares.requireAuth }));
    app.use(
      "/api/v1/operators",
      createOperatorsRouter({ db, client, requireAuth: authMiddlewares.requireAuth })
    );
    app.use(
      "/api/v1/admin/locations",
      createAdminLocationsRouter({
        db,
        requireAuth: authMiddlewares.requireAuth,
        requireRole: authMiddlewares.requireRole,
      })
    );
    app.use(
      "/api/v1/admin/operators",
      createAdminOperatorsRouter({
        db,
        client,
        auth,
        requireAuth: authMiddlewares.requireAuth,
        requireRole: authMiddlewares.requireRole,
      })
    );
    app.use(
      "/api/v1/admin",
      createAdminOversightRouter({
        db,
        client,
        requireAuth: authMiddlewares.requireAuth,
        requireRole: authMiddlewares.requireRole,
      })
    );
    app.use(
      "/api/v1/operator",
      createOperatorFleetRouter({
        db,
        requireAuth: authMiddlewares.requireAuth,
        requireApprovedOperator: authMiddlewares.requireApprovedOperator,
      })
    );
    app.use(
      "/api/v1/operator/revenue",
      createOperatorRevenueRouter({
        db,
        requireAuth: authMiddlewares.requireAuth,
        requireApprovedOperator: authMiddlewares.requireApprovedOperator,
      })
    );
    app.use(
      "/api/v1/operator/routes",
      createOperatorRoutesRouter({
        db,
        client,
        requireAuth: authMiddlewares.requireAuth,
        requireApprovedOperator: authMiddlewares.requireApprovedOperator,
      })
    );
    app.use(
      "/api/v1/operator/trips",
      createOperatorTripsRouter({
        db,
        client,
        requireAuth: authMiddlewares.requireAuth,
        requireApprovedOperator: authMiddlewares.requireApprovedOperator,
      })
    );
    app.use(
      "/api/v1/bookings",
      createBookingsRouter({
        db,
        client,
        env,
        requireAuth: authMiddlewares.requireAuth,
        requireRole: authMiddlewares.requireRole,
      })
    );
    app.use(
      "/api/v1/payments",
      createPaymentsRouter({
        db,
        client,
        env,
        requireAuth: authMiddlewares.requireAuth,
        requireRole: authMiddlewares.requireRole,
      })
    );
  }

  if (typeof configureRoutes === "function") {
    configureRoutes(app, { authMiddlewares });
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(env));

  return app;
}
