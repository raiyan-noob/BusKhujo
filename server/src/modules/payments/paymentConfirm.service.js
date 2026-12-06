import { AppError } from "../../middlewares/errorHandler.js";

/**
 * Transactional Booking Confirmation & Payment Reconciliation Scaffold (`TASK-015`).
 *
 * TODO(MANUAL-SSLCOMMERZ): Once SSLCommerz callback/IPN & `validatePayment` are implemented,
 * complete and invoke these helpers inside `withTransaction(client, async (session) => ...)`:
 *
 * 1. `confirmBookingPayment({ db, client, transactionRef, gatewayValId, amountBdt, rawPayload })`:
 *    - Look up `payments` by `transactionRef`. If already `PAID`, return existing `CONFIRMED` booking idempotently.
 *    - Check `bookings`:
 *      - If `status === "PENDING_PAYMENT"` and `holdExpiresAt > now`:
 *        - Generate unique `pnrCode = generatePnr()` and 6-char `verificationCode`.
 *        - Update `payments` -> `{ status: "PAID", gatewayValId, paidAt: now, rawPayload }`.
 *        - Update `bookings` -> `{ status: "CONFIRMED", pnrCode, verificationCode }`.
 *        - Update `trip_seat_inventory` (`activeBookingId: booking._id, status: "LOCKED"`) -> `{ status: "BOOKED", lockExpiresAt: null }`.
 *        - Insert `notifications` (`IN_APP`, bilingual EN/BN) and `audit_logs` (`BOOKING_CONFIRMED`).
 *      - If hold expired / seat was reclaimed (`EXPIRED` or `isActiveSeatClaim: false` or seat no longer owned):
 *        - Never double-book! Set `payments.status = "PAID_CONFLICT"`, `bookings.status = "EXPIRED_PAYMENT_CONFLICT"`.
 *        - Insert a `PENDING` document in `refunds` (`reason: "EXPIRED_PAYMENT_CONFLICT"`) for Admin review.
 *        - Write critical `audit_logs` entry (`PAYMENT_EXPIRED_CONFLICT`).
 *
 * 2. `failBookingPayment({ db, client, transactionRef, reason, rawPayload })`:
 *    - Update `payments` (`INITIATED`) -> `FAILED` (or `EXPIRED`).
 *    - If booking is `PENDING_PAYMENT`, set `bookings.status = "FAILED"`,
 *      `booking_passengers.isActiveSeatClaim = false`, and release `trip_seat_inventory` rows back to `AVAILABLE`.
 */
export async function confirmBookingPayment() {
  throw new AppError(
    "confirmBookingPayment is awaiting manual SSLCommerz integration in server/src/modules/payments/paymentConfirm.service.js",
    {
      statusCode: 501,
      code: "SSLCOMMERZ_NOT_IMPLEMENTED",
    }
  );
}

export async function failBookingPayment() {
  throw new AppError(
    "failBookingPayment is awaiting manual SSLCommerz integration in server/src/modules/payments/paymentConfirm.service.js",
    {
      statusCode: 501,
      code: "SSLCOMMERZ_NOT_IMPLEMENTED",
    }
  );
}
