import { SslCommerzPaymentProvider } from "./sslcommerz.provider.js";
import { AppError } from "../../middlewares/errorHandler.js";

/**
 * PaymentProvider factory (`TASK-015` / `TASK-024`).
 *
 * Uses `SslCommerzPaymentProvider` whenever `PAYMENT_PROVIDER=SSLCOMMERZ` is active
 * (or when store credentials are configured outside `test` mode).
 */
export function getPaymentProvider(env) {
  const hasStoreCredentials = Boolean(env?.sslcommerzStoreId && env?.sslcommerzStorePassword);
  const sslEnabled =
    env?.paymentProvider === "SSLCOMMERZ" ||
    (env?.nodeEnv !== "test" && hasStoreCredentials);

  if (sslEnabled) {
    if (!hasStoreCredentials && !env?.sslcommerzClient) {
      throw new AppError(
        "SSLCommerz store credentials (SSLCOMMERZ_STORE_ID & SSLCOMMERZ_STORE_PASS) are missing.",
        {
          statusCode: 500,
          code: "PAYMENT_CONFIG_ERROR",
        }
      );
    }
    return new SslCommerzPaymentProvider(env);
  }

  throw new AppError(
    "Payment gateway integration is not active for SANDBOX mode without SSLCommerz credentials.",
    {
      statusCode: 501,
      code: "SSLCOMMERZ_NOT_IMPLEMENTED",
    }
  );
}
