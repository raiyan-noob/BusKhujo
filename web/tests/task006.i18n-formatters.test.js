import { describe, expect, it } from "vitest";
import en from "../src/i18n/en.json" with { type: "json" };
import bn from "../src/i18n/bn.json" with { type: "json" };
import { calculateBookingTotal, formatBdt, formatDhakaDateTime } from "../src/lib/formatters.js";
import { normalizeBdPhone, sanitizeRedirectPath } from "../src/lib/validators.js";

function collectLeafKeys(obj, prefix = "") {
  const keys = [];
  for (const [key, value] of Object.entries(obj)) {
    const nextPath = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      keys.push(...collectLeafKeys(value, nextPath));
    } else {
      keys.push([nextPath, value]);
    }
  }
  return keys;
}

describe("TASK-006: i18n, BDT formatting & Bangladesh helpers", () => {
  it("TC-005: formats integer BDT fares in en/bn and calculates 0-fee totals", () => {
    expect(formatBdt(1400, "en")).toBe("৳1,400");
    expect(formatBdt(1400, "bn")).toBe("৳১,৪০০");
    expect(formatBdt(850, "en")).toBe("৳850");
    expect(formatBdt(850, "bn")).toBe("৳৮৫০");

    expect(calculateBookingTotal([1400, 1400, 1400])).toEqual({
      subtotalBdt: 4200,
      serviceFeeBdt: 0,
      totalAmountBdt: 4200,
    });
  });

  it("TC-007: enforces 100% recursive key parity and non-empty strings between en.json and bn.json", () => {
    const enEntries = collectLeafKeys(en);
    const bnEntries = collectLeafKeys(bn);

    const enKeys = enEntries.map(([k]) => k).sort();
    const bnKeys = bnEntries.map(([k]) => k).sort();
    expect(bnKeys).toEqual(enKeys);

    for (const [key, val] of [...enEntries, ...bnEntries]) {
      expect(typeof val, `Expected string at ${key}`).toBe("string");
      expect(val.trim().length, `Empty translation at ${key}`).toBeGreaterThan(0);
    }
  });

  it("formats UTC instants consistently in Asia/Dhaka timezone", () => {
    // 2026-12-15T17:30:00Z == 2026-12-15 23:30 Asia/Dhaka (+06:00)
    const formatted = formatDhakaDateTime("2026-12-15T17:30:00.000Z", "en");
    expect(formatted).toContain("15");
    expect(formatted).toContain("11:30");
  });

  it("validates BD phone normalization and safe relative redirect paths", () => {
    expect(normalizeBdPhone("01712345678")).toBe("+8801712345678");
    expect(normalizeBdPhone("1712345678")).toBe("+8801712345678");
    expect(normalizeBdPhone("01112345678")).toBeNull();

    expect(sanitizeRedirectPath("/trips/123?seats=A1,A2")).toBe("/trips/123?seats=A1,A2");
    expect(sanitizeRedirectPath("https://evil.example")).toBe("/");
    expect(sanitizeRedirectPath("//evil.example")).toBe("/");
  });
});
