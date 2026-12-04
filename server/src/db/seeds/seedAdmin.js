import { ROLES } from "../../config/constants.js";
import { normalizeBdPhone } from "../../utils/phone.js";
import { writeAuditLog } from "../../utils/audit.js";

/**
 * Bootstraps an initial Super-Admin user record when SEED_ADMIN_EMAIL and SEED_ADMIN_PHONE
 * are provided. Credential password accounts are linked in TASK-005 via BetterAuth.
 *
 * @param {import("mongodb").Db} db
 * @param {{ seedAdminEmail?: string, seedAdminPhone?: string }} env
 * @returns {Promise<{ seeded: boolean, reason?: string, email?: string }>}
 */
export async function seedAdmin(db, env) {
  const email = (env?.seedAdminEmail || "").trim().toLowerCase();
  const rawPhone = (env?.seedAdminPhone || "").trim();

  if (!email || !rawPhone) {
    return { seeded: false, reason: "SEED_ADMIN_EMAIL or SEED_ADMIN_PHONE not configured" };
  }

  const phone = normalizeBdPhone(rawPhone);
  const now = new Date();

  const existing = await db.collection("users").findOne({ email });
  if (existing) {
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
    return { seeded: true, email };
  }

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

  await writeAuditLog(db, {
    actorUserId: null,
    actorRole: "SYSTEM",
    entityType: "USER",
    entityId: insertResult.insertedId,
    action: "SEED_ADMIN_CREATED",
    afterState: { email, phone, role: ROLES.ADMIN },
  });

  return { seeded: true, email };
}
