import express from "express";
import { v, validateRequest } from "../../middlewares/validate.js";
import {
  addRouteStop,
  createRoute,
  deleteRouteStop,
  getRouteById,
  listRoutes,
  listRouteStops,
  updateRoute,
  updateRouteStop,
} from "./routes.service.js";

const stopBodyShape = {
  locationId: v.objectId({ required: false, nullable: true }),
  nameEn: v.string({ min: 2, max: 120 }),
  nameBn: v.string({ required: false, nullable: true, min: 1, max: 120 }),
  stopType: v.enum(["BOARDING", "DROPPING", "BOTH"]),
  stopOrder: v.int({ min: 1, max: 100 }),
  offsetMinutes: v.int({ required: false, defaultValue: 0, min: 0, max: 2880 }),
};

const createRouteSchema = {
  body: v.object({
    originLocationId: v.objectId(),
    destinationLocationId: v.objectId(),
    routeCode: v.string({ min: 2, max: 64 }),
    distanceKm: v.int({ required: false, nullable: true, min: 1, max: 3000 }),
    estimatedDurationMins: v.int({ required: false, nullable: true, min: 10, max: 2880 }),
    stops: v.array(v.object(stopBodyShape), { required: false, min: 0, max: 30 }),
  }),
};

const updateRouteSchema = {
  params: v.object({ routeId: v.objectId() }),
  body: v.object({
    distanceKm: v.int({ required: false, nullable: true, min: 1, max: 3000 }),
    estimatedDurationMins: v.int({ required: false, nullable: true, min: 10, max: 2880 }),
    isActive: v.boolean({ required: false }),
  }),
};

const addStopSchema = {
  params: v.object({ routeId: v.objectId() }),
  body: v.object(stopBodyShape),
};

const updateStopSchema = {
  params: v.object({ routeId: v.objectId(), stopId: v.objectId() }),
  body: v.object({
    nameEn: v.string({ required: false, min: 2, max: 120 }),
    nameBn: v.string({ required: false, nullable: true, min: 1, max: 120 }),
    stopType: v.enum(["BOARDING", "DROPPING", "BOTH"], { required: false }),
    stopOrder: v.int({ required: false, min: 1, max: 100 }),
    offsetMinutes: v.int({ required: false, min: 0, max: 2880 }),
    isActive: v.boolean({ required: false }),
  }),
};

export function createOperatorRoutesRouter({ db, client, requireAuth, requireApprovedOperator }) {
  const router = express.Router();

  router.use(requireAuth, requireApprovedOperator);

  router.get("/", async (req, res, next) => {
    try {
      const routes = await listRoutes(db, req.operator._id);
      res.status(200).json({ ok: true, routes });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", validateRequest(createRouteSchema), async (req, res, next) => {
    try {
      const route = await createRoute(db, client, req.operator._id, req.validated.body, {
        userId: req.user.id,
        role: req.user.role,
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, route });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    "/:routeId",
    validateRequest({ params: v.object({ routeId: v.objectId() }) }),
    async (req, res, next) => {
      try {
        const route = await getRouteById(db, req.operator._id, req.validated.params.routeId);
        res.status(200).json({ ok: true, route });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch("/:routeId", validateRequest(updateRouteSchema), async (req, res, next) => {
    try {
      const route = await updateRoute(
        db,
        req.operator._id,
        req.validated.params.routeId,
        req.validated.body,
        {
          userId: req.user.id,
          role: req.user.role,
          ipAddress: req.ip,
          requestId: req.requestId,
        }
      );
      res.status(200).json({ ok: true, route });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    "/:routeId/stops",
    validateRequest({ params: v.object({ routeId: v.objectId() }) }),
    async (req, res, next) => {
      try {
        const stops = await listRouteStops(db, req.operator._id, req.validated.params.routeId);
        res.status(200).json({ ok: true, stops });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post("/:routeId/stops", validateRequest(addStopSchema), async (req, res, next) => {
    try {
      const stop = await addRouteStop(
        db,
        req.operator._id,
        req.validated.params.routeId,
        req.validated.body,
        {
          userId: req.user.id,
          role: req.user.role,
          ipAddress: req.ip,
          requestId: req.requestId,
        }
      );
      res.status(201).json({ ok: true, stop });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    "/:routeId/stops/:stopId",
    validateRequest(updateStopSchema),
    async (req, res, next) => {
      try {
        const stop = await updateRouteStop(
          db,
          req.operator._id,
          req.validated.params.routeId,
          req.validated.params.stopId,
          req.validated.body,
          {
            userId: req.user.id,
            role: req.user.role,
            ipAddress: req.ip,
            requestId: req.requestId,
          }
        );
        res.status(200).json({ ok: true, stop });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete(
    "/:routeId/stops/:stopId",
    validateRequest({ params: v.object({ routeId: v.objectId(), stopId: v.objectId() }) }),
    async (req, res, next) => {
      try {
        const result = await deleteRouteStop(
          db,
          req.operator._id,
          req.validated.params.routeId,
          req.validated.params.stopId,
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

  return router;
}
