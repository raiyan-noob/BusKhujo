import { AppError } from "../../middlewares/errorHandler.js";

/**
 * Manual SSLCommerz Payment Gateway Adapter (`TASK-015` / `TASK-024` Placeholder).
 *
 * Intentionally unimplemented so SSLCommerz credentials, session initiation,
 * IPN webhook parsing, and server-to-server `val_id` validation can be wired manually.
 */
export class SslCommerzPaymentProvider {
  constructor(env = {}) {
    this.env = env;
    // TODO(MANUAL-SSLCOMMERZ): Load SSLCommerz credentials from `env`:
    // this.storeId = env.sslcommerzStoreId;
    // this.storePassword = env.sslcommerzStorePassword;
    // this.isLive = env.sslcommerzIsLive === true;
    // this.baseUrl = this.isLive
    //   ? "https://securepay.sslcommerz.com"
    //   : "https://sandbox.sslcommerz.com";
  }

  /**
   * TODO(MANUAL-SSLCOMMERZ) Step 1 — Initiate SSLCommerz Hosted Checkout Session:
   * - Generate unique `tran_id` (`BKPAY-...`) and save an `INITIATED` document in `payments` first.
   * - POST form-urlencoded or multipart payload to `${this.baseUrl}/gwprocess/v4/api.php` with:
   *   `store_id`, `store_passwd`, `total_amount` (booking.totalAmountBdt), `currency: "BDT"`,
   *   `tran_id`, `success_url`, `fail_url`, `cancel_url`, `ipn_url`,
   *   `cus_name`, `cus_email`, `cus_phone`, `cus_add1`, `cus_city`, `cus_country: "Bangladesh"`,
   *   `shipping_method: "NO"`, `product_name: "Intercity Bus Ticket"`, `product_category: "Travel"`, `product_profile: "non-physical-goods"`.
   * - Check response `status === "SUCCESS"` and return `{ transactionRef: tran_id, gatewayUrl: data.GatewayPageURL }`.
   */
  async initiateSession(_context) {
    throw new AppError(
      "Manual SSLCommerz implementation required in SslCommerzPaymentProvider.initiateSession()",
      {
        statusCode: 501,
        code: "SSLCOMMERZ_NOT_IMPLEMENTED",
      }
    );
  }

  /**
   * TODO(MANUAL-SSLCOMMERZ) Step 2 — Server-to-Server Payment Validation (`val_id`):
   * - Never trust browser redirect query/body alone!
   * - Call `GET ${this.baseUrl}/validator/api/validationserverAPI.php?val_id=...&store_id=...&store_passwd=...&format=json`.
   * - Verify:
   *   1. `data.status === "VALID" || data.status === "VALIDATED"`
   *   2. `data.tran_id === expectedTransactionRef`
   *   3. `data.currency_type === "BDT"` and `Math.round(Number(data.amount)) === expectedAmountBdt`
   * - Return `{ verified: true, gatewayValId: data.val_id, cardType: data.card_type, rawPayload: data }`.
   */
  async validatePayment(_context) {
    throw new AppError(
      "Manual SSLCommerz implementation required in SslCommerzPaymentProvider.validatePayment()",
      {
        statusCode: 501,
        code: "SSLCOMMERZ_NOT_IMPLEMENTED",
      }
    );
  }

  /**
   * TODO(MANUAL-SSLCOMMERZ) Step 3 — Parse & Verify IPN Callback Payload:
   * - Verify `verify_sign` / `verify_key` (or rely strictly on server-to-server `validatePayment(val_id)`).
   * - Extract `{ tranId: body.tran_id, valId: body.val_id, status: body.status, amount: body.amount }`.
   */
  parseCallbackPayload(_body) {
    throw new AppError(
      "Manual SSLCommerz implementation required in SslCommerzPaymentProvider.parseCallbackPayload()",
      {
        statusCode: 501,
        code: "SSLCOMMERZ_NOT_IMPLEMENTED",
      }
    );
  }
}
