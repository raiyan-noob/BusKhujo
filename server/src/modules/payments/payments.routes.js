import express from "express";
import { v, validateRequest } from "../../middlewares/validate.js";
import { getPaymentProvider } from "./paymentProvider.js";

const initiatePaymentSchema = {
  body: v.object({
    bookingId: v.objectId(),
    locale: v.enum(["en", "bn"], { required: false, defaultValue: "en" }),
  }),
};

/**
 * Payment routes scaffold (`TASK-015` — Manual SSLCommerz Integration Pending).
 *
 * TODO(MANUAL-SSLCOMMERZ): Implement each route below after configuring SSLCommerz credentials:
 * - `POST /api/v1/payments/initiate` (authenticated booking owner) -> creates `payments` (`INITIATED`)
 *   and calls `provider.initiateSession(...)`, returning `{ ok: true, gatewayUrl, transactionRef }`.
 * - `POST /api/v1/payments/sslcommerz/ipn` (public webhook, no user cookie) -> validates `val_id`
 *   server-to-server via `provider.validatePayment(...)`, then runs `confirmBookingPayment` or `failBookingPayment`.
 * - `POST /api/v1/payments/sslcommerz/success` -> SSLCommerz browser POST callback -> validates `val_id`,
 *   runs `confirmBookingPayment`, and redirects user to `${APP_ORIGIN}/tickets/${bookingId}`.
 * - `POST /api/v1/payments/sslcommerz/fail` -> marks failed/releases seats and redirects to `/checkout/${bookingId}/pay?status=failed`.
 * - `POST /api/v1/payments/sslcommerz/cancel` -> redirects user back to `/checkout/${bookingId}/pay?status=cancelled`.
 *
 * @param {{ env: ReturnType<import("../../config/env.js").loadEnv>, requireAuth: import("express").RequestHandler }} deps
 */
export function createPaymentsRouter({ env, requireAuth }) {
  const router = express.Router();

  router.post(
    "/initiate",
    requireAuth,
    validateRequest(initiatePaymentSchema),
    async (_req, res, next) => {
      try {
        // TODO(MANUAL-SSLCOMMERZ): Verify booking ownership & active hold before calling `provider.initiateSession(...)`.
        const provider = getPaymentProvider(env);
        const sessionData = await provider.initiateSession({});
        res.status(200).json({ ok: true, ...sessionData });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post("/sslcommerz/ipn", async (_req, res) => {
    // TODO(MANUAL-SSLCOMMERZ): Validate IPN payload + server-to-server `val_id` check and confirm booking.
    res.status(501).json({
      ok: false,
      error: {
        code: "SSLCOMMERZ_NOT_IMPLEMENTED",
        message: "Manual SSLCommerz IPN handler not implemented yet.",
      },
    });
  });

  router.post("/sslcommerz/success", async (_req, res) => {
    // TODO(MANUAL-SSLCOMMERZ): Validate `val_id`, confirm booking idempotently, and redirect to `/tickets/:bookingId`.
    res.status(501).json({
      ok: false,
      error: {
        code: "SSLCOMMERZ_NOT_IMPLEMENTED",
        message: "Manual SSLCommerz success callback not implemented yet.",
      },
    });
  });

  router.post("/sslcommerz/fail", async (_req, res) => {
    // TODO(MANUAL-SSLCOMMERZ): Release payment/seats via failBookingPayment and redirect to `/checkout/:bookingId/pay?status=failed`.
    res.status(501).json({
      ok: false,
      error: {
        code: "SSLCOMMERZ_NOT_IMPLEMENTED",
        message: "Manual SSLCommerz fail callback not implemented yet.",
      },
    });
  });

  router.post("/sslcommerz/cancel", async (_req, res) => {
    // TODO(MANUAL-SSLCOMMERZ): Redirect user back to `/checkout/:bookingId/pay?status=cancelled`.
    res.status(501).json({
      ok: false,
      error: {
        code: "SSLCOMMERZ_NOT_IMPLEMENTED",
        message: "Manual SSLCommerz cancel callback not implemented yet.",
      },
    });
  });

  return router;
}
