import express from "express";
import { ROLES } from "../../config/constants.js";
import { v, validateRequest } from "../../middlewares/validate.js";
import {
  getAdminAnalytics,
  listAdminBookings,
  listAdminConflicts,
  listAdminUsers,
  resolveAdminRefund,
  updateAdminUserStatus,
} from "./adminOversight.service.js";

const listBookingsSchema = {
  query: v.object({
    q: v.string({ required: false, max: 64 }),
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

const listConflictsSchema = {
  query: v.object({
    status: v.enum(["PENDING", "PROCESSING", "COMPLETED", "REJECTED"], { required: false }),
  }),
};

const resolveRefundSchema = {
  params: v.object({ refundId: v.objectId() }),
  body: v.object({
    status: v.enum(["COMPLETED", "REJECTED"], { required: false, defaultValue: "COMPLETED" }),
    resolutionRef: v.string({ min: 2, max: 120 }),
    resolutionNotes: v.string({ required: false, nullable: true, max: 500 }),
  }),
};

const listUsersSchema = {
  query: v.object({
    q: v.string({ required: false, max: 64 }),
    role: v.enum(["PASSENGER", "OPERATOR", "ADMIN"], { required: false }),
    status: v.enum(["ACTIVE", "SUSPENDED"], { required: false }),
  }),
};

const updateUserStatusSchema = {
  params: v.object({ userId: v.string({ min: 4, max: 64 }) }),
  body: v.object({
    status: v.enum(["ACTIVE", "SUSPENDED"]),
    reason: v.string({ required: false, nullable: true, max: 250 }),
  }),
};

/**
 * Creates `/api/v1/admin` oversight, conflict queue, user status, and analytics routes (`TASK-021`).
 */
export function createAdminOversightRouter({ db, client, requireAuth, requireRole }) {
  const router = express.Router();

  router.use(requireAuth, requireRole(ROLES.ADMIN));

  router.get("/bookings", validateRequest(listBookingsSchema), async (req, res, next) => {
    try {
      const bookings = await listAdminBookings(db, req.validated.query);
      res.status(200).json({ ok: true, bookings });
    } catch (err) {
      next(err);
    }
  });

  router.get("/conflicts", validateRequest(listConflictsSchema), async (req, res, next) => {
    try {
      const conflicts = await listAdminConflicts(db, req.validated.query);
      res.status(200).json({ ok: true, conflicts });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    "/refunds/:refundId/resolve",
    validateRequest(resolveRefundSchema),
    async (req, res, next) => {
      try {
        const refund = await resolveAdminRefund(
          db,
          client,
          req.validated.params.refundId,
          req.validated.body,
          req.user,
          {
            userId: req.user.id,
            role: req.user.role,
            ipAddress: req.ip,
            requestId: req.requestId,
          }
        );
        res.status(200).json({ ok: true, refund });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get("/users", validateRequest(listUsersSchema), async (req, res, next) => {
    try {
      const users = await listAdminUsers(db, req.validated.query);
      res.status(200).json({ ok: true, users });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    "/users/:userId/status",
    validateRequest(updateUserStatusSchema),
    async (req, res, next) => {
      try {
        const user = await updateAdminUserStatus(
          db,
          client,
          req.validated.params.userId,
          req.validated.body,
          req.user,
          {
            userId: req.user.id,
            role: req.user.role,
            ipAddress: req.ip,
            requestId: req.requestId,
          }
        );
        res.status(200).json({ ok: true, user });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get("/analytics", async (_req, res, next) => {
    try {
      const analytics = await getAdminAnalytics(db);
      res.status(200).json({ ok: true, ...analytics });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
