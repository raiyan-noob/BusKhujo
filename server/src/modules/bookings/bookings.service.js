import { ObjectId } from "mongodb";
import { withTransaction } from "../../db/client.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { isWithinBookingCutoff } from "../../utils/dhakaTime.js";
import { normalizeAndSortSeatCodes } from "../../utils/seats.js";

function toStoredUserId(rawId) {
  const str = String(rawId);
  return /^[a-fA-F0-9]{24}$/.test(str) ? new ObjectId(str) : str;
}

function buildUserIdCandidates(rawId) {
  const str = String(rawId);
  const candidates = [str];
  if (/^[a-fA-F0-9]{24}$/.test(str)) {
    candidates.push(new ObjectId(str));
  }
  return candidates;
}

function projectBooking(doc, passengers = [], payment = null) {
  return {
    id: String(doc._id),
    userId: String(doc.userId),
    tripId: String(doc.tripId),
    operatorId: String(doc.operatorId),
    boardingStopId: String(doc.boardingStopId),
    droppingStopId: String(doc.droppingStopId),
    pnrCode: doc.pnrCode ?? null,
    verificationCode: doc.verificationCode ?? null,
    contactName: doc.contactName,
    contactPhone: doc.contactPhone,
    seatCount: doc.seatCount,
    subtotalBdt: doc.subtotalBdt,
    discountBdt: doc.discountBdt,
    serviceFeeBdt: doc.serviceFeeBdt,
    totalAmountBdt: doc.totalAmountBdt,
    currency: doc.currency,
    status: doc.status,
    holdExpiresAt: doc.holdExpiresAt,
    tripSnapshot: doc.tripSnapshot,
    passengers: passengers.map((p) => ({
      id: String(p._id),
      tripSeatId: String(p.tripSeatId),
      seatCode: p.seatCode,
      fareBdt: p.fareBdt,
      passengerName: p.passengerName,
      passengerPhone: p.passengerPhone ?? null,
      passengerGender: p.passengerGender ?? null,
      isActiveSeatClaim: Boolean(p.isActiveSeatClaim),
    })),
    payment: payment
      ? {
          id: String(payment._id),
          provider: payment.provider,
          transactionRef: payment.transactionRef,
          amountBdt: payment.amountBdt,
          currency: payment.currency,
          status: payment.status,
          paidAt: payment.paidAt ?? null,
        }
      : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function releaseExpiredOrPriorHolds(db, bookingDocs, now, session) {
  if (!bookingDocs || bookingDocs.length === 0) return;
  const bookingIds = bookingDocs.map((b) => b._id);

  await db
    .collection("bookings")
    .updateMany(
      { _id: { $in: bookingIds }, status: "PENDING_PAYMENT" },
      { $set: { status: "EXPIRED", updatedAt: now } },
      { session }
    );

  await db
    .collection("booking_passengers")
    .updateMany(
      { bookingId: { $in: bookingIds }, isActiveSeatClaim: true },
      { $set: { isActiveSeatClaim: false, updatedAt: now } },
      { session }
    );

  await db
    .collection("trip_seat_inventory")
    .updateMany(
      { activeBookingId: { $in: bookingIds }, status: "LOCKED" },
      { $set: { status: "AVAILABLE", lockExpiresAt: null, activeBookingId: null, updatedAt: now } },
      { session }
    );
}

/**
 * Atomically locks 1..4 deterministically sorted seats inside a MongoDB ACID transaction:
 * - Lazy lock expiry (reclaims expired LOCKED seats cleanly)
 * - Same-trip anti-hoarding (`BR-012`)
 * - Global pending hold cap (`OQ-006`)
 * - Server-only integer BDT fare calculation with `0` platform fee (`BR-005`)
 *
 * @param {import("mongodb").Db} db
 * @param {import("mongodb").MongoClient} client
 * @param {{ id: string, name?: string, role?: string }} user
 * @param {{
 *   tripId: string,
 *   seatCodes: string[],
 *   boardingStopId: string,
 *   droppingStopId: string,
 *   contactName: string,
 *   contactPhone: string,
 *   passengers?: Array<{ seatCode: string, passengerName: string, passengerPhone?: string | null, passengerGender?: string | null }>,
 * }} payload
 * @param {{ holdTtlSeconds: number, maxSeatsPerBooking: number, maxActiveHoldsPerUser: number }} env
 * @param {{ ipAddress?: string | null, requestId?: string | null }} [actorCtx]
 */
export async function holdSeats(db, client, user, payload, env, actorCtx = {}) {
  const sortedSeatCodes = normalizeAndSortSeatCodes(payload.seatCodes, env.maxSeatsPerBooking);
  const tripId = new ObjectId(payload.tripId);
  const boardingStopId = new ObjectId(payload.boardingStopId);
  const droppingStopId = new ObjectId(payload.droppingStopId);
  const userIdCandidates = buildUserIdCandidates(user.id);
  const storedUserId = toStoredUserId(user.id);

  const passengerInputMap = new Map();
  if (Array.isArray(payload.passengers)) {
    for (const p of payload.passengers) {
      if (p?.seatCode) {
        passengerInputMap.set(String(p.seatCode).trim().toUpperCase(), p);
      }
    }
  }

  try {
    return await withTransaction(client, async (session) => {
      const now = new Date();
      const holdExpiresAt = new Date(now.getTime() + env.holdTtlSeconds * 1000);

      const trip = await db.collection("trips").findOne({ _id: tripId }, { session });
      if (!trip || trip.status !== "SCHEDULED") {
        throw new AppError("Scheduled trip not found", {
          statusCode: 404,
          code: "TRIP_NOT_FOUND",
        });
      }

      const [operator, route, bus] = await Promise.all([
        db
          .collection("operators")
          .findOne({ _id: trip.operatorId, approvalStatus: "APPROVED" }, { session }),
        db.collection("routes").findOne({ _id: trip.routeId, isActive: true }, { session }),
        db.collection("buses").findOne({ _id: trip.busId }, { session }),
      ]);

      if (!operator || !route) {
        throw new AppError("Trip is not available for booking", {
          statusCode: 404,
          code: "TRIP_NOT_AVAILABLE",
        });
      }

      if (isWithinBookingCutoff(trip.departureAt, trip.bookingCutoffMinutes, now)) {
        throw new AppError("Booking window has closed for this trip", {
          statusCode: 409,
          code: "BOOKING_CUTOFF_PASSED",
        });
      }

      const [originLoc, destinationLoc, stops] = await Promise.all([
        db.collection("locations").findOne({ _id: route.originLocationId }, { session }),
        db.collection("locations").findOne({ _id: route.destinationLocationId }, { session }),
        db
          .collection("route_stops")
          .find(
            {
              _id: { $in: [boardingStopId, droppingStopId] },
              routeId: route._id,
              isActive: true,
            },
            { session }
          )
          .toArray(),
      ]);

      const boardingStop = stops.find((s) => String(s._id) === String(boardingStopId));
      const droppingStop = stops.find((s) => String(s._id) === String(droppingStopId));

      if (!boardingStop || boardingStop.stopType === "DROPPING") {
        throw new AppError("Valid boarding stop not found on this route", {
          statusCode: 400,
          code: "INVALID_BOARDING_STOP",
        });
      }
      if (!droppingStop || droppingStop.stopType === "BOARDING") {
        throw new AppError("Valid dropping stop not found on this route", {
          statusCode: 400,
          code: "INVALID_DROPPING_STOP",
        });
      }
      if (boardingStop.stopOrder >= droppingStop.stopOrder) {
        throw new AppError("Dropping point must come after boarding point", {
          statusCode: 400,
          code: "INVALID_STOP_ORDER",
        });
      }

      // 1. BR-012: Release any prior unpaid hold by this user on the same trip
      const sameTripPriorHolds = await db
        .collection("bookings")
        .find(
          { userId: { $in: userIdCandidates }, tripId, status: "PENDING_PAYMENT" },
          { session }
        )
        .toArray();
      const duplicateSameSeatsHold = sameTripPriorHolds.find(
        (b) =>
          b.holdExpiresAt &&
          new Date(b.holdExpiresAt) > now &&
          JSON.stringify(b.tripSnapshot?.seatCodes || []) === JSON.stringify(sortedSeatCodes)
      );
      if (duplicateSameSeatsHold) {
        throw new AppError(
          `Seat ${sortedSeatCodes[0]} is already held in an active checkout session`,
          {
            statusCode: 409,
            code: "SEAT_CONFLICT",
            details: [{ seatCode: sortedSeatCodes[0], bookingId: String(duplicateSameSeatsHold._id) }],
          }
        );
      }
      await releaseExpiredOrPriorHolds(db, sameTripPriorHolds, now, session);

      // 2. Clean up this user's stale expired holds across other trips, then check OQ-006 cap
      const expiredUserHolds = await db
        .collection("bookings")
        .find(
          {
            userId: { $in: userIdCandidates },
            status: "PENDING_PAYMENT",
            holdExpiresAt: { $lte: now },
          },
          { session }
        )
        .toArray();
      await releaseExpiredOrPriorHolds(db, expiredUserHolds, now, session);

      const activeHoldCount = await db.collection("bookings").countDocuments(
        {
          userId: { $in: userIdCandidates },
          status: "PENDING_PAYMENT",
          holdExpiresAt: { $gt: now },
        },
        { session }
      );
      if (activeHoldCount >= env.maxActiveHoldsPerUser) {
        throw new AppError(
          `Maximum of ${env.maxActiveHoldsPerUser} active pending holds allowed per account`,
          {
            statusCode: 429,
            code: "MAX_PENDING_HOLDS_REACHED",
          }
        );
      }

      // 3. Deterministically acquire each seat in sorted order
      const bookingId = new ObjectId();
      const acquiredSeats = [];
      const staleBookingIdsToExpire = new Set();

      for (const seatCode of sortedSeatCodes) {
        const beforeSeat = await db.collection("trip_seat_inventory").findOneAndUpdate(
          {
            tripId,
            seatCode,
            $or: [{ status: "AVAILABLE" }, { status: "LOCKED", lockExpiresAt: { $lte: now } }],
          },
          {
            $set: {
              status: "LOCKED",
              lockExpiresAt: holdExpiresAt,
              activeBookingId: bookingId,
              updatedAt: now,
            },
          },
          { session, returnDocument: "before" }
        );

        if (!beforeSeat) {
          const existingSeat = await db
            .collection("trip_seat_inventory")
            .findOne({ tripId, seatCode }, { session });

          if (!existingSeat) {
            throw new AppError(`Seat ${seatCode} does not exist on this trip`, {
              statusCode: 404,
              code: "SEAT_NOT_FOUND",
              details: [{ seatCode }],
            });
          }

          throw new AppError(`Seat ${seatCode} is no longer available`, {
            statusCode: 409,
            code: "SEAT_CONFLICT",
            details: [{ seatCode, currentStatus: existingSeat.status }],
          });
        }

        if (beforeSeat.status === "LOCKED" && beforeSeat.activeBookingId) {
          staleBookingIdsToExpire.add(String(beforeSeat.activeBookingId));
          await db.collection("booking_passengers").updateMany(
            {
              tripSeatId: beforeSeat._id,
              isActiveSeatClaim: true,
            },
            { $set: { isActiveSeatClaim: false, updatedAt: now } },
            { session }
          );
        }

        acquiredSeats.push(beforeSeat);
      }

      if (staleBookingIdsToExpire.size > 0) {
        const staleObjectIds = Array.from(staleBookingIdsToExpire).map((id) => new ObjectId(id));
        await db.collection("bookings").updateMany(
          { _id: { $in: staleObjectIds }, status: "PENDING_PAYMENT" },
          { $set: { status: "EXPIRED", updatedAt: now } },
          { session }
        );
        await db.collection("booking_passengers").updateMany(
          { bookingId: { $in: staleObjectIds }, isActiveSeatClaim: true },
          { $set: { isActiveSeatClaim: false, updatedAt: now } },
          { session }
        );
      }

      // 4. Server-side BDT fare summary (`serviceFeeBdt: 0` per BR-005)
      const subtotalBdt = acquiredSeats.reduce((sum, seat) => sum + seat.fareBdt, 0);
      const discountBdt = 0;
      const serviceFeeBdt = 0;
      const totalAmountBdt = subtotalBdt;

      const tripSnapshot = {
        routeCode: route.routeCode,
        originNameEn: originLoc?.nameEn || "",
        originNameBn: originLoc?.nameBn || originLoc?.nameEn || "",
        destinationNameEn: destinationLoc?.nameEn || "",
        destinationNameBn: destinationLoc?.nameBn || destinationLoc?.nameEn || "",
        operatorNameEn: operator.nameEn,
        operatorNameBn: operator.nameBn || operator.nameEn,
        coachNumber: bus?.coachNumber || "",
        coachType: bus?.coachType || "",
        departureAt: trip.departureAt,
        arrivalAt: trip.arrivalAt,
        boardingStopNameEn: boardingStop.nameEn,
        boardingStopNameBn: boardingStop.nameBn || boardingStop.nameEn,
        droppingStopNameEn: droppingStop.nameEn,
        droppingStopNameBn: droppingStop.nameBn || droppingStop.nameEn,
        seatCodes: sortedSeatCodes,
      };

      const bookingDoc = {
        _id: bookingId,
        userId: storedUserId,
        tripId,
        operatorId: trip.operatorId,
        boardingStopId,
        droppingStopId,
        pnrCode: null,
        verificationCode: null,
        contactName: payload.contactName,
        contactPhone: payload.contactPhone,
        seatCount: acquiredSeats.length,
        subtotalBdt,
        discountBdt,
        serviceFeeBdt,
        totalAmountBdt,
        currency: "BDT",
        status: "PENDING_PAYMENT",
        holdExpiresAt,
        tripSnapshot,
        createdAt: now,
        updatedAt: now,
      };

      await db.collection("bookings").insertOne(bookingDoc, { session });

      const passengerDocs = acquiredSeats.map((seat) => {
        const custom = passengerInputMap.get(seat.seatCode);
        return {
          _id: new ObjectId(),
          bookingId,
          tripSeatId: seat._id,
          seatCode: seat.seatCode,
          fareBdt: seat.fareBdt,
          passengerName: custom?.passengerName || payload.contactName,
          passengerPhone: custom?.passengerPhone ?? null,
          passengerGender: custom?.passengerGender ?? null,
          isActiveSeatClaim: true,
          createdAt: now,
          updatedAt: now,
        };
      });

      await db.collection("booking_passengers").insertMany(passengerDocs, { session });

      await writeAuditLog(
        db,
        {
          actorUserId: user.id,
          actorRole: user.role || "PASSENGER",
          entityType: "booking",
          entityId: bookingId,
          action: "BOOKING_HOLD_CREATED",
          afterState: {
            tripId: String(tripId),
            seatCodes: sortedSeatCodes,
            totalAmountBdt,
            holdExpiresAt,
          },
          ipAddress: actorCtx.ipAddress || null,
          requestId: actorCtx.requestId || null,
        },
        { session }
      );

      return projectBooking(bookingDoc, passengerDocs);
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError("One or more selected seats were just taken by another passenger", {
        statusCode: 409,
        code: "SEAT_CONFLICT",
      });
    }
    throw err;
  }
}

async function normalizeExpiredBookingsForRead(db, bookingDocs, now = new Date()) {
  const expiredDocs = bookingDocs.filter(
    (b) => b.status === "PENDING_PAYMENT" && b.holdExpiresAt && new Date(b.holdExpiresAt) <= now
  );
  if (expiredDocs.length > 0) {
    const expiredIds = expiredDocs.map((b) => b._id);
    await db
      .collection("bookings")
      .updateMany(
        { _id: { $in: expiredIds }, status: "PENDING_PAYMENT" },
        { $set: { status: "EXPIRED", updatedAt: now } }
      );
    await db
      .collection("booking_passengers")
      .updateMany(
        { bookingId: { $in: expiredIds }, isActiveSeatClaim: true },
        { $set: { isActiveSeatClaim: false, updatedAt: now } }
      );
    await db
      .collection("trip_seat_inventory")
      .updateMany(
        { activeBookingId: { $in: expiredIds }, status: "LOCKED" },
        { $set: { status: "AVAILABLE", lockExpiresAt: null, activeBookingId: null, updatedAt: now } }
      );
    for (const b of expiredDocs) {
      b.status = "EXPIRED";
    }
  }
}

/**
 * Lists the authenticated passenger's bookings sorted newest first.
 */
export async function listMyBookings(db, user, { status } = {}) {
  const now = new Date();
  const filter = { userId: { $in: buildUserIdCandidates(user.id) } };
  if (status) {
    filter.status = status;
  }

  const bookings = await db
    .collection("bookings")
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();

  await normalizeExpiredBookingsForRead(db, bookings, now);

  const filteredBookings = status ? bookings.filter((b) => b.status === status) : bookings;
  if (filteredBookings.length === 0) return [];

  const bookingIds = filteredBookings.map((b) => b._id);
  const [passengers, payments] = await Promise.all([
    db
      .collection("booking_passengers")
      .find({ bookingId: { $in: bookingIds } })
      .sort({ seatCode: 1 })
      .toArray(),
    db
      .collection("payments")
      .find({ bookingId: { $in: bookingIds } })
      .sort({ createdAt: -1 })
      .toArray(),
  ]);

  const passengerMap = new Map();
  for (const p of passengers) {
    const k = String(p.bookingId);
    if (!passengerMap.has(k)) passengerMap.set(k, []);
    passengerMap.get(k).push(p);
  }

  const paymentMap = new Map();
  for (const pay of payments) {
    const k = String(pay.bookingId);
    if (!paymentMap.has(k)) paymentMap.set(k, pay);
  }

  return filteredBookings.map((b) =>
    projectBooking(b, passengerMap.get(String(b._id)) || [], paymentMap.get(String(b._id)) || null)
  );
}

/**
 * Fetches a single booking by ID after strict owner check (`403` for non-owners).
 */
export async function getBookingById(db, user, bookingIdStr) {
  const bookingId = new ObjectId(bookingIdStr);
  const booking = await db.collection("bookings").findOne({ _id: bookingId });
  if (!booking) {
    throw new AppError("Booking not found", {
      statusCode: 404,
      code: "BOOKING_NOT_FOUND",
    });
  }

  if (String(booking.userId) !== String(user.id) && user.role !== "ADMIN") {
    throw new AppError("You do not have permission to view this booking", {
      statusCode: 403,
      code: "FORBIDDEN",
    });
  }

  await normalizeExpiredBookingsForRead(db, [booking], new Date());

  const [passengers, payment] = await Promise.all([
    db
      .collection("booking_passengers")
      .find({ bookingId })
      .sort({ seatCode: 1 })
      .toArray(),
    db.collection("payments").findOne({ bookingId }, { sort: { createdAt: -1 } }),
  ]);

  return projectBooking(booking, passengers, payment);
}
