import express from "express";
import { v, validateRequest } from "../../middlewares/validate.js";
import { getPublicTripDetail, searchPublicTrips } from "./tripSearch.service.js";

const searchTripsSchema = {
  query: v.object({
    from: v.string({ min: 1, max: 120 }),
    to: v.string({ min: 1, max: 120 }),
    date: v.isoDate(),
    coachType: v.enum(["AC", "NON_AC", "SLEEPER", "BUSINESS"], { required: false }),
    operatorId: v.objectId({ required: false }),
    window: v.enum(["MORNING", "AFTERNOON", "EVENING", "NIGHT"], { required: false }),
    sort: v.enum(["departure_asc", "fare_asc", "fare_desc", "seats_desc"], {
      required: false,
      defaultValue: "departure_asc",
    }),
  }),
};

const tripIdParamsSchema = {
  params: v.object({
    tripId: v.objectId(),
  }),
};

/**
 * Creates `/api/v1/trips` public read-only search & seat map routes (`TASK-013`).
 *
 * @param {{ db: import("mongodb").Db }} deps
 */
export function createPublicTripsRouter({ db }) {
  const router = express.Router();

  router.get("/search", validateRequest(searchTripsSchema), async (req, res, next) => {
    try {
      const result = await searchPublicTrips(db, req.validated.query);
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  router.get("/:tripId", validateRequest(tripIdParamsSchema), async (req, res, next) => {
    try {
      const result = await getPublicTripDetail(db, req.validated.params.tripId);
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
