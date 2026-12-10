import crypto from "node:crypto";
import { ObjectId } from "mongodb";
import { ROLES } from "../../config/constants.js";
import { withTransaction } from "../../db/client.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { writeAuditLog } from "../../utils/audit.js";

function buildUserIdCandidates(userId) {
  const candidates = [String(userId)];
  if (typeof userId === "string" && /^[a-fA-F0-9]{24}$/.test(userId)) {
    candidates.push(new ObjectId(userId));
  }
  return candidates;
}

function toBaseSlug(nameEn) {
  const clean = String(nameEn || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean.length >= 2 ? clean.slice(0, 90) : "operator";
}

async function generateUniqueOperatorSlug(db, nameEn, session = undefined) {
  const base = toBaseSlug(nameEn);
  const existing = await db
    .collection("operators")
    .findOne({ slug: base }, { projection: { _id: 1 }, session });
  if (!existing) return base;
  return `${base}-${crypto.randomBytes(3).toString("hex")}`;
}

function projectOperator(doc) {
  return {
    id: String(doc._id),
    ownerUserId: String(doc.ownerUserId),
    nameEn: doc.nameEn,
    nameBn: doc.nameBn ?? null,
    slug: doc.slug,
    contactPhone: doc.contactPhone,
    tradeLicenseNo: doc.tradeLicenseNo ?? null,
    approvalStatus: doc.approvalStatus,
    approvedByAdminId: doc.approvedByAdminId ? String(doc.approvedByAdminId) : null,
    approvedAt: doc.approvedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function applyAsOperator(db, client, user, payload, actorCtx) {
  if (user.role === ROLES.ADMIN) {
    throw new AppError("Administrator accounts cannot apply as operators", {
      statusCode: 400,
      code: "ADMIN_CANNOT_APPLY",
    });
  }

  const ownerCandidates = buildUserIdCandidates(user.id);

  const runApply = async (session = undefined) => {
    const existing = await db.collection("operators").findOne(
      {
        ownerUserId: { $in: ownerCandidates },
      },
      { session }
    );
    if (existing) {
      throw new AppError("An operator profile already exists for this account", {
        statusCode: 409,
        code: "OPERATOR_ALREADY_EXISTS",
      });
    }

    const now = new Date();
    const slug = await generateUniqueOperatorSlug(db, payload.nameEn, session);
    const doc = {
      ownerUserId: String(user.id),
      nameEn: payload.nameEn,
      nameBn: payload.nameBn ?? null,
      slug,
      contactPhone: payload.contactPhone,
      tradeLicenseNo: payload.tradeLicenseNo ?? null,
      approvalStatus: "PENDING",
      approvedByAdminId: null,
      approvedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection("operators").insertOne(doc, { session });

    // Sync users.role to OPERATOR immediately on operator signup/application while approval remains PENDING
    await db.collection("users").updateOne(
      { _id: { $in: ownerCandidates } },
      { $set: { role: ROLES.OPERATOR, updatedAt: now } },
      { session }
    );

    await writeAuditLog(
      db,
      {
        actorUserId: actorCtx.userId,
        actorRole: ROLES.OPERATOR,
        entityType: "OPERATOR",
        entityId: result.insertedId,
        action: "OPERATOR_APPLIED",
        afterState: {
          nameEn: doc.nameEn,
          slug: doc.slug,
          contactPhone: doc.contactPhone,
          approvalStatus: doc.approvalStatus,
          userRole: ROLES.OPERATOR,
        },
        ipAddress: actorCtx.ipAddress,
        requestId: actorCtx.requestId,
      },
      { session }
    );

    return projectOperator({ _id: result.insertedId, ...doc });
  };

  if (client) {
    return withTransaction(client, async (session) => runApply(session));
  }
  return runApply(undefined);
}

export async function getMyOperatorProfile(db, user) {
  const ownerCandidates = buildUserIdCandidates(user.id);
  const doc = await db.collection("operators").findOne({
    ownerUserId: { $in: ownerCandidates },
  });
  return doc ? projectOperator(doc) : null;
}

export async function listOperatorsAdmin(db, { status } = {}) {
  const filter = status ? { approvalStatus: status } : {};
  const docs = await db.collection("operators").find(filter).sort({ createdAt: -1 }).toArray();
  return docs.map(projectOperator);
}

export async function approveOperator(db, client, operatorId, adminUser, actorCtx) {
  const opObjectId = new ObjectId(operatorId);

  return withTransaction(client, async (session) => {
    const existing = await db.collection("operators").findOne({ _id: opObjectId }, { session });
    if (!existing) {
      throw new AppError("Operator not found", { statusCode: 404, code: "OPERATOR_NOT_FOUND" });
    }

    const now = new Date();
    const updatedOp = await db.collection("operators").findOneAndUpdate(
      { _id: opObjectId },
      {
        $set: {
          approvalStatus: "APPROVED",
          approvedByAdminId: String(adminUser.id),
          approvedAt: now,
          updatedAt: now,
        },
      },
      { session, returnDocument: "after" }
    );

    const ownerCandidates = buildUserIdCandidates(existing.ownerUserId);
    await db.collection("users").updateOne(
      { _id: { $in: ownerCandidates } },
      { $set: { role: ROLES.OPERATOR, updatedAt: now } },
      { session }
    );

    await writeAuditLog(
      db,
      {
        actorUserId: actorCtx.userId,
        actorRole: actorCtx.role,
        entityType: "OPERATOR",
        entityId: opObjectId,
        action: "OPERATOR_APPROVED",
        beforeState: { approvalStatus: existing.approvalStatus },
        afterState: { approvalStatus: "APPROVED", ownerUserId: String(existing.ownerUserId) },
        ipAddress: actorCtx.ipAddress,
        requestId: actorCtx.requestId,
      },
      { session }
    );

    return projectOperator(updatedOp);
  });
}

export async function suspendOperator(db, client, operatorId, _adminUser, actorCtx) {
  const opObjectId = new ObjectId(operatorId);

  return withTransaction(client, async (session) => {
    const existing = await db.collection("operators").findOne({ _id: opObjectId }, { session });
    if (!existing) {
      throw new AppError("Operator not found", { statusCode: 404, code: "OPERATOR_NOT_FOUND" });
    }

    const now = new Date();
    const updatedOp = await db.collection("operators").findOneAndUpdate(
      { _id: opObjectId },
      {
        $set: {
          approvalStatus: "SUSPENDED",
          updatedAt: now,
        },
      },
      { session, returnDocument: "after" }
    );

    // Invalidate active BetterAuth sessions for the suspended operator owner (TC-015 / THREAT-09)
    const ownerCandidates = buildUserIdCandidates(existing.ownerUserId);
    await db
      .collection("session")
      .deleteMany({ userId: { $in: ownerCandidates } }, { session });

    await writeAuditLog(
      db,
      {
        actorUserId: actorCtx.userId,
        actorRole: actorCtx.role,
        entityType: "OPERATOR",
        entityId: opObjectId,
        action: "OPERATOR_SUSPENDED",
        beforeState: { approvalStatus: existing.approvalStatus },
        afterState: { approvalStatus: "SUSPENDED", sessionsRevoked: true },
        ipAddress: actorCtx.ipAddress,
        requestId: actorCtx.requestId,
      },
      { session }
    );

    return projectOperator(updatedOp);
  });
}

export async function createOperatorDirectly(db, client, auth, payload, adminUser, actorCtx) {
  const email = payload.ownerEmail.toLowerCase();
  const existingUser = await db.collection("users").findOne({
    $or: [{ email }, { phone: payload.contactPhone }],
  });
  if (existingUser) {
    throw new AppError("A user with this email or phone already exists", {
      statusCode: 409,
      code: "DUPLICATE_ACCOUNT",
    });
  }

  // Create BetterAuth credential account cleanly so the operator can sign in immediately
  const createdAuth = await auth.api.signUpEmail({
    body: {
      name: payload.ownerName,
      email,
      password: payload.ownerPassword,
      phone: payload.contactPhone,
      preferredLocale: "en",
    },
  });

  const ownerUserId = createdAuth?.user?.id;
  if (!ownerUserId) {
    throw new AppError("Failed to provision operator owner account", {
      statusCode: 500,
      code: "OPERATOR_PROVISION_FAILED",
    });
  }

  try {
    return await withTransaction(client, async (session) => {
      const now = new Date();
      const ownerCandidates = buildUserIdCandidates(ownerUserId);

      await db.collection("users").updateOne(
        { _id: { $in: ownerCandidates } },
        { $set: { role: ROLES.OPERATOR, emailVerified: true, updatedAt: now } },
        { session }
      );

      const slug = await generateUniqueOperatorSlug(db, payload.nameEn, session);
      const opDoc = {
        ownerUserId: String(ownerUserId),
        nameEn: payload.nameEn,
        nameBn: payload.nameBn ?? null,
        slug,
        contactPhone: payload.contactPhone,
        tradeLicenseNo: payload.tradeLicenseNo ?? null,
        approvalStatus: "APPROVED",
        approvedByAdminId: String(adminUser.id),
        approvedAt: now,
        createdAt: now,
        updatedAt: now,
      };

      const opResult = await db.collection("operators").insertOne(opDoc, { session });

      await writeAuditLog(
        db,
        {
          actorUserId: actorCtx.userId,
          actorRole: actorCtx.role,
          entityType: "OPERATOR",
          entityId: opResult.insertedId,
          action: "OPERATOR_CREATED_BY_ADMIN",
          afterState: {
            nameEn: opDoc.nameEn,
            slug: opDoc.slug,
            ownerEmail: email,
            approvalStatus: "APPROVED",
          },
          ipAddress: actorCtx.ipAddress,
          requestId: actorCtx.requestId,
        },
        { session }
      );

      return projectOperator({ _id: opResult.insertedId, ...opDoc });
    });
  } catch (err) {
    // Clean up BetterAuth user/account if operator transaction fails
    const ownerCandidates = buildUserIdCandidates(ownerUserId);
    await db.collection("account").deleteMany({ userId: { $in: ownerCandidates } });
    await db.collection("session").deleteMany({ userId: { $in: ownerCandidates } });
    await db.collection("users").deleteMany({ _id: { $in: ownerCandidates } });
    throw err;
  }
}
