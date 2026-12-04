import { ObjectId } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  closeDatabase,
  connectToDatabase,
  pingDatabase,
  withTransaction,
} from "../src/db/client.js";
import { migration001 } from "../src/db/migrations/001_core_indexes_and_validators.js";
import { runMigrations } from "../src/db/migrations/runner.js";
import { BD_LOCATIONS, seedLocations } from "../src/db/seeds/seedLocations.js";
import { seedAdmin } from "../src/db/seeds/seedAdmin.js";

let replSet;
let mongoUri;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  mongoUri = replSet.getUri("buskhujo_test");
}, 120_000);

afterAll(async () => {
  await closeDatabase();
  if (replSet) {
    await replSet.stop();
  }
});

beforeEach(async () => {
  const { db } = await connectToDatabase(mongoUri);
  const collections = await db.listCollections().toArray();
  for (const col of collections) {
    await db.collection(col.name).deleteMany({});
  }
});

describe("TASK-003: MongoDB client, idempotent migrations, indexes & $jsonSchema", () => {
  it("reuses cached MongoClient pool and pings cleanly", async () => {
    const first = await connectToDatabase(mongoUri);
    const second = await connectToDatabase(mongoUri);
    expect(first.client).toBe(second.client);
    await expect(pingDatabase(mongoUri)).resolves.toBe(true);
  });

  it("runs migrations idempotently and verifies critical partial unique indexes", async () => {
    const { db } = await connectToDatabase(mongoUri);

    const firstRun = await runMigrations(db);
    expect(firstRun).toEqual({ applied: ["001"], skipped: [] });

    const secondRun = await runMigrations(db);
    expect(secondRun).toEqual({ applied: [], skipped: ["001"] });

    // Direct re-invocation of migration001.up must also succeed idempotently
    await expect(migration001.up(db)).resolves.toBeUndefined();

    const bpIndexes = await db.collection("booking_passengers").indexes();
    const activeClaimIdx = bpIndexes.find((i) => i.name === "uniq_active_seat_claim");
    expect(activeClaimIdx?.unique).toBe(true);
    expect(activeClaimIdx?.partialFilterExpression).toEqual({ isActiveSeatClaim: true });

    const bookingIndexes = await db.collection("bookings").indexes();
    const pnrIdx = bookingIndexes.find((i) => i.name === "uniq_bookings_pnr_partial");
    expect(pnrIdx?.unique).toBe(true);
    expect(pnrIdx?.partialFilterExpression).toEqual({ pnrCode: { $type: "string" } });

    const paymentIndexes = await db.collection("payments").indexes();
    const paidIdx = paymentIndexes.find((i) => i.name === "uniq_payments_paid_booking");
    expect(paidIdx?.unique).toBe(true);
    expect(paidIdx?.partialFilterExpression).toEqual({
      status: { $in: ["PAID", "PAID_CONFLICT"] },
    });
  });

  it("enforces partial unique indexes on active seat claims, PNR, and paid payments", async () => {
    const { db } = await connectToDatabase(mongoUri);
    await runMigrations(db);

    const tripSeatId = new ObjectId();
    const b1 = new ObjectId();
    const b2 = new ObjectId();
    const b3 = new ObjectId();

    // Expired claim (false) + active claim (true) for same tripSeatId must succeed
    await db.collection("booking_passengers").insertOne({
      bookingId: b1,
      tripSeatId,
      seatCode: "A1",
      fareBdt: 1200,
      passengerName: "Old Expired",
      isActiveSeatClaim: false,
      createdAt: new Date(),
    });
    await db.collection("booking_passengers").insertOne({
      bookingId: b2,
      tripSeatId,
      seatCode: "A1",
      fareBdt: 1200,
      passengerName: "Active Holder",
      isActiveSeatClaim: true,
      createdAt: new Date(),
    });

    // Second active claim for same tripSeatId must fail with E11000
    await expect(
      db.collection("booking_passengers").insertOne({
        bookingId: b3,
        tripSeatId,
        seatCode: "A1",
        fareBdt: 1200,
        passengerName: "Double Book Attempt",
        isActiveSeatClaim: true,
        createdAt: new Date(),
      })
    ).rejects.toThrow(/E11000/);

    // Multiple FAILED payments for same bookingId allowed; two PAID must fail
    const userId = new ObjectId();
    await db.collection("payments").insertMany([
      {
        bookingId: b1,
        userId,
        provider: "SANDBOX",
        transactionRef: "TXN-1",
        amountBdt: 1200,
        currency: "BDT",
        status: "FAILED",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        bookingId: b1,
        userId,
        provider: "SANDBOX",
        transactionRef: "TXN-2",
        amountBdt: 1200,
        currency: "BDT",
        status: "PAID",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    await expect(
      db.collection("payments").insertOne({
        bookingId: b1,
        userId,
        provider: "SANDBOX",
        transactionRef: "TXN-3",
        amountBdt: 1200,
        currency: "BDT",
        status: "PAID",
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    ).rejects.toThrow(/E11000/);
  });

  it("rejects invalid documents via MongoDB $jsonSchema validators", async () => {
    const { db } = await connectToDatabase(mongoUri);
    await runMigrations(db);

    // Reject booking with > 4 seats (BR-003)
    await expect(
      db.collection("bookings").insertOne({
        pnrCode: null,
        userId: "user-1",
        tripId: new ObjectId(),
        operatorId: new ObjectId(),
        boardingStopId: new ObjectId(),
        droppingStopId: new ObjectId(),
        contactName: "Test User",
        contactPhone: "+8801712345678",
        seatCount: 5,
        subtotalBdt: 5000,
        discountBdt: 0,
        serviceFeeBdt: 0,
        totalAmountBdt: 5000,
        currency: "BDT",
        status: "PENDING_PAYMENT",
        holdExpiresAt: new Date(),
        tripSnapshot: {},
      })
    ).rejects.toThrow(/Document failed validation/);

    // Reject float fare in trip_seat_inventory
    await expect(
      db.collection("trip_seat_inventory").insertOne({
        tripId: new ObjectId(),
        seatCode: "A1",
        deckCode: "LOWER",
        rowNum: 1,
        colNum: 1,
        seatType: "REGULAR",
        fareBdt: 1200.5,
        status: "AVAILABLE",
      })
    ).rejects.toThrow(/Document failed validation/);
  });

  it("commits and rolls back multi-document ACID transactions via withTransaction", async () => {
    const { client, db } = await connectToDatabase(mongoUri);
    await runMigrations(db);

    await expect(
      withTransaction(client, async (session) => {
        await db.collection("locations").insertOne(
          {
            slug: "rollback-city",
            nameEn: "Rollback City",
            nameBn: "রোলব্যাক",
            divisionEn: "Dhaka",
            divisionBn: "ঢাকা",
            isActive: true,
            createdAt: new Date(),
          },
          { session }
        );
        throw new Error("Simulated mid-transaction abort");
      })
    ).rejects.toThrow(/Simulated mid-transaction abort/);

    const countAfterRollback = await db
      .collection("locations")
      .countDocuments({ slug: "rollback-city" });
    expect(countAfterRollback).toBe(0);
  });

  it("seeds BD locations and bootstrap Admin idempotently", async () => {
    const { db } = await connectToDatabase(mongoUri);
    await runMigrations(db);

    const loc1 = await seedLocations(db);
    expect(loc1.upsertedCount).toBe(BD_LOCATIONS.length);

    const loc2 = await seedLocations(db);
    expect(loc2.upsertedCount).toBe(0);
    expect(await db.collection("locations").countDocuments()).toBe(BD_LOCATIONS.length);

    const dhaka = await db.collection("locations").findOne({ slug: "dhaka" });
    expect(dhaka?.nameEn).toBe("Dhaka");
    expect(dhaka?.nameBn).toBe("ঢাকা");

    const skippedAdmin = await seedAdmin(db, {});
    expect(skippedAdmin.seeded).toBe(false);

    const seededAdmin = await seedAdmin(db, {
      seedAdminEmail: "admin@buskhujo.test",
      seedAdminPhone: "01712345678",
    });
    expect(seededAdmin).toEqual({ seeded: true, email: "admin@buskhujo.test" });

    const adminUser = await db.collection("users").findOne({ email: "admin@buskhujo.test" });
    expect(adminUser?.role).toBe("ADMIN");
    expect(adminUser?.phone).toBe("+8801712345678");
  });
});
