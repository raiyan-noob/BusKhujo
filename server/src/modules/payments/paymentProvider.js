import { AppError } from "../../middlewares/errorHandler.js";
import { SslCommerzPaymentProvider } from "./sslcommerz.provider.js";

/**
 * PaymentProvider abstraction (`TASK-015` scaffold).
 *
 * All gateway adapters must implement:
 * - `initiateSession({ booking, user, callbackUrls })` -> returns `{ transactionRef, gatewayUrl, rawPayload }`
 * - `validatePayment({ transactionRef, valId, expectedAmountBdt })` -> verifies server-to-server capture
 * - `parseCallbackPayload(body)` -> normalizes gateway callback fields
 */
export function getPaymentProvider(env) {
  // TODO(MANUAL-SSLCOMMERZ): When you are ready to integrate SSLCommerz:
  // 1. Add SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD, SSLCOMMERZ_IS_LIVE to `server/src/config/env.js`.
  // 2. Complete the methods in `server/src/modules/payments/sslcommerz.provider.js`.
  // 3. Return `new SslCommerzPaymentProvider(env)` below when `env.paymentProvider === "SSLCOMMERZ"`.
  if (env?.paymentProvider === "SSLCOMMERZ") {
    return new SslCommerzPaymentProvider(env);
  }

  throw new AppError(
    "Payment gateway integration is not implemented yet. Complete manual SSLCommerz setup in server/src/modules/payments/.",
    {
      statusCode: 501,
      code: "SSLCOMMERZ_NOT_IMPLEMENTED",
    }
  );
}
