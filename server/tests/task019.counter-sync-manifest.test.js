import { ObjectId } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadTestEnv } from "./helpers/testEnv.js";
import { closeDatabase, connectToDatabase } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrations/runner.js";
import { seedLocations } from "../src/db/seeds/seedLocations.js";
import { createAuth } from "../src/auth/betterAuth.js";
import { createApp } from "../src/app.js";
import { blockOperatorSeats } from "../src/modules/trips/counterSync.service.js";

let replSet;
let mongoUri;
let client;
let db;
let app;

const env = loadTestEnv();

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

async function createUserAgent(email, phone, role = "PASSENGER") {
  const agent = request.agent(app);
  const res = await agent
    .post("/api/auth/sign-up/email")
    .set("Origin", "http://localhost:3000")
    .send({ name: email.split("@")[0], email, password: "Password123!", phone });
  expect(res.status).toBe(200);
  if (role !== "PASSENGER") {
    await db.collection("users").updateOne({ email }, { $set: { role } });
  }
  return { agent, userId: res.body.user.id };
}

async function provisionOperatorTrip(adminAgent, suffix, phoneLastDigit = "1") {
  await seedLocations(db);
  const dhaka = await db.collection("locations").findOne({ slug: "dhaka" });
  const coxs = await db.collection("locations").findOne({ slug: "coxs-bazar" });

  const ownerEmail = `op19-${suffix}@buskhujo.test`;
  const createOp = await adminAgent.post("/api/v1/admin/operators").send({
    ownerName: `Owner ${suffix}`,
    ownerEmail,
    ownerPassword: "Password123!",
    nameEn: `Paribahan ${suffix}`,
    contactPhone: `017111190${phoneLastDigit}${phoneLastDigit}`,
  });
  expect(createOp.status).toBe(201);

  const opAgent = request.agent(app);
  await opAgent
    .post("/api/auth/sign-in/email")
    .set("Origin", "http://localhost:3000")
    .send({ email: ownerEmail, password: "Password123!" });

  const layoutRes = await opAgent.post("/api/v1/operator/seat-layouts").send({
    nameEn: "Hino 36 AC",
    layoutType: "2x2",
    rows: 9,
  });
  const busRes = await opAgent.post("/api/v1/operator/buses").send({
    seatLayoutId: layoutRes.body.layout.id,
    coachNumber: `DHK-19-${suffix}`,
    titleEn: "Hino AC",
    coachType: "AC",
  });
  const routeRes = await opAgent.post("/api/v1/operator/routes").send({
    originLocationId: String(dhaka._id),
    destinationLocationId: String(coxs._id),
    routeCode: `DHK-CXB-19-${suffix}`,
    stops: [
      { nameEn: "Gabtoli", stopType: "BOARDING", stopOrder: 1, offsetMinutes: 0 },
      { nameEn: "Kolatoli", stopType: "DROPPING", stopOrder: 2, offsetMinutes: 540 },
    ],
  });

  const depDate = futureDhakaDate(7);
  const tripRes = await opAgent.post("/api/v1/operator/trips").send({
    routeId: routeRes.body.route.id,
    busId: busRes.body.bus.id,
    departureDate: depDate,
    departureTime: "22:00",
    arrivalDate: futureDhakaDate(8),
    arrivalTime: "07:00",
    baseFareBdt: 1400,
    bookingCutoffMinutes: 30,
  });
  expect(tripRes.status).toBe(201);

  return {
    operatorId: new ObjectId(createOp.body.operator.id),
    opAgent,
    tripId: tripRes.body.trip.id,
    boardingId: routeRes.body.route.stops[0].id,
    droppingId: routeRes.body.route.stops[1].id,
  };
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  mongoUri = replSet.getUri("buskhujo_task019_test");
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

describe("TASK-019: Operator Counter Seat Sync & Confirmed Manifest", () => {
  it("syncs block/unblock to passenger map, enforces atomic 409 rollback on LOCKED conflict (TC-038), filters confirmed manifest only, and isolates tenants (TC-016)", async () => {
    const { agent: adminAgent } = await createUserAgent("admin19@test.com", "01700000091", "ADMIN");
    const opA = await provisionOperatorTrip(adminAgent, "a", "1");
    const opB = await provisionOperatorTrip(adminAgent, "b", "2");
    const { agent: passenger } = await createUserAgent("pax19@test.com", "01700000092");

    // 1. Block AVAILABLE seats ["A1", "A2"] -> immediately reflects on public seat map & unblocks back cleanly
    const blockRes = await opA.opAgent.patch(`/api/v1/operator/trips/${opA.tripId}/seats/block`).send({
      seatCodes: ["A1", "A2"],
      reason: "Counter walk-in",
    });
    expect(blockRes.status).toBe(200);
    expect(blockRes.body.trip.seatCounts.blocked).toBe(2);

    const publicAfterBlock = await request(app).get(`/api/v1/trips/${opA.tripId}`);
    expect(publicAfterBlock.status).toBe(200);
    expect(publicAfterBlock.body.seats.find((s) => s.seatCode === "A1").status).toBe("BLOCKED");
    expect(publicAfterBlock.body.seats.find((s) => s.seatCode === "A2").status).toBe("BLOCKED");

    const unblockRes = await opA.opAgent
      .patch(`/api/v1/operator/trips/${opA.tripId}/seats/unblock`)
      .send({ seatCodes: ["A1"] });
    expect(unblockRes.status).toBe(200);
    expect(unblockRes.body.trip.seatCounts.blocked).toBe(1);

    // 2. TC-038 online lock contention: Passenger holds C1 -> Operator tries to block ["C1", "C2"]
    const holdRes = await passenger.post("/api/v1/bookings/hold").send({
      tripId: opA.tripId,
      seatCodes: ["C1"],
      boardingStopId: opA.boardingId,
      droppingStopId: opA.droppingId,
      contactName: "Online Buyer",
      contactPhone: "01712345678",
    });
    expect(holdRes.status).toBe(201);

    const conflictBlock = await opA.opAgent
      .patch(`/api/v1/operator/trips/${opA.tripId}/seats/block`)
      .send({ seatCodes: ["C2", "C1"], reason: "Late counter" });
    expect(conflictBlock.status).toBe(409);
    expect(conflictBlock.body.error.code).toBe("SEAT_CONFLICT");

    // Verify rollback: neither C1 (stays LOCKED) nor C2 (stays AVAILABLE) changed
    const publicCheck = await request(app).get(`/api/v1/trips/${opA.tripId}`);
    expect(publicCheck.body.seats.find((s) => s.seatCode === "C1").status).toBe("LOCKED");
    expect(publicCheck.body.seats.find((s) => s.seatCode === "C2").status).toBe("AVAILABLE");

    // 3. Manifest returns confirmed passengers only (excludes C1 which is PENDING_PAYMENT)
    const manifestBefore = await opA.opAgent.get(`/api/v1/operator/trips/${opA.tripId}/manifest`);
    expect(manifestBefore.status).toBe(200);
    expect(manifestBefore.body.manifest).toHaveLength(0);

    // Simulate one CONFIRMED booking on B1 directly in DB for manifest check
    const confirmedBookingId = new ObjectId();
    const b1Seat = await db
      .collection("trip_seat_inventory")
      .findOne({ tripId: new ObjectId(opA.tripId), seatCode: "B1" });
    await db
      .collection("trip_seat_inventory")
      .updateOne({ _id: b1Seat._id }, { $set: { status: "BOOKED", activeBookingId: confirmedBookingId } });
    await db.collection("bookings").insertOne({
      _id: confirmedBookingId,
      userId: new ObjectId(),
      tripId: new ObjectId(opA.tripId),
      operatorId: opA.operatorId,
      boardingStopId: new ObjectId(opA.boardingId),
      droppingStopId: new ObjectId(opA.droppingId),
      pnrCode: "BK-261210-CONF",
      contactName: "Confirmed Traveler",
      contactPhone: "+8801812345678",
      seatCount: 1,
      subtotalBdt: 1400,
      discountBdt: 0,
      serviceFeeBdt: 0,
      totalAmountBdt: 1400,
      currency: "BDT",
      status: "CONFIRMED",
      holdExpiresAt: new Date(),
      tripSnapshot: {
        boardingStopNameEn: "Gabtoli",
        droppingStopNameEn: "Kolatoli",
        seatCodes: ["B1"],
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection("booking_passengers").insertOne({
      _id: new ObjectId(),
      bookingId: confirmedBookingId,
      tripSeatId: b1Seat._id,
      seatCode: "B1",
      fareBdt: 1400,
      passengerName: "Nusrat Jahan",
      passengerPhone: "+8801812345678",
      passengerGender: "FEMALE",
      isActiveSeatClaim: true,
    });

    const manifestAfter = await opA.opAgent.get(`/api/v1/operator/trips/${opA.tripId}/manifest`);
    expect(manifestAfter.status).toBe(200);
    expect(manifestAfter.body.manifest).toHaveLength(1);
    expect(manifestAfter.body.manifest[0]).toMatchObject({
      pnrCode: "BK-261210-CONF",
      seatCode: "B1",
      passengerName: "Nusrat Jahan",
    });

    // 4. TC-016 Tenant isolation: Operator B cannot block or read Operator A's manifest
    const opBManifest = await opB.opAgent.get(`/api/v1/operator/trips/${opA.tripId}/manifest`);
    expect(opBManifest.status).toBe(404);
    const opBBlock = await opB.opAgent
      .patch(`/api/v1/operator/trips/${opA.tripId}/seats/block`)
      .send({ seatCodes: ["D1"] });
    expect(opBBlock.status).toBe(404);
  });

  it("TC-039: rolls back counter block completely when a transient DB fault occurs mid-transaction", async () => {
    const { agent: adminAgent } = await createUserAgent("admin19f@test.com", "01700000095", "ADMIN");
    const opA = await provisionOperatorTrip(adminAgent, "f", "3");

    const origCollection = db.collection.bind(db);
    const spyCollection = vi.spyOn(db, "collection").mockImplementation((name) => {
      if (name === "audit_logs") {
        return {
          insertOne: async () => {
            throw new Error("Simulated transient MongoDB write failure");
          },
        };
      }
      return origCollection(name);
    });

    await expect(
      blockOperatorSeats(
        db,
        client,
        opA.operatorId,
        opA.tripId,
        { seatCodes: ["D1", "D2"], reason: "Fault test" },
        { userId: "u1", role: "OPERATOR" }
      )
    ).rejects.toThrow("Simulated transient MongoDB write failure");

    spyCollection.mockRestore();

    const seatsAfterFault = await db
      .collection("trip_seat_inventory")
      .find({ tripId: new ObjectId(opA.tripId), seatCode: { $in: ["D1", "D2"] } })
      .toArray();
    expect(seatsAfterFault.every((s) => s.status === "AVAILABLE")).toBe(true);
  });
});
