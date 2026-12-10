import express from "express";
import { v, validateRequest } from "../../middlewares/validate.js";
import {
  cancelOperatorTrip,
  createTrip,
  getOperatorTripDetail,
  listOperatorTrips,
} from "./tripWrite.service.js";
import {
  blockOperatorSeats,
  getOperatorTripManifest,
  unblockOperatorSeats,
} from "./counterSync.service.js";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const createTripSchema = {
  body: v.object({
    routeId: v.objectId(),
    busId: v.objectId(),
    departureDate: v.isoDate(),
    departureTime: v.string({ min: 5, max: 5, pattern: TIME_PATTERN, message: "Time must be HH:MM" }),
    arrivalDate: v.isoDate(),
    arrivalTime: v.string({ min: 5, max: 5, pattern: TIME_PATTERN, message: "Time must be HH:MM" }),
    baseFareBdt: v.int({ min: 1, max: 50000 }),
    bookingCutoffMinutes: v.int({ required: false, defaultValue: 30, min: 0, max: 360 }),
    deckFares: v.object(
      {
        LOWER: v.int({ required: false, min: 1, max: 50000 }),
        UPPER: v.int({ required: false, min: 1, max: 50000 }),
      },
      { required: false }
    ),
  }),
};

const tripParamsSchema = {
  params: v.object({ tripId: v.objectId() }),
};

const cancelTripSchema = {
  params: v.object({ tripId: v.objectId() }),
  body: v.object({
    confirmWithBookings: v.boolean({ required: false, defaultValue: false }),
  }),
};

const blockSeatsSchema = {
  params: v.object({ tripId: v.objectId() }),
  body: v.object({
    seatCodes: v.array(v.string({ min: 1, max: 16 }), { min: 1, max: 60 }),
    reason: v.string({ required: false, nullable: true, max: 160 }),
  }),
};

const unblockSeatsSchema = {
  params: v.object({ tripId: v.objectId() }),
  body: v.object({
    seatCodes: v.array(v.string({ min: 1, max: 16 }), { min: 1, max: 60 }),
  }),
};

export function createOperatorTripsRouter({ db, client, requireAuth, requireApprovedOperator }) {
  const router = express.Router();

  router.use(requireAuth, requireApprovedOperator);

  router.get("/", async (req, res, next) => {
    try {
      const trips = await listOperatorTrips(db, req.operator._id);
      res.status(200).json({ ok: true, trips });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", validateRequest(createTripSchema), async (req, res, next) => {
    try {
      const trip = await createTrip(db, client, req.operator._id, req.validated.body, {
        userId: req.user.id,
        role: req.user.role,
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, trip });
    } catch (err) {
      next(err);
    }
  });

  router.get("/:tripId", validateRequest(tripParamsSchema), async (req, res, next) => {
    try {
      const detail = await getOperatorTripDetail(db, req.operator._id, req.validated.params.tripId);
      res.status(200).json({ ok: true, ...detail });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/:tripId/cancel", validateRequest(cancelTripSchema), async (req, res, next) => {
    try {
      const result = await cancelOperatorTrip(
        db,
        client,
        req.operator._id,
        req.validated.params.tripId,
        req.validated.body,
        {
          userId: req.user.id,
          role: req.user.role,
          ipAddress: req.ip,
          requestId: req.requestId,
        }
      );
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    "/:tripId/seats/block",
    validateRequest(blockSeatsSchema),
    async (req, res, next) => {
      try {
        const result = await blockOperatorSeats(
          db,
          client,
          req.operator._id,
          req.validated.params.tripId,
          req.validated.body,
          {
            userId: req.user.id,
            role: req.user.role,
            ipAddress: req.ip,
            requestId: req.requestId,
          }
        );
        res.status(200).json({ ok: true, ...result });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    "/:tripId/seats/unblock",
    validateRequest(unblockSeatsSchema),
    async (req, res, next) => {
      try {
        const result = await unblockOperatorSeats(
          db,
          client,
          req.operator._id,
          req.validated.params.tripId,
          req.validated.body,
          {
            userId: req.user.id,
            role: req.user.role,
            ipAddress: req.ip,
            requestId: req.requestId,
          }
        );
        res.status(200).json({ ok: true, ...result });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get("/:tripId/manifest", validateRequest(tripParamsSchema), async (req, res, next) => {
    try {
      const result = await getOperatorTripManifest(
        db,
        req.operator._id,
        req.validated.params.tripId
      );
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
