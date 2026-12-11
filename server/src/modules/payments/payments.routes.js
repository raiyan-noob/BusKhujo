import express from "express";
import { ROLES } from "../../config/constants.js";
import { v, validateRequest } from "../../middlewares/validate.js";
import {
  confirmBookingPayment,
  failBookingPayment,
  findPaymentRecord,
  initiateBookingPayment,
} from "./paymentConfirm.service.js";
import { getPaymentProvider } from "./paymentProvider.js";

const initiatePaymentSchema = {
  body: v.object({
    bookingId: v.objectId(),
    locale: v.enum(["en", "bn"], { required: false, defaultValue: "en" }),
  }),
};

function resolveAppOrigin(req, env) {
  const allowedOrigins = Array.isArray(env?.corsOrigins) ? env.corsOrigins : [];
  const reqOrigin = typeof req.headers?.origin === "string" ? req.headers.origin.replace(/\/$/, "") : "";
  if (reqOrigin && allowedOrigins.includes(reqOrigin)) {
    return reqOrigin;
  }
  const primaryFrontend = (allowedOrigins[0] || "").replace(/\/$/, "");
  if (primaryFrontend.startsWith("http")) {
    return primaryFrontend;
  }
  const configuredAuthOrigin = (env?.betterAuthUrl || "").replace(/\/$/, "");
  if (configuredAuthOrigin.startsWith("http")) {
    return configuredAuthOrigin;
  }
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.headers["x-forwarded-host"] || req.get("host") || "localhost:3000";
  return `${proto}://${host}`.replace(/\/$/, "");
}

/**
 * Payment routes backed by SSLCommerz (`sslcommerz-lts`) + ACID MongoDB confirmation (`TASK-015`).
 *
 * @param {{
 *   db: import("mongodb").Db,
 *   client: import("mongodb").MongoClient,
 *   env: ReturnType<import("../../config/env.js").loadEnv>,
 *   requireAuth: import("express").RequestHandler,
 *   requireRole?: (...roles: string[]) => import("express").RequestHandler,
 * }} deps
 */
export function createPaymentsRouter({ db, client, env, requireAuth, requireRole }) {
  const router = express.Router();
  const requirePassenger = requireRole
    ? requireRole(ROLES.PASSENGER)
    : (_req, _res, next) => next();

  router.post(
    "/initiate",
    requireAuth,
    requirePassenger,
    validateRequest(initiatePaymentSchema),
    async (req, res, next) => {
      try {
        const appOrigin = resolveAppOrigin(req, env);
        const result = await initiateBookingPayment({
          db,
          client,
          env,
          bookingId: req.validated.body.bookingId,
          user: req.user,
          callbackBaseUrl: `${appOrigin}/api/v1/payments/sslcommerz`,
          actorCtx: {
            userId: req.user.id,
            role: req.user.role,
            ipAddress: req.ip,
            requestId: req.requestId,
          },
        });
        res.status(200).json({ ok: true, ...result });
      } catch (err) {
        next(err);
      }
    }
  );

  async function handleIpn(req, res, next) {
    try {
      const provider = getPaymentProvider(env);
      const parsed = provider.parseCallbackPayload(req.body, req.query);
      if (!parsed.tranId) {
        return res.status(400).json({
          ok: false,
          error: { code: "INVALID_CALLBACK", message: "Missing tran_id in IPN payload" },
        });
      }

      const payment = await findPaymentRecord({
        db,
        transactionRef: parsed.tranId,
        bookingId: parsed.bookingId,
      });
      if (!payment) {
        return res.status(404).json({
          ok: false,
          error: { code: "PAYMENT_NOT_FOUND", message: "Payment record not found" },
        });
      }

      if (parsed.status === "FAILED" || parsed.status === "CANCELLED" || parsed.status === "EXPIRED") {
        await failBookingPayment({
          db,
          client,
          transactionRef: payment.transactionRef,
          targetStatus: "FAILED",
          releaseSeats: parsed.status !== "CANCELLED",
          rawPayload: req.body || req.query,
          actorCtx: { role: "SYSTEM", ipAddress: req.ip, requestId: req.requestId },
        });
        return res.status(200).json({ ok: true, status: parsed.status });
      }

      const verified = await provider.validatePayment({
        transactionRef: payment.transactionRef,
        valId: parsed.valId,
        expectedAmountBdt: payment.amountBdt,
      });

      const outcome = await confirmBookingPayment({
        db,
        client,
        transactionRef: payment.transactionRef,
        gatewayValId: verified.gatewayValId,
        amountBdt: payment.amountBdt,
        rawPayload: verified.rawPayload,
        actorCtx: { role: "SYSTEM", ipAddress: req.ip, requestId: req.requestId },
      });

      return res.status(200).json({ ok: true, ...outcome });
    } catch (err) {
      next(err);
    }
  }

  async function handleSuccessRedirect(req, res) {
    const appOrigin = resolveAppOrigin(req, env);
    let fallbackBookingId = req.query?.bookingId || req.body?.value_a || "";

    try {
      const provider = getPaymentProvider(env);
      const parsed = provider.parseCallbackPayload(req.body, req.query);
      fallbackBookingId = parsed.bookingId || fallbackBookingId;

      const payment = await findPaymentRecord({
        db,
        transactionRef: parsed.tranId,
        bookingId: fallbackBookingId,
      });
      if (!payment) {
        return res.redirect(
          303,
          fallbackBookingId
            ? `${appOrigin}/checkout/${encodeURIComponent(fallbackBookingId)}/pay?status=failed`
            : `${appOrigin}/dashboard`
        );
      }

      fallbackBookingId = String(payment.bookingId);
      const verified = await provider.validatePayment({
        transactionRef: payment.transactionRef,
        valId: parsed.valId,
        expectedAmountBdt: payment.amountBdt,
      });

      const outcome = await confirmBookingPayment({
        db,
        client,
        transactionRef: payment.transactionRef,
        gatewayValId: verified.gatewayValId,
        amountBdt: payment.amountBdt,
        rawPayload: verified.rawPayload,
        actorCtx: { role: "SYSTEM", ipAddress: req.ip, requestId: req.requestId },
      });

      if (outcome.conflict) {
        return res.redirect(
          303,
          `${appOrigin}/checkout/${encodeURIComponent(outcome.bookingId)}/pay?status=conflict`
        );
      }

      return res.redirect(
        303,
        `${appOrigin}/tickets/${encodeURIComponent(outcome.bookingId)}?payment=success`
      );
    } catch {
      return res.redirect(
        303,
        fallbackBookingId
          ? `${appOrigin}/checkout/${encodeURIComponent(fallbackBookingId)}/pay?status=failed`
          : `${appOrigin}/dashboard`
      );
    }
  }

  async function handleFailOrCancelRedirect(req, res, { statusQuery, releaseSeats }) {
    const appOrigin = resolveAppOrigin(req, env);
    let fallbackBookingId = String(req.query?.bookingId || req.body?.value_a || "").trim();
    const tranId = String(req.body?.tran_id || req.query?.tran_id || "").trim();

    try {
      const payment = await findPaymentRecord({
        db,
        transactionRef: tranId,
        bookingId: fallbackBookingId,
      });

      if (payment) {
        fallbackBookingId = String(payment.bookingId);
        const failRes = await failBookingPayment({
          db,
          client,
          transactionRef: payment.transactionRef,
          targetStatus: "FAILED",
          releaseSeats,
          rawPayload: Object.keys(req.body || {}).length ? req.body : req.query,
          actorCtx: { role: "SYSTEM", ipAddress: req.ip, requestId: req.requestId },
        });
        if (failRes?.alreadyPaid) {
          return res.redirect(
            303,
            `${appOrigin}/tickets/${encodeURIComponent(fallbackBookingId)}?payment=success`
          );
        }
      }
    } catch {
      // Redirect passenger cleanly back to checkout pay screen on callback errors
    }

    return res.redirect(
      303,
      fallbackBookingId
        ? `${appOrigin}/checkout/${encodeURIComponent(fallbackBookingId)}/pay?status=${statusQuery}`
        : `${appOrigin}/dashboard`
    );
  }

  router.all("/sslcommerz/ipn", handleIpn);
  router.all("/sslcommerz/success", handleSuccessRedirect);
  router.all("/sslcommerz/fail", (req, res) =>
    handleFailOrCancelRedirect(req, res, { statusQuery: "failed", releaseSeats: true })
  );
  router.all("/sslcommerz/cancel", (req, res) =>
    handleFailOrCancelRedirect(req, res, { statusQuery: "cancelled", releaseSeats: false })
  );

  return router;
}
