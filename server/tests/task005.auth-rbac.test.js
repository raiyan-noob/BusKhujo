import { ObjectId } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadTestEnv } from "./helpers/testEnv.js";
import { closeDatabase, connectToDatabase } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrations/runner.js";
import { createAuth } from "../src/auth/betterAuth.js";
import { createApp } from "../src/app.js";

let replSet;
let mongoUri;
let client;
let app;
let db;

const env = loadTestEnv();

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  mongoUri = replSet.getUri("buskhujo_auth_test");
  const conn = await connectToDatabase(mongoUri);
  client = conn.client;
  db = conn.db;
  await runMigrations(db);

  const auth = createAuth({ db, client, env });
  app = createApp({
    env,
    db,
    auth,
    configureRoutes(testApp, { authMiddlewares }) {
      const { requireAuth, requireRole, requireApprovedOperator } = authMiddlewares;
      testApp.get("/api/v1/_test/admin-only", requireAuth, requireRole("ADMIN"), (_req, res) => {
        res.json({ ok: true, area: "admin" });
      });
      testApp.get(
        "/api/v1/_test/operator-only",
        requireAuth,
        requireApprovedOperator,
        (req, res) => {
          res.json({ ok: true, operatorSlug: req.operator.slug });
        }
      );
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

describe("TASK-005: BetterAuth signup, cookies, BD phone & RBAC (TC-009, TC-010, TC-011)", () => {
  it("TC-009: registers passenger with normalized BD phone, PASSENGER role, and HttpOnly/SameSite=Lax cookies", async () => {
    const res = await request(app)
      .post("/api/auth/sign-up/email")
      .set("Origin", "http://localhost:3000")
      .send({
        name: "Rahim Uddin",
        email: "rahim@buskhujo.test",
        password: "StrongPassword123!",
        phone: "01712345678",
      });

    expect(res.status).toBe(200);
    const setCookies = res.headers["set-cookie"] || [];
    expect(setCookies.length).toBeGreaterThan(0);
    const joinedCookies = setCookies.join("; ");
    expect(joinedCookies).toContain("HttpOnly");
    expect(joinedCookies).toContain("SameSite=Lax");

    const userDoc = await db.collection("users").findOne({ email: "rahim@buskhujo.test" });
    expect(userDoc).toBeTruthy();
    expect(userDoc.role).toBe("PASSENGER");
    expect(userDoc.phone).toBe("+8801712345678");
    expect(userDoc.status).toBe("ACTIVE");
  });

  it("rejects signup with invalid Bangladeshi phone number", async () => {
    const res = await request(app)
      .post("/api/auth/sign-up/email")
      .set("Origin", "http://localhost:3000")
      .send({
        name: "Invalid Phone User",
        email: "badphone@buskhujo.test",
        password: "StrongPassword123!",
        phone: "01112345678",
      });

    expect(res.status).toBe(400);
    const userDoc = await db.collection("users").findOne({ email: "badphone@buskhujo.test" });
    expect(userDoc).toBeNull();
  });

  it("TC-010: ignores client-injected role=ADMIN or role=OPERATOR on public signup", async () => {
    const res = await request(app)
      .post("/api/auth/sign-up/email")
      .set("Origin", "http://localhost:3000")
      .send({
        name: "Attacker",
        email: "attacker@buskhujo.test",
        password: "StrongPassword123!",
        phone: "01812345678",
        role: "ADMIN",
        status: "SUSPENDED",
      });

    expect(res.status).toBe(200);
    const userDoc = await db.collection("users").findOne({ email: "attacker@buskhujo.test" });
    expect(userDoc.role).toBe("PASSENGER");
    expect(userDoc.status).toBe("ACTIVE");
  });

  it("TC-011: rejects unauthenticated requests to protected routes with 401", async () => {
    const meRes = await request(app).get("/api/v1/users/me");
    expect(meRes.status).toBe(401);
    expect(meRes.body.error.code).toBe("UNAUTHORIZED");

    const adminRes = await request(app).get("/api/v1/_test/admin-only");
    expect(adminRes.status).toBe(401);
  });

  it("enforces requireRole, requireApprovedOperator, SUSPENDED check, and profile updates", async () => {
    const agent = request.agent(app);

    const signup = await agent
      .post("/api/auth/sign-up/email")
      .set("Origin", "http://localhost:3000")
      .send({
        name: "Karim Travels Owner",
        email: "karim@buskhujo.test",
        password: "StrongPassword123!",
        phone: "01912345678",
      });
    expect(signup.status).toBe(200);

    // Profile GET works for authenticated PASSENGER
    const me1 = await agent.get("/api/v1/users/me");
    expect(me1.status).toBe(200);
    expect(me1.body.user.role).toBe("PASSENGER");
    expect(me1.body.user.phone).toBe("+8801912345678");

    // Profile PATCH updates allowed fields and blocks role mass-assignment
    const badPatch = await agent
      .patch("/api/v1/users/me")
      .send({ role: "ADMIN" });
    expect(badPatch.status).toBe(400);

    const goodPatch = await agent
      .patch("/api/v1/users/me")
      .send({ name: "Karim Updated", preferredLocale: "bn", phone: "01612345678" });
    expect(goodPatch.status).toBe(200);
    expect(goodPatch.body.user).toMatchObject({
      name: "Karim Updated",
      preferredLocale: "bn",
      phone: "+8801612345678",
      role: "PASSENGER",
    });

    // PASSENGER denied on ADMIN and OPERATOR routes
    const adminDenied = await agent.get("/api/v1/_test/admin-only");
    expect(adminDenied.status).toBe(403);

    const opDeniedBeforePromotion = await agent.get("/api/v1/_test/operator-only");
    expect(opDeniedBeforePromotion.status).toBe(403);

    // Promote user to OPERATOR with PENDING operator profile -> still denied
    const userDoc = await db.collection("users").findOne({ email: "karim@buskhujo.test" });
    await db.collection("users").updateOne(
      { _id: userDoc._id },
      { $set: { role: "OPERATOR" } }
    );
    const opId = new ObjectId();
    await db.collection("operators").insertOne({
      _id: opId,
      ownerUserId: String(userDoc._id),
      nameEn: "Karim Paribahan",
      nameBn: null,
      slug: "karim-paribahan",
      contactPhone: "+8801912345678",
      approvalStatus: "PENDING",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const pendingOpRes = await agent.get("/api/v1/_test/operator-only");
    expect(pendingOpRes.status).toBe(403);
    expect(pendingOpRes.body.error.code).toBe("OPERATOR_NOT_APPROVED");

    // Approve operator -> allowed
    await db.collection("operators").updateOne(
      { _id: opId },
      { $set: { approvalStatus: "APPROVED" } }
    );
    const approvedOpRes = await agent.get("/api/v1/_test/operator-only");
    expect(approvedOpRes.status).toBe(200);
    expect(approvedOpRes.body.operatorSlug).toBe("karim-paribahan");

    // Suspend user -> immediate 403 ACCOUNT_SUSPENDED
    await db.collection("users").updateOne(
      { _id: userDoc._id },
      { $set: { status: "SUSPENDED" } }
    );
    const suspendedRes = await agent.get("/api/v1/users/me");
    expect(suspendedRes.status).toBe(403);
    expect(suspendedRes.body.error.code).toBe("ACCOUNT_SUSPENDED");
  });

  it("wires Google OAuth socialProvider when configured and allows phone:null only for OAuth callbacks", async () => {
    const googleAuth = createAuth({
      db,
      client,
      env: {
        ...env,
        googleClientId: "test-google-client-id",
        googleClientSecret: "test-google-client-secret",
      },
    });
    const googleApp = createApp({ env, db, auth: googleAuth });

    const res = await request(googleApp).post("/api/auth/sign-in/social").send({
      provider: "google",
      callbackURL: "/",
      errorCallbackURL: "/auth/login",
    });

    expect(res.status).toBe(200);
    expect(res.body.url).toContain("accounts.google.com");
    expect(decodeURIComponent(res.body.url)).toContain("/api/auth/callback/google");

    const createBeforeHook = googleAuth.options.databaseHooks.user.create.before;

    await expect(
      createBeforeHook({ email: "email@test.com", name: "Email User" }, { path: "/sign-up/email" })
    ).rejects.toThrow(/Bangladeshi mobile number/i);

    const oauthResult = await createBeforeHook(
      { email: "googleuser@test.com", name: "Google User" },
      { path: "/callback/:id" }
    );
    expect(oauthResult.data.phone).toBeNull();
    expect(oauthResult.data.role).toBe("PASSENGER");

    // Verify phone: null satisfies users collection $jsonSchema & partial unique index
    const insert1 = await db.collection("users").insertOne({
      ...oauthResult.data,
      emailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const insert2 = await db.collection("users").insertOne({
      email: "googleuser2@test.com",
      name: "Google User Two",
      phone: null,
      role: "PASSENGER",
      preferredLocale: "en",
      status: "ACTIVE",
      emailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect(insert1.insertedId).toBeTruthy();
    expect(insert2.insertedId).toBeTruthy();
  });
});
