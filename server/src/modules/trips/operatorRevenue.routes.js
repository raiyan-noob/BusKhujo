import express from "express";
import { v, validateRequest } from "../../middlewares/validate.js";
import { getOperatorRevenue } from "./operatorRevenue.service.js";

const revenueQuerySchema = {
  query: v.object({
    fromDate: v.isoDate({ required: false }),
    toDate: v.isoDate({ required: false }),
  }),
};

/**
 * Creates `/api/v1/operator/revenue` route protected by `requireAuth` + `requireApprovedOperator`.
 */
export function createOperatorRevenueRouter({ db, requireAuth, requireApprovedOperator }) {
  const router = express.Router();

  router.use(requireAuth, requireApprovedOperator);

  router.get("/", validateRequest(revenueQuerySchema), async (req, res, next) => {
    try {
      const report = await getOperatorRevenue(db, req.operator._id, req.validated.query);
      res.status(200).json({ ok: true, ...report });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
