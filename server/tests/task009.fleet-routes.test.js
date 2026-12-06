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

async function createSignedInAgent({ name, email, phone, password = "Password123!" }) {
  const agent = request.agent(app);
  const res = await agent
    .post("/api/auth/sign-up/email")
    .set("Origin", "http://localhost:3000")
    .send({ name, email, password, phone });
  expect(res.status).toBe(200);
  return agent;
}

async function createApprovedOperatorAgent({ adminAgent, ownerEmail, phone, nameEn }) {
  const createRes = await adminAgent.post("/api/v1/admin/operators").send({
    ownerName: `${nameEn} Owner`,
    ownerEmail,
    ownerPassword: "StrongPassword123!",
    nameEn,
    contactPhone: phone,
  });
  expect(createRes.status).toBe(201);

  const opAgent = request.agent(app);
  const loginRes = await opAgent
    .post("/api/auth/sign-in/email")
    .set("Origin", "http://localhost:3000")
    .send({ email: ownerEmail, password: "StrongPassword123!" });
  expect(loginRes.status).toBe(200);
  return { agent: opAgent, operator: createRes.body.operator };
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  mongoUri = replSet.getUri("buskhujo_task009_test");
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

describe("TASK-009: Operator Fleet, Seat Layouts, Routes & Stops (TC-016..TC-018)", () => {
  async function setupAdmin() {
    const adminAgent = await createSignedInAgent({
      name: "Admin",
      email: "admin@buskhujo.test",
      phone: "01700000010",
    });
    await db
      .collection("users")
      .updateOne({ email: "admin@buskhujo.test" }, { $set: { role: "ADMIN" } });
    return adminAgent;
  }

  it("TC-017: creates 2x2 (36-seat) and SLEEPER_2x1 (2-deck, 30-seat) layouts and buses with zero availability fields", async () => {
    const adminAgent = await setupAdmin();
    const { agent: opA } = await createApprovedOperatorAgent({
      adminAgent,
      ownerEmail: "opa@buskhujo.test",
      phone: "01711111112",
      nameEn: "Green Bangla",
    });

    const layout2x2Res = await opA.post("/api/v1/operator/seat-layouts").send({
      nameEn: "Hino 1J 36-Seat AC",
      nameBn: "হিনো ১জে ৩৬-সিট এসি",
      layoutType: "2x2",
      rows: 9,
    });
    expect(layout2x2Res.status).toBe(201);
    expect(layout2x2Res.body.layout.totalSeats).toBe(36);
    expect(layout2x2Res.body.layout.deckCount).toBe(1);

    const sleeperRes = await opA.post("/api/v1/operator/seat-layouts").send({
      nameEn: "Volvo 2x1 Double Decker Sleeper",
      layoutType: "SLEEPER_2x1",
      rows: 5,
      deckCount: 2,
    });
    expect(sleeperRes.status).toBe(201);
    expect(sleeperRes.body.layout.totalSeats).toBe(30);
    expect(sleeperRes.body.layout.deckCount).toBe(2);
    expect(sleeperRes.body.layout.decks.map((d) => d.deckCode)).toEqual(["LOWER", "UPPER"]);

    const bus1Res = await opA.post("/api/v1/operator/buses").send({
      seatLayoutId: layout2x2Res.body.layout.id,
      coachNumber: "DM-BA-11-4402",
      titleEn: "Hino 1J Gold",
      coachType: "AC",
    });
    expect(bus1Res.status).toBe(201);
    expect(bus1Res.body.bus).not.toHaveProperty("availableSeats");
    expect(bus1Res.body.bus).not.toHaveProperty("bookedSeats");

    const bus2Res = await opA.post("/api/v1/operator/buses").send({
      seatLayoutId: sleeperRes.body.layout.id,
      coachNumber: "DM-BA-11-9010",
      titleEn: "Volvo Sleeper",
      coachType: "SLEEPER",
    });
    expect(bus2Res.status).toBe(201);

    // Duplicate coachNumber rejected
    const dupBus = await opA.post("/api/v1/operator/buses").send({
      seatLayoutId: layout2x2Res.body.layout.id,
      coachNumber: "dm-ba-11-4402",
      titleEn: "Duplicate Coach",
      coachType: "AC",
    });
    expect(dupBus.status).toBe(409);
  });

  it("TC-018: rejects origin === destination and duplicate stopOrder; supports full ordered route_stops CRUD", async () => {
    await seedLocations(db);
    const dhaka = await db.collection("locations").findOne({ slug: "dhaka" });
    const coxs = await db.collection("locations").findOne({ slug: "coxs-bazar" });

    const adminAgent = await setupAdmin();
    const { agent: opA } = await createApprovedOperatorAgent({
      adminAgent,
      ownerEmail: "routes@buskhujo.test",
      phone: "01811111113",
      nameEn: "Desh Express",
    });

    // BR-008: origin === destination must fail
    const sameEndpoint = await opA.post("/api/v1/operator/routes").send({
      originLocationId: String(dhaka._id),
      destinationLocationId: String(dhaka._id),
      routeCode: "DHK-DHK-01",
    });
    expect(sameEndpoint.status).toBe(400);
    expect(sameEndpoint.body.error.code).toBe("SAME_ORIGIN_DESTINATION");

    // Valid route with initial stops
    const routeRes = await opA.post("/api/v1/operator/routes").send({
      originLocationId: String(dhaka._id),
      destinationLocationId: String(coxs._id),
      routeCode: "DHK-CXB-01",
      distanceKm: 395,
      estimatedDurationMins: 600,
      stops: [
        { nameEn: "Gabtoli Terminal", nameBn: "গাবতলী", stopType: "BOARDING", stopOrder: 1, offsetMinutes: 0 },
        { nameEn: "Kolatoli Point", nameBn: "কলাতলী", stopType: "DROPPING", stopOrder: 3, offsetMinutes: 600 },
      ],
    });
    expect(routeRes.status).toBe(201);
    const routeId = routeRes.body.route.id;
    expect(routeRes.body.route.stops.length).toBe(2);

    // Add intermediate stop order 2
    const stop2Res = await opA.post(`/api/v1/operator/routes/${routeId}/stops`).send({
      nameEn: "Fakirapool Counter",
      stopType: "BOARDING",
      stopOrder: 2,
      offsetMinutes: 45,
    });
    expect(stop2Res.status).toBe(201);

    // Duplicate stopOrder rejected with 409
    const dupStop = await opA.post(`/api/v1/operator/routes/${routeId}/stops`).send({
      nameEn: "Arambagh Counter",
      stopType: "BOARDING",
      stopOrder: 2,
      offsetMinutes: 50,
    });
    expect(dupStop.status).toBe(409);
    expect(dupStop.body.error.code).toBe("DUPLICATE_STOP_ORDER");

    // List stops in sorted stopOrder
    const listStops = await opA.get(`/api/v1/operator/routes/${routeId}/stops`);
    expect(listStops.status).toBe(200);
    expect(listStops.body.stops.map((s) => s.stopOrder)).toEqual([1, 2, 3]);

    // Delete intermediate stop cleanly
    const delRes = await opA.delete(
      `/api/v1/operator/routes/${routeId}/stops/${stop2Res.body.stop.id}`
    );
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);
  });

  it("TC-016: enforces strict tenant isolation so Operator A cannot read, link, or mutate Operator B resources", async () => {
    await seedLocations(db);
    const dhaka = await db.collection("locations").findOne({ slug: "dhaka" });
    const sylhet = await db.collection("locations").findOne({ slug: "sylhet" });

    const adminAgent = await setupAdmin();
    const { agent: opA } = await createApprovedOperatorAgent({
      adminAgent,
      ownerEmail: "op-a@buskhujo.test",
      phone: "01911111114",
      nameEn: "Operator Alpha",
    });
    const { agent: opB } = await createApprovedOperatorAgent({
      adminAgent,
      ownerEmail: "op-b@buskhujo.test",
      phone: "01911111115",
      nameEn: "Operator Beta",
    });

    const opBLayout = await opB.post("/api/v1/operator/seat-layouts").send({
      nameEn: "Beta Layout",
      layoutType: "2x2",
      rows: 9,
    });
    const opBLayoutId = opBLayout.body.layout.id;

    const opBBus = await opB.post("/api/v1/operator/buses").send({
      seatLayoutId: opBLayoutId,
      coachNumber: "BETA-101",
      titleEn: "Beta Coach",
      coachType: "AC",
    });
    const opBBusId = opBBus.body.bus.id;

    const opBRoute = await opB.post("/api/v1/operator/routes").send({
      originLocationId: String(dhaka._id),
      destinationLocationId: String(sylhet._id),
      routeCode: "DHK-SYL-B",
    });
    const opBRouteId = opBRoute.body.route.id;

    // Operator A cannot read or patch Operator B's layout, bus, or route
    expect((await opA.get(`/api/v1/operator/seat-layouts/${opBLayoutId}`)).status).toBe(404);
    expect(
      (await opA.patch(`/api/v1/operator/seat-layouts/${opBLayoutId}`).send({ nameEn: "Hacked" }))
        .status
    ).toBe(404);
    expect((await opA.get(`/api/v1/operator/buses/${opBBusId}`)).status).toBe(404);
    expect(
      (await opA.post("/api/v1/operator/buses").send({
        seatLayoutId: opBLayoutId,
        coachNumber: "ALPHA-1",
        titleEn: "Stolen Layout Bus",
        coachType: "AC",
      })).status
    ).toBe(404);
    expect((await opA.get(`/api/v1/operator/routes/${opBRouteId}`)).status).toBe(404);
    expect(
      (await opA.post(`/api/v1/operator/routes/${opBRouteId}/stops`).send({
        nameEn: "Injected Stop",
        stopType: "BOARDING",
        stopOrder: 1,
      })).status
    ).toBe(404);

    // Operator B's resources remain untouched
    const verifyB = await opB.get(`/api/v1/operator/seat-layouts/${opBLayoutId}`);
    expect(verifyB.status).toBe(200);
    expect(verifyB.body.layout.nameEn).toBe("Beta Layout");
  });
});
