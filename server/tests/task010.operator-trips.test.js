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

const env = loadTestEnv();

async function createAdminAgent() {
  const agent = request.agent(app);
  const res = await agent
    .post("/api/auth/sign-up/email")
    .set("Origin", "http://localhost:3000")
    .send({
      name: "Admin",
      email: "admin-t10@buskhujo.test",
      password: "Password123!",
      phone: "01700000020",
    });
  expect(res.status).toBe(200);
  await db
    .collection("users")
    .updateOne({ email: "admin-t10@buskhujo.test" }, { $set: { role: "ADMIN" } });
  return agent;
}

async function provisionOperatorWithSupply(adminAgent, suffix = "1") {
  await seedLocations(db);
  const dhaka = await db.collection("locations").findOne({ slug: "dhaka" });
  const coxs = await db.collection("locations").findOne({ slug: "coxs-bazar" });

  const ownerEmail = `op-${suffix}@buskhujo.test`;
  const createOp = await adminAgent.post("/api/v1/admin/operators").send({
    ownerName: `Owner ${suffix}`,
    ownerEmail,
    ownerPassword: "StrongPassword123!",
    nameEn: `Paribahan ${suffix}`,
    contactPhone: `0171111112${suffix}`,
  });
  expect(createOp.status).toBe(201);

  const opAgent = request.agent(app);
  await opAgent
    .post("/api/auth/sign-in/email")
    .set("Origin", "http://localhost:3000")
    .send({ email: ownerEmail, password: "StrongPassword123!" });

  const layoutRes = await opAgent.post("/api/v1/operator/seat-layouts").send({
    nameEn: "Hino 36 AC",
    layoutType: "2x2",
    rows: 9,
  });
  expect(layoutRes.status).toBe(201);

  const busRes = await opAgent.post("/api/v1/operator/buses").send({
    seatLayoutId: layoutRes.body.layout.id,
    coachNumber: `DHK-100-${suffix}`,
    titleEn: "Hino Gold",
    coachType: "AC",
  });
  expect(busRes.status).toBe(201);

  const routeRes = await opAgent.post("/api/v1/operator/routes").send({
    originLocationId: String(dhaka._id),
    destinationLocationId: String(coxs._id),
    routeCode: `DHK-CXB-${suffix}`,
    stops: [
      { nameEn: "Gabtoli", stopType: "BOARDING", stopOrder: 1, offsetMinutes: 0 },
      { nameEn: "Kolatoli", stopType: "DROPPING", stopOrder: 2, offsetMinutes: 600 },
    ],
  });
  expect(routeRes.status).toBe(201);

  return {
    opAgent,
    layoutId: layoutRes.body.layout.id,
    busId: busRes.body.bus.id,
    routeId: routeRes.body.route.id,
  };
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  mongoUri = replSet.getUri("buskhujo_task010_test");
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

describe("TASK-010: Trip Scheduling, Snapshots, Per-Trip Seats & Cancellation (TC-018..TC-020, TC-041)", () => {
  it("TC-018 (Part 2): rejects trip where arrivalAt <= departureAt", async () => {
    const adminAgent = await createAdminAgent();
    const { opAgent, busId, routeId } = await provisionOperatorWithSupply(adminAgent, "1");

    const badRes = await opAgent.post("/api/v1/operator/trips").send({
      routeId,
      busId,
      departureDate: "2027-12-10",
      departureTime: "22:30",
      arrivalDate: "2027-12-10",
      arrivalTime: "21:00",
      baseFareBdt: 1400,
    });
    expect(badRes.status).toBe(400);
    expect(badRes.body.error.code).toBe("INVALID_TRIP_SCHEDULE");
    expect(await db.collection("trips").countDocuments()).toBe(0);
    expect(await db.collection("trip_seat_inventory").countDocuments()).toBe(0);
  });

  it("TC-019: pre-seeds 36 seats with Asia/Dhaka UTC timestamps and keeps immutable snapshot if layout changes later", async () => {
    const adminAgent = await createAdminAgent();
    const { opAgent, layoutId, busId, routeId } = await provisionOperatorWithSupply(adminAgent, "2");

    const createRes = await opAgent.post("/api/v1/operator/trips").send({
      routeId,
      busId,
      departureDate: "2027-12-15",
      departureTime: "23:30",
      arrivalDate: "2027-12-16",
      arrivalTime: "09:30",
      baseFareBdt: 1400,
      bookingCutoffMinutes: 45,
    });
    expect(createRes.status).toBe(201);
    const tripId = createRes.body.trip.id;
    expect(createRes.body.trip.departureAt).toBe("2027-12-15T17:30:00.000Z");
    expect(createRes.body.trip.seatCounts.available).toBe(36);

    const seededSeats = await db
      .collection("trip_seat_inventory")
      .find({ tripId: new ObjectId(tripId) })
      .toArray();
    expect(seededSeats.length).toBe(36);
    expect(seededSeats.every((s) => s.status === "AVAILABLE" && s.fareBdt === 1400)).toBe(true);

    // Edit layout template to 10 rows (40 seats) later -> existing trip stays 36 seats
    const patchLayout = await opAgent.patch(`/api/v1/operator/seat-layouts/${layoutId}`).send({
      rows: 10,
    });
    expect(patchLayout.status).toBe(200);
    expect(patchLayout.body.layout.totalSeats).toBe(40);

    const detail = await opAgent.get(`/api/v1/operator/trips/${tripId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.trip.seatLayoutSnapshot.totalSeats).toBe(36);
    expect(detail.body.seats.length).toBe(36);
  });

  it("TC-020: isolates seat inventory strictly per trip even when the same bus runs two trips", async () => {
    const adminAgent = await createAdminAgent();
    const { opAgent, busId, routeId } = await provisionOperatorWithSupply(adminAgent, "3");

    const tripX = await opAgent.post("/api/v1/operator/trips").send({
      routeId,
      busId,
      departureDate: "2027-12-10",
      departureTime: "22:00",
      arrivalDate: "2027-12-11",
      arrivalTime: "08:00",
      baseFareBdt: 1200,
    });
    const tripY = await opAgent.post("/api/v1/operator/trips").send({
      routeId,
      busId,
      departureDate: "2027-12-11",
      departureTime: "22:00",
      arrivalDate: "2027-12-12",
      arrivalTime: "08:00",
      baseFareBdt: 1200,
    });
    expect(tripX.status).toBe(201);
    expect(tripY.status).toBe(201);

    // Mark A1 BOOKED on Trip X directly -> Trip Y A1 must stay AVAILABLE
    await db.collection("trip_seat_inventory").updateOne(
      { tripId: new ObjectId(tripX.body.trip.id), seatCode: "A1" },
      { $set: { status: "BOOKED", activeBookingId: new ObjectId() } }
    );

    const detailX = await opAgent.get(`/api/v1/operator/trips/${tripX.body.trip.id}`);
    const detailY = await opAgent.get(`/api/v1/operator/trips/${tripY.body.trip.id}`);
    expect(detailX.body.seats.find((s) => s.seatCode === "A1").status).toBe("BOOKED");
    expect(detailY.body.seats.find((s) => s.seatCode === "A1").status).toBe("AVAILABLE");
  });

  it("TC-041 & OQ-004: cancels trip with 0 confirmed bookings (releasing holds) and guards confirmed bookings", async () => {
    const adminAgent = await createAdminAgent();
    const { opAgent, busId, routeId } = await provisionOperatorWithSupply(adminAgent, "4");

    const tripRes = await opAgent.post("/api/v1/operator/trips").send({
      routeId,
      busId,
      departureDate: "2027-12-20",
      departureTime: "22:00",
      arrivalDate: "2027-12-21",
      arrivalTime: "08:00",
      baseFareBdt: 1500,
    });
    const tripId = new ObjectId(tripRes.body.trip.id);

    // Seed an active PENDING_PAYMENT hold on A1 to ensure cancellation expires/releases it
    const pendingBookingId = new ObjectId();
    await db.collection("bookings").insertOne({
      _id: pendingBookingId,
      pnrCode: null,
      userId: new ObjectId(),
      tripId,
      operatorId: new ObjectId(tripRes.body.trip.operatorId),
      boardingStopId: new ObjectId(),
      droppingStopId: new ObjectId(),
      contactName: "Test",
      contactPhone: "+8801712345678",
      seatCount: 1,
      subtotalBdt: 1500,
      discountBdt: 0,
      serviceFeeBdt: 0,
      totalAmountBdt: 1500,
      currency: "BDT",
      status: "PENDING_PAYMENT",
      holdExpiresAt: new Date(Date.now() + 300_000),
      tripSnapshot: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection("trip_seat_inventory").updateOne(
      { tripId, seatCode: "A1" },
      {
        $set: {
          status: "LOCKED",
          lockExpiresAt: new Date(Date.now() + 300_000),
          activeBookingId: pendingBookingId,
        },
      }
    );

    const cancelRes = await opAgent
      .patch(`/api/v1/operator/trips/${tripRes.body.trip.id}/cancel`)
      .send({});
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.trip.status).toBe("CANCELLED_BY_OPERATOR");
    expect(cancelRes.body.expiredPendingHoldsCount).toBe(1);

    const updatedBooking = await db.collection("bookings").findOne({ _id: pendingBookingId });
    expect(updatedBooking.status).toBe("EXPIRED");
    const releasedSeat = await db.collection("trip_seat_inventory").findOne({ tripId, seatCode: "A1" });
    expect(releasedSeat.status).toBe("AVAILABLE");

    // Second trip with a CONFIRMED booking triggers OQ-004 409 warning unless confirmWithBookings=true
    const trip2Res = await opAgent.post("/api/v1/operator/trips").send({
      routeId,
      busId,
      departureDate: "2027-12-21",
      departureTime: "22:00",
      arrivalDate: "2027-12-22",
      arrivalTime: "08:00",
      baseFareBdt: 1500,
    });
    const trip2Id = new ObjectId(trip2Res.body.trip.id);
    await db.collection("bookings").insertOne({
      _id: new ObjectId(),
      pnrCode: "BK-271221-AB23",
      userId: new ObjectId(),
      tripId: trip2Id,
      operatorId: new ObjectId(trip2Res.body.trip.operatorId),
      boardingStopId: new ObjectId(),
      droppingStopId: new ObjectId(),
      contactName: "Confirmed Traveler",
      contactPhone: "+8801812345678",
      seatCount: 1,
      subtotalBdt: 1500,
      discountBdt: 0,
      serviceFeeBdt: 0,
      totalAmountBdt: 1500,
      currency: "BDT",
      status: "CONFIRMED",
      holdExpiresAt: new Date(Date.now() + 300_000),
      tripSnapshot: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const guardedCancel = await opAgent
      .patch(`/api/v1/operator/trips/${trip2Res.body.trip.id}/cancel`)
      .send({});
    expect(guardedCancel.status).toBe(409);
    expect(guardedCancel.body.error.code).toBe("TRIP_HAS_CONFIRMED_BOOKINGS");

    const forcedCancel = await opAgent
      .patch(`/api/v1/operator/trips/${trip2Res.body.trip.id}/cancel`)
      .send({ confirmWithBookings: true });
    expect(forcedCancel.status).toBe(200);
    expect(forcedCancel.body.confirmedBookingsCount).toBe(1);
  });
});
