import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import {
  isValidBdPhone,
  maskPhoneForLog,
  normalizeBdPhone,
  tryNormalizeBdPhone,
} from "../src/utils/phone.js";
import {
  getDhakaDateWindowUtc,
  getDhakaHour,
  getTodayDhakaDateString,
  isPastDhakaDate,
  isWithinBookingCutoff,
  parseDhakaDateTimeToUtc,
} from "../src/utils/dhakaTime.js";
import { normalizeAndSortSeatCodes, sortSeatCodes } from "../src/utils/seats.js";
import { generatePnr, PNR_REGEX } from "../src/utils/pnr.js";
import { escapeRegex, isValidObjectIdHex } from "../src/utils/regex.js";
import { sanitizeAuditState, writeAuditLog } from "../src/utils/audit.js";
import { v, validateRequest } from "../src/middlewares/validate.js";
import { createErrorHandler } from "../src/middlewares/errorHandler.js";
import { loadEnv } from "../src/config/env.js";

describe("TASK-004: Bangladesh phone utilities (TC-001, TC-002)", () => {
  it("TC-001: normalizes valid Bangladeshi mobile numbers to +8801XXXXXXXXX", () => {
    expect(normalizeBdPhone("01712345678")).toBe("+8801712345678");
    expect(normalizeBdPhone("8801812345678")).toBe("+8801812345678");
    expect(normalizeBdPhone("+8801912345678")).toBe("+8801912345678");
    expect(normalizeBdPhone("013 1234-5678")).toBe("+8801312345678");
    expect(isValidBdPhone("01512345678")).toBe(true);
  });

  it("TC-002: rejects invalid BD prefixes, short numbers, and non-BD numbers", () => {
    for (const invalid of ["01112345678", "01212345678", "0171234567", "+14155551234", null, 1712345678]) {
      expect(tryNormalizeBdPhone(invalid)).toBeNull();
      expect(() => normalizeBdPhone(invalid)).toThrow(/Invalid Bangladeshi mobile number/);
    }
  });

  it("masks phone numbers cleanly for PII-safe logging", () => {
    expect(maskPhoneForLog("01712345678")).toBe("+88017****5678");
  });
});

describe("TASK-004: Asia/Dhaka date & cutoff utilities (TC-003, TC-004)", () => {
  it("TC-003: converts Asia/Dhaka date/time & date windows deterministically regardless of host TZ", () => {
    const originalTz = process.env.TZ;
    try {
      for (const tz of ["UTC", "America/New_York", "Asia/Dhaka"]) {
        process.env.TZ = tz;
        const utc = parseDhakaDateTimeToUtc("2026-12-15", "23:30");
        expect(utc.toISOString()).toBe("2026-12-15T17:30:00.000Z");

        const win = getDhakaDateWindowUtc("2026-12-15");
        expect(win.startUtc.toISOString()).toBe("2026-12-14T18:00:00.000Z");
        expect(win.endUtc.toISOString()).toBe("2026-12-15T17:59:59.999Z");

        expect(getDhakaHour(utc)).toBe(23);
      }
    } finally {
      process.env.TZ = originalTz;
    }
  });

  it("rejects impossible calendar dates and checks past Dhaka dates accurately", () => {
    expect(() => getDhakaDateWindowUtc("2026-02-30")).toThrow(/Invalid calendar date/);
    // 2026-12-05T19:00:00Z is 2026-12-06 01:00 in Asia/Dhaka
    const nowUtc = new Date("2026-12-05T19:00:00.000Z");
    expect(getTodayDhakaDateString(nowUtc)).toBe("2026-12-06");
    expect(isPastDhakaDate("2026-12-05", nowUtc)).toBe(true);
    expect(isPastDhakaDate("2026-12-06", nowUtc)).toBe(false);
  });

  it("TC-004: evaluates booking cutoff exactly at departureAt - cutoffMinutes", () => {
    const departureAt = new Date("2026-12-15T17:30:00.000Z");
    const atCutoff = new Date(departureAt.getTime() - 30 * 60_000);
    const oneSecBeforeCutoff = new Date(atCutoff.getTime() - 1000);

    expect(isWithinBookingCutoff(departureAt, 30, atCutoff)).toBe(true);
    expect(isWithinBookingCutoff(departureAt, 30, oneSecBeforeCutoff)).toBe(false);
  });
});

describe("TASK-004: Seat sorting, PNR generation, regex & audit helpers (TC-006, TC-008)", () => {
  it("TC-006: deterministically sorts seat codes and enforces max 4 seat cap", () => {
    expect(sortSeatCodes(["D4", "A2", "A1", "B1"])).toEqual(["A1", "A2", "B1", "D4"]);
    expect(normalizeAndSortSeatCodes(["b2", "a1"])).toEqual(["A1", "B2"]);
    expect(() => normalizeAndSortSeatCodes(["A1", "A2", "B1", "B2", "C1"])).toThrow(/Maximum 4/);
    expect(() => normalizeAndSortSeatCodes(["A1", "A1"])).toThrow(/Duplicate seat/);
  });

  it("TC-008: generates 1,000 valid unambiguous BK-YYMMDD-XXXX PNR codes", () => {
    const fixedNow = new Date("2026-12-15T19:00:00.000Z"); // 2026-12-16 in Asia/Dhaka
    for (let i = 0; i < 1000; i += 1) {
      const pnr = generatePnr(fixedNow);
      expect(pnr).toMatch(PNR_REGEX);
      expect(pnr.startsWith("BK-261216-")).toBe(true);
    }
  });

  it("escapes regex metacharacters, caps search length, and validates ObjectId hex", () => {
    expect(escapeRegex("Dhaka (AC)+")).toBe("Dhaka \\(AC\\)\\+");
    expect(() => escapeRegex("a".repeat(65))).toThrow(/must not exceed 64/);
    expect(isValidObjectIdHex("674f2b9e8a1c3d4e5f607182")).toBe(true);
    expect(isValidObjectIdHex("not-an-id")).toBe(false);
  });

  it("redacts secrets & masks phones in audit_logs snapshots", async () => {
    const sanitized = sanitizeAuditState({
      password: "secret",
      contactPhone: "01712345678",
      nested: { token: "abc", ok: true },
    });
    expect(sanitized).toEqual({
      password: "[REDACTED]",
      contactPhone: "+88017****5678",
      nested: { token: "[REDACTED]", ok: true },
    });

    const insertOne = vi.fn().mockResolvedValue({ insertedId: "audit-1" });
    const mockDb = { collection: () => ({ insertOne }) };
    await writeAuditLog(mockDb, {
      actorUserId: "user-1",
      actorRole: "ADMIN",
      entityType: "OPERATOR",
      entityId: "op-1",
      action: "OPERATOR_APPROVED",
      beforeState: { approvalStatus: "PENDING" },
      afterState: { approvalStatus: "APPROVED", contactPhone: "01812345678" },
      requestId: "req-9",
    });

    expect(insertOne).toHaveBeenCalledTimes(1);
    expect(insertOne.mock.calls[0][0].afterState.contactPhone).toBe("+88018****5678");
  });
});

describe("TASK-004: Strict plain-JS validator middleware & NoSQLi protection (TC-043)", () => {
  const env = loadEnv({
    NODE_ENV: "test",
    APP_ENV: "test",
    BETTER_AUTH_SECRET: "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6",
  });

  function buildValidatedTestApp() {
    const app = express();
    app.use(express.json());
    app.post(
      "/login",
      validateRequest({
        body: v.object({
          email: v.email(),
          phone: v.bdPhone(),
        }),
      }),
      (req, res) => res.json({ ok: true, data: req.validated.body })
    );
    app.get(
      "/search",
      validateRequest({
        query: v.object({
          coachType: v.enum(["AC", "NON_AC", "SLEEPER"], { required: false }),
          date: v.isoDate(),
        }),
      }),
      (req, res) => res.json({ ok: true, query: req.validated.query })
    );
    app.use(createErrorHandler(env));
    return app;
  }

  it("TC-043: rejects NoSQL $ne operator in body and $gt query injection with 400", async () => {
    const app = buildValidatedTestApp();

    const bodyAttack = await request(app)
      .post("/login")
      .send({ email: { $ne: null }, phone: "01712345678" });
    expect(bodyAttack.status).toBe(400);
    expect(bodyAttack.body.error.code).toBe("INVALID_INPUT_OPERATOR");

    const queryAttack = await request(app).get("/search?coachType[$gt]=&date=2026-12-15");
    expect(queryAttack.status).toBe(400);
  });

  it("rejects unknown fields (mass-assignment guard) and passes clean normalized payloads", async () => {
    const app = buildValidatedTestApp();

    const massAssign = await request(app)
      .post("/login")
      .send({ email: "User@Example.com", phone: "01712345678", role: "ADMIN" });
    expect(massAssign.status).toBe(400);
    expect(massAssign.body.error.code).toBe("VALIDATION_ERROR");

    const clean = await request(app)
      .post("/login")
      .send({ email: "User@Example.com", phone: "01712345678" });
    expect(clean.status).toBe(200);
    expect(clean.body.data).toEqual({
      email: "user@example.com",
      phone: "+8801712345678",
    });

    const cleanSearch = await request(app).get("/search?coachType=AC&date=2026-12-15");
    expect(cleanSearch.status).toBe(200);
    expect(cleanSearch.body.query).toEqual({
      coachType: "AC",
      date: "2026-12-15",
    });
  });
});
