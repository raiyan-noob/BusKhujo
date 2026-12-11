import { ObjectId } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadTestEnv } from "./helpers/testEnv.js";
import { closeDatabase, connectToDatabase } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrations/runner.js";
import { createAuth } from "../src/auth/betterAuth.js";
import { createApp } from "../src/app.js";
import { buildPresetDecks } from "../src/modules/fleet/layoutBuilder.js";
import { PNR_REGEX } from "../src/utils/pnr.js";

let replSet;
let mongoUri;
let client;
let db;
let app;
let mockSslClient;

const baseEnv = loadTestEnv({
  PAYMENT_PROVIDER: "SSLCOMMERZ",
  SSLCOMMERZ_STORE_ID: "test_store",
  SSLCOMMERZ_STORE_PASS: "test_pass",
  SSLCOMMERZ_STORE_IS_LIVE: "false",
});

function buildSslEnv() {
  return Object.freeze({
    ...baseEnv,
    sslcommerzClient: mockSslClient,
  });
}

async function signupPassenger(email, phone, name = "Passenger") {
  const agent = request.agent(app);
  const res = await agent
    .post("/api/auth/sign-up/email")
    .set("Origin", "http://localhost:3000")
    .send({ name, email, password: "Password123!", phone });
  expect(res.status).toBe(200);
  return agent;
}

async function seedSchedule() {
  const now = new Date();
  const dhakaId = new ObjectId();
  const ctgId = new ObjectId();
  await db.collection("locations").insertMany([
    {
      _id: dhakaId,
      slug: "dhaka",
      nameEn: "Dhaka",
      nameBn: "ঢাকা",
      divisionEn: "Dhaka",
      divisionBn: "ঢাকা",
      isActive: true,
      createdAt: now,
    },
    {
      _id: ctgId,
      slug: "chattogram",
      nameEn: "Chattogram",
      nameBn: "চট্টগ্রাম",
      divisionEn: "Chattogram",
      divisionBn: "চট্টগ্রাম",
      isActive: true,
      createdAt: now,
    },
  ]);

  const opId = new ObjectId();
  await db.collection("operators").insertOne({
    _id: opId,
    ownerUserId: String(new ObjectId()),
    nameEn: "Shyamoli Paribahan",
    nameBn: "শ্যামলী পরিবহন",
    slug: "shyamoli-paribahan",
    contactPhone: "+8801711000111",
    approvalStatus: "APPROVED",
    createdAt: now,
    updatedAt: now,
  });

  const matrix = buildPresetDecks({ layoutType: "2x2", rows: 4, deckCount: 1 });
  const allSeats = matrix.decks.flatMap((d) =>
    d.seats.map((s) => ({ ...s, deckCode: d.deckCode }))
  );
  const layoutId = new ObjectId();
  await db.collection("bus_seat_layouts").insertOne({
    _id: layoutId,
    operatorId: opId,
    nameEn: "2x2 Layout",
    layoutType: "2x2",
    deckCount: 1,
    totalSeats: allSeats.length,
    decks: matrix.decks,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  const busId = new ObjectId();
  await db.collection("buses").insertOne({
    _id: busId,
    operatorId: opId,
    seatLayoutId: layoutId,
    coachNumber: "SHY-101",
    titleEn: "Shyamoli AC",
    coachType: "AC",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  const routeId = new ObjectId();
  await db.collection("routes").insertOne({
    _id: routeId,
    operatorId: opId,
    originLocationId: dhakaId,
    destinationLocationId: ctgId,
    routeCode: "DHK-CTG",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  const boardingStopId = new ObjectId();
  const droppingStopId = new ObjectId();
  await db.collection("route_stops").insertMany([
    {
      _id: boardingStopId,
      routeId,
      stopType: "BOARDING",
      nameEn: "Gabtoli",
      nameBn: "গাবতলী",
      stopOrder: 1,
      offsetMinutes: 0,
      isActive: true,
    },
    {
      _id: droppingStopId,
      routeId,
      stopType: "DROPPING",
      nameEn: "Dampara",
      nameBn: "দামপাড়া",
      stopOrder: 2,
      offsetMinutes: 360,
      isActive: true,
    },
  ]);

  const tripId = new ObjectId();
  await db.collection("trips").insertOne({
    _id: tripId,
    operatorId: opId,
    busId,
    routeId,
    seatLayoutId: layoutId,
    departureAt: new Date(Date.now() + 24 * 3600 * 1000),
    arrivalAt: new Date(Date.now() + 30 * 3600 * 1000),
    baseFareBdt: 1200,
    bookingCutoffMinutes: 30,
    status: "SCHEDULED",
    seatLayoutSnapshot: {
      layoutType: "2x2",
      deckCount: 1,
      totalSeats: allSeats.length,
      decks: matrix.decks,
    },
    tripSnapshot: {
      operatorNameEn: "Shyamoli Paribahan",
      originNameEn: "Dhaka",
      destinationNameEn: "Chattogram",
      coachNumber: "SHY-101",
      coachType: "AC",
      totalSeats: allSeats.length,
    },
    createdAt: now,
    updatedAt: now,
  });

  await db.collection("trip_seat_inventory").insertMany(
    allSeats.map((seat) => ({
      tripId,
      seatCode: seat.seatCode,
      deckCode: seat.deckCode,
      rowNum: seat.rowNum,
      colNum: seat.colNum,
      seatType: seat.seatType,
      fareBdt: 1200,
      status: "AVAILABLE",
      activeBookingId: null,
      lockExpiresAt: null,
      createdAt: now,
      updatedAt: now,
    }))
  );

  return { tripId: String(tripId), boardingStopId: String(boardingStopId), droppingStopId: String(droppingStopId) };
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  mongoUri = replSet.getUri("buskhujo_sslcommerz_test");
  const conn = await connectToDatabase(mongoUri);
  client = conn.client;
  db = conn.db;
  await runMigrations(db);

  mockSslClient = {
    init: vi.fn(),
    validate: vi.fn(),
  };

  const sslEnv = buildSslEnv();
  const auth = createAuth({ db, client, env: sslEnv });
  app = createApp({ env: sslEnv, db, client, auth });
}, 120_000);

afterAll(async () => {
  await closeDatabase();
  if (replSet) {
    await replSet.stop();
  }
});

beforeEach(async () => {
  mockSslClient.init.mockReset();
  mockSslClient.validate.mockReset();
  const cols = await db.listCollections().toArray();
  for (const col of cols) {
    if (col.name !== "schema_migrations") {
      await db.collection(col.name).deleteMany({});
    }
  }
});

describe("TASK-015: SSLCommerz Gateway Initiation, Server-to-Server Validation & Conflict Handling", () => {
  it("initiates SSLCommerz session, confirms booking idempotently with PNR on success + IPN", async () => {
    const { tripId, boardingStopId, droppingStopId } = await seedSchedule();
    const pax = await signupPassenger("rafiq@test.com", "01712345678", "Rafiq");
    const otherPax = await signupPassenger("other@test.com", "01812345678", "Other");

    const holdRes = await pax.post("/api/v1/bookings/hold").send({
      tripId,
      seatCodes: ["A1", "A2"],
      boardingStopId,
      droppingStopId,
      contactName: "Rafiq",
      contactPhone: "01712345678",
    });
    expect(holdRes.status).toBe(201);
    const bookingId = holdRes.body.booking.id;

    // Non-owner blocked from initiating payment
    const forbiddenInit = await otherPax
      .post("/api/v1/payments/initiate")
      .send({ bookingId, locale: "en" });
    expect(forbiddenInit.status).toBe(403);

    mockSslClient.init.mockResolvedValue({
      status: "SUCCESS",
      GatewayPageURL: "https://sandbox.sslcommerz.com/EasyCheckOut/test-session-1",
      sessionkey: "sess-1",
    });

    const initRes = await pax
      .post("/api/v1/payments/initiate")
      .send({ bookingId, locale: "en" });
    expect(initRes.status).toBe(200);
    expect(initRes.body.gatewayUrl).toBe(
      "https://sandbox.sslcommerz.com/EasyCheckOut/test-session-1"
    );
    expect(mockSslClient.init).toHaveBeenCalledWith(
      expect.objectContaining({
        emi_option: 0,
        product_profile: "non-physical-goods",
        shipping_method: "NO",
        cus_phone: "01712345678",
        ship_country: "Bangladesh",
      })
    );
    const tranId = initRes.body.transactionRef;
    expect(tranId).toMatch(/^BKPAY-/);

    mockSslClient.validate.mockResolvedValue({
      status: "VALID",
      tran_id: tranId,
      val_id: "VAL-12345",
      amount: "2400.00",
      currency_type: "BDT",
      card_type: "BKASH-BKash",
    });

    const successRes = await request(app)
      .post("/api/v1/payments/sslcommerz/success")
      .type("form")
      .send({
        tran_id: tranId,
        val_id: "VAL-12345",
        status: "VALID",
        amount: "2400.00",
        value_a: bookingId,
      });
    expect(successRes.status).toBe(303);
    expect(successRes.headers.location).toBe(
      `http://localhost:3000/tickets/${bookingId}?payment=success`
    );

    const confirmedBooking = await db
      .collection("bookings")
      .findOne({ _id: new ObjectId(bookingId) });
    expect(confirmedBooking.status).toBe("CONFIRMED");
    expect(confirmedBooking.pnrCode).toMatch(PNR_REGEX);

    const seats = await db
      .collection("trip_seat_inventory")
      .find({ tripId: new ObjectId(tripId), seatCode: { $in: ["A1", "A2"] } })
      .toArray();
    expect(seats.every((s) => s.status === "BOOKED" && s.lockExpiresAt === null)).toBe(true);

    // Duplicate IPN stays idempotent
    const ipnRes = await request(app)
      .post("/api/v1/payments/sslcommerz/ipn")
      .type("form")
      .send({
        tran_id: tranId,
        val_id: "VAL-12345",
        status: "VALID",
        amount: "2400.00",
      });
    expect(ipnRes.status).toBe(200);
    expect(ipnRes.body.idempotent).toBe(true);
    expect(await db.collection("notifications").countDocuments()).toBe(1);
  });

  it("opens EXPIRED_PAYMENT_CONFLICT + refund record on late payment after expiry, and supports cancel vs fail redirects", async () => {
    const { tripId, boardingStopId, droppingStopId } = await seedSchedule();
    const pax = await signupPassenger("jamal@test.com", "01912345678", "Jamal");

    const holdRes = await pax.post("/api/v1/bookings/hold").send({
      tripId,
      seatCodes: ["B1"],
      boardingStopId,
      droppingStopId,
      contactName: "Jamal",
      contactPhone: "01912345678",
    });
    const bookingId = holdRes.body.booking.id;

    mockSslClient.init.mockResolvedValue({
      status: "SUCCESS",
      GatewayPageURL: "https://sandbox.sslcommerz.com/EasyCheckOut/sess-cancel",
    });
    const initCancel = await pax.post("/api/v1/payments/initiate").send({ bookingId });
    const cancelTranId = initCancel.body.transactionRef;

    // Cancel keeps hold alive for retry
    const cancelRes = await request(app)
      .post("/api/v1/payments/sslcommerz/cancel")
      .type("form")
      .send({ tran_id: cancelTranId, value_a: bookingId });
    expect(cancelRes.status).toBe(303);
    expect(cancelRes.headers.location).toBe(
      `http://localhost:3000/checkout/${bookingId}/pay?status=cancelled`
    );
    const stillPending = await db.collection("bookings").findOne({ _id: new ObjectId(bookingId) });
    expect(stillPending.status).toBe("PENDING_PAYMENT");

    // Re-initiate and simulate expired hold before IPN settles
    const initLate = await pax.post("/api/v1/payments/initiate").send({ bookingId });
    const lateTranId = initLate.body.transactionRef;
    await db.collection("bookings").updateOne(
      { _id: new ObjectId(bookingId) },
      { $set: { holdExpiresAt: new Date(Date.now() - 60_000) } }
    );

    mockSslClient.validate.mockResolvedValue({
      status: "VALID",
      tran_id: lateTranId,
      val_id: "VAL-LATE-1",
      amount: "1200",
      currency_type: "BDT",
    });
    const conflictIpn = await request(app)
      .post("/api/v1/payments/sslcommerz/ipn")
      .type("form")
      .send({ tran_id: lateTranId, val_id: "VAL-LATE-1", status: "VALID", amount: "1200" });
    expect(conflictIpn.status).toBe(200);
    expect(conflictIpn.body.conflict).toBe(true);
    expect(conflictIpn.body.bookingStatus).toBe("EXPIRED_PAYMENT_CONFLICT");

    const refundDoc = await db.collection("refunds").findOne({ bookingId: new ObjectId(bookingId) });
    expect(refundDoc.status).toBe("PENDING");
    expect(refundDoc.reason).toBe("EXPIRED_PAYMENT_CONFLICT");

    // Second booking tests fail releasing seats back to AVAILABLE
    const holdFail = await pax.post("/api/v1/bookings/hold").send({
      tripId,
      seatCodes: ["C1"],
      boardingStopId,
      droppingStopId,
      contactName: "Jamal",
      contactPhone: "01912345678",
    });
    const failBookingId = holdFail.body.booking.id;
    const initFail = await pax.post("/api/v1/payments/initiate").send({ bookingId: failBookingId });
    const failRes = await request(app)
      .post("/api/v1/payments/sslcommerz/fail")
      .type("form")
      .send({ tran_id: initFail.body.transactionRef, value_a: failBookingId });
    expect(failRes.status).toBe(303);
    expect(failRes.headers.location).toBe(
      `http://localhost:3000/checkout/${failBookingId}/pay?status=failed`
    );

    const releasedSeat = await db
      .collection("trip_seat_inventory")
      .findOne({ tripId: new ObjectId(tripId), seatCode: "C1" });
    expect(releasedSeat.status).toBe("AVAILABLE");
  });

  it("returns structured 504 PAYMENT_GATEWAY_TIMEOUT when SSLCommerz gateway times out instead of hanging", async () => {
    const { tripId, boardingStopId, droppingStopId } = await seedSchedule();
    const pax = await signupPassenger("timeout@test.com", "01612345678", "Timeout Pax");

    const holdRes = await pax.post("/api/v1/bookings/hold").send({
      tripId,
      seatCodes: ["D1"],
      boardingStopId,
      droppingStopId,
      contactName: "Timeout Pax",
      contactPhone: "01612345678",
    });
    expect(holdRes.status).toBe(201);

    const timeoutErr = new Error("The operation was aborted due to timeout");
    timeoutErr.name = "TimeoutError";
    mockSslClient.init.mockRejectedValueOnce(timeoutErr);

    const res = await pax
      .post("/api/v1/payments/initiate")
      .send({ bookingId: holdRes.body.booking.id });
    expect(res.status).toBe(504);
    expect(res.body.error.code).toBe("PAYMENT_GATEWAY_TIMEOUT");
  });
});
