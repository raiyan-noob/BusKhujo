import express from "express";
import { ROLES } from "../../config/constants.js";
import { v, validateRequest } from "../../middlewares/validate.js";
import {
  applyAsOperator,
  approveOperator,
  createOperatorDirectly,
  getMyOperatorProfile,
  listOperatorsAdmin,
  suspendOperator,
} from "./operators.service.js";

const applyOperatorSchema = {
  body: v.object({
    nameEn: v.string({ min: 2, max: 150 }),
    nameBn: v.string({ required: false, nullable: true, min: 1, max: 150 }),
    contactPhone: v.bdPhone(),
    tradeLicenseNo: v.string({ required: false, nullable: true, min: 2, max: 80 }),
  }),
};

const listOperatorsQuerySchema = {
  query: v.object({
    status: v.enum(["PENDING", "APPROVED", "SUSPENDED"], { required: false }),
  }),
};

const operatorIdParamsSchema = {
  params: v.object({
    operatorId: v.objectId(),
  }),
};

const adminCreateOperatorSchema = {
  body: v.object({
    ownerName: v.string({ min: 2, max: 120 }),
    ownerEmail: v.email(),
    ownerPassword: v.string({ min: 8, max: 128, trim: false }),
    nameEn: v.string({ min: 2, max: 150 }),
    nameBn: v.string({ required: false, nullable: true, min: 1, max: 150 }),
    contactPhone: v.bdPhone(),
    tradeLicenseNo: v.string({ required: false, nullable: true, min: 2, max: 80 }),
  }),
};

export function createOperatorsRouter({ db, client = null, requireAuth }) {
  const router = express.Router();

  router.use(requireAuth);

  router.post("/apply", validateRequest(applyOperatorSchema), async (req, res, next) => {
    try {
      const operator = await applyAsOperator(db, client, req.user, req.validated.body, {
        userId: req.user.id,
        role: req.user.role,
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      res.status(201).json({ ok: true, operator });
    } catch (err) {
      next(err);
    }
  });

  router.get("/me", async (req, res, next) => {
    try {
      const operator = await getMyOperatorProfile(db, req.user);
      res.status(200).json({ ok: true, operator });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function createAdminOperatorsRouter({ db, client, auth, requireAuth, requireRole }) {
  const router = express.Router();

  router.use(requireAuth, requireRole(ROLES.ADMIN));

  router.get("/", validateRequest(listOperatorsQuerySchema), async (req, res, next) => {
    try {
      const operators = await listOperatorsAdmin(db, req.validated.query);
      res.status(200).json({ ok: true, operators });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", validateRequest(adminCreateOperatorSchema), async (req, res, next) => {
    try {
      const operator = await createOperatorDirectly(
        db,
        client,
        auth,
        req.validated.body,
        req.user,
        {
          userId: req.user.id,
          role: req.user.role,
          ipAddress: req.ip,
          requestId: req.requestId,
        }
      );
      res.status(201).json({ ok: true, operator });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    "/:operatorId/approve",
    validateRequest(operatorIdParamsSchema),
    async (req, res, next) => {
      try {
        const operator = await approveOperator(
          db,
          client,
          req.validated.params.operatorId,
          req.user,
          {
            userId: req.user.id,
            role: req.user.role,
            ipAddress: req.ip,
            requestId: req.requestId,
          }
        );
        res.status(200).json({ ok: true, operator });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    "/:operatorId/suspend",
    validateRequest(operatorIdParamsSchema),
    async (req, res, next) => {
      try {
        const operator = await suspendOperator(
          db,
          client,
          req.validated.params.operatorId,
          req.user,
          {
            userId: req.user.id,
            role: req.user.role,
            ipAddress: req.ip,
            requestId: req.requestId,
          }
        );
        res.status(200).json({ ok: true, operator });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
