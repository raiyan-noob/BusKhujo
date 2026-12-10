import { ObjectId } from "mongodb";
import { DEFAULT_BOOKING_CUTOFF_MINUTES } from "../../config/constants.js";
import { withTransaction } from "../../db/client.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { parseDhakaDateTimeToUtc } from "../../utils/dhakaTime.js";

function getEffectiveSeatStatus(seatDoc, now) {
  if (
    seatDoc.status === "LOCKED" &&
    seatDoc.lockExpiresAt &&
    new Date(seatDoc.lockExpiresAt).getTime() <= now.getTime()
  ) {
    return "AVAILABLE";
  }
  return seatDoc.status;
}

function projectTrip(doc, counts = undefined) {
  const base = {
    id: String(doc._id),
    operatorId: String(doc.operatorId),
    routeId: String(doc.routeId),
    busId: String(doc.busId),
    seatLayoutId: String(doc.seatLayoutId),
    departureAt: doc.departureAt,
    arrivalAt: doc.arrivalAt,
    baseFareBdt: doc.baseFareBdt,
    bookingCutoffMinutes: doc.bookingCutoffMinutes,
    status: doc.status,
    seatLayoutSnapshot: doc.seatLayoutSnapshot,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
  if (counts) {
    base.seatCounts = counts;
  }
  return base;
}

function projectSeatState(seatDoc, now) {
  return {
    id: String(seatDoc._id),
    tripId: String(seatDoc.tripId),
    seatCode: seatDoc.seatCode,
    deckCode: seatDoc.deckCode,
    rowNum: seatDoc.rowNum,
    colNum: seatDoc.colNum,
    seatType: seatDoc.seatType,
    fareBdt: seatDoc.fareBdt,
    status: getEffectiveSeatStatus(seatDoc, now),
    blockedReason: seatDoc.blockedReason ?? null,
    updatedAt: seatDoc.updatedAt,
  };
}

/**
 * Schedules a one-way trip inside an ACID transaction, snapshotting layout geometry
 * and atomically pre-seeding isolated per-trip rows into `trip_seat_inventory`.
 */
export async function createTrip(db, client, operatorId, payload, actorCtx) {
  const departureAt = parseDhakaDateTimeToUtc(payload.departureDate, payload.departureTime);
  const arrivalAt = parseDhakaDateTimeToUtc(payload.arrivalDate, payload.arrivalTime);

  if (arrivalAt.getTime() <= departureAt.getTime()) {
    throw new AppError("Arrival time must be strictly after departure time", {
      statusCode: 400,
      code: "INVALID_TRIP_SCHEDULE",
    });
  }

  const now = new Date();
  if (departureAt.getTime() <= now.getTime()) {
    throw new AppError("Departure time must be in the future (Asia/Dhaka)", {
      statusCode: 400,
      code: "PAST_DEPARTURE_TIME",
    });
  }

  const routeId = new ObjectId(payload.routeId);
  const busId = new ObjectId(payload.busId);

  const [route, bus] = await Promise.all([
    db.collection("routes").findOne({ _id: routeId, operatorId, isActive: true }),
    db.collection("buses").findOne({ _id: busId, operatorId, isActive: true }),
  ]);

  if (!route) {
    throw new AppError("Active route not found for this operator", {
      statusCode: 404,
      code: "ROUTE_NOT_FOUND",
    });
  }
  if (!bus) {
    throw new AppError("Active bus not found for this operator", {
      statusCode: 404,
      code: "BUS_NOT_FOUND",
    });
  }

  const layout = await db.collection("bus_seat_layouts").findOne({
    _id: bus.seatLayoutId,
    operatorId,
    isActive: true,
  });
  if (!layout) {
    throw new AppError("Active seat layout for the selected bus was not found", {
      statusCode: 404,
      code: "SEAT_LAYOUT_NOT_FOUND",
    });
  }

  const deckFares = payload.deckFares || {};
  const snapshotDecks = layout.decks.map((deck) => ({
    deckCode: deck.deckCode,
    rows: deck.rows,
    cols: deck.cols,
    seats: deck.seats.map((seat) => {
      const override = deckFares[deck.deckCode];
      const computedFare =
        Number.isInteger(override) && override > 0
          ? override
          : Math.round(payload.baseFareBdt * (seat.fareMultiplier || 1));
      return {
        seatCode: seat.seatCode,
        rowNum: seat.rowNum,
        colNum: seat.colNum,
        seatType: seat.seatType,
        fareBdt: computedFare,
      };
    }),
  }));

  const seatLayoutSnapshot = {
    layoutType: layout.layoutType,
    deckCount: layout.deckCount,
    totalSeats: layout.totalSeats,
    decks: snapshotDecks,
  };

  const tripDoc = {
    operatorId,
    routeId,
    busId,
    seatLayoutId: layout._id,
    departureAt,
    arrivalAt,
    baseFareBdt: payload.baseFareBdt,
    bookingCutoffMinutes: payload.bookingCutoffMinutes ?? DEFAULT_BOOKING_CUTOFF_MINUTES,
    status: "SCHEDULED",
    seatLayoutSnapshot,
    createdAt: now,
    updatedAt: now,
  };

  return withTransaction(client, async (session) => {
    const tripRes = await db.collection("trips").insertOne(tripDoc, { session });
    const tripId = tripRes.insertedId;

    const seatDocs = [];
    for (const deck of snapshotDecks) {
      for (const seat of deck.seats) {
        seatDocs.push({
          tripId,
          seatCode: seat.seatCode,
          deckCode: deck.deckCode,
          rowNum: seat.rowNum,
          colNum: seat.colNum,
          seatType: seat.seatType,
          fareBdt: seat.fareBdt,
          status: "AVAILABLE",
          lockedByUserId: null,
          lockExpiresAt: null,
          activeBookingId: null,
          blockedByUserId: null,
          blockedReason: null,
          updatedAt: now,
        });
      }
    }

    await db.collection("trip_seat_inventory").insertMany(seatDocs, { session });

    await writeAuditLog(
      db,
      {
        actorUserId: actorCtx.userId,
        actorRole: actorCtx.role,
        entityType: "TRIP",
        entityId: tripId,
        action: "TRIP_CREATED",
        afterState: {
          operatorId: String(operatorId),
          routeId: String(routeId),
          busId: String(busId),
          totalSeats: seatDocs.length,
          baseFareBdt: tripDoc.baseFareBdt,
          departureAt: tripDoc.departureAt.toISOString(),
        },
        ipAddress: actorCtx.ipAddress,
        requestId: actorCtx.requestId,
      },
      { session }
    );

    return projectTrip(
      { _id: tripId, ...tripDoc },
      { available: seatDocs.length, locked: 0, booked: 0, blocked: 0 }
    );
  });
}

export async function listOperatorTrips(db, operatorId) {
  const trips = await db
    .collection("trips")
    .find({ operatorId })
    .sort({ departureAt: -1 })
    .toArray();

  if (trips.length === 0) return [];

  const tripIds = trips.map((t) => t._id);
  const routeIds = [...new Set(trips.map((t) => String(t.routeId)))].map((id) => new ObjectId(id));
  const busIds = [...new Set(trips.map((t) => String(t.busId)))].map((id) => new ObjectId(id));

  const [seats, routes, buses] = await Promise.all([
    db.collection("trip_seat_inventory").find({ tripId: { $in: tripIds } }).toArray(),
    db.collection("routes").find({ _id: { $in: routeIds } }).toArray(),
    db.collection("buses").find({ _id: { $in: busIds } }).toArray(),
  ]);

  const locationIds = [
    ...new Set(
      routes.flatMap((r) => [String(r.originLocationId), String(r.destinationLocationId)])
    ),
  ].map((id) => new ObjectId(id));

  const locations = locationIds.length
    ? await db.collection("locations").find({ _id: { $in: locationIds } }).toArray()
    : [];

  const locMap = new Map(locations.map((l) => [String(l._id), l]));
  const routeMap = new Map(routes.map((r) => [String(r._id), r]));
  const busMap = new Map(buses.map((b) => [String(b._id), b]));

  const countsMap = new Map();
  const now = new Date();
  for (const seat of seats) {
    const key = String(seat.tripId);
    if (!countsMap.has(key)) {
      countsMap.set(key, { available: 0, locked: 0, booked: 0, blocked: 0 });
    }
    const counts = countsMap.get(key);
    const eff = getEffectiveSeatStatus(seat, now);
    if (eff === "AVAILABLE") counts.available += 1;
    else if (eff === "LOCKED") counts.locked += 1;
    else if (eff === "BOOKED") counts.booked += 1;
    else if (eff === "BLOCKED") counts.blocked += 1;
  }

  return trips.map((trip) => {
    const r = routeMap.get(String(trip.routeId));
    const b = busMap.get(String(trip.busId));
    const origin = r ? locMap.get(String(r.originLocationId)) : null;
    const dest = r ? locMap.get(String(r.destinationLocationId)) : null;
    return {
      ...projectTrip(trip, countsMap.get(String(trip._id))),
      routeSummary: r
        ? {
            routeCode: r.routeCode,
            originNameEn: origin?.nameEn || "",
            originNameBn: origin?.nameBn || "",
            destinationNameEn: dest?.nameEn || "",
            destinationNameBn: dest?.nameBn || "",
          }
        : null,
      busSummary: b
        ? {
            coachNumber: b.coachNumber,
            titleEn: b.titleEn,
            titleBn: b.titleBn ?? null,
            coachType: b.coachType,
          }
        : null,
    };
  });
}

export async function getOperatorTripDetail(db, operatorId, tripId) {
  const tripObjectId = new ObjectId(tripId);
  const trip = await db.collection("trips").findOne({ _id: tripObjectId, operatorId });
  if (!trip) {
    throw new AppError("Trip not found", { statusCode: 404, code: "TRIP_NOT_FOUND" });
  }

  const [seats, route, bus] = await Promise.all([
    db
      .collection("trip_seat_inventory")
      .find({ tripId: tripObjectId })
      .sort({ deckCode: 1, rowNum: 1, colNum: 1 })
      .toArray(),
    db.collection("routes").findOne({ _id: trip.routeId }),
    db.collection("buses").findOne({ _id: trip.busId }),
  ]);

  const [origin, dest] = route
    ? await Promise.all([
        db.collection("locations").findOne({ _id: route.originLocationId }),
        db.collection("locations").findOne({ _id: route.destinationLocationId }),
      ])
    : [null, null];

  const now = new Date();
  const projectedSeats = seats.map((s) => projectSeatState(s, now));
  const counts = { available: 0, locked: 0, booked: 0, blocked: 0 };
  for (const s of projectedSeats) {
    if (s.status === "AVAILABLE") counts.available += 1;
    else if (s.status === "LOCKED") counts.locked += 1;
    else if (s.status === "BOOKED") counts.booked += 1;
    else if (s.status === "BLOCKED") counts.blocked += 1;
  }

  return {
    trip: {
      ...projectTrip(trip, counts),
      routeSummary: route
        ? {
            routeCode: route.routeCode,
            originNameEn: origin?.nameEn || "",
            originNameBn: origin?.nameBn || origin?.nameEn || "",
            destinationNameEn: dest?.nameEn || "",
            destinationNameBn: dest?.nameBn || dest?.nameEn || "",
          }
        : null,
      busSummary: bus
        ? {
            coachNumber: bus.coachNumber,
            titleEn: bus.titleEn,
            titleBn: bus.titleBn ?? null,
            coachType: bus.coachType,
          }
        : null,
    },
    seats: projectedSeats,
  };
}

/**
 * Cancels an operator-owned trip. If CONFIRMED bookings exist, enforces explicit
 * `confirmWithBookings: true` safeguard (OQ-004) while cleanly expiring unpaid holds.
 */
export async function cancelOperatorTrip(db, client, operatorId, tripId, payload, actorCtx) {
  const tripObjectId = new ObjectId(tripId);

  return withTransaction(client, async (session) => {
    const trip = await db
      .collection("trips")
      .findOne({ _id: tripObjectId, operatorId }, { session });

    if (!trip) {
      throw new AppError("Trip not found", { statusCode: 404, code: "TRIP_NOT_FOUND" });
    }
    if (trip.status === "CANCELLED_BY_OPERATOR") {
      throw new AppError("Trip is already cancelled", {
        statusCode: 409,
        code: "TRIP_ALREADY_CANCELLED",
      });
    }

    const confirmedCount = await db
      .collection("bookings")
      .countDocuments({ tripId: tripObjectId, status: "CONFIRMED" }, { session });

    if (confirmedCount > 0 && !payload?.confirmWithBookings) {
      throw new AppError(
        `This trip has ${confirmedCount} confirmed booking(s). Confirm cancellation to proceed with offline passenger resolution.`,
        {
          statusCode: 409,
          code: "TRIP_HAS_CONFIRMED_BOOKINGS",
          details: { confirmedCount },
        }
      );
    }

    const now = new Date();
    const updatedTrip = await db.collection("trips").findOneAndUpdate(
      { _id: tripObjectId, operatorId },
      { $set: { status: "CANCELLED_BY_OPERATOR", updatedAt: now } },
      { session, returnDocument: "after" }
    );

    // Expire unpaid PENDING_PAYMENT holds and release their locked seats cleanly
    const pendingBookings = await db
      .collection("bookings")
      .find({ tripId: tripObjectId, status: "PENDING_PAYMENT" }, { projection: { _id: 1 }, session })
      .toArray();

    if (pendingBookings.length > 0) {
      const pendingIds = pendingBookings.map((b) => b._id);
      await db.collection("bookings").updateMany(
        { _id: { $in: pendingIds } },
        { $set: { status: "EXPIRED", updatedAt: now } },
        { session }
      );
      await db.collection("booking_passengers").updateMany(
        { bookingId: { $in: pendingIds } },
        { $set: { isActiveSeatClaim: false } },
        { session }
      );
      await db.collection("trip_seat_inventory").updateMany(
        { tripId: tripObjectId, status: "LOCKED", activeBookingId: { $in: pendingIds } },
        {
          $set: {
            status: "AVAILABLE",
            lockedByUserId: null,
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
        actorUserId: actorCtx.userId,
        actorRole: actorCtx.role,
        entityType: "TRIP",
        entityId: tripObjectId,
        action: "TRIP_CANCELLED",
        beforeState: { status: trip.status },
        afterState: {
          status: "CANCELLED_BY_OPERATOR",
          confirmedBookingsCount: confirmedCount,
          expiredPendingHoldsCount: pendingBookings.length,
        },
        ipAddress: actorCtx.ipAddress,
        requestId: actorCtx.requestId,
      },
      { session }
    );

    return {
      trip: projectTrip(updatedTrip),
      confirmedBookingsCount: confirmedCount,
      expiredPendingHoldsCount: pendingBookings.length,
    };
  });
}
