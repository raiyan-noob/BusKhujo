import { ObjectId } from "mongodb";
import { TIMEZONE } from "../../config/constants.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { getDhakaDateWindowUtc } from "../../utils/dhakaTime.js";

function toDhakaDateString(dateValue) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(dateValue));
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Aggregates operator gross confirmed BDT sales (`PAID` + `CONFIRMED` bookings, `৳0` fee)
 * separately from counter-blocked seats across trips and Asia/Dhaka dates (`TASK-020`).
 *
 * @param {import("mongodb").Db} db
 * @param {import("mongodb").ObjectId} operatorId
 * @param {{ fromDate?: string, toDate?: string }} [query]
 */
export async function getOperatorRevenue(db, operatorId, query = {}) {
  if (query.fromDate && query.toDate && query.fromDate > query.toDate) {
    throw new AppError("fromDate must not be after toDate", {
      statusCode: 400,
      code: "INVALID_DATE_RANGE",
    });
  }

  const tripFilter = { operatorId };
  if (query.fromDate || query.toDate) {
    tripFilter.departureAt = {};
    if (query.fromDate) {
      tripFilter.departureAt.$gte = getDhakaDateWindowUtc(query.fromDate).startUtc;
    }
    if (query.toDate) {
      tripFilter.departureAt.$lte = getDhakaDateWindowUtc(query.toDate).endUtc;
    }
  }

  const trips = await db
    .collection("trips")
    .find(tripFilter)
    .sort({ departureAt: -1 })
    .toArray();

  if (trips.length === 0) {
    return {
      totals: {
        grossConfirmedBdt: 0,
        platformFeeBdt: 0,
        confirmedBookingsCount: 0,
        onlineSeatsSold: 0,
        counterBlockedSeats: 0,
        totalTrips: 0,
      },
      byDate: [],
      byTrip: [],
    };
  }

  const tripIds = trips.map((t) => t._id);
  const routeIds = [...new Set(trips.map((t) => String(t.routeId)))].map((id) => new ObjectId(id));
  const busIds = [...new Set(trips.map((t) => String(t.busId)))].map((id) => new ObjectId(id));

  const [confirmedBookings, seats, routes, buses] = await Promise.all([
    db
      .collection("bookings")
      .find({ operatorId, tripId: { $in: tripIds }, status: "CONFIRMED" })
      .toArray(),
    db
      .collection("trip_seat_inventory")
      .find(
        { tripId: { $in: tripIds } },
        { projection: { tripId: 1, status: 1 } }
      )
      .toArray(),
    db.collection("routes").find({ _id: { $in: routeIds } }).toArray(),
    db.collection("buses").find({ _id: { $in: busIds } }).toArray(),
  ]);

  const confirmedBookingIds = confirmedBookings.map((b) => b._id);
  const paidPayments = confirmedBookingIds.length
    ? await db
        .collection("payments")
        .find({ bookingId: { $in: confirmedBookingIds }, status: "PAID" })
        .toArray()
    : [];

  const paidByBookingId = new Map(paidPayments.map((p) => [String(p.bookingId), p]));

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

  const perTripStats = new Map();
  for (const t of trips) {
    perTripStats.set(String(t._id), {
      grossConfirmedBdt: 0,
      confirmedBookingsCount: 0,
      onlineSeatsSold: 0,
      counterBlockedSeats: 0,
    });
  }

  for (const seat of seats) {
    if (seat.status === "BLOCKED") {
      const entry = perTripStats.get(String(seat.tripId));
      if (entry) entry.counterBlockedSeats += 1;
    }
  }

  for (const booking of confirmedBookings) {
    const payment = paidByBookingId.get(String(booking._id));
    // Strictly match confirmed + PAID bookings per TASK-020 acceptance criteria
    if (!payment) continue;
    const entry = perTripStats.get(String(booking.tripId));
    if (!entry) continue;
    entry.grossConfirmedBdt += payment.amountBdt;
    entry.confirmedBookingsCount += 1;
    entry.onlineSeatsSold += booking.seatCount;
  }

  const byDateMap = new Map();
  const byTrip = [];

  let totalGross = 0;
  let totalBookings = 0;
  let totalOnlineSeats = 0;
  let totalBlocked = 0;

  for (const trip of trips) {
    const stat = perTripStats.get(String(trip._id));
    const dhakaDate = toDhakaDateString(trip.departureAt);
    const route = routeMap.get(String(trip.routeId));
    const bus = busMap.get(String(trip.busId));
    const origin = route ? locMap.get(String(route.originLocationId)) : null;
    const dest = route ? locMap.get(String(route.destinationLocationId)) : null;

    totalGross += stat.grossConfirmedBdt;
    totalBookings += stat.confirmedBookingsCount;
    totalOnlineSeats += stat.onlineSeatsSold;
    totalBlocked += stat.counterBlockedSeats;

    if (!byDateMap.has(dhakaDate)) {
      byDateMap.set(dhakaDate, {
        date: dhakaDate,
        grossConfirmedBdt: 0,
        confirmedBookingsCount: 0,
        onlineSeatsSold: 0,
        counterBlockedSeats: 0,
        tripsCount: 0,
      });
    }
    const dayBucket = byDateMap.get(dhakaDate);
    dayBucket.grossConfirmedBdt += stat.grossConfirmedBdt;
    dayBucket.confirmedBookingsCount += stat.confirmedBookingsCount;
    dayBucket.onlineSeatsSold += stat.onlineSeatsSold;
    dayBucket.counterBlockedSeats += stat.counterBlockedSeats;
    dayBucket.tripsCount += 1;

    byTrip.push({
      tripId: String(trip._id),
      departureAt: trip.departureAt,
      dhakaDate,
      status: trip.status,
      routeCode: route?.routeCode || "",
      originNameEn: origin?.nameEn || "",
      originNameBn: origin?.nameBn || origin?.nameEn || "",
      destinationNameEn: dest?.nameEn || "",
      destinationNameBn: dest?.nameBn || dest?.nameEn || "",
      coachNumber: bus?.coachNumber || "",
      coachType: bus?.coachType || "",
      grossConfirmedBdt: stat.grossConfirmedBdt,
      platformFeeBdt: 0,
      confirmedBookingsCount: stat.confirmedBookingsCount,
      onlineSeatsSold: stat.onlineSeatsSold,
      counterBlockedSeats: stat.counterBlockedSeats,
    });
  }

  const byDate = Array.from(byDateMap.values()).sort((a, b) =>
    a.date > b.date ? -1 : a.date < b.date ? 1 : 0
  );

  return {
    totals: {
      grossConfirmedBdt: totalGross,
      platformFeeBdt: 0,
      confirmedBookingsCount: totalBookings,
      onlineSeatsSold: totalOnlineSeats,
      counterBlockedSeats: totalBlocked,
      totalTrips: trips.length,
    },
    byDate,
    byTrip,
  };
}
