import SSLCommerzPayment from "sslcommerz-lts";
import { AppError } from "../../middlewares/errorHandler.js";

/**
 * Production & Sandbox SSLCommerz Payment Gateway Adapter backed by `sslcommerz-lts`.
 */
export class SslCommerzPaymentProvider {
  constructor(env = {}) {
    this.env = env;
    this.storeId = env.sslcommerzStoreId || "";
    this.storePassword = env.sslcommerzStorePassword || "";
    this.isLive = env.sslcommerzIsLive === true;
    this.client =
      env.sslcommerzClient ||
      new SSLCommerzPayment(this.storeId, this.storePassword, this.isLive);
  }

  /**
   * Step 1 — Initiate an SSLCommerz hosted payment session and return `GatewayPageURL`.
   *
   * @param {{
   *   booking: Record<string, any>,
   *   user?: Record<string, any>,
   *   transactionRef: string,
   *   callbackUrls: { successUrl: string, failUrl: string, cancelUrl: string, ipnUrl: string },
   * }} context
   */
  async initiateSession({ booking, user = null, transactionRef, callbackUrls }) {
    const origin = booking?.tripSnapshot?.originNameEn || "Bangladesh";
    const destination = booking?.tripSnapshot?.destinationNameEn || "Bangladesh";
    const seatList = Array.isArray(booking?.tripSnapshot?.seatCodes)
      ? booking.tripSnapshot.seatCodes.join(", ")
      : "Seat";

    const payload = {
      total_amount: Number(booking.totalAmountBdt),
      currency: booking.currency || "BDT",
      tran_id: transactionRef,
      success_url: callbackUrls.successUrl,
      fail_url: callbackUrls.failUrl,
      cancel_url: callbackUrls.cancelUrl,
      ipn_url: callbackUrls.ipnUrl,
      shipping_method: "NO",
      num_of_item: Number(booking.seatCount || 1),
      product_name: `BusKhujo Ticket: ${origin} to ${destination} (${seatList})`.slice(0, 250),
      product_category: "Travel & Bus Ticketing",
      product_profile: "non-physical-goods",
      cus_name: booking.contactName || user?.name || "BusKhujo Passenger",
      cus_email: user?.email || "passenger@buskhujo.local",
      cus_add1: "Dhaka",
      cus_add2: "Dhaka",
      cus_city: "Dhaka",
      cus_state: "Dhaka",
      cus_postcode: "1000",
      cus_country: "Bangladesh",
      cus_phone: booking.contactPhone || user?.phone || "+8801700000000",
      cus_fax: booking.contactPhone || user?.phone || "+8801700000000",
      value_a: String(booking._id ?? booking.id),
      value_b: String(booking.userId),
    };

    const apiResponse = await this.client.init(payload);
    if (!apiResponse || apiResponse.status !== "SUCCESS" || !apiResponse.GatewayPageURL) {
      throw new AppError(
        apiResponse?.failedreason || "Unable to initiate SSLCommerz payment session.",
        {
          statusCode: 502,
          code: "PAYMENT_GATEWAY_ERROR",
        }
      );
    }

    return {
      transactionRef,
      gatewayUrl: apiResponse.GatewayPageURL,
      sessionKey: apiResponse.sessionkey || null,
      rawPayload: apiResponse,
    };
  }

  /**
   * Step 2 — Perform server-to-server validation using `val_id` and match amount/currency/tran_id.
   *
   * @param {{ transactionRef: string, valId: string, expectedAmountBdt: number }} context
   */
  async validatePayment({ transactionRef, valId, expectedAmountBdt }) {
    if (!valId || typeof valId !== "string") {
      throw new AppError("Missing SSLCommerz validation token (val_id)", {
        statusCode: 400,
        code: "PAYMENT_VALIDATION_FAILED",
      });
    }

    const validationRes = await this.client.validate({ val_id: valId });
    const status = String(validationRes?.status || "").toUpperCase();
    const isValidStatus = status === "VALID" || status === "VALIDATED";
    const matchesTranId = validationRes?.tran_id === transactionRef;
    const currencyType = String(validationRes?.currency_type || "BDT").toUpperCase();
    const paidAmount = Math.round(Number(validationRes?.amount ?? NaN));

    if (
      !isValidStatus ||
      !matchesTranId ||
      currencyType !== "BDT" ||
      !Number.isFinite(paidAmount) ||
      paidAmount !== Math.round(Number(expectedAmountBdt))
    ) {
      throw new AppError("SSLCommerz transaction verification mismatch", {
        statusCode: 400,
        code: "PAYMENT_VALIDATION_FAILED",
        details: {
          status,
          tranIdMatched: matchesTranId,
          currencyType,
        },
      });
    }

    return {
      verified: true,
      gatewayValId: String(validationRes.val_id || valId),
      cardType: validationRes.card_type || null,
      rawPayload: validationRes,
    };
  }

  /**
   * Step 3 — Normalize IPN or browser POST callback payload fields.
   *
   * @param {Record<string, unknown>} body
   * @param {Record<string, unknown>} [query]
   */
  parseCallbackPayload(body = {}, query = {}) {
    const src = body && Object.keys(body).length > 0 ? body : query || {};
    const tranId = String(src.tran_id || query?.tran_id || "").trim();
    const valId = String(src.val_id || query?.val_id || "").trim();
    const status = String(src.status || query?.status || "").trim().toUpperCase();
    const bookingId = String(src.value_a || query?.bookingId || "").trim() || null;
    const parsedAmount = Number(src.amount);

    return {
      tranId,
      valId,
      status,
      amount: Number.isFinite(parsedAmount) ? Math.round(parsedAmount) : null,
      bookingId,
    };
  }
}
