import { ObjectId } from "mongodb";
import { AppError } from "../../middlewares/errorHandler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { buildPresetDecks, validateAndSummarizeDecks } from "./layoutBuilder.js";

function projectSeatLayout(doc) {
  return {
    id: String(doc._id),
    operatorId: String(doc.operatorId),
    nameEn: doc.nameEn,
    nameBn: doc.nameBn ?? null,
    layoutType: doc.layoutType,
    deckCount: doc.deckCount,
    totalSeats: doc.totalSeats,
    decks: doc.decks,
    isActive: Boolean(doc.isActive),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function projectBus(doc) {
  // Strictly zero seat-availability fields on buses (per-trip isolation)
  return {
    id: String(doc._id),
    operatorId: String(doc.operatorId),
    seatLayoutId: String(doc.seatLayoutId),
    coachNumber: doc.coachNumber,
    titleEn: doc.titleEn,
    titleBn: doc.titleBn ?? null,
    coachType: doc.coachType,
    isActive: Boolean(doc.isActive),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function listSeatLayouts(db, operatorId) {
  const docs = await db
    .collection("bus_seat_layouts")
    .find({ operatorId })
    .sort({ createdAt: -1 })
    .toArray();
  return docs.map(projectSeatLayout);
}

export async function getSeatLayoutById(db, operatorId, layoutId) {
  const doc = await db.collection("bus_seat_layouts").findOne({
    _id: new ObjectId(layoutId),
    operatorId,
  });
  if (!doc) {
    throw new AppError("Seat layout not found", {
      statusCode: 404,
      code: "SEAT_LAYOUT_NOT_FOUND",
    });
  }
  return projectSeatLayout(doc);
}

export async function createSeatLayout(db, operatorId, payload, actorCtx) {
  let rawDecks = payload.decks;
  if (!rawDecks) {
    if (!payload.rows) {
      throw new AppError("Either 'rows' (for preset) or custom 'decks' must be provided", {
        statusCode: 400,
        code: "INVALID_LAYOUT",
      });
    }
    const preset = buildPresetDecks({
      layoutType: payload.layoutType,
      rows: payload.rows,
      deckCount: payload.deckCount,
    });
    rawDecks = preset.decks;
  }

  const summary = validateAndSummarizeDecks(rawDecks);
  const now = new Date();
  const doc = {
    operatorId,
    nameEn: payload.nameEn,
    nameBn: payload.nameBn ?? null,
    layoutType: payload.layoutType,
    deckCount: summary.deckCount,
    totalSeats: summary.totalSeats,
    decks: summary.decks,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const result = await db.collection("bus_seat_layouts").insertOne(doc);
  await writeAuditLog(db, {
    actorUserId: actorCtx.userId,
    actorRole: actorCtx.role,
    entityType: "BUS_SEAT_LAYOUT",
    entityId: result.insertedId,
    action: "SEAT_LAYOUT_CREATED",
    afterState: {
      operatorId: String(operatorId),
      layoutType: doc.layoutType,
      totalSeats: doc.totalSeats,
    },
    ipAddress: actorCtx.ipAddress,
    requestId: actorCtx.requestId,
  });

  return projectSeatLayout({ _id: result.insertedId, ...doc });
}

export async function updateSeatLayout(db, operatorId, layoutId, payload, actorCtx) {
  const objectId = new ObjectId(layoutId);
  const existing = await db.collection("bus_seat_layouts").findOne({
    _id: objectId,
    operatorId,
  });
  if (!existing) {
    throw new AppError("Seat layout not found", {
      statusCode: 404,
      code: "SEAT_LAYOUT_NOT_FOUND",
    });
  }

  const updates = { updatedAt: new Date() };
  if (payload.nameEn !== undefined) updates.nameEn = payload.nameEn;
  if (payload.nameBn !== undefined) updates.nameBn = payload.nameBn;
  if (payload.isActive !== undefined) updates.isActive = payload.isActive;

  if (payload.decks || payload.rows) {
    const nextLayoutType = payload.layoutType || existing.layoutType;
    const rawDecks = payload.decks
      ? payload.decks
      : buildPresetDecks({
          layoutType: nextLayoutType,
          rows: payload.rows,
          deckCount: payload.deckCount ?? existing.deckCount,
        }).decks;
    const summary = validateAndSummarizeDecks(rawDecks);
    updates.layoutType = nextLayoutType;
    updates.deckCount = summary.deckCount;
    updates.totalSeats = summary.totalSeats;
    updates.decks = summary.decks;
  }

  const updated = await db
    .collection("bus_seat_layouts")
    .findOneAndUpdate({ _id: objectId, operatorId }, { $set: updates }, { returnDocument: "after" });

  await writeAuditLog(db, {
    actorUserId: actorCtx.userId,
    actorRole: actorCtx.role,
    entityType: "BUS_SEAT_LAYOUT",
    entityId: objectId,
    action: "SEAT_LAYOUT_UPDATED",
    beforeState: { totalSeats: existing.totalSeats, isActive: existing.isActive },
    afterState: { totalSeats: updated.totalSeats, isActive: updated.isActive },
    ipAddress: actorCtx.ipAddress,
    requestId: actorCtx.requestId,
  });

  return projectSeatLayout(updated);
}

export async function listBuses(db, operatorId) {
  const docs = await db
    .collection("buses")
    .find({ operatorId })
    .sort({ createdAt: -1 })
    .toArray();
  return docs.map(projectBus);
}

export async function getBusById(db, operatorId, busId) {
  const doc = await db.collection("buses").findOne({
    _id: new ObjectId(busId),
    operatorId,
  });
  if (!doc) {
    throw new AppError("Bus not found", { statusCode: 404, code: "BUS_NOT_FOUND" });
  }
  return projectBus(doc);
}

export async function createBus(db, operatorId, payload, actorCtx) {
  const layoutObjectId = new ObjectId(payload.seatLayoutId);
  const layout = await db.collection("bus_seat_layouts").findOne({
    _id: layoutObjectId,
    operatorId,
    isActive: true,
  });
  if (!layout) {
    throw new AppError("Seat layout not found for this operator", {
      statusCode: 404,
      code: "SEAT_LAYOUT_NOT_FOUND",
    });
  }

  const now = new Date();
  const doc = {
    operatorId,
    seatLayoutId: layoutObjectId,
    coachNumber: payload.coachNumber.toUpperCase(),
    titleEn: payload.titleEn,
    titleBn: payload.titleBn ?? null,
    coachType: payload.coachType,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const result = await db.collection("buses").insertOne(doc);
    await writeAuditLog(db, {
      actorUserId: actorCtx.userId,
      actorRole: actorCtx.role,
      entityType: "BUS",
      entityId: result.insertedId,
      action: "BUS_CREATED",
      afterState: {
        operatorId: String(operatorId),
        coachNumber: doc.coachNumber,
        coachType: doc.coachType,
      },
      ipAddress: actorCtx.ipAddress,
      requestId: actorCtx.requestId,
    });
    return projectBus({ _id: result.insertedId, ...doc });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(`Coach number '${doc.coachNumber}' already exists for this operator`, {
        statusCode: 409,
        code: "DUPLICATE_COACH_NUMBER",
      });
    }
    throw err;
  }
}

export async function updateBus(db, operatorId, busId, payload, actorCtx) {
  const objectId = new ObjectId(busId);
  const existing = await db.collection("buses").findOne({ _id: objectId, operatorId });
  if (!existing) {
    throw new AppError("Bus not found", { statusCode: 404, code: "BUS_NOT_FOUND" });
  }

  const updates = { updatedAt: new Date() };
  if (payload.seatLayoutId !== undefined) {
    const layoutObjectId = new ObjectId(payload.seatLayoutId);
    const layout = await db.collection("bus_seat_layouts").findOne({
      _id: layoutObjectId,
      operatorId,
      isActive: true,
    });
    if (!layout) {
      throw new AppError("Seat layout not found for this operator", {
        statusCode: 404,
        code: "SEAT_LAYOUT_NOT_FOUND",
      });
    }
    updates.seatLayoutId = layoutObjectId;
  }

  if (payload.titleEn !== undefined) updates.titleEn = payload.titleEn;
  if (payload.titleBn !== undefined) updates.titleBn = payload.titleBn;
  if (payload.coachType !== undefined) updates.coachType = payload.coachType;
  if (payload.isActive !== undefined) updates.isActive = payload.isActive;

  const updated = await db
    .collection("buses")
    .findOneAndUpdate({ _id: objectId, operatorId }, { $set: updates }, { returnDocument: "after" });

  await writeAuditLog(db, {
    actorUserId: actorCtx.userId,
    actorRole: actorCtx.role,
    entityType: "BUS",
    entityId: objectId,
    action: "BUS_UPDATED",
    beforeState: { coachType: existing.coachType, isActive: existing.isActive },
    afterState: { coachType: updated.coachType, isActive: updated.isActive },
    ipAddress: actorCtx.ipAddress,
    requestId: actorCtx.requestId,
  });

  return projectBus(updated);
}
