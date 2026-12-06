import { ObjectId } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadTestEnv } from "./helpers/testEnv.js";
import { closeDatabase, connectToDatabase } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrations/runner.js";
import { seedLocations } from "../src/db/seeds/seedLocations.js";
import { createAuth } from "../src/auth/betterAuth.js";
import { createApp } from "../src/app.js";

let replSet;
let mongoUri;
let client;
let db;
let app;

const env = loadTestEnv({ HOLD_TTL_SECONDS: "300", MAX_ACTIVE_HOLDS_PER_USER: "2" });

function futureDhakaDate(daysAhead = 5) {
  const future = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(future);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function addMinutesDate(dateStr, timeStr, offsetDays = 0) {
  const base = new Date(`${dateStr}T${timeStr}:00.000+06:00`);
  return new Date(base.getTime() + offsetDays * 24 * 60 * 60 * 1000);
}

async function createUserAgent(email, phone, role = "PASSENGER") {
  const agent = request.agent(app);
  const res = await agent
    .post("/api/auth/sign-up/email")
    .set("Origin", "http://localhost:3000")
    .send({
      name: email.split("@")[0],
      email,
      password: "Password123!",
      phone,
    });
  expect(res.status).toBe(200);
  if (role !== "PASSENGER") {
    await db.collection("users").updateOne({ email }, { $set: { role } });
  }
  return { agent, userId: res.body.user.id };
}

async function setupRouteAndTrips(adminAgent) {
  await seedLocations(db);
  const dhaka = await db.collection("locations").findOne({ slug: "dhaka" });
  const coxs = await db.collection("locations").findOne({ slug: "coxs-bazar" });
  const sylhet = await db.collection("locations").findOne({ slug: "sylhet" });

  // Approved operator
  const createOp = await adminAgent.post("/api/v1/admin/operators").send({
    ownerName: "Approved Owner",
    ownerEmail: "approved-m3@buskhujo.test",
    ownerPassword: "Password123!",
    nameEn: "Green Line",
    nameBn: "গ্রীন লাইন",
    contactPhone: "01711000011",
  });
  expect(createOp.status).toBe(201);

  const opAgent = request.agent(app);
  await opAgent
    .post("/api/auth/sign-in/email")
    .set("Origin", "http://localhost:3000")
    .send({ email: "approved-m3@buskhujo.test", password: "Password123!" });

  const layoutAcRes = await opAgent.post("/api/v1/operator/seat-layouts").send({
    nameEn: "Hino 36 AC",
    layoutType: "2x2",
    rows: 9,
  });
  const layoutSleeperRes = await opAgent.post("/api/v1/operator/seat-layouts").send({
    nameEn: "Sleeper 30",
    layoutType: "SLEEPER_2x1",
    rows: 5,
    deckCount: 2,
  });

  const busAcRes = await opAgent.post("/api/v1/operator/buses").send({
    seatLayoutId: layoutAcRes.body.layout.id,
    coachNumber: "DHK-AC-101",
    titleEn: "Business AC",
    coachType: "AC",
  });
  const busSleeperRes = await opAgent.post("/api/v1/operator/buses").send({
    seatLayoutId: layoutSleeperRes.body.layout.id,
    coachNumber: "DHK-SLP-202",
    titleEn: "Dream Sleeper",
    coachType: "SLEEPER",
  });

  const routeCxbRes = await opAgent.post("/api/v1/operator/routes").send({
    originLocationId: String(dhaka._id),
    destinationLocationId: String(coxs._id),
    routeCode: "DHK-CXB-M3",
    stops: [
      { nameEn: "Fakirapool", stopType: "BOARDING", stopOrder: 1, offsetMinutes: 0 },
      { nameEn: "Kolatoli", stopType: "DROPPING", stopOrder: 2, offsetMinutes: 540 },
    ],
  });

  const routeSylRes = await opAgent.post("/api/v1/operator/routes").send({
    originLocationId: String(dhaka._id),
    destinationLocationId: String(sylhet._id),
    routeCode: "DHK-SYL-M3",
    stops: [
      { nameEn: "Mohakhali", stopType: "BOARDING", stopOrder: 1, offsetMinutes: 0 },
      { nameEn: "Kadamtali", stopType: "DROPPING", stopOrder: 2, offsetMinutes: 360 },
    ],
  });

  const depDate = futureDhakaDate(5);
  const nextDate = futureDhakaDate(6);

  // Morning AC trip (08:00 Dhaka, 1000 BDT)
  const acTripRes = await opAgent.post("/api/v1/operator/trips").send({
    routeId: routeCxbRes.body.route.id,
    busId: busAcRes.body.bus.id,
    departureDate: depDate,
    departureTime: "08:00",
    arrivalDate: depDate,
    arrivalTime: "18:00",
    baseFareBdt: 1000,
    bookingCutoffMinutes: 30,
  });
  expect(acTripRes.status).toBe(201);

  // Night Sleeper trip (22:30 Dhaka, 2000 BDT)
  const sleeperTripRes = await opAgent.post("/api/v1/operator/trips").send({
    routeId: routeCxbRes.body.route.id,
    busId: busSleeperRes.body.bus.id,
    departureDate: depDate,
    departureTime: "22:30",
    arrivalDate: nextDate,
    arrivalTime: "08:30",
    baseFareBdt: 2000,
    bookingCutoffMinutes: 30,
  });
  expect(sleeperTripRes.status).toBe(201);

  // Sylhet trip on same date (10:00 Dhaka, 800 BDT) for multi-trip OQ-006 test
  const sylTripRes = await opAgent.post("/api/v1/operator/trips").send({
    routeId: routeSylRes.body.route.id,
    busId: busAcRes.body.bus.id,
    departureDate: depDate,
    departureTime: "10:00",
    arrivalDate: depDate,
    arrivalTime: "16:00",
    baseFareBdt: 800,
    bookingCutoffMinutes: 30,
  });
  expect(sylTripRes.status).toBe(201);

  const stops = routeCxbRes.body.route.stops;
  const sylStops = routeSylRes.body.route.stops;

  return {
    depDate,
    dhaka,
    coxs,
    sylhet,
    opAgent,
    acTripId: acTripRes.body.trip.id,
    sleeperTripId: sleeperTripRes.body.trip.id,
    sylTripId: sylTripRes.body.trip.id,
    cxbBoardingId: stops[0].id,
    cxbDroppingId: stops[1].id,
    sylBoardingId: sylStops[0].id,
    sylDroppingId: sylStops[1].id,
  };
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  mongoUri = replSet.getUri("buskhujo_task013_014_test");
  const conn = await connectToDatabase(mongoUri);
  client = conn.client;
  db = conn.db;
  await runMigrations(db);

  const auth = createAuth({ db, env });
  app = createApp({ env, client, db, auth });
}, 120_000);

afterAll(async () => {
  await closeDatabase();
  if (replSet) {
    await replSet.stop();
  }
});

beforeEach(async () => {
  const collections = await db.listCollections().toArray();
  for (const col of collections) {
    if (col.name !== "schema_migrations") {
      await db.collection(col.name).deleteMany({});
    }
  }
});

describe("TASK-013: Public Trip Search, Filter, Sort & Zero-PII Seat Map", () => {
  it("enforces past date rejection, cutoff/approval filtering, lazy expiry counts, filters, sort, NoSQL & zero PII (TC-021..023, TC-043, TC-044)", async () => {
    const { agent: adminAgent } = await createUserAgent("admin-m3@test.com", "01700000031", "ADMIN");
    const setup = await setupRouteAndTrips(adminAgent);

    // 1. Past Asia/Dhaka date rejected (`TC-021`)
    const pastRes = await request(app).get(
      `/api/v1/trips/search?from=dhaka&to=coxs-bazar&date=2020-01-01`
    );
    expect(pastRes.status).toBe(400);
    expect(pastRes.body.error.code).toBe("PAST_TRAVEL_DATE");

    // 2. NoSQL query injection rejected (`TC-043`)
    const sqliRes = await request(app).get(
      `/api/v1/trips/search?from=dhaka&to=coxs-bazar&date=${setup.depDate}&coachType[$gt]=`
    );
    expect(sqliRes.status).toBe(400);
    expect(sqliRes.body.error.code).toBe("INVALID_INPUT_OPERATOR");

    // 3. Cutoff-passed trip for today is excluded (`TC-021`)
    const todayDhaka = futureDhakaDate(0);
    const soonDep = new Date(Date.now() + 10 * 60 * 1000); // 10 mins from now, cutoff=30
    const pendingOpId = new ObjectId();
    const acTripDoc = await db.collection("trips").findOne({ _id: new ObjectId(setup.acTripId) });

    await db.collection("operators").insertOne({
      _id: pendingOpId,
      ownerUserId: new ObjectId(),
      slug: "pending-co",
      nameEn: "Pending Co",
      contactPhone: "+8801711119999",
      approvalStatus: "PENDING",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const pendingTripId = new ObjectId();
    await db.collection("trips").insertOne({
      ...acTripDoc,
      _id: pendingTripId,
      operatorId: pendingOpId,
    });
    const cutoffTripId = new ObjectId();
    await db.collection("trips").insertOne({
      ...acTripDoc,
      _id: cutoffTripId,
      departureAt: soonDep,
      arrivalAt: addMinutesDate(todayDhaka, "23:59", 1),
      bookingCutoffMinutes: 30,
    });

    const todaySearch = await request(app).get(
      `/api/v1/trips/search?from=dhaka&to=coxs-bazar&date=${todayDhaka}`
    );
    expect(todaySearch.status).toBe(200);
    expect(todaySearch.body.trips.some((t) => t.id === String(cutoffTripId))).toBe(false);

    // 4. TC-022 lazy expiry seat accounting on AC trip (36 seats: 2 BOOKED, 1 active LOCKED, 1 expired LOCKED, 2 BLOCKED => 31 available)
    const acTripOid = new ObjectId(setup.acTripId);
    const fakeBookingId = new ObjectId();
    await db
      .collection("trip_seat_inventory")
      .updateMany({ tripId: acTripOid, seatCode: { $in: ["A1", "A2"] } }, { $set: { status: "BOOKED", activeBookingId: fakeBookingId } });
    await db
      .collection("trip_seat_inventory")
      .updateOne(
        { tripId: acTripOid, seatCode: "A3" },
        { $set: { status: "LOCKED", lockExpiresAt: new Date(Date.now() + 60_000), activeBookingId: fakeBookingId } }
      );
    await db
      .collection("trip_seat_inventory")
      .updateOne(
        { tripId: acTripOid, seatCode: "A4" },
        { $set: { status: "LOCKED", lockExpiresAt: new Date(Date.now() - 5_000), activeBookingId: new ObjectId() } }
      );
    await db
      .collection("trip_seat_inventory")
      .updateMany({ tripId: acTripOid, seatCode: { $in: ["B1", "B2"] } }, { $set: { status: "BLOCKED", blockedReason: "Counter hold" } });

    const allCxb = await request(app).get(
      `/api/v1/trips/search?from=dhaka&to=coxs-bazar&date=${setup.depDate}&sort=fare_desc`
    );
    expect(allCxb.status).toBe(200);
    // Pending operator trip is excluded, so 2 trips returned
    expect(allCxb.body.trips).toHaveLength(2);
    // Highest fare first -> Sleeper (2000) then AC (1000)
    expect(allCxb.body.trips[0].id).toBe(setup.sleeperTripId);
    expect(allCxb.body.trips[1].id).toBe(setup.acTripId);
    expect(allCxb.body.trips[1].availableSeats).toBe(31);

    // 5. TC-023 filter coachType=SLEEPER&window=NIGHT
    const nightSleeper = await request(app).get(
      `/api/v1/trips/search?from=dhaka&to=coxs-bazar&date=${setup.depDate}&coachType=SLEEPER&window=NIGHT`
    );
    expect(nightSleeper.status).toBe(200);
    expect(nightSleeper.body.trips).toHaveLength(1);
    expect(nightSleeper.body.trips[0].id).toBe(setup.sleeperTripId);

    // 6. TC-044 zero PII in public trip detail & expired lock returned as AVAILABLE
    const detailRes = await request(app).get(`/api/v1/trips/${setup.acTripId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.trip.counts.available).toBe(31);
    const a4Seat = detailRes.body.seats.find((s) => s.seatCode === "A4");
    expect(a4Seat.status).toBe("AVAILABLE");
    for (const s of detailRes.body.seats) {
      expect(s.activeBookingId).toBeUndefined();
      expect(s.userId).toBeUndefined();
      expect(s.phone).toBeUndefined();
      expect(s.email).toBeUndefined();
      expect(s.blockedReason).toBeUndefined();
    }
  });
});

describe("TASK-014: Atomic HOLD_SEATS Transactions, Concurrency & My Bookings", () => {
  it("enforces fare integrity, max 4 seats, partial conflict rollback, lazy expiry, BR-012, OQ-006, and owner RBAC (TC-025..029, TC-032, TC-033, TC-047)", async () => {
    const { agent: adminAgent } = await createUserAgent("admin-h@test.com", "01700000040", "ADMIN");
    const setup = await setupRouteAndTrips(adminAgent);
    const { agent: p1 } = await createUserAgent("p1@test.com", "01700000041");
    const { agent: p2 } = await createUserAgent("p2@test.com", "01700000042");

    // 1. Forged price field rejected (`TC-026`)
    const forgedRes = await p1.post("/api/v1/bookings/hold").send({
      tripId: setup.acTripId,
      seatCodes: ["A1"],
      boardingStopId: setup.cxbBoardingId,
      droppingStopId: setup.cxbDroppingId,
      contactName: "Passenger One",
      contactPhone: "01712345678",
      totalAmountBdt: 10,
    });
    expect(forgedRes.status).toBe(400);

    // 2. Max 4 seats (`TC-025`)
    const fiveSeatsRes = await p1.post("/api/v1/bookings/hold").send({
      tripId: setup.acTripId,
      seatCodes: ["A1", "A2", "A3", "A4", "B1"],
      boardingStopId: setup.cxbBoardingId,
      droppingStopId: setup.cxbDroppingId,
      contactName: "Passenger One",
      contactPhone: "01712345678",
    });
    expect(fiveSeatsRes.status).toBe(400);
    expect(fiveSeatsRes.body.error.code).toBe("MAX_SEATS_EXCEEDED");

    // 3. Partial conflict atomic rollback (`TC-027`)
    await db
      .collection("trip_seat_inventory")
      .updateOne(
        { tripId: new ObjectId(setup.acTripId), seatCode: "A2" },
        { $set: { status: "BOOKED", activeBookingId: new ObjectId() } }
      );
    const partialConflictRes = await p1.post("/api/v1/bookings/hold").send({
      tripId: setup.acTripId,
      seatCodes: ["A1", "A2"],
      boardingStopId: setup.cxbBoardingId,
      droppingStopId: setup.cxbDroppingId,
      contactName: "Passenger One",
      contactPhone: "01712345678",
    });
    expect(partialConflictRes.status).toBe(409);
    expect(partialConflictRes.body.error.code).toBe("SEAT_CONFLICT");
    const a1Check = await db
      .collection("trip_seat_inventory")
      .findOne({ tripId: new ObjectId(setup.acTripId), seatCode: "A1" });
    expect(a1Check.status).toBe("AVAILABLE");

    // 4. Concurrency burst on single seat ["B2"] from 10 distinct passengers (`TC-028`)
    const racers = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        createUserAgent(`racer-${idx}@test.com`, `016000000${String(idx).padStart(2, "0")}`)
      )
    );
    const burst = await Promise.all(
      racers.map((racer, idx) =>
        racer.agent.post("/api/v1/bookings/hold").send({
          tripId: setup.acTripId,
          seatCodes: ["B2"],
          boardingStopId: setup.cxbBoardingId,
          droppingStopId: setup.cxbDroppingId,
          contactName: `Racer ${idx}`,
          contactPhone: "01712345678",
        })
      )
    );
    const winners = burst.filter((r) => r.status === 201);
    const conflicts = burst.filter((r) => r.status === 409);
    expect(winners).toHaveLength(1);
    expect(conflicts).toHaveLength(9);

    const b2Seat = await db
      .collection("trip_seat_inventory")
      .findOne({ tripId: new ObjectId(setup.acTripId), seatCode: "B2" });
    const activeClaimsB2 = await db
      .collection("booking_passengers")
      .countDocuments({ tripSeatId: b2Seat._id, isActiveSeatClaim: true });
    expect(activeClaimsB2).toBe(1);

    // 5. Reverse-order concurrent hold (`TC-029`): ["C2", "C1"] vs ["C1", "C3"]
    const [rev1, rev2] = await Promise.all([
      p1.post("/api/v1/bookings/hold").send({
        tripId: setup.sleeperTripId,
        seatCodes: ["L-C2", "L-C1"],
        boardingStopId: setup.cxbBoardingId,
        droppingStopId: setup.cxbDroppingId,
        contactName: "P1",
        contactPhone: "01712345678",
      }),
      p2.post("/api/v1/bookings/hold").send({
        tripId: setup.sleeperTripId,
        seatCodes: ["L-C1", "L-C3"],
        boardingStopId: setup.cxbBoardingId,
        droppingStopId: setup.cxbDroppingId,
        contactName: "P2",
        contactPhone: "01812345678",
      }),
    ]);
    const revStatuses = [rev1.status, rev2.status].sort();
    expect(revStatuses).toEqual([201, 409]);

    // 6. BR-012 same-trip anti-hoarding (`TC-033`) + server fare zero-fee (`BR-005`)
    const winnerAgent = winners[0].req.cookies ? p1 : p1;
    // Use a fresh passenger p3 to test BR-012 and OQ-006 deterministically
    const { agent: p3 } = await createUserAgent("p3@test.com", "01900000043");
    const firstHold = await p3.post("/api/v1/bookings/hold").send({
      tripId: setup.acTripId,
      seatCodes: ["D1", "D2"],
      boardingStopId: setup.cxbBoardingId,
      droppingStopId: setup.cxbDroppingId,
      contactName: "P3",
      contactPhone: "01900000043",
    });
    expect(firstHold.status).toBe(201);
    expect(firstHold.body.booking.subtotalBdt).toBe(2000);
    expect(firstHold.body.booking.serviceFeeBdt).toBe(0);
    expect(firstHold.body.booking.totalAmountBdt).toBe(2000);

    const secondSameTripHold = await p3.post("/api/v1/bookings/hold").send({
      tripId: setup.acTripId,
      seatCodes: ["E1"],
      boardingStopId: setup.cxbBoardingId,
      droppingStopId: setup.cxbDroppingId,
      contactName: "P3",
      contactPhone: "01900000043",
    });
    expect(secondSameTripHold.status).toBe(201);

    // Prior hold seats D1/D2 must now be AVAILABLE and booking EXPIRED
    const oldBooking = await db
      .collection("bookings")
      .findOne({ _id: new ObjectId(firstHold.body.booking.id) });
    expect(oldBooking.status).toBe("EXPIRED");
    const d1Seat = await db
      .collection("trip_seat_inventory")
      .findOne({ tripId: new ObjectId(setup.acTripId), seatCode: "D1" });
    expect(d1Seat.status).toBe("AVAILABLE");

    // 7. OQ-006 max 2 active holds across different trips (`TC-047`)
    const holdSyl = await p3.post("/api/v1/bookings/hold").send({
      tripId: setup.sylTripId,
      seatCodes: ["A1"],
      boardingStopId: setup.sylBoardingId,
      droppingStopId: setup.sylDroppingId,
      contactName: "P3",
      contactPhone: "01900000043",
    });
    expect(holdSyl.status).toBe(201);

    const holdSleeperCap = await p3.post("/api/v1/bookings/hold").send({
      tripId: setup.sleeperTripId,
      seatCodes: ["L-A1"],
      boardingStopId: setup.cxbBoardingId,
      droppingStopId: setup.cxbDroppingId,
      contactName: "P3",
      contactPhone: "01900000043",
    });
    expect(holdSleeperCap.status).toBe(429);
    expect(holdSleeperCap.body.error.code).toBe("MAX_PENDING_HOLDS_REACHED");

    // 8. Lazy lock expiry reclamation (`TC-032`)
    await db
      .collection("trip_seat_inventory")
      .updateOne(
        { tripId: new ObjectId(setup.acTripId), seatCode: "E1" },
        { $set: { lockExpiresAt: new Date(Date.now() - 2000) } }
      );
    await db
      .collection("bookings")
      .updateOne(
        { _id: new ObjectId(secondSameTripHold.body.booking.id) },
        { $set: { holdExpiresAt: new Date(Date.now() - 2000) } }
      );

    const reclaimed = await p2.post("/api/v1/bookings/hold").send({
      tripId: setup.acTripId,
      seatCodes: ["E1"],
      boardingStopId: setup.cxbBoardingId,
      droppingStopId: setup.cxbDroppingId,
      contactName: "P2",
      contactPhone: "01812345678",
    });
    expect(reclaimed.status).toBe(201);
    const staleE1Booking = await db
      .collection("bookings")
      .findOne({ _id: new ObjectId(secondSameTripHold.body.booking.id) });
    expect(staleE1Booking.status).toBe("EXPIRED");

    // 9. Owner check on GET /api/v1/bookings/:id & My Bookings + 501 Payment stub check
    const myRes = await p2.get("/api/v1/bookings/my");
    expect(myRes.status).toBe(200);
    expect(myRes.body.bookings.some((b) => b.id === reclaimed.body.booking.id)).toBe(true);

    const ownerGet = await p2.get(`/api/v1/bookings/${reclaimed.body.booking.id}`);
    expect(ownerGet.status).toBe(200);

    const nonOwnerGet = await p1.get(`/api/v1/bookings/${reclaimed.body.booking.id}`);
    expect(nonOwnerGet.status).toBe(403);

    const payStub = await p2.post("/api/v1/payments/initiate").send({
      bookingId: reclaimed.body.booking.id,
      locale: "en",
    });
    expect(payStub.status).toBe(501);
    expect(payStub.body.error.code).toBe("SSLCOMMERZ_NOT_IMPLEMENTED");
    void winnerAgent;
  });
});
