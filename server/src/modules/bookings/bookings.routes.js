import express from "express";
import rateLimit from "express-rate-limit";
import { ROLES } from "../../config/constants.js";
import { v, validateRequest } from "../../middlewares/validate.js";
import { getBookingById, holdSeats, listMyBookings } from "./bookings.service.js";

const holdSeatsSchema = {
  body: v.object({
    tripId: v.objectId(),
    seatCodes: v.array(v.string({ min: 1, max: 16 }), { min: 1, max: 10 }),
    boardingStopId: v.objectId(),
    droppingStopId: v.objectId(),
    contactName: v.string({ min: 2, max: 120 }),
    contactPhone: v.bdPhone(),
    passengers: v.array(
      v.object({
        seatCode: v.string({ min: 1, max: 16 }),
        passengerName: v.string({ min: 1, max: 120 }),
        passengerPhone: v.bdPhone({ required: false, nullable: true }),
        passengerGender: v.enum(["MALE", "FEMALE", "OTHER"], { required: false, nullable: true }),
      }),
      { required: false, max: 10 }
    ),
  }),
};

const listMyBookingsSchema = {
  query: v.object({
    status: v.enum(
      [
        "PENDING_PAYMENT",
        "CONFIRMED",
        "EXPIRED",
        "FAILED",
        "EXPIRED_PAYMENT_CONFLICT",
        "CANCELLED",
      ],
      { required: false }
    ),
  }),
};

const bookingIdParamsSchema = {
  params: v.object({
    id: v.objectId(),
  }),
};

/**
 * Creates `/api/v1/bookings` routes protected by `requireAuth` (`TASK-014`).
 * Strict boundary validation rejects client-forged fare fields (`TC-026`) and NoSQL operators (`TC-043`).
 *
 * @param {{
 *   db: import("mongodb").Db,
 *   client: import("mongodb").MongoClient,
 *   env: ReturnType<import("../../config/env.js").loadEnv>,
 *   requireAuth: import("express").RequestHandler,
 * }} deps
 */
export function createBookingsRouter({ db, client, env, requireAuth, requireRole }) {
  const router = express.Router();
  const requirePassenger = requireRole
    ? requireRole(ROLES.PASSENGER)
    : (_req, _res, next) => next();

  const holdLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: env.nodeEnv === "test" ? 60 : 20,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      ok: false,
      error: {
        code: "TOO_MANY_HOLD_REQUESTS",
        message: "Too many seat hold attempts. Please wait a minute and try again.",
      },
    },
  });

  router.post(
    "/hold",
    requireAuth,
    requirePassenger,
    holdLimiter,
    validateRequest(holdSeatsSchema),
    async (req, res, next) => {
      try {
        const booking = await holdSeats(db, client, req.user, req.validated.body, env, {
          ipAddress: req.ip,
          requestId: req.requestId,
        });
        res.status(201).json({ ok: true, booking });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    "/my",
    requireAuth,
    requirePassenger,
    validateRequest(listMyBookingsSchema),
    async (req, res, next) => {
      try {
        const bookings = await listMyBookings(db, req.user, req.validated.query);
        res.status(200).json({ ok: true, bookings });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    "/:id",
    requireAuth,
    requirePassenger,
    validateRequest(bookingIdParamsSchema),
    async (req, res, next) => {
      try {
        const booking = await getBookingById(db, req.user, req.validated.params.id);
        res.status(200).json({ ok: true, booking });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
