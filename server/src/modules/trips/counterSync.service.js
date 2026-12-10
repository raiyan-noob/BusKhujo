import { ObjectId } from "mongodb";
import { withTransaction } from "../../db/client.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { normalizeAndSortSeatCodes } from "../../utils/seats.js";
import { getOperatorTripDetail } from "./tripWrite.service.js";

/**
 * Atomically counter-blocks `AVAILABLE` (or expired-`LOCKED`) seats for an operator-owned trip (`TASK-019`).
 * Rejects with `409 SEAT_CONFLICT` if any seat is actively `LOCKED`, `BOOKED`, or unavailable,
 * rolling back the entire batch (`TC-038`, `TC-039`).
 *
 * @param {import("mongodb").Db} db
 * @param {import("mongodb").MongoClient} client
 * @param {import("mongodb").ObjectId} operatorId
 * @param {string} tripIdStr
 * @param {{ seatCodes: string[], reason?: string }} payload
 * @param {{ userId: string, role?: string, ipAddress?: string | null, requestId?: string | null }} actorCtx
 */
export async function blockOperatorSeats(db, client, operatorId, tripIdStr, payload, actorCtx) {
  const sortedSeatCodes = normalizeAndSortSeatCodes(payload.seatCodes, 60);
  const tripId = new ObjectId(tripIdStr);
  const reason = (payload.reason || "Counter sale / hold").trim();

  await withTransaction(client, async (session) => {
    const now = new Date();
    const trip = await db.collection("trips").findOne({ _id: tripId, operatorId }, { session });
    if (!trip) {
      throw new AppError("Trip not found for this operator", {
        statusCode: 404,
        code: "TRIP_NOT_FOUND",
      });
    }
    if (trip.status === "CANCELLED_BY_OPERATOR") {
      throw new AppError("Cannot counter-block seats on a cancelled trip", {
        statusCode: 409,
        code: "TRIP_CANCELLED",
      });
    }

    const staleBookingIds = new Set();

    for (const seatCode of sortedSeatCodes) {
      const beforeSeat = await db.collection("trip_seat_inventory").findOneAndUpdate(
        {
          tripId,
          seatCode,
          $or: [{ status: "AVAILABLE" }, { status: "LOCKED", lockExpiresAt: { $lte: now } }],
        },
        {
          $set: {
            status: "BLOCKED",
            blockedByUserId: actorCtx.userId || null,
            blockedReason: reason,
            lockedByUserId: null,
            lockExpiresAt: null,
            activeBookingId: null,
            updatedAt: now,
          },
        },
        { session, returnDocument: "before" }
      );

      if (!beforeSeat) {
        const existing = await db
          .collection("trip_seat_inventory")
          .findOne({ tripId, seatCode }, { session });

        if (!existing) {
          throw new AppError(`Seat ${seatCode} does not exist on this trip`, {
            statusCode: 404,
            code: "SEAT_NOT_FOUND",
            details: [{ seatCode }],
          });
        }

        throw new AppError(
          `Seat ${seatCode} cannot be blocked because it is currently ${existing.status}`,
          {
            statusCode: 409,
            code: "SEAT_CONFLICT",
            details: [{ seatCode, currentStatus: existing.status }],
          }
        );
      }

      if (beforeSeat.status === "LOCKED" && beforeSeat.activeBookingId) {
        staleBookingIds.add(String(beforeSeat.activeBookingId));
        await db
          .collection("booking_passengers")
          .updateMany(
            { tripSeatId: beforeSeat._id, isActiveSeatClaim: true },
            { $set: { isActiveSeatClaim: false, updatedAt: now } },
            { session }
          );
      }
    }

    if (staleBookingIds.size > 0) {
      const staleOids = Array.from(staleBookingIds).map((id) => new ObjectId(id));
      await db
        .collection("bookings")
        .updateMany(
          { _id: { $in: staleOids }, status: "PENDING_PAYMENT" },
          { $set: { status: "EXPIRED", updatedAt: now } },
          { session }
        );
      await db
        .collection("booking_passengers")
        .updateMany(
          { bookingId: { $in: staleOids }, isActiveSeatClaim: true },
          { $set: { isActiveSeatClaim: false, updatedAt: now } },
          { session }
        );
    }

    await writeAuditLog(
      db,
      {
        actorUserId: actorCtx.userId,
        actorRole: actorCtx.role || "OPERATOR",
        entityType: "TRIP_SEAT_INVENTORY",
        entityId: tripId,
        action: "COUNTER_SEATS_BLOCKED",
        afterState: { seatCodes: sortedSeatCodes, reason },
        ipAddress: actorCtx.ipAddress || null,
        requestId: actorCtx.requestId || null,
      },
      { session }
    );
  });

  return getOperatorTripDetail(db, operatorId, tripIdStr);
}

/**
 * Atomically unblocks counter-`BLOCKED` seats back to `AVAILABLE` inside a MongoDB transaction.
 *
 * @param {import("mongodb").Db} db
 * @param {import("mongodb").MongoClient} client
 * @param {import("mongodb").ObjectId} operatorId
 * @param {string} tripIdStr
 * @param {{ seatCodes: string[] }} payload
 * @param {{ userId: string, role?: string, ipAddress?: string | null, requestId?: string | null }} actorCtx
 */
export async function unblockOperatorSeats(db, client, operatorId, tripIdStr, payload, actorCtx) {
  const sortedSeatCodes = normalizeAndSortSeatCodes(payload.seatCodes, 60);
  const tripId = new ObjectId(tripIdStr);

  await withTransaction(client, async (session) => {
    const now = new Date();
    const trip = await db.collection("trips").findOne({ _id: tripId, operatorId }, { session });
    if (!trip) {
      throw new AppError("Trip not found for this operator", {
        statusCode: 404,
        code: "TRIP_NOT_FOUND",
      });
    }

    for (const seatCode of sortedSeatCodes) {
      const beforeSeat = await db.collection("trip_seat_inventory").findOneAndUpdate(
        { tripId, seatCode, status: "BLOCKED" },
        {
          $set: {
            status: "AVAILABLE",
            blockedByUserId: null,
            blockedReason: null,
            updatedAt: now,
          },
        },
        { session, returnDocument: "before" }
      );

      if (!beforeSeat) {
        const existing = await db
          .collection("trip_seat_inventory")
          .findOne({ tripId, seatCode }, { session });

        if (!existing) {
          throw new AppError(`Seat ${seatCode} does not exist on this trip`, {
            statusCode: 404,
            code: "SEAT_NOT_FOUND",
            details: [{ seatCode }],
          });
        }

        throw new AppError(
          `Seat ${seatCode} cannot be unblocked because it is currently ${existing.status}`,
          {
            statusCode: 409,
            code: "SEAT_NOT_BLOCKED",
            details: [{ seatCode, currentStatus: existing.status }],
          }
        );
      }
    }

    await writeAuditLog(
      db,
      {
        actorUserId: actorCtx.userId,
        actorRole: actorCtx.role || "OPERATOR",
        entityType: "TRIP_SEAT_INVENTORY",
        entityId: tripId,
        action: "COUNTER_SEATS_UNBLOCKED",
        afterState: { seatCodes: sortedSeatCodes },
        ipAddress: actorCtx.ipAddress || null,
        requestId: actorCtx.requestId || null,
      },
      { session }
    );
  });

  return getOperatorTripDetail(db, operatorId, tripIdStr);
}

/**
 * Returns confirmed passenger manifest ONLY for an operator-owned trip (`TASK-019`).
 * Unpaid `PENDING_PAYMENT`, `EXPIRED`, `FAILED`, and `CANCELLED` holds are excluded.
 *
 * @param {import("mongodb").Db} db
 * @param {import("mongodb").ObjectId} operatorId
 * @param {string} tripIdStr
 */
export async function getOperatorTripManifest(db, operatorId, tripIdStr) {
  const tripId = new ObjectId(tripIdStr);
  const { trip, seats } = await getOperatorTripDetail(db, operatorId, tripIdStr);

  const confirmedBookings = await db
    .collection("bookings")
    .find({ tripId, operatorId, status: "CONFIRMED" })
    .sort({ createdAt: 1 })
    .toArray();

  let manifestRows = [];
  if (confirmedBookings.length > 0) {
    const bookingIds = confirmedBookings.map((b) => b._id);
    const passengers = await db
      .collection("booking_passengers")
      .find({ bookingId: { $in: bookingIds }, isActiveSeatClaim: true })
      .sort({ seatCode: 1 })
      .toArray();

    const bookingMap = new Map(confirmedBookings.map((b) => [String(b._id), b]));

    manifestRows = passengers.map((p) => {
      const booking = bookingMap.get(String(p.bookingId));
      const snap = booking?.tripSnapshot || {};
      return {
        bookingId: String(p.bookingId),
        pnrCode: booking?.pnrCode || null,
        seatCode: p.seatCode,
        fareBdt: p.fareBdt,
        passengerName: p.passengerName,
        passengerPhone: p.passengerPhone || booking?.contactPhone || null,
        passengerGender: p.passengerGender ?? null,
        contactName: booking?.contactName || "",
        contactPhone: booking?.contactPhone || "",
        boardingStopNameEn: snap.boardingStopNameEn || "",
        boardingStopNameBn: snap.boardingStopNameBn || snap.boardingStopNameEn || "",
        droppingStopNameEn: snap.droppingStopNameEn || "",
        droppingStopNameBn: snap.droppingStopNameBn || snap.droppingStopNameEn || "",
        confirmedAt: booking?.updatedAt || booking?.createdAt,
      };
    });
  }

  const summary = {
    confirmedBookingsCount: confirmedBookings.length,
    confirmedSeatsCount: manifestRows.length,
    counterBlockedCount: seats.filter((s) => s.status === "BLOCKED").length,
    onlineLockedCount: seats.filter((s) => s.status === "LOCKED").length,
    availableCount: seats.filter((s) => s.status === "AVAILABLE").length,
  };

  return {
    trip,
    manifest: manifestRows,
    summary,
  };
}
