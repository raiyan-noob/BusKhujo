import express from "express";
import { ROLES } from "../../config/constants.js";
import { v, validateRequest } from "../../middlewares/validate.js";
import {
  createLocation,
  listAllLocationsAdmin,
  listPublicLocations,
  updateLocation,
} from "./locations.service.js";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const createLocationSchema = {
  body: v.object({
    slug: v.string({ min: 2, max: 64, pattern: SLUG_REGEX, message: "Slug must be lowercase kebab-case" }),
    nameEn: v.string({ min: 2, max: 100 }),
    nameBn: v.string({ min: 1, max: 100 }),
    divisionEn: v.string({ min: 2, max: 60 }),
    divisionBn: v.string({ min: 1, max: 60 }),
    isActive: v.boolean({ required: false, defaultValue: true }),
  }),
};

const updateLocationSchema = {
  params: v.object({
    locationId: v.objectId(),
  }),
  body: v.object({
    nameEn: v.string({ required: false, min: 2, max: 100 }),
    nameBn: v.string({ required: false, min: 1, max: 100 }),
    divisionEn: v.string({ required: false, min: 2, max: 60 }),
    divisionBn: v.string({ required: false, min: 1, max: 60 }),
    isActive: v.boolean({ required: false }),
  }),
};

export function createPublicLocationsRouter({ db }) {
  const router = express.Router();

  router.get("/", async (_req, res, next) => {
    try {
      const locations = await listPublicLocations(db);
      res.status(200).json({ ok: true, locations });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function createAdminLocationsRouter({ db, requireAuth, requireRole }) {
  const router = express.Router();

  router.use(requireAuth, requireRole(ROLES.ADMIN));

  router.get("/", async (_req, res, next) => {
    try {
      const locations = await listAllLocationsAdmin(db);
      res.status(200).json({ ok: true, locations });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", validateRequest(createLocationSchema), async (req, res, next) => {
    try {
      const location = await createLocation(db, req.validated.body, {
        userId: req.user.id,
        role: req.user.role,
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, location });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/:locationId", validateRequest(updateLocationSchema), async (req, res, next) => {
    try {
      const location = await updateLocation(
        db,
        req.validated.params.locationId,
        req.validated.body,
        {
          userId: req.user.id,
          role: req.user.role,
          ipAddress: req.ip,
          requestId: req.requestId,
        }
      );
      res.status(200).json({ ok: true, location });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
