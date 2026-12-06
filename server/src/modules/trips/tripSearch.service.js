import { ObjectId } from "mongodb";
import { TIMEZONE } from "../../config/constants.js";
import { AppError } from "../../middlewares/errorHandler.js";
import {
  getDhakaDateWindowUtc,
  isPastDhakaDate,
  isWithinBookingCutoff,
} from "../../utils/dhakaTime.js";
import { isValidObjectIdHex } from "../../utils/regex.js";

function getDhakaHour(date) {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    hour12: false,
  }).format(date);
  return Number(formatted) % 24;
}

function matchesTimeWindow(departureAt, windowCode) {
  if (!windowCode) return true;
  const hour = getDhakaHour(new Date(departureAt));
  switch (windowCode) {
    case "MORNING":
      return hour >= 5 && hour < 12;
    case "AFTERNOON":
      return hour >= 12 && hour < 18;
    case "EVENING":
      return hour >= 18 && hour < 22;
    case "NIGHT":
      return hour >= 22 || hour < 5;
    default:
      return true;
  }
}

export function getEffectivePublicSeatStatus(seatDoc, now = new Date()) {
  if (
    seatDoc.status === "LOCKED" &&
    seatDoc.lockExpiresAt &&
    new Date(seatDoc.lockExpiresAt).getTime() <= now.getTime()
  ) {
    return "AVAILABLE";
  }
  return seatDoc.status;
}

async function resolveLocationByParam(db, rawValue) {
  if (typeof rawValue !== "string" || !rawValue.trim()) return null;
  const val = rawValue.trim();
  const filter = isValidObjectIdHex(val)
    ? { _id: new ObjectId(val), isActive: true }
    : { slug: val.toLowerCase(), isActive: true };
  return db.collection("locations").findOne(filter);
}

function projectPublicLocation(loc) {
  if (!loc) return null;
  return {
    id: String(loc._id),
    slug: loc.slug,
    nameEn: loc.nameEn,
    nameBn: loc.nameBn || loc.nameEn,
    divisionEn: loc.divisionEn || null,
    divisionBn: loc.divisionBn || null,
  };
}

function projectPublicOperator(op) {
  if (!op) return null;
  return {
    id: String(op._id),
    slug: op.slug,
    nameEn: op.nameEn,
    nameBn: op.nameBn || op.nameEn,
  };
}

function compareTripsDeterministic(a, b, sortKey) {
  let diff = 0;
  if (sortKey === "fare_asc") {
    diff = a.minFareBdt - b.minFareBdt;
  } else if (sortKey === "fare_desc") {
    diff = b.minFareBdt - a.minFareBdt;
  } else if (sortKey === "seats_desc") {
    diff = b.availableSeats - a.availableSeats;
  }

  if (diff !== 0) return diff;

  const depDiff = new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime();
  if (depDiff !== 0) return depDiff;

  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Public trip search across approved operators within an Asia/Dhaka 24h calendar window.
 * Excludes past dates, cutoff-passed departures, and PENDING/SUSPENDED operator trips.
 *
 * @param {import("mongodb").Db} db
 * @param {{
 *   from: string,
 *   to: string,
 *   date: string,
 *   coachType?: string,
 *   operatorId?: string,
 *   window?: string,
 *   sort?: string,
 * }} query
 * @param {Date} [now]
 */
export async function searchPublicTrips(db, query, now = new Date()) {
  if (isPastDhakaDate(query.date, now)) {
    throw new AppError("Travel date cannot be in the past (Asia/Dhaka)", {
      statusCode: 400,
      code: "PAST_TRAVEL_DATE",
    });
  }

  const [origin, destination] = await Promise.all([
    resolveLocationByParam(db, query.from),
    resolveLocationByParam(db, query.to),
  ]);

  if (origin && destination && String(origin._id) === String(destination._id)) {
    throw new AppError("Origin and destination cannot be the same", {
      statusCode: 400,
      code: "SAME_ORIGIN_DESTINATION",
    });
  }

  const normalizedSort = query.sort || "departure_asc";

  if (!origin || !destination) {
    return {
      trips: [],
      meta: {
        date: query.date,
        origin: projectPublicLocation(origin),
        destination: projectPublicLocation(destination),
        sort: normalizedSort,
        total: 0,
      },
    };
  }

  const { startUtc, endUtc } = getDhakaDateWindowUtc(query.date);

  const operatorFilter = { approvalStatus: "APPROVED" };
  if (query.operatorId) {
    operatorFilter._id = new ObjectId(query.operatorId);
  }

  const [approvedOperators, matchingRoutes] = await Promise.all([
    db.collection("operators").find(operatorFilter).toArray(),
    db
      .collection("routes")
      .find({
        originLocationId: origin._id,
        destinationLocationId: destination._id,
        isActive: true,
      })
      .toArray(),
  ]);

  if (approvedOperators.length === 0 || matchingRoutes.length === 0) {
    return {
      trips: [],
      meta: {
        date: query.date,
        origin: projectPublicLocation(origin),
        destination: projectPublicLocation(destination),
        sort: normalizedSort,
        total: 0,
      },
    };
  }

  const operatorMap = new Map(approvedOperators.map((op) => [String(op._id), op]));
  const approvedRoutes = matchingRoutes.filter((r) => operatorMap.has(String(r.operatorId)));

  if (approvedRoutes.length === 0) {
    return {
      trips: [],
      meta: {
        date: query.date,
        origin: projectPublicLocation(origin),
        destination: projectPublicLocation(destination),
        sort: normalizedSort,
        total: 0,
      },
    };
  }

  const routeMap = new Map(approvedRoutes.map((r) => [String(r._id), r]));
  const routeIds = approvedRoutes.map((r) => r._id);

  const candidateTrips = await db
    .collection("trips")
    .find({
      routeId: { $in: routeIds },
      status: "SCHEDULED",
      departureAt: { $gte: startUtc, $lte: endUtc },
    })
    .toArray();

  const openTrips = candidateTrips.filter(
    (trip) =>
      operatorMap.has(String(trip.operatorId)) &&
      !isWithinBookingCutoff(trip.departureAt, trip.bookingCutoffMinutes, now) &&
      matchesTimeWindow(trip.departureAt, query.window)
  );

  if (openTrips.length === 0) {
    return {
      trips: [],
      meta: {
        date: query.date,
        origin: projectPublicLocation(origin),
        destination: projectPublicLocation(destination),
        sort: normalizedSort,
        total: 0,
      },
    };
  }

  const busIds = Array.from(new Set(openTrips.map((t) => String(t.busId)))).map(
    (id) => new ObjectId(id)
  );
  const buses = await db
    .collection("buses")
    .find({ _id: { $in: busIds }, isActive: true })
    .toArray();
  const busMap = new Map(buses.map((b) => [String(b._id), b]));

  const coachFilteredTrips = openTrips.filter((trip) => {
    const bus = busMap.get(String(trip.busId));
    if (!bus) return false;
    if (query.coachType && bus.coachType !== query.coachType) return false;
    return true;
  });

  if (coachFilteredTrips.length === 0) {
    return {
      trips: [],
      meta: {
        date: query.date,
        origin: projectPublicLocation(origin),
        destination: projectPublicLocation(destination),
        sort: normalizedSort,
        total: 0,
      },
    };
  }

  const tripIds = coachFilteredTrips.map((t) => t._id);
  const allSeats = await db
    .collection("trip_seat_inventory")
    .find(
      { tripId: { $in: tripIds } },
      { projection: { tripId: 1, status: 1, lockExpiresAt: 1, fareBdt: 1 } }
    )
    .toArray();

  const seatSummaryMap = new Map();
  for (const seat of allSeats) {
    const key = String(seat.tripId);
    if (!seatSummaryMap.has(key)) {
      seatSummaryMap.set(key, { availableSeats: 0, totalSeats: 0, minFareBdt: Infinity });
    }
    const summary = seatSummaryMap.get(key);
    summary.totalSeats += 1;
    if (seat.fareBdt < summary.minFareBdt) {
      summary.minFareBdt = seat.fareBdt;
    }
    if (getEffectivePublicSeatStatus(seat, now) === "AVAILABLE") {
      summary.availableSeats += 1;
    }
  }

  const projected = coachFilteredTrips.map((trip) => {
    const id = String(trip._id);
    const op = operatorMap.get(String(trip.operatorId));
    const route = routeMap.get(String(trip.routeId));
    const bus = busMap.get(String(trip.busId));
    const summary = seatSummaryMap.get(id) || {
      availableSeats: 0,
      totalSeats: trip.seatLayoutSnapshot?.totalSeats || 0,
      minFareBdt: trip.baseFareBdt,
    };

    const minFareBdt = Number.isFinite(summary.minFareBdt) ? summary.minFareBdt : trip.baseFareBdt;
    const durationMinutes = Math.max(
      0,
      Math.round(
        (new Date(trip.arrivalAt).getTime() - new Date(trip.departureAt).getTime()) / 60000
      )
    );

    return {
      id,
      departureAt: trip.departureAt,
      arrivalAt: trip.arrivalAt,
      durationMinutes,
      baseFareBdt: trip.baseFareBdt,
      minFareBdt,
      bookingCutoffMinutes: trip.bookingCutoffMinutes,
      availableSeats: summary.availableSeats,
      totalSeats: summary.totalSeats,
      layoutType: trip.seatLayoutSnapshot?.layoutType || "2x2",
      deckCount: trip.seatLayoutSnapshot?.deckCount || 1,
      operator: projectPublicOperator(op),
      bus: {
        id: String(bus._id),
        coachType: bus.coachType,
        coachNumber: bus.coachNumber,
        titleEn: bus.titleEn,
        titleBn: bus.titleBn || bus.titleEn,
      },
      route: {
        id: String(route._id),
        routeCode: route.routeCode,
        origin: projectPublicLocation(origin),
        destination: projectPublicLocation(destination),
      },
    };
  });

  projected.sort((a, b) => compareTripsDeterministic(a, b, normalizedSort));

  return {
    trips: projected,
    meta: {
      date: query.date,
      origin: projectPublicLocation(origin),
      destination: projectPublicLocation(destination),
      sort: normalizedSort,
      total: projected.length,
    },
  };
}

/**
 * Returns sanitized public trip details and live seat map (zero user/booking PII — TC-044).
 *
 * @param {import("mongodb").Db} db
 * @param {string} tripIdStr
 * @param {Date} [now]
 */
export async function getPublicTripDetail(db, tripIdStr, now = new Date()) {
  const tripId = new ObjectId(tripIdStr);
  const trip = await db.collection("trips").findOne({ _id: tripId });
  if (!trip) {
    throw new AppError("Trip not found", { statusCode: 404, code: "TRIP_NOT_FOUND" });
  }

  const [operator, route, bus] = await Promise.all([
    db.collection("operators").findOne({ _id: trip.operatorId, approvalStatus: "APPROVED" }),
    db.collection("routes").findOne({ _id: trip.routeId }),
    db.collection("buses").findOne({ _id: trip.busId }),
  ]);

  if (!operator) {
    throw new AppError("Trip not found", { statusCode: 404, code: "TRIP_NOT_FOUND" });
  }

  const [origin, destination, stops, rawSeats] = await Promise.all([
    route ? db.collection("locations").findOne({ _id: route.originLocationId }) : null,
    route ? db.collection("locations").findOne({ _id: route.destinationLocationId }) : null,
    route
      ? db
          .collection("route_stops")
          .find({ routeId: route._id, isActive: true })
          .sort({ stopOrder: 1 })
          .toArray()
      : [],
    db
      .collection("trip_seat_inventory")
      .find(
        { tripId },
        {
          projection: {
            seatCode: 1,
            deckCode: 1,
            rowNum: 1,
            colNum: 1,
            seatType: 1,
            fareBdt: 1,
            status: 1,
            lockExpiresAt: 1,
          },
        }
      )
      .sort({ deckCode: 1, rowNum: 1, colNum: 1 })
      .toArray(),
  ]);

  const counts = { available: 0, locked: 0, booked: 0, blocked: 0, total: rawSeats.length };
  const seats = rawSeats.map((seat) => {
    const status = getEffectivePublicSeatStatus(seat, now);
    if (status === "AVAILABLE") counts.available += 1;
    else if (status === "LOCKED") counts.locked += 1;
    else if (status === "BOOKED") counts.booked += 1;
    else if (status === "BLOCKED") counts.blocked += 1;

    return {
      seatCode: seat.seatCode,
      deckCode: seat.deckCode,
      rowNum: seat.rowNum,
      colNum: seat.colNum,
      seatType: seat.seatType,
      fareBdt: seat.fareBdt,
      status,
    };
  });

  const cutoffPassed = isWithinBookingCutoff(trip.departureAt, trip.bookingCutoffMinutes, now);

  return {
    trip: {
      id: String(trip._id),
      departureAt: trip.departureAt,
      arrivalAt: trip.arrivalAt,
      baseFareBdt: trip.baseFareBdt,
      bookingCutoffMinutes: trip.bookingCutoffMinutes,
      status: trip.status,
      isBookingOpen: trip.status === "SCHEDULED" && !cutoffPassed,
      seatLayoutSnapshot: trip.seatLayoutSnapshot,
      operator: projectPublicOperator(operator),
      bus: bus
        ? {
            id: String(bus._id),
            coachType: bus.coachType,
            coachNumber: bus.coachNumber,
            titleEn: bus.titleEn,
            titleBn: bus.titleBn || bus.titleEn,
          }
        : null,
      route: route
        ? {
            id: String(route._id),
            routeCode: route.routeCode,
            origin: projectPublicLocation(origin),
            destination: projectPublicLocation(destination),
            stops: stops.map((stop) => ({
              id: String(stop._id),
              nameEn: stop.nameEn,
              nameBn: stop.nameBn || null,
              stopType: stop.stopType,
              stopOrder: stop.stopOrder,
              offsetMinutes: stop.offsetMinutes,
            })),
          }
        : null,
      counts,
    },
    seats,
  };
}
