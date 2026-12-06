import { ObjectId } from "mongodb";
import { AppError } from "../../middlewares/errorHandler.js";
import { writeAuditLog } from "../../utils/audit.js";

function projectLocation(doc) {
  return {
    id: String(doc._id),
    slug: doc.slug,
    nameEn: doc.nameEn,
    nameBn: doc.nameBn,
    divisionEn: doc.divisionEn,
    divisionBn: doc.divisionBn,
    isActive: Boolean(doc.isActive),
  };
}

export async function listPublicLocations(db) {
  const docs = await db
    .collection("locations")
    .find({ isActive: true })
    .sort({ nameEn: 1 })
    .toArray();
  return docs.map(projectLocation);
}

export async function listAllLocationsAdmin(db) {
  const docs = await db.collection("locations").find({}).sort({ nameEn: 1 }).toArray();
  return docs.map(projectLocation);
}

export async function createLocation(db, payload, actorCtx) {
  const now = new Date();
  const doc = {
    slug: payload.slug.toLowerCase(),
    nameEn: payload.nameEn,
    nameBn: payload.nameBn,
    divisionEn: payload.divisionEn,
    divisionBn: payload.divisionBn,
    isActive: payload.isActive ?? true,
    createdAt: now,
  };

  try {
    const result = await db.collection("locations").insertOne(doc);
    await writeAuditLog(db, {
      actorUserId: actorCtx.userId,
      actorRole: actorCtx.role,
      entityType: "LOCATION",
      entityId: result.insertedId,
      action: "LOCATION_CREATED",
      afterState: { slug: doc.slug, nameEn: doc.nameEn, isActive: doc.isActive },
      ipAddress: actorCtx.ipAddress,
      requestId: actorCtx.requestId,
    });
    return projectLocation({ _id: result.insertedId, ...doc });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(`Location slug '${doc.slug}' already exists`, {
        statusCode: 409,
        code: "DUPLICATE_LOCATION",
      });
    }
    throw err;
  }
}

export async function updateLocation(db, locationId, payload, actorCtx) {
  const objectId = new ObjectId(locationId);
  const existing = await db.collection("locations").findOne({ _id: objectId });
  if (!existing) {
    throw new AppError("Location not found", { statusCode: 404, code: "LOCATION_NOT_FOUND" });
  }

  const updates = {};
  for (const field of ["nameEn", "nameBn", "divisionEn", "divisionBn", "isActive"]) {
    if (payload[field] !== undefined) {
      updates[field] = payload[field];
    }
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError("At least one updatable field is required", {
      statusCode: 400,
      code: "EMPTY_UPDATE",
    });
  }

  const updated = await db
    .collection("locations")
    .findOneAndUpdate({ _id: objectId }, { $set: updates }, { returnDocument: "after" });

  await writeAuditLog(db, {
    actorUserId: actorCtx.userId,
    actorRole: actorCtx.role,
    entityType: "LOCATION",
    entityId: objectId,
    action: "LOCATION_UPDATED",
    beforeState: { nameEn: existing.nameEn, isActive: existing.isActive },
    afterState: { nameEn: updated.nameEn, isActive: updated.isActive },
    ipAddress: actorCtx.ipAddress,
    requestId: actorCtx.requestId,
  });

  return projectLocation(updated);
}
