import crypto from "node:crypto";
import { ObjectId } from "mongodb";
import { withTransaction } from "../../db/client.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { generatePnr } from "../../utils/pnr.js";
import { getPaymentProvider } from "./paymentProvider.js";

function toBookingObjectId(bookingId) {
  if (!ObjectId.isValid(String(bookingId || ""))) {
    throw new AppError("Invalid booking id", { statusCode: 400, code: "VALIDATION_ERROR" });
  }
  return new ObjectId(String(bookingId));
}

function generateTransactionRef() {
  return `BKPAY-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function generateVerificationCode() {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

/**
 * Initiates an SSLCommerz payment session for an active passenger hold (`PENDING_PAYMENT`).
 */
export async function initiateBookingPayment({
  db,
  client,
  env,
  bookingId,
  user,
  callbackBaseUrl,
  actorCtx = {},
}) {
  const provider = getPaymentProvider(env);
  const bookingObjectId = toBookingObjectId(bookingId);
  const booking = await db.collection("bookings").findOne({ _id: bookingObjectId });

  if (!booking) {
    throw new AppError("Booking not found", { statusCode: 404, code: "BOOKING_NOT_FOUND" });
  }
  if (String(booking.userId) !== String(user.id)) {
    throw new AppError("You do not own this booking", { statusCode: 403, code: "FORBIDDEN" });
  }

  if (booking.status === "CONFIRMED") {
    return {
      alreadyConfirmed: true,
      bookingId: String(booking._id),
      redirectUrl: `/tickets/${booking._id}`,
    };
  }

  const now = new Date();
  if (booking.status !== "PENDING_PAYMENT" || new Date(booking.holdExpiresAt) <= now) {
    if (booking.status === "PENDING_PAYMENT") {
      await withTransaction(client, async (session) => {
        await db
          .collection("bookings")
          .updateOne(
            { _id: booking._id, status: "PENDING_PAYMENT" },
            { $set: { status: "EXPIRED", updatedAt: now } },
            { session }
          );
        await db
          .collection("booking_passengers")
          .updateMany(
            { bookingId: booking._id, isActiveSeatClaim: true },
            { $set: { isActiveSeatClaim: false, updatedAt: now } },
            { session }
          );
        await db
          .collection("trip_seat_inventory")
          .updateMany(
            { activeBookingId: booking._id, status: "LOCKED" },
            {
              $set: {
                status: "AVAILABLE",
                lockExpiresAt: null,
                activeBookingId: null,
                updatedAt: now,
              },
            },
            { session }
          );
      });
    }
    throw new AppError("Your 5-minute seat hold has expired. Please select seats again.", {
      statusCode: 409,
      code: "HOLD_EXPIRED",
    });
  }

  const transactionRef = generateTransactionRef();
  const paymentDoc = {
    bookingId: booking._id,
    userId: String(user.id),
    provider: "SSLCOMMERZ",
    transactionRef,
    gatewayValId: null,
    amountBdt: Number(booking.totalAmountBdt),
    currency: booking.currency || "BDT",
    status: "INITIATED",
    paidAt: null,
    rawPayload: null,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection("payments").insertOne(paymentDoc);

  const encodedBookingId = encodeURIComponent(String(booking._id));
  const encodedTranId = encodeURIComponent(transactionRef);
  const callbackUrls = {
    successUrl: `${callbackBaseUrl}/success?bookingId=${encodedBookingId}&tran_id=${encodedTranId}`,
    failUrl: `${callbackBaseUrl}/fail?bookingId=${encodedBookingId}&tran_id=${encodedTranId}`,
    cancelUrl: `${callbackBaseUrl}/cancel?bookingId=${encodedBookingId}&tran_id=${encodedTranId}`,
    ipnUrl: `${callbackBaseUrl}/ipn`,
  };

  try {
    const sessionData = await provider.initiateSession({
      booking,
      user,
      transactionRef,
      callbackUrls,
    });

    await writeAuditLog(db, {
      actorUserId: actorCtx.userId || String(user.id),
      actorRole: actorCtx.role || user.role,
      entityType: "PAYMENT",
      entityId: paymentDoc._id,
      action: "PAYMENT_INITIATED",
      afterState: {
        bookingId: String(booking._id),
        transactionRef,
        amountBdt: paymentDoc.amountBdt,
        provider: "SSLCOMMERZ",
      },
      ipAddress: actorCtx.ipAddress,
      requestId: actorCtx.requestId,
    });

    return {
      alreadyConfirmed: false,
      bookingId: String(booking._id),
      transactionRef,
      gatewayUrl: sessionData.gatewayUrl,
      sessionKey: sessionData.sessionKey,
    };
  } catch (err) {
    await db
      .collection("payments")
      .updateOne(
        { transactionRef, status: "INITIATED" },
        { $set: { status: "FAILED", updatedAt: new Date() } }
      );
    throw err;
  }
}

/**
 * Looks up payment + booking id cleanly from `transactionRef` or `bookingId`.
 */
export async function findPaymentRecord({ db, transactionRef, bookingId = null }) {
  if (transactionRef) {
    const byTran = await db.collection("payments").findOne({ transactionRef });
    if (byTran) return byTran;
  }
  if (bookingId && ObjectId.isValid(String(bookingId))) {
    return db
      .collection("payments")
      .findOne({ bookingId: new ObjectId(String(bookingId)) }, { sort: { createdAt: -1 } });
  }
  return null;
}

/**
 * Atomically confirms a validated payment (`PAID` + `CONFIRMED` + `BOOKED` + PNR + notifications),
 * or logs an `EXPIRED_PAYMENT_CONFLICT` + `refunds` entry if the hold already expired (`TC-042`).
 */
export async function confirmBookingPayment({
  db,
  client,
  transactionRef,
  gatewayValId,
  amountBdt,
  rawPayload = null,
  actorCtx = {},
}) {
  return withTransaction(client, async (session) => {
    const payment = await db
      .collection("payments")
      .findOne({ transactionRef }, { session });

    if (!payment) {
      throw new AppError("Payment transaction not found", {
        statusCode: 404,
        code: "PAYMENT_NOT_FOUND",
      });
    }

    const booking = await db
      .collection("bookings")
      .findOne({ _id: payment.bookingId }, { session });

    if (!booking) {
      throw new AppError("Booking not found for payment", {
        statusCode: 404,
        code: "BOOKING_NOT_FOUND",
      });
    }

    if (payment.status === "PAID" || payment.status === "PAID_CONFLICT") {
      return {
        idempotent: true,
        conflict: payment.status === "PAID_CONFLICT",
        bookingId: String(booking._id),
        bookingStatus: booking.status,
        pnrCode: booking.pnrCode ?? null,
      };
    }

    if (Math.round(Number(amountBdt)) !== Number(payment.amountBdt)) {
      throw new AppError("Payment amount mismatch", {
        statusCode: 400,
        code: "AMOUNT_MISMATCH",
      });
    }

    const now = new Date();
    const [activeClaims, lockedSeats] = await Promise.all([
      db
        .collection("booking_passengers")
        .find({ bookingId: booking._id, isActiveSeatClaim: true }, { session })
        .toArray(),
      db
        .collection("trip_seat_inventory")
        .find({ activeBookingId: booking._id, status: "LOCKED" }, { session })
        .toArray(),
    ]);

    const holdStillValid =
      booking.status === "PENDING_PAYMENT" &&
      new Date(booking.holdExpiresAt) > now &&
      activeClaims.length === booking.seatCount &&
      lockedSeats.length === booking.seatCount;

    if (holdStillValid) {
      const pnrCode = generatePnr(now);
      const verificationCode = generateVerificationCode();

      await db.collection("payments").updateOne(
        { _id: payment._id },
        {
          $set: {
            status: "PAID",
            gatewayValId: String(gatewayValId),
            paidAt: now,
            rawPayload,
            updatedAt: now,
          },
        },
        { session }
      );

      await db.collection("bookings").updateOne(
        { _id: booking._id, status: "PENDING_PAYMENT" },
        {
          $set: {
            status: "CONFIRMED",
            pnrCode,
            verificationCode,
            updatedAt: now,
          },
        },
        { session }
      );

      await db.collection("trip_seat_inventory").updateMany(
        { activeBookingId: booking._id, status: "LOCKED" },
        {
          $set: {
            status: "BOOKED",
            lockExpiresAt: null,
            updatedAt: now,
          },
        },
        { session }
      );

      await db.collection("notifications").insertOne(
        {
          userId: String(booking.userId),
          channel: "IN_APP",
          eventType: "BOOKING_CONFIRMED",
          titleEn: `Booking Confirmed (${pnrCode})`,
          titleBn: `টিকিট নিশ্চিত হয়েছে (${pnrCode})`,
          bodyEn: `Your BusKhujo ticket for ৳${booking.totalAmountBdt} is confirmed. Verification: ${verificationCode}.`,
          bodyBn: `আপনার ৳${booking.totalAmountBdt} মূল্যের বাসখুঁজো টিকিট নিশ্চিত হয়েছে। ভেরিফিকেশন কোড: ${verificationCode}।`,
          status: "SENT",
          createdAt: now,
          updatedAt: now,
        },
        { session }
      );

      await writeAuditLog(
        db,
        {
          actorUserId: actorCtx.userId || String(booking.userId),
          actorRole: actorCtx.role || "PASSENGER",
          entityType: "BOOKING",
          entityId: booking._id,
          action: "BOOKING_CONFIRMED",
          beforeState: { status: booking.status },
          afterState: {
            status: "CONFIRMED",
            pnrCode,
            transactionRef,
            gatewayValId: String(gatewayValId),
            amountBdt: payment.amountBdt,
          },
          ipAddress: actorCtx.ipAddress,
          requestId: actorCtx.requestId,
        },
        { session }
      );

      return {
        idempotent: false,
        conflict: false,
        bookingId: String(booking._id),
        bookingStatus: "CONFIRMED",
        pnrCode,
      };
    }

    // Hold expired / seats already reclaimed -> never double-book; open Admin refund conflict record
    await db.collection("payments").updateOne(
      { _id: payment._id },
      {
        $set: {
          status: "PAID_CONFLICT",
          gatewayValId: String(gatewayValId),
          paidAt: now,
          rawPayload,
          updatedAt: now,
        },
      },
      { session }
    );

    if (booking.status !== "CONFIRMED") {
      await db.collection("bookings").updateOne(
        { _id: booking._id },
        {
          $set: {
            status: "EXPIRED_PAYMENT_CONFLICT",
            updatedAt: now,
          },
        },
        { session }
      );
    }

    await db
      .collection("booking_passengers")
      .updateMany(
        { bookingId: booking._id, isActiveSeatClaim: true },
        { $set: { isActiveSeatClaim: false, updatedAt: now } },
        { session }
      );

    await db.collection("refunds").insertOne(
      {
        paymentId: payment._id,
        bookingId: booking._id,
        initiatedByUserId: String(booking.userId),
        amountBdt: Number(payment.amountBdt),
        reason: "EXPIRED_PAYMENT_CONFLICT",
        status: "PENDING",
        resolutionRef: null,
        resolutionNotes: null,
        resolvedByUserId: null,
        resolvedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      { session }
    );

    await db.collection("notifications").insertOne(
      {
        userId: String(booking.userId),
        channel: "IN_APP",
        eventType: "PAYMENT_EXPIRED_CONFLICT",
        titleEn: "Seat Hold Expired Before Payment Settled",
        titleBn: "পেমেন্ট সম্পন্ন হওয়ার আগেই সিট হোল্ডের মেয়াদ শেষ হয়েছে",
        bodyEn: `Payment ${transactionRef} (৳${payment.amountBdt}) has been queued for priority refund review.`,
        bodyBn: `পেমেন্ট ${transactionRef} (৳${payment.amountBdt}) রিফান্ড পর্যালোচনার জন্য তালিকাভুক্ত হয়েছে।`,
        status: "SENT",
        createdAt: now,
        updatedAt: now,
      },
      { session }
    );

    await writeAuditLog(
      db,
      {
        actorUserId: actorCtx.userId || String(booking.userId),
        actorRole: actorCtx.role || "SYSTEM",
        entityType: "PAYMENT",
        entityId: payment._id,
        action: "PAYMENT_EXPIRED_CONFLICT",
        beforeState: { bookingStatus: booking.status },
        afterState: {
          paymentStatus: "PAID_CONFLICT",
          bookingStatus: "EXPIRED_PAYMENT_CONFLICT",
          transactionRef,
          amountBdt: payment.amountBdt,
        },
        ipAddress: actorCtx.ipAddress,
        requestId: actorCtx.requestId,
      },
      { session }
    );

    return {
      idempotent: false,
      conflict: true,
      bookingId: String(booking._id),
      bookingStatus: "EXPIRED_PAYMENT_CONFLICT",
      pnrCode: null,
    };
  });
}

/**
 * Handles gateway payment failures or user-cancelled attempts atomically.
 * When `releaseSeats` is true (`FAILED`), marks `bookings` as `FAILED` and frees locked seats.
 * When `releaseSeats` is false (`CANCELLED`), marks only the payment attempt `FAILED` so the
 * passenger can retry while their 5-minute seat hold remains active.
 */
export async function failBookingPayment({
  db,
  client,
  transactionRef,
  targetStatus = "FAILED",
  releaseSeats = true,
  rawPayload = null,
  actorCtx = {},
}) {
  return withTransaction(client, async (session) => {
    const payment = await db
      .collection("payments")
      .findOne({ transactionRef }, { session });

    if (!payment) {
      return { found: false, bookingId: null };
    }

    if (payment.status === "PAID" || payment.status === "PAID_CONFLICT") {
      return {
        found: true,
        alreadyPaid: true,
        bookingId: String(payment.bookingId),
      };
    }

    const now = new Date();
    const safePaymentStatus = targetStatus === "EXPIRED" ? "EXPIRED" : "FAILED";

    await db.collection("payments").updateOne(
      { _id: payment._id, status: "INITIATED" },
      {
        $set: {
          status: safePaymentStatus,
          rawPayload,
          updatedAt: now,
        },
      },
      { session }
    );

    if (releaseSeats) {
      await db.collection("bookings").updateOne(
        { _id: payment.bookingId, status: "PENDING_PAYMENT" },
        {
          $set: {
            status: safePaymentStatus,
            updatedAt: now,
          },
        },
        { session }
      );

      await db
        .collection("booking_passengers")
        .updateMany(
          { bookingId: payment.bookingId, isActiveSeatClaim: true },
          { $set: { isActiveSeatClaim: false, updatedAt: now } },
          { session }
        );

      await db.collection("trip_seat_inventory").updateMany(
        { activeBookingId: payment.bookingId, status: "LOCKED" },
        {
          $set: {
            status: "AVAILABLE",
            lockExpiresAt: null,
            activeBookingId: null,
            updatedAt: now,
          },
        },
        { session }
      );
    }

    await writeAuditLog(
      db,
      {
        actorUserId: actorCtx.userId || String(payment.userId),
        actorRole: actorCtx.role || "SYSTEM",
        entityType: "PAYMENT",
        entityId: payment._id,
        action: releaseSeats ? "PAYMENT_FAILED" : "PAYMENT_CANCELLED",
        afterState: {
          transactionRef,
          status: safePaymentStatus,
          seatsReleased: Boolean(releaseSeats),
        },
        ipAddress: actorCtx.ipAddress,
        requestId: actorCtx.requestId,
      },
      { session }
    );

    return {
      found: true,
      alreadyPaid: false,
      bookingId: String(payment.bookingId),
    };
  });
}
