import { maskPhoneForLog } from "./phone.js";

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordHash",
  "secret",
  "token",
  "cookie",
  "authorization",
  "store_passwd",
  "betterAuthSecret",
]);

/**
 * Recursively clones and redacts sensitive fields before writing audit snapshots (THREAT-08).
 *
 * @param {unknown} value
 * @returns {unknown}
 */
export function sanitizeAuditState(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => sanitizeAuditState(item));
  if (typeof value !== "object") return value;

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(key)) {
      out[key] = "[REDACTED]";
    } else if (key.toLowerCase().includes("phone") && typeof val === "string") {
      out[key] = maskPhoneForLog(val);
    } else {
      out[key] = sanitizeAuditState(val);
    }
  }
  return out;
}

/**
 * Writes an immutable entry to `audit_logs` (supports optional MongoDB transaction session).
 *
 * @param {import("mongodb").Db} db
 * @param {{
 *   actorUserId?: unknown,
 *   actorRole: string,
 *   entityType: string,
 *   entityId: unknown,
 *   action: string,
 *   beforeState?: unknown,
 *   afterState?: unknown,
 *   ipAddress?: string | null,
 *   requestId?: string | null
 * }} entry
 * @param {{ session?: import("mongodb").ClientSession }} [options]
 */
export async function writeAuditLog(db, entry, options = {}) {
  const doc = {
    actorUserId: entry.actorUserId ?? null,
    actorRole: String(entry.actorRole || "SYSTEM"),
    entityType: String(entry.entityType),
    entityId: entry.entityId,
    action: String(entry.action),
    beforeState: entry.beforeState !== undefined ? sanitizeAuditState(entry.beforeState) : null,
    afterState: entry.afterState !== undefined ? sanitizeAuditState(entry.afterState) : null,
    ipAddress: entry.ipAddress || null,
    requestId: entry.requestId || null,
    createdAt: new Date(),
  };

  const insertOptions = options?.session ? { session: options.session } : undefined;
  return db.collection("audit_logs").insertOne(doc, insertOptions);
}
