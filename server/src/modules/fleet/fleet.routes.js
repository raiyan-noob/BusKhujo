import express from "express";
import { v, validateRequest } from "../../middlewares/validate.js";
import {
  createBus,
  createSeatLayout,
  getBusById,
  getSeatLayoutById,
  listBuses,
  listSeatLayouts,
  updateBus,
  updateSeatLayout,
} from "./fleet.service.js";

const seatSchema = v.object({
  seatCode: v.string({ min: 1, max: 16 }),
  rowNum: v.int({ min: 1, max: 30 }),
  colNum: v.int({ min: 1, max: 10 }),
  seatType: v.enum(["REGULAR", "SLEEPER_LOWER", "SLEEPER_UPPER"]),
  fareMultiplier: v.int({ required: false, defaultValue: 1, min: 1, max: 5 }),
});

const deckSchema = v.object({
  deckCode: v.enum(["LOWER", "UPPER"]),
  rows: v.int({ min: 1, max: 25 }),
  cols: v.int({ min: 1, max: 10 }),
  seats: v.array(seatSchema, { min: 1, max: 80 }),
});

const createLayoutSchema = {
  body: v.object({
    nameEn: v.string({ min: 2, max: 120 }),
    nameBn: v.string({ required: false, nullable: true, min: 1, max: 120 }),
    layoutType: v.enum(["2x2", "2x1", "SLEEPER_2x1"]),
    rows: v.int({ required: false, min: 3, max: 20 }),
    deckCount: v.int({ required: false, min: 1, max: 2 }),
    decks: v.array(deckSchema, { required: false, min: 1, max: 2 }),
  }),
};

const updateLayoutSchema = {
  params: v.object({ layoutId: v.objectId() }),
  body: v.object({
    nameEn: v.string({ required: false, min: 2, max: 120 }),
    nameBn: v.string({ required: false, nullable: true, min: 1, max: 120 }),
    layoutType: v.enum(["2x2", "2x1", "SLEEPER_2x1"], { required: false }),
    rows: v.int({ required: false, min: 3, max: 20 }),
    deckCount: v.int({ required: false, min: 1, max: 2 }),
    decks: v.array(deckSchema, { required: false, min: 1, max: 2 }),
    isActive: v.boolean({ required: false }),
  }),
};

const createBusSchema = {
  body: v.object({
    seatLayoutId: v.objectId(),
    coachNumber: v.string({ min: 2, max: 50 }),
    titleEn: v.string({ min: 2, max: 120 }),
    titleBn: v.string({ required: false, nullable: true, min: 1, max: 120 }),
    coachType: v.enum(["AC", "NON_AC", "SLEEPER", "BUSINESS"]),
  }),
};

const updateBusSchema = {
  params: v.object({ busId: v.objectId() }),
  body: v.object({
    seatLayoutId: v.objectId({ required: false }),
    titleEn: v.string({ required: false, min: 2, max: 120 }),
    titleBn: v.string({ required: false, nullable: true, min: 1, max: 120 }),
    coachType: v.enum(["AC", "NON_AC", "SLEEPER", "BUSINESS"], { required: false }),
    isActive: v.boolean({ required: false }),
  }),
};

export function createOperatorFleetRouter({ db, requireAuth, requireApprovedOperator }) {
  const router = express.Router();

  router.use(requireAuth, requireApprovedOperator);

  // Seat Layouts
  router.get("/seat-layouts", async (req, res, next) => {
    try {
      const layouts = await listSeatLayouts(db, req.operator._id);
      res.status(200).json({ ok: true, layouts });
    } catch (err) {
      next(err);
    }
  });

  router.post("/seat-layouts", validateRequest(createLayoutSchema), async (req, res, next) => {
    try {
      const layout = await createSeatLayout(db, req.operator._id, req.validated.body, {
        userId: req.user.id,
        role: req.user.role,
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, layout });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    "/seat-layouts/:layoutId",
    validateRequest({ params: v.object({ layoutId: v.objectId() }) }),
    async (req, res, next) => {
      try {
        const layout = await getSeatLayoutById(
          db,
          req.operator._id,
          req.validated.params.layoutId
        );
        res.status(200).json({ ok: true, layout });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    "/seat-layouts/:layoutId",
    validateRequest(updateLayoutSchema),
    async (req, res, next) => {
      try {
        const layout = await updateSeatLayout(
          db,
          req.operator._id,
          req.validated.params.layoutId,
          req.validated.body,
          {
            userId: req.user.id,
            role: req.user.role,
            ipAddress: req.ip,
            requestId: req.requestId,
          }
        );
        res.status(200).json({ ok: true, layout });
      } catch (err) {
        next(err);
      }
    }
  );

  // Buses
  router.get("/buses", async (req, res, next) => {
    try {
      const buses = await listBuses(db, req.operator._id);
      res.status(200).json({ ok: true, buses });
    } catch (err) {
      next(err);
    }
  });

  router.post("/buses", validateRequest(createBusSchema), async (req, res, next) => {
    try {
      const bus = await createBus(db, req.operator._id, req.validated.body, {
        userId: req.user.id,
        role: req.user.role,
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, bus });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    "/buses/:busId",
    validateRequest({ params: v.object({ busId: v.objectId() }) }),
    async (req, res, next) => {
      try {
        const bus = await getBusById(db, req.operator._id, req.validated.params.busId);
        res.status(200).json({ ok: true, bus });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch("/buses/:busId", validateRequest(updateBusSchema), async (req, res, next) => {
    try {
      const bus = await updateBus(
        db,
        req.operator._id,
        req.validated.params.busId,
        req.validated.body,
        {
          userId: req.user.id,
          role: req.user.role,
          ipAddress: req.ip,
          requestId: req.requestId,
        }
      );
      res.status(200).json({ ok: true, bus });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
