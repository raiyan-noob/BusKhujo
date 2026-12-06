import { ObjectId } from "mongodb";
import { withTransaction } from "../../db/client.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { writeAuditLog } from "../../utils/audit.js";

function projectStop(doc) {
  return {
    id: String(doc._id),
    routeId: String(doc.routeId),
    locationId: doc.locationId ? String(doc.locationId) : null,
    nameEn: doc.nameEn,
    nameBn: doc.nameBn ?? null,
    stopType: doc.stopType,
    stopOrder: doc.stopOrder,
    offsetMinutes: doc.offsetMinutes,
    isActive: Boolean(doc.isActive),
    createdAt: doc.createdAt,
  };
}

function projectRoute(doc, stops = undefined) {
  const base = {
    id: String(doc._id),
    operatorId: String(doc.operatorId),
    originLocationId: String(doc.originLocationId),
    destinationLocationId: String(doc.destinationLocationId),
    routeCode: doc.routeCode,
    distanceKm: doc.distanceKm ?? null,
    estimatedDurationMins: doc.estimatedDurationMins ?? null,
    isActive: Boolean(doc.isActive),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
  if (stops !== undefined) {
    base.stops = stops.map(projectStop);
  }
  return base;
}

async function assertOwnedRoute(db, operatorId, routeId, session = undefined) {
  const route = await db
    .collection("routes")
    .findOne({ _id: new ObjectId(routeId), operatorId }, { session });
  if (!route) {
    throw new AppError("Route not found", { statusCode: 404, code: "ROUTE_NOT_FOUND" });
  }
  return route;
}

export async function listRoutes(db, operatorId) {
  const routes = await db
    .collection("routes")
    .find({ operatorId })
    .sort({ createdAt: -1 })
    .toArray();

  if (routes.length === 0) return [];

  const routeIds = routes.map((r) => r._id);
  const allStops = await db
    .collection("route_stops")
    .find({ routeId: { $in: routeIds } })
    .sort({ stopOrder: 1 })
    .toArray();

  const stopsByRoute = new Map();
  for (const stop of allStops) {
    const key = String(stop.routeId);
    if (!stopsByRoute.has(key)) stopsByRoute.set(key, []);
    stopsByRoute.get(key).push(stop);
  }

  return routes.map((r) => projectRoute(r, stopsByRoute.get(String(r._id)) || []));
}

export async function getRouteById(db, operatorId, routeId) {
  const route = await assertOwnedRoute(db, operatorId, routeId);
  const stops = await db
    .collection("route_stops")
    .find({ routeId: route._id })
    .sort({ stopOrder: 1 })
    .toArray();
  return projectRoute(route, stops);
}

export async function createRoute(db, client, operatorId, payload, actorCtx) {
  if (payload.originLocationId === payload.destinationLocationId) {
    throw new AppError("Origin and destination locations must be different", {
      statusCode: 400,
      code: "SAME_ORIGIN_DESTINATION",
    });
  }

  const originId = new ObjectId(payload.originLocationId);
  const destinationId = new ObjectId(payload.destinationLocationId);

  const foundLocations = await db
    .collection("locations")
    .find({ _id: { $in: [originId, destinationId] }, isActive: true })
    .toArray();

  if (foundLocations.length !== 2) {
    throw new AppError("Origin and destination must be active standardized locations", {
      statusCode: 404,
      code: "LOCATION_NOT_FOUND",
    });
  }

  const now = new Date();
  const routeDoc = {
    operatorId,
    originLocationId: originId,
    destinationLocationId: destinationId,
    routeCode: payload.routeCode.toUpperCase(),
    distanceKm: payload.distanceKm ?? null,
    estimatedDurationMins: payload.estimatedDurationMins ?? null,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  try {
    return await withTransaction(client, async (session) => {
      const routeResult = await db.collection("routes").insertOne(routeDoc, { session });
      const createdStops = [];

      if (Array.isArray(payload.stops) && payload.stops.length > 0) {
        const stopDocs = payload.stops.map((s) => ({
          routeId: routeResult.insertedId,
          locationId: s.locationId ? new ObjectId(s.locationId) : null,
          nameEn: s.nameEn,
          nameBn: s.nameBn ?? null,
          stopType: s.stopType,
          stopOrder: s.stopOrder,
          offsetMinutes: s.offsetMinutes ?? 0,
          isActive: true,
          createdAt: now,
        }));
        const stopRes = await db.collection("route_stops").insertMany(stopDocs, { session });
        for (let i = 0; i < stopDocs.length; i += 1) {
          createdStops.push({ _id: stopRes.insertedIds[i], ...stopDocs[i] });
        }
        createdStops.sort((a, b) => a.stopOrder - b.stopOrder);
      }

      await writeAuditLog(
        db,
        {
          actorUserId: actorCtx.userId,
          actorRole: actorCtx.role,
          entityType: "ROUTE",
          entityId: routeResult.insertedId,
          action: "ROUTE_CREATED",
          afterState: {
            operatorId: String(operatorId),
            routeCode: routeDoc.routeCode,
            stopCount: createdStops.length,
          },
          ipAddress: actorCtx.ipAddress,
          requestId: actorCtx.requestId,
        },
        { session }
      );

      return projectRoute({ _id: routeResult.insertedId, ...routeDoc }, createdStops);
    });
  } catch (err) {
    if (err?.code === 11000) {
      const msg = String(err.message || "");
      if (msg.includes("uniq_route_stops_order")) {
        throw new AppError("Duplicate stopOrder within the same route", {
          statusCode: 409,
          code: "DUPLICATE_STOP_ORDER",
        });
      }
      throw new AppError(`Route code '${routeDoc.routeCode}' already exists for this operator`, {
        statusCode: 409,
        code: "DUPLICATE_ROUTE_CODE",
      });
    }
    throw err;
  }
}

export async function updateRoute(db, operatorId, routeId, payload, actorCtx) {
  const existing = await assertOwnedRoute(db, operatorId, routeId);
  const updates = { updatedAt: new Date() };
  if (payload.distanceKm !== undefined) updates.distanceKm = payload.distanceKm;
  if (payload.estimatedDurationMins !== undefined) {
    updates.estimatedDurationMins = payload.estimatedDurationMins;
  }
  if (payload.isActive !== undefined) updates.isActive = payload.isActive;

  const updated = await db
    .collection("routes")
    .findOneAndUpdate(
      { _id: existing._id, operatorId },
      { $set: updates },
      { returnDocument: "after" }
    );

  await writeAuditLog(db, {
    actorUserId: actorCtx.userId,
    actorRole: actorCtx.role,
    entityType: "ROUTE",
    entityId: existing._id,
    action: "ROUTE_UPDATED",
    beforeState: { isActive: existing.isActive },
    afterState: { isActive: updated.isActive },
    ipAddress: actorCtx.ipAddress,
    requestId: actorCtx.requestId,
  });

  return projectRoute(updated);
}

export async function listRouteStops(db, operatorId, routeId) {
  const route = await assertOwnedRoute(db, operatorId, routeId);
  const stops = await db
    .collection("route_stops")
    .find({ routeId: route._id })
    .sort({ stopOrder: 1 })
    .toArray();
  return stops.map(projectStop);
}

export async function addRouteStop(db, operatorId, routeId, payload, actorCtx) {
  const route = await assertOwnedRoute(db, operatorId, routeId);

  let locationObjectId = null;
  if (payload.locationId) {
    locationObjectId = new ObjectId(payload.locationId);
    const loc = await db.collection("locations").findOne({ _id: locationObjectId });
    if (!loc) {
      throw new AppError("Stop location not found", {
        statusCode: 404,
        code: "LOCATION_NOT_FOUND",
      });
    }
  }

  const doc = {
    routeId: route._id,
    locationId: locationObjectId,
    nameEn: payload.nameEn,
    nameBn: payload.nameBn ?? null,
    stopType: payload.stopType,
    stopOrder: payload.stopOrder,
    offsetMinutes: payload.offsetMinutes ?? 0,
    isActive: true,
    createdAt: new Date(),
  };

  try {
    const result = await db.collection("route_stops").insertOne(doc);
    await writeAuditLog(db, {
      actorUserId: actorCtx.userId,
      actorRole: actorCtx.role,
      entityType: "ROUTE_STOP",
      entityId: result.insertedId,
      action: "ROUTE_STOP_CREATED",
      afterState: {
        routeId: String(route._id),
        nameEn: doc.nameEn,
        stopOrder: doc.stopOrder,
      },
      ipAddress: actorCtx.ipAddress,
      requestId: actorCtx.requestId,
    });
    return projectStop({ _id: result.insertedId, ...doc });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(`stopOrder ${doc.stopOrder} already exists on this route`, {
        statusCode: 409,
        code: "DUPLICATE_STOP_ORDER",
      });
    }
    throw err;
  }
}

export async function updateRouteStop(db, operatorId, routeId, stopId, payload, actorCtx) {
  const route = await assertOwnedRoute(db, operatorId, routeId);
  const stopObjectId = new ObjectId(stopId);
  const existing = await db.collection("route_stops").findOne({
    _id: stopObjectId,
    routeId: route._id,
  });
  if (!existing) {
    throw new AppError("Route stop not found", { statusCode: 404, code: "ROUTE_STOP_NOT_FOUND" });
  }

  const updates = {};
  for (const field of ["nameEn", "nameBn", "stopType", "stopOrder", "offsetMinutes", "isActive"]) {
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

  try {
    const updated = await db
      .collection("route_stops")
      .findOneAndUpdate(
        { _id: stopObjectId, routeId: route._id },
        { $set: updates },
        { returnDocument: "after" }
      );

    await writeAuditLog(db, {
      actorUserId: actorCtx.userId,
      actorRole: actorCtx.role,
      entityType: "ROUTE_STOP",
      entityId: stopObjectId,
      action: "ROUTE_STOP_UPDATED",
      beforeState: { stopOrder: existing.stopOrder, isActive: existing.isActive },
      afterState: { stopOrder: updated.stopOrder, isActive: updated.isActive },
      ipAddress: actorCtx.ipAddress,
      requestId: actorCtx.requestId,
    });

    return projectStop(updated);
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError("stopOrder already exists on this route", {
        statusCode: 409,
        code: "DUPLICATE_STOP_ORDER",
      });
    }
    throw err;
  }
}

export async function deleteRouteStop(db, operatorId, routeId, stopId, actorCtx) {
  const route = await assertOwnedRoute(db, operatorId, routeId);
  const stopObjectId = new ObjectId(stopId);

  const referencedBooking = await db.collection("bookings").findOne(
    {
      $or: [{ boardingStopId: stopObjectId }, { droppingStopId: stopObjectId }],
    },
    { projection: { _id: 1 } }
  );
  if (referencedBooking) {
    throw new AppError("Cannot delete a stop referenced by existing bookings; deactivate it instead", {
      statusCode: 409,
      code: "STOP_IN_USE",
    });
  }

  const del = await db.collection("route_stops").deleteOne({
    _id: stopObjectId,
    routeId: route._id,
  });
  if (del.deletedCount === 0) {
    throw new AppError("Route stop not found", { statusCode: 404, code: "ROUTE_STOP_NOT_FOUND" });
  }

  await writeAuditLog(db, {
    actorUserId: actorCtx.userId,
    actorRole: actorCtx.role,
    entityType: "ROUTE_STOP",
    entityId: stopObjectId,
    action: "ROUTE_STOP_DELETED",
    beforeState: { routeId: String(route._id) },
    ipAddress: actorCtx.ipAddress,
    requestId: actorCtx.requestId,
  });

  return { deleted: true, id: String(stopObjectId) };
}
