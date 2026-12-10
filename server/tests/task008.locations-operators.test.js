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

async function signupAndLoginAgent({ name, email, password = "Password123!", phone }) {
  const agent = request.agent(app);
  const res = await agent
    .post("/api/auth/sign-up/email")
    .set("Origin", "http://localhost:3000")
    .send({ name, email, password, phone });
  expect(res.status).toBe(200);
  return agent;
}

async function createAdminAgent() {
  const agent = await signupAndLoginAgent({
    name: "Super Admin",
    email: "admin@buskhujo.test",
    phone: "01700000001",
  });
  await db.collection("users").updateOne(
    { email: "admin@buskhujo.test" },
    { $set: { role: "ADMIN" } }
  );
  return agent;
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  mongoUri = replSet.getUri("buskhujo_task008_test");
  const conn = await connectToDatabase(mongoUri);
  client = conn.client;
  db = conn.db;
  await runMigrations(db);

  const auth = createAuth({ db, env });
  app = createApp({
    env,
    client,
    db,
    auth,
    configureRoutes(testApp, { authMiddlewares }) {
      const { requireAuth, requireApprovedOperator } = authMiddlewares;
      testApp.post("/api/v1/_test/operator-coaches", requireAuth, requireApprovedOperator, (_req, res) => {
        res.status(201).json({ ok: true });
      });
      testApp.post("/api/v1/_test/operator-trips", requireAuth, requireApprovedOperator, (_req, res) => {
        res.status(201).json({ ok: true });
      });
    },
  });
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

describe("TASK-008: Locations & Operator Onboarding/Approval APIs (TC-012..TC-015)", () => {
  it("lists public active locations and enforces Admin-only location CRUD", async () => {
    await seedLocations(db);

    const pubRes = await request(app).get("/api/v1/locations");
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.locations.length).toBe(18);
    expect(pubRes.body.locations.some((l) => l.slug === "dhaka" && l.nameBn === "ঢাকা")).toBe(true);

    const passengerAgent = await signupAndLoginAgent({
      name: "Passenger",
      email: "p1@buskhujo.test",
      phone: "01711111111",
    });
    const forbiddenCreate = await passengerAgent.post("/api/v1/admin/locations").send({
      slug: "bandarban",
      nameEn: "Bandarban",
      nameBn: "বান্দরবান",
      divisionEn: "Chattogram",
      divisionBn: "চট্টগ্রাম",
    });
    expect(forbiddenCreate.status).toBe(403);

    const adminAgent = await createAdminAgent();
    const createRes = await adminAgent.post("/api/v1/admin/locations").send({
      slug: "bandarban",
      nameEn: "Bandarban",
      nameBn: "বান্দরবান",
      divisionEn: "Chattogram",
      divisionBn: "চট্টগ্রাম",
    });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.location.id;

    // Deactivate location -> hidden from public list, visible in admin list
    const patchRes = await adminAgent
      .patch(`/api/v1/admin/locations/${createdId}`)
      .send({ isActive: false });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.location.isActive).toBe(false);

    const pubAfter = await request(app).get("/api/v1/locations");
    expect(pubAfter.body.locations.some((l) => l.slug === "bandarban")).toBe(false);

    const adminList = await adminAgent.get("/api/v1/admin/locations");
    expect(adminList.body.locations.some((l) => l.slug === "bandarban")).toBe(true);
  });

  it("TC-012 & TC-013: passenger applies as PENDING operator (blocked 403), Admin approves atomically with audit log", async () => {
    const opAgent = await signupAndLoginAgent({
      name: "Green Bangla Owner",
      email: "owner@greenbangla.test",
      phone: "01812345678",
    });

    const applyRes = await opAgent.post("/api/v1/operators/apply").send({
      nameEn: "Green Bangla Paribahan",
      nameBn: "গ্রীন বাংলা পরিবহন",
      contactPhone: "01812345678",
      tradeLicenseNo: "TL-9012",
    });
    expect(applyRes.status).toBe(201);
    expect(applyRes.body.operator.approvalStatus).toBe("PENDING");
    expect(applyRes.body.operator.contactPhone).toBe("+8801812345678");
    const operatorId = applyRes.body.operator.id;

    // Applying as operator immediately syncs users.role to OPERATOR while approvalStatus stays PENDING
    const pendingOwnerUser = await db.collection("users").findOne({ email: "owner@greenbangla.test" });
    expect(pendingOwnerUser.role).toBe("OPERATOR");

    // Duplicate application rejected
    const dupRes = await opAgent.post("/api/v1/operators/apply").send({
      nameEn: "Duplicate Co",
      contactPhone: "01812345678",
    });
    expect(dupRes.status).toBe(409);

    // Operators cannot access passenger booking routes (matches UI hiding My Bookings for operators)
    const opMyBookings = await opAgent.get("/api/v1/bookings/my");
    expect(opMyBookings.status).toBe(403);

    // TC-012: PENDING operator blocked from supply routes
    const blockedCoach = await opAgent.post("/api/v1/_test/operator-coaches").send({});
    expect(blockedCoach.status).toBe(403);

    // TC-013: Admin approves operator atomically
    const adminAgent = await createAdminAgent();
    const pendingList = await adminAgent.get("/api/v1/admin/operators?status=PENDING");
    expect(pendingList.body.operators.length).toBe(1);

    const approveRes = await adminAgent.patch(`/api/v1/admin/operators/${operatorId}/approve`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.operator.approvalStatus).toBe("APPROVED");

    const ownerUser = await db.collection("users").findOne({ email: "owner@greenbangla.test" });
    expect(ownerUser.role).toBe("OPERATOR");

    const auditDoc = await db.collection("audit_logs").findOne({
      entityType: "OPERATOR",
      entityId: new ObjectId(operatorId),
      action: "OPERATOR_APPROVED",
    });
    expect(auditDoc).toBeTruthy();

    // Approved operator can now access supply route
    const allowedCoach = await opAgent.post("/api/v1/_test/operator-coaches").send({});
    expect(allowedCoach.status).toBe(201);
  });

  it("TC-014 & TC-015: Admin creates operator directly (can log in immediately), and Admin suspension invalidates sessions", async () => {
    const adminAgent = await createAdminAgent();

    const createRes = await adminAgent.post("/api/v1/admin/operators").send({
      ownerName: "Desh Express Owner",
      ownerEmail: "owner@deshexpress.test",
      ownerPassword: "StrongPassword123!",
      nameEn: "Desh Express",
      nameBn: "দেশ এক্সপ্রেস",
      contactPhone: "01912345678",
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.operator.approvalStatus).toBe("APPROVED");
    const operatorId = createRes.body.operator.id;

    // Directly created operator logs in immediately via BetterAuth and accesses supply routes
    const opAgent = request.agent(app);
    const loginRes = await opAgent
      .post("/api/auth/sign-in/email")
      .set("Origin", "http://localhost:3000")
      .send({
        email: "owner@deshexpress.test",
        password: "StrongPassword123!",
      });
    expect(loginRes.status).toBe(200);

    const tripBeforeSuspend = await opAgent.post("/api/v1/_test/operator-trips").send({});
    expect(tripBeforeSuspend.status).toBe(201);

    // TC-015: Admin suspends operator -> active sessions invalidated -> 401/403 on old session
    const suspendRes = await adminAgent.patch(`/api/v1/admin/operators/${operatorId}/suspend`);
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.operator.approvalStatus).toBe("SUSPENDED");

    const tripAfterSuspend = await opAgent.post("/api/v1/_test/operator-trips").send({});
    expect([401, 403]).toContain(tripAfterSuspend.status);

    const suspendAudit = await db.collection("audit_logs").findOne({
      entityType: "OPERATOR",
      entityId: new ObjectId(operatorId),
      action: "OPERATOR_SUSPENDED",
    });
    expect(suspendAudit).toBeTruthy();
  });
});
