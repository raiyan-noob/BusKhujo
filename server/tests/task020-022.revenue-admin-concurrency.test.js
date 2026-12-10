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

async function setupApprovedOperatorTrip(adminAgent) {
  await seedLocations(db);
  const dhaka = await db.collection("locations").findOne({ slug: "dhaka" });
  const coxs = await db.collection("locations").findOne({ slug: "coxs-bazar" });

  const createOp = await adminAgent.post("/api/v1/admin/operators").send({
    ownerName: "Rev Owner",
    ownerEmail: "op-rev@buskhujo.test",
    ownerPassword: "Password123!",
    nameEn: "Shyamoli NR",
    nameBn: "শ্যামলী এনআর",
    contactPhone: "01711009911",
  });
  expect(createOp.status).toBe(201);

  const opAgent = request.agent(app);
  await opAgent
    .post("/api/auth/sign-in/email")
    .set("Origin", "http://localhost:3000")
    .send({ email: "op-rev@buskhujo.test", password: "Password123!" });

  const layoutRes = await opAgent.post("/api/v1/operator/seat-layouts").send({
    nameEn: "Hino 36 AC",
    layoutType: "2x2",
    rows: 9,
  });
  const busRes = await opAgent.post("/api/v1/operator/buses").send({
    seatLayoutId: layoutRes.body.layout.id,
    coachNumber: "DHK-20-100",
    titleEn: "Shyamoli AC",
    coachType: "AC",
  });
  const routeRes = await opAgent.post("/api/v1/operator/routes").send({
    originLocationId: String(dhaka._id),
    destinationLocationId: String(coxs._id),
    routeCode: "DHK-CXB-20",
    stops: [
      { nameEn: "Kallyanpur", stopType: "BOARDING", stopOrder: 1, offsetMinutes: 0 },
      { nameEn: "Kolatoli", stopType: "DROPPING", stopOrder: 2, offsetMinutes: 540 },
    ],
  });

  const depDate = futureDhakaDate(10);
  const tripRes = await opAgent.post("/api/v1/operator/trips").send({
    routeId: routeRes.body.route.id,
    busId: busRes.body.bus.id,
    departureDate: depDate,
    departureTime: "21:00",
    arrivalDate: futureDhakaDate(11),
    arrivalTime: "06:00",
    baseFareBdt: 1500,
    bookingCutoffMinutes: 30,
  });
  expect(tripRes.status).toBe(201);

  return {
    depDate,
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
  mongoUri = replSet.getUri("buskhujo_task020_022_test");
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

describe("TASK-020 & TASK-021: Operator Revenue & Admin Oversight", () => {
  it("aggregates confirmed PAID BDT sales separately from counter-blocked seats, resolves conflict refunds with audit log (TC-042), manages users with session invalidation, and computes analytics", async () => {
    const { agent: adminAgent, userId: adminUserId } = await createUserAgent(
      "admin20@test.com",
      "01700000201",
      "ADMIN"
    );
    const setup = await setupApprovedOperatorTrip(adminAgent);
    const { agent: paxAgent, userId: paxUserId } = await createUserAgent(
      "pax20@test.com",
      "01700000202"
    );

    // 1. Operator counter-blocks 2 seats (tracked separately, 0 online revenue)
    await setup.opAgent
      .patch(`/api/v1/operator/trips/${setup.tripId}/seats/block`)
      .send({ seatCodes: ["A1", "A2"] });

    // 2. Passenger creates 1 unpaid hold (C1) which must be EXCLUDED from confirmed revenue
    const pendingHold = await paxAgent.post("/api/v1/bookings/hold").send({
      tripId: setup.tripId,
      seatCodes: ["C1"],
      boardingStopId: setup.boardingId,
      droppingStopId: setup.droppingId,
      contactName: "Pending User",
      contactPhone: "01712345678",
    });
    expect(pendingHold.status).toBe(201);

    // 3. Seed 1 CONFIRMED + PAID booking for 2 seats (2 * 1500 = 3000 BDT)
    const paidBookingId = new ObjectId();
    const paymentId = new ObjectId();
    await db.collection("bookings").insertOne({
      _id: paidBookingId,
      userId: new ObjectId(paxUserId),
      tripId: new ObjectId(setup.tripId),
      operatorId: setup.operatorId,
      boardingStopId: new ObjectId(setup.boardingId),
      droppingStopId: new ObjectId(setup.droppingId),
      pnrCode: "BK-261210-PAID",
      contactName: "Paid Passenger",
      contactPhone: "+8801712345678",
      seatCount: 2,
      subtotalBdt: 3000,
      discountBdt: 0,
      serviceFeeBdt: 0,
      totalAmountBdt: 3000,
      currency: "BDT",
      status: "CONFIRMED",
      holdExpiresAt: new Date(),
      tripSnapshot: {
        originNameEn: "Dhaka",
        destinationNameEn: "Cox's Bazar",
        seatCodes: ["B1", "B2"],
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection("payments").insertOne({
      _id: paymentId,
      bookingId: paidBookingId,
      userId: new ObjectId(paxUserId),
      provider: "SSLCOMMERZ",
      transactionRef: "TXN-CONF-001",
      amountBdt: 3000,
      currency: "BDT",
      status: "PAID",
      paidAt: new Date(),
      createdAt: new Date(),
    });

    // Check Operator Revenue endpoint (`TASK-020`)
    const revRes = await setup.opAgent.get(
      `/api/v1/operator/revenue?fromDate=${setup.depDate}&toDate=${setup.depDate}`
    );
    expect(revRes.status).toBe(200);
    expect(revRes.body.totals).toEqual({
      grossConfirmedBdt: 3000,
      platformFeeBdt: 0,
      confirmedBookingsCount: 1,
      onlineSeatsSold: 2,
      counterBlockedSeats: 2,
      totalTrips: 1,
    });

    // 4. TC-042 Conflict refund queue + resolution + audit log (`TASK-021`)
    const conflictBookingId = new ObjectId();
    const conflictPaymentId = new ObjectId();
    const conflictRefundId = new ObjectId();
    await db.collection("bookings").insertOne({
      _id: conflictBookingId,
      userId: new ObjectId(paxUserId),
      tripId: new ObjectId(setup.tripId),
      operatorId: setup.operatorId,
      boardingStopId: new ObjectId(setup.boardingId),
      droppingStopId: new ObjectId(setup.droppingId),
      contactName: "Late Payer",
      contactPhone: "+8801812345678",
      seatCount: 1,
      subtotalBdt: 1500,
      discountBdt: 0,
      serviceFeeBdt: 0,
      totalAmountBdt: 1500,
      currency: "BDT",
      status: "EXPIRED_PAYMENT_CONFLICT",
      holdExpiresAt: new Date(Date.now() - 60_000),
      tripSnapshot: { seatCodes: ["D1"] },
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection("payments").insertOne({
      _id: conflictPaymentId,
      bookingId: conflictBookingId,
      userId: new ObjectId(paxUserId),
      provider: "SSLCOMMERZ",
      transactionRef: "TXN-CONFLICT-002",
      amountBdt: 1500,
      currency: "BDT",
      status: "PAID_CONFLICT",
      createdAt: new Date(),
    });
    await db.collection("refunds").insertOne({
      _id: conflictRefundId,
      paymentId: conflictPaymentId,
      bookingId: conflictBookingId,
      initiatedByUserId: new ObjectId(paxUserId),
      amountBdt: 1500,
      reason: "EXPIRED_PAYMENT_CONFLICT",
      status: "PENDING",
      createdAt: new Date(),
    });

    // Passenger cannot access Admin oversight endpoints (RBAC 403)
    const forbiddenAnalytics = await paxAgent.get("/api/v1/admin/analytics");
    expect(forbiddenAnalytics.status).toBe(403);

    const conflictsRes = await adminAgent.get("/api/v1/admin/conflicts");
    expect(conflictsRes.status).toBe(200);
    expect(conflictsRes.body.conflicts).toHaveLength(1);

    const resolveRes = await adminAgent
      .patch(`/api/v1/admin/refunds/${String(conflictRefundId)}/resolve`)
      .send({
        status: "COMPLETED",
        resolutionRef: "SSL-REF-9912",
        resolutionNotes: "Verified and refunded to bKash",
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.refund.status).toBe("COMPLETED");

    const auditEntry = await db
      .collection("audit_logs")
      .findOne({ entityType: "REFUND", entityId: conflictRefundId, action: "REFUND_PROCESSED" });
    expect(auditEntry).toBeTruthy();

    // 5. Admin User Management: self-suspend blocked, suspend passenger invalidates sessions
    const selfSuspend = await adminAgent
      .patch(`/api/v1/admin/users/${adminUserId}/status`)
      .send({ status: "SUSPENDED" });
    expect(selfSuspend.status).toBe(400);
    expect(selfSuspend.body.error.code).toBe("ADMIN_SELF_SUSPEND_FORBIDDEN");

    const suspendPax = await adminAgent
      .patch(`/api/v1/admin/users/${paxUserId}/status`)
      .send({ status: "SUSPENDED", reason: "Abuse check" });
    expect(suspendPax.status).toBe(200);
    expect(suspendPax.body.user.status).toBe("SUSPENDED");

    // Suspended passenger session invalidated immediately -> 401/403
    const paxAfterSuspend = await paxAgent.get("/api/v1/bookings/my");
    expect([401, 403]).toContain(paxAfterSuspend.status);

    // 6. Admin Analytics (`TASK-021`)
    const analyticsRes = await adminAgent.get("/api/v1/admin/analytics");
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.kpis.totalGrossBdt).toBe(3000);
    expect(analyticsRes.body.kpis.paidConfirmedCount).toBe(1);
    expect(analyticsRes.body.topRoutes[0].corridor).toBe("Dhaka -> Cox's Bazar");
  });
});

describe("TASK-022: 50-Way Concurrent Seat Hold Stress Verification", () => {
  it("guarantees strictly 1 winner, 49 409 conflicts, and 0 double-bookings under 50 parallel hold requests", async () => {
    const { agent: adminAgent } = await createUserAgent("admin50@test.com", "01700000250", "ADMIN");
    const setup = await setupApprovedOperatorTrip(adminAgent);

    const racers = await Promise.all(
      Array.from({ length: 50 }, (_, idx) =>
        createUserAgent(
          `racer50-${idx}@buskhujo.test`,
          `015${String(10000000 + idx)}`
        )
      )
    );

    const results = await Promise.all(
      racers.map((racer, idx) =>
        racer.agent.post("/api/v1/bookings/hold").send({
          tripId: setup.tripId,
          seatCodes: ["D4"],
          boardingStopId: setup.boardingId,
          droppingStopId: setup.droppingId,
          contactName: `Racer ${idx}`,
          contactPhone: "01712345678",
        })
      )
    );

    const winners = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    expect(winners).toHaveLength(1);
    expect(conflicts).toHaveLength(49);

    const seatD4 = await db
      .collection("trip_seat_inventory")
      .findOne({ tripId: new ObjectId(setup.tripId), seatCode: "D4" });
    expect(seatD4.status).toBe("LOCKED");

    const activeClaims = await db
      .collection("booking_passengers")
      .countDocuments({ tripSeatId: seatD4._id, isActiveSeatClaim: true });
    expect(activeClaims).toBe(1);
  }, 60_000);
});
