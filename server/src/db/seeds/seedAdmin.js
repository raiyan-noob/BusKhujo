import { hashPassword } from "better-auth/crypto";
import { ROLES } from "../../config/constants.js";
import { normalizeBdPhone } from "../../utils/phone.js";
import { writeAuditLog } from "../../utils/audit.js";

/**
 * Bootstraps an initial Super-Admin user record when SEED_ADMIN_EMAIL and SEED_ADMIN_PHONE
 * are provided. When SEED_ADMIN_PASSWORD is also set, upserts the BetterAuth `account` credential row.
 *
 * @param {import("mongodb").Db} db
 * @param {{ seedAdminEmail?: string, seedAdminPhone?: string, seedAdminPassword?: string }} env
 * @returns {Promise<{ seeded: boolean, reason?: string, email?: string }>}
 */
export async function seedAdmin(db, env) {
  const email = (env?.seedAdminEmail || "").trim().toLowerCase();
  const rawPhone = (env?.seedAdminPhone || "").trim();
  const rawPassword = env?.seedAdminPassword || "";

  if (!email || !rawPhone) {
    return { seeded: false, reason: "SEED_ADMIN_EMAIL or SEED_ADMIN_PHONE not configured" };
  }

  const phone = normalizeBdPhone(rawPhone);
  const now = new Date();

  let userId;
  const existing = await db.collection("users").findOne({ email });
  if (existing) {
    userId = existing._id;
    await db.collection("users").updateOne(
      { _id: existing._id },
      {
        $set: {
          role: ROLES.ADMIN,
          status: "ACTIVE",
          emailVerified: true,
          phone,
          updatedAt: now,
        },
      }
    );
  } else {
    const insertResult = await db.collection("users").insertOne({
      fullName: "BusKhujo Super Admin",
      name: "BusKhujo Super Admin",
      email,
      emailVerified: true,
      phone,
      role: ROLES.ADMIN,
      preferredLocale: "en",
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    });
    userId = insertResult.insertedId;

    await writeAuditLog(db, {
      actorUserId: null,
      actorRole: "SYSTEM",
      entityType: "USER",
      entityId: userId,
      action: "SEED_ADMIN_CREATED",
      afterState: { email, phone, role: ROLES.ADMIN },
    });
  }

  if (rawPassword) {
    const passwordHash = await hashPassword(rawPassword);
    await db.collection("account").updateOne(
      { userId, providerId: "credential" },
      {
        $set: {
          accountId: String(userId),
          providerId: "credential",
          userId,
          password: passwordHash,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true }
    );
  }

  return { seeded: true, email };
}
