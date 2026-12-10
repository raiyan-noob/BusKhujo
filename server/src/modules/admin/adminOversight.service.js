import { ObjectId } from "mongodb";
import { withTransaction } from "../../db/client.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { escapeRegex, isValidObjectIdHex } from "../../utils/regex.js";

function buildUserIdCandidates(rawId) {
  const str = String(rawId);
  const candidates = [str];
  if (isValidObjectIdHex(str)) {
    candidates.push(new ObjectId(str));
  }
  return candidates;
}

/**
 * Searches platform bookings for Admin oversight (PNR, phone, bookingId, status).
 */
export async function listAdminBookings(db, { q, status } = {}) {
  const filter = {};
  if (status) {
    filter.status = status;
  }

  if (q && q.trim()) {
    const trimmed = q.trim();
    const safeRegex = new RegExp(escapeRegex(trimmed, 64), "i");
    const orList = [
      { pnrCode: safeRegex },
      { contactPhone: safeRegex },
      { contactName: safeRegex },
    ];
    if (isValidObjectIdHex(trimmed)) {
      orList.push({ _id: new ObjectId(trimmed) });
    }
    filter.$or = orList;
  }

  const bookings = await db
    .collection("bookings")
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

  if (bookings.length === 0) return [];

  const bookingIds = bookings.map((b) => b._id);
  const [payments, refunds] = await Promise.all([
    db.collection("payments").find({ bookingId: { $in: bookingIds } }).toArray(),
    db.collection("refunds").find({ bookingId: { $in: bookingIds } }).toArray(),
  ]);

  const paymentMap = new Map(payments.map((p) => [String(p.bookingId), p]));
  const refundMap = new Map(refunds.map((r) => [String(r.bookingId), r]));

  return bookings.map((b) => {
    const pay = paymentMap.get(String(b._id));
    const ref = refundMap.get(String(b._id));
    return {
      id: String(b._id),
      userId: String(b.userId),
      tripId: String(b.tripId),
      operatorId: String(b.operatorId),
      pnrCode: b.pnrCode ?? null,
      contactName: b.contactName,
      contactPhone: b.contactPhone,
      seatCount: b.seatCount,
      totalAmountBdt: b.totalAmountBdt,
      serviceFeeBdt: b.serviceFeeBdt,
      status: b.status,
      tripSnapshot: b.tripSnapshot || {},
      payment: pay
        ? {
            id: String(pay._id),
            provider: pay.provider,
            transactionRef: pay.transactionRef,
            status: pay.status,
            amountBdt: pay.amountBdt,
          }
        : null,
      refund: ref
        ? {
            id: String(ref._id),
            amountBdt: ref.amountBdt,
            reason: ref.reason,
            status: ref.status,
            resolutionRef: ref.resolutionRef ?? null,
            resolutionNotes: ref.resolutionNotes ?? null,
            resolvedAt: ref.resolvedAt ?? null,
          }
        : null,
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    };
  });
}

/**
 * Lists conflict / refund records (`EXPIRED_PAYMENT_CONFLICT`, `OPERATOR_TRIP_CANCELLED`, etc.).
 */
export async function listAdminConflicts(db, { status } = {}) {
  const filter = {};
  if (status) filter.status = status;

  const refunds = await db
    .collection("refunds")
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

  if (refunds.length === 0) return [];

  const bookingIds = refunds.map((r) => r.bookingId);
  const paymentIds = refunds.map((r) => r.paymentId);

  const [bookings, payments] = await Promise.all([
    db.collection("bookings").find({ _id: { $in: bookingIds } }).toArray(),
    db.collection("payments").find({ _id: { $in: paymentIds } }).toArray(),
  ]);

  const bookingMap = new Map(bookings.map((b) => [String(b._id), b]));
  const paymentMap = new Map(payments.map((p) => [String(p._id), p]));

  return refunds.map((r) => {
    const b = bookingMap.get(String(r.bookingId));
    const p = paymentMap.get(String(r.paymentId));
    return {
      id: String(r._id),
      paymentId: String(r.paymentId),
      bookingId: String(r.bookingId),
      amountBdt: r.amountBdt,
      reason: r.reason,
      status: r.status,
      resolutionRef: r.resolutionRef ?? null,
      resolutionNotes: r.resolutionNotes ?? null,
      resolvedByUserId: r.resolvedByUserId ? String(r.resolvedByUserId) : null,
      resolvedAt: r.resolvedAt ?? null,
      createdAt: r.createdAt,
      booking: b
        ? {
            id: String(b._id),
            status: b.status,
            pnrCode: b.pnrCode ?? null,
            contactName: b.contactName,
            contactPhone: b.contactPhone,
            tripSnapshot: b.tripSnapshot || {},
          }
        : null,
      payment: p
        ? {
            id: String(p._id),
            transactionRef: p.transactionRef,
            status: p.status,
            gatewayValId: p.gatewayValId ?? null,
          }
        : null,
    };
  });
}

/**
 * Atomically resolves a flagged refund/conflict entry and writes an immutable `audit_logs` record (`TC-042`).
 */
export async function resolveAdminRefund(db, client, refundIdStr, payload, adminUser, actorCtx) {
  const refundId = new ObjectId(refundIdStr);

  return withTransaction(client, async (session) => {
    const existing = await db.collection("refunds").findOne({ _id: refundId }, { session });
    if (!existing) {
      throw new AppError("Refund record not found", {
        statusCode: 404,
        code: "REFUND_NOT_FOUND",
      });
    }
    if (existing.status === "COMPLETED" || existing.status === "REJECTED") {
      throw new AppError(`Refund is already ${existing.status}`, {
        statusCode: 409,
        code: "REFUND_ALREADY_RESOLVED",
      });
    }

    const now = new Date();
    const nextStatus = payload.status || "COMPLETED";

    const updated = await db.collection("refunds").findOneAndUpdate(
      { _id: refundId },
      {
        $set: {
          status: nextStatus,
          resolutionRef: payload.resolutionRef,
          resolutionNotes: payload.resolutionNotes || null,
          resolvedByUserId: String(adminUser.id),
          resolvedAt: now,
          updatedAt: now,
        },
      },
      { session, returnDocument: "after" }
    );

    await writeAuditLog(
      db,
      {
        actorUserId: actorCtx.userId,
        actorRole: actorCtx.role || "ADMIN",
        entityType: "REFUND",
        entityId: refundId,
        action: "REFUND_PROCESSED",
        beforeState: { status: existing.status, amountBdt: existing.amountBdt },
        afterState: {
          status: nextStatus,
          resolutionRef: payload.resolutionRef,
          bookingId: String(existing.bookingId),
        },
        ipAddress: actorCtx.ipAddress || null,
        requestId: actorCtx.requestId || null,
      },
      { session }
    );

    return {
      id: String(updated._id),
      bookingId: String(updated.bookingId),
      paymentId: String(updated.paymentId),
      amountBdt: updated.amountBdt,
      reason: updated.reason,
      status: updated.status,
      resolutionRef: updated.resolutionRef,
      resolutionNotes: updated.resolutionNotes,
      resolvedByUserId: updated.resolvedByUserId,
      resolvedAt: updated.resolvedAt,
    };
  });
}

/**
 * Lists users for Admin user-management oversight with ReDoS-safe text search.
 */
export async function listAdminUsers(db, { q, role, status } = {}) {
  const filter = {};
  if (role) filter.role = role;
  if (status) filter.status = status;

  if (q && q.trim()) {
    const safeRegex = new RegExp(escapeRegex(q.trim(), 64), "i");
    filter.$or = [{ name: safeRegex }, { email: safeRegex }, { phone: safeRegex }];
  }

  const users = await db
    .collection("users")
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

  return users.map((u) => ({
    id: String(u._id),
    name: u.name || "",
    email: u.email,
    phone: u.phone ?? null,
    role: u.role,
    status: u.status || "ACTIVE",
    preferredLocale: u.preferredLocale || "en",
    createdAt: u.createdAt,
  }));
}

/**
 * Suspends or reactivates a user account; invalidates active sessions on suspension; blocks self-suspension.
 */
export async function updateAdminUserStatus(
  db,
  client,
  targetUserIdStr,
  payload,
  adminUser,
  actorCtx
) {
  if (String(targetUserIdStr) === String(adminUser.id)) {
    throw new AppError("Administrators cannot suspend or modify their own account status", {
      statusCode: 400,
      code: "ADMIN_SELF_SUSPEND_FORBIDDEN",
    });
  }

  const targetCandidates = buildUserIdCandidates(targetUserIdStr);

  return withTransaction(client, async (session) => {
    const existing = await db
      .collection("users")
      .findOne({ _id: { $in: targetCandidates } }, { session });

    if (!existing) {
      throw new AppError("User not found", {
        statusCode: 404,
        code: "USER_NOT_FOUND",
      });
    }

    const now = new Date();
    const updated = await db.collection("users").findOneAndUpdate(
      { _id: existing._id },
      { $set: { status: payload.status, updatedAt: now } },
      { session, returnDocument: "after" }
    );

    if (payload.status === "SUSPENDED") {
      await db
        .collection("session")
        .deleteMany({ userId: { $in: buildUserIdCandidates(existing._id) } }, { session });
    }

    await writeAuditLog(
      db,
      {
        actorUserId: actorCtx.userId,
        actorRole: actorCtx.role || "ADMIN",
        entityType: "USER",
        entityId: existing._id,
        action: "USER_STATUS_UPDATED",
        beforeState: { status: existing.status || "ACTIVE", role: existing.role },
        afterState: {
          status: payload.status,
          reason: payload.reason || null,
          sessionsInvalidated: payload.status === "SUSPENDED",
        },
        ipAddress: actorCtx.ipAddress || null,
        requestId: actorCtx.requestId || null,
      },
      { session }
    );

    return {
      id: String(updated._id),
      name: updated.name || "",
      email: updated.email,
      phone: updated.phone ?? null,
      role: updated.role,
      status: updated.status || "ACTIVE",
    };
  });
}

/**
 * Computes platform-wide KPIs, hold-to-paid conversion, gross BDT volume, and top corridors (`TASK-021`).
 */
export async function getAdminAnalytics(db) {
  const [
    totalUsers,
    pendingOperators,
    approvedOperators,
    activeLocations,
    totalTrips,
    pendingConflictsCount,
    totalBookingsCount,
    confirmedBookings,
    paidPayments,
  ] = await Promise.all([
    db.collection("users").countDocuments({}),
    db.collection("operators").countDocuments({ approvalStatus: "PENDING" }),
    db.collection("operators").countDocuments({ approvalStatus: "APPROVED" }),
    db.collection("locations").countDocuments({ isActive: true }),
    db.collection("trips").countDocuments({}),
    db.collection("refunds").countDocuments({ status: { $in: ["PENDING", "PROCESSING"] } }),
    db.collection("bookings").countDocuments({}),
    db.collection("bookings").find({ status: "CONFIRMED" }).toArray(),
    db.collection("payments").find({ status: "PAID" }).toArray(),
  ]);

  const paidByBooking = new Map(paidPayments.map((p) => [String(p.bookingId), p]));
  let totalGrossBdt = 0;
  let totalConfirmedSeats = 0;
  const corridorMap = new Map();

  for (const booking of confirmedBookings) {
    const pay = paidByBooking.get(String(booking._id));
    if (!pay) continue;
    totalGrossBdt += pay.amountBdt;
    totalConfirmedSeats += booking.seatCount;

    const snap = booking.tripSnapshot || {};
    const routeKey = `${snap.originNameEn || "Origin"} -> ${snap.destinationNameEn || "Destination"}`;
    if (!corridorMap.has(routeKey)) {
      corridorMap.set(routeKey, {
        corridor: routeKey,
        confirmedBookings: 0,
        seatsSold: 0,
        grossBdt: 0,
      });
    }
    const bucket = corridorMap.get(routeKey);
    bucket.confirmedBookings += 1;
    bucket.seatsSold += booking.seatCount;
    bucket.grossBdt += pay.amountBdt;
  }

  const paidConfirmedCount = Array.from(corridorMap.values()).reduce(
    (sum, item) => sum + item.confirmedBookings,
    0
  );
  const conversionRatePct =
    totalBookingsCount > 0
      ? Number(((paidConfirmedCount / totalBookingsCount) * 100).toFixed(1))
      : 0;

  const topRoutes = Array.from(corridorMap.values())
    .sort((a, b) => b.grossBdt - a.grossBdt || b.confirmedBookings - a.confirmedBookings)
    .slice(0, 10);

  return {
    kpis: {
      totalUsers,
      pendingOperators,
      approvedOperators,
      activeLocations,
      totalTrips,
      pendingConflictsCount,
      totalBookingsCount,
      paidConfirmedCount,
      totalConfirmedSeats,
      totalGrossBdt,
      conversionRatePct,
    },
    topRoutes,
  };
}
