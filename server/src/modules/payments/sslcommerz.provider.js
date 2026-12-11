import SSLCommerzPayment from "sslcommerz-lts";
import { AppError } from "../../middlewares/errorHandler.js";

const DEFAULT_GATEWAY_TIMEOUT_MS = 8000;

function toLocalBdPhone(phone) {
  const raw = String(phone || "").trim();
  if (/^\+8801[3-9]\d{8}$/.test(raw)) {
    return raw.slice(3);
  }
  return raw || "01700000000";
}

function normalizeGatewayNetworkError(err, baseUrl) {
  if (err instanceof AppError) return err;
  const code = err?.code || err?.cause?.code || "";
  const msg = String(err?.message || "");
  if (
    err?.name === "TimeoutError" ||
    err?.name === "AbortError" ||
    code === "ETIMEDOUT" ||
    code === "UND_ERR_CONNECT_TIMEOUT" ||
    /timed?\s*out/i.test(msg)
  ) {
    return new AppError(
      `SSLCommerz gateway (${baseUrl}) did not respond in time. Please try again in a moment.`,
      {
        statusCode: 504,
        code: "PAYMENT_GATEWAY_TIMEOUT",
      }
    );
  }
  return new AppError(
    `Unable to connect to SSLCommerz gateway (${baseUrl}): ${code || msg || "network error"}`,
    {
      statusCode: 502,
      code: "PAYMENT_GATEWAY_UNREACHABLE",
    }
  );
}

/**
 * SSLCommerz v4 Payment Gateway Adapter compliant with official SSLCommerz docs
 * (`non-physical-goods`, `x-www-form-urlencoded` v4 init, `GET` validation API, and strict timeout).
 * Supports injecting a custom `env.sslcommerzClient` stub for automated tests.
 */
export class SslCommerzPaymentProvider {
  constructor(env = {}) {
    this.env = env;
    this.storeId = env.sslcommerzStoreId || "";
    this.storePassword = env.sslcommerzStorePassword || "";
    this.isLive = env.sslcommerzIsLive === true;
    this.baseUrl = this.isLive
      ? "https://securepay.sslcommerz.com"
      : "https://sandbox.sslcommerz.com";
    this.timeoutMs = Number(env.sslcommerzTimeoutMs || DEFAULT_GATEWAY_TIMEOUT_MS);
    this.injectedClient = env.sslcommerzClient || null;
    this.ltsClient = new SSLCommerzPayment(this.storeId, this.storePassword, this.isLive);
  }

  /**
   * Step 1 — Initiate SSLCommerz v4 hosted checkout session and return `GatewayPageURL`.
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
    const customerName = booking.contactName || user?.name || "BusKhujo Passenger";
    const customerPhone = toLocalBdPhone(booking.contactPhone || user?.phone);

    // Official SSLCommerz v4 required + non-physical-goods fields
    const payload = {
      store_id: this.storeId,
      store_passwd: this.storePassword,
      total_amount: Number(booking.totalAmountBdt),
      currency: booking.currency || "BDT",
      tran_id: transactionRef,
      success_url: callbackUrls.successUrl,
      fail_url: callbackUrls.failUrl,
      cancel_url: callbackUrls.cancelUrl,
      ipn_url: callbackUrls.ipnUrl,
      emi_option: 0,
      shipping_method: "NO",
      num_of_item: Number(booking.seatCount || 1),
      product_name: `BusKhujo Ticket: ${origin} to ${destination} (${seatList})`.slice(0, 250),
      product_category: "Travel & Bus Ticketing",
      product_profile: "non-physical-goods",
      cus_name: customerName,
      cus_email: user?.email || "passenger@buskhujo.local",
      cus_add1: "Dhaka",
      cus_add2: "Dhaka",
      cus_city: "Dhaka",
      cus_state: "Dhaka",
      cus_postcode: "1000",
      cus_country: "Bangladesh",
      cus_phone: customerPhone,
      cus_fax: customerPhone,
      ship_name: customerName,
      ship_add1: "Dhaka",
      ship_add2: "Dhaka",
      ship_city: "Dhaka",
      ship_state: "Dhaka",
      ship_postcode: "1000",
      ship_country: "Bangladesh",
      value_a: String(booking._id ?? booking.id),
      value_b: String(booking.userId),
    };

    let apiResponse;
    try {
      if (this.injectedClient) {
        apiResponse = await this.injectedClient.init(payload);
      } else {
        const formBody = new URLSearchParams();
        for (const [key, val] of Object.entries(payload)) {
          if (val !== undefined && val !== null && val !== "") {
            formBody.append(key, String(val));
          }
        }
        const response = await fetch(`${this.baseUrl}/gwprocess/v4/api.php`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: formBody.toString(),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        apiResponse = await response.json();
      }
    } catch (err) {
      throw normalizeGatewayNetworkError(err, this.baseUrl);
    }

    if (!apiResponse || apiResponse.status !== "SUCCESS" || !apiResponse.GatewayPageURL) {
      if (apiResponse?.code === "ETIMEDOUT" || apiResponse instanceof Error) {
        throw normalizeGatewayNetworkError(apiResponse, this.baseUrl);
      }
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
   * Step 2 — Server-to-server GET validation via `/validator/api/validationserverAPI.php`.
   * Note: bypasses `sslcommerz-lts` v1.2.0 `fetch.js` which hardcodes `POST` on validate calls.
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

    let validationRes;
    try {
      if (this.injectedClient) {
        validationRes = await this.injectedClient.validate({ val_id: valId });
      } else {
        const params = new URLSearchParams({
          val_id: valId,
          store_id: this.storeId,
          store_passwd: this.storePassword,
          v: "1",
          format: "json",
        });
        const response = await fetch(
          `${this.baseUrl}/validator/api/validationserverAPI.php?${params.toString()}`,
          {
            method: "GET",
            signal: AbortSignal.timeout(this.timeoutMs),
          }
        );
        validationRes = await response.json();
      }
    } catch (err) {
      throw normalizeGatewayNetworkError(err, this.baseUrl);
    }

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
   * Step 3 — Normalize IPN or browser POST/GET callback payload fields.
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
