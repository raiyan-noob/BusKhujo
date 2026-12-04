const BD_PHONE_REGEX = "^\\+8801[3-9][0-9]{8}$";

async function ensureCollectionWithValidator(db, name, jsonSchema) {
  const existing = await db.listCollections({ name }, { nameOnly: true }).toArray();
  if (existing.length === 0) {
    await db.createCollection(name, {
      validator: { $jsonSchema: jsonSchema },
      validationLevel: "strict",
      validationAction: "error",
    });
    return;
  }

  await db.command({
    collMod: name,
    validator: { $jsonSchema: jsonSchema },
    validationLevel: "strict",
    validationAction: "error",
  });
}

const COLLECTION_VALIDATORS = {
  users: {
    bsonType: "object",
    required: ["email"],
    properties: {
      email: { bsonType: "string", minLength: 3, maxLength: 255 },
      phone: { bsonType: ["string", "null"], pattern: BD_PHONE_REGEX },
      role: { enum: ["PASSENGER", "OPERATOR", "ADMIN"] },
      preferredLocale: { enum: ["en", "bn"] },
      status: { enum: ["ACTIVE", "SUSPENDED"] },
    },
  },
  locations: {
    bsonType: "object",
    required: ["slug", "nameEn", "nameBn", "divisionEn", "divisionBn", "isActive"],
    properties: {
      slug: { bsonType: "string", minLength: 2, maxLength: 64 },
      nameEn: { bsonType: "string", minLength: 2, maxLength: 100 },
      nameBn: { bsonType: "string", minLength: 1, maxLength: 100 },
      divisionEn: { bsonType: "string", minLength: 2, maxLength: 60 },
      divisionBn: { bsonType: "string", minLength: 1, maxLength: 60 },
      isActive: { bsonType: "bool" },
    },
  },
  operators: {
    bsonType: "object",
    required: ["ownerUserId", "nameEn", "slug", "contactPhone", "approvalStatus"],
    properties: {
      nameEn: { bsonType: "string", minLength: 2, maxLength: 150 },
      nameBn: { bsonType: ["string", "null"] },
      slug: { bsonType: "string", minLength: 2, maxLength: 120 },
      contactPhone: { bsonType: "string", pattern: BD_PHONE_REGEX },
      approvalStatus: { enum: ["PENDING", "APPROVED", "SUSPENDED"] },
    },
  },
  operator_staff: {
    bsonType: "object",
    required: ["operatorId", "userId", "staffRole", "isActive"],
    properties: {
      operatorId: { bsonType: "objectId" },
      userId: { bsonType: ["objectId", "string"] },
      staffRole: { enum: ["MANAGER", "COUNTER_AGENT", "CHECKER"] },
      isActive: { bsonType: "bool" },
    },
  },
  bus_seat_layouts: {
    bsonType: "object",
    required: ["operatorId", "nameEn", "layoutType", "deckCount", "totalSeats", "decks", "isActive"],
    properties: {
      operatorId: { bsonType: "objectId" },
      nameEn: { bsonType: "string", minLength: 2, maxLength: 120 },
      nameBn: { bsonType: ["string", "null"] },
      layoutType: { enum: ["2x2", "2x1", "SLEEPER_2x1"] },
      deckCount: { bsonType: "int", minimum: 1, maximum: 2 },
      totalSeats: { bsonType: "int", minimum: 10, maximum: 80 },
      decks: { bsonType: "array", minItems: 1, maxItems: 2 },
      isActive: { bsonType: "bool" },
    },
  },
  buses: {
    bsonType: "object",
    required: ["operatorId", "seatLayoutId", "coachNumber", "titleEn", "coachType", "isActive"],
    properties: {
      operatorId: { bsonType: "objectId" },
      seatLayoutId: { bsonType: "objectId" },
      coachNumber: { bsonType: "string", minLength: 2, maxLength: 50 },
      titleEn: { bsonType: "string", minLength: 2, maxLength: 120 },
      titleBn: { bsonType: ["string", "null"] },
      coachType: { enum: ["AC", "NON_AC", "SLEEPER", "BUSINESS"] },
      isActive: { bsonType: "bool" },
    },
  },
  routes: {
    bsonType: "object",
    required: ["operatorId", "originLocationId", "destinationLocationId", "routeCode", "isActive"],
    properties: {
      operatorId: { bsonType: "objectId" },
      originLocationId: { bsonType: "objectId" },
      destinationLocationId: { bsonType: "objectId" },
      routeCode: { bsonType: "string", minLength: 2, maxLength: 64 },
      isActive: { bsonType: "bool" },
    },
  },
  route_stops: {
    bsonType: "object",
    required: ["routeId", "nameEn", "stopType", "stopOrder", "offsetMinutes", "isActive"],
    properties: {
      routeId: { bsonType: "objectId" },
      nameEn: { bsonType: "string", minLength: 2, maxLength: 120 },
      nameBn: { bsonType: ["string", "null"] },
      stopType: { enum: ["BOARDING", "DROPPING", "BOTH"] },
      stopOrder: { bsonType: "int", minimum: 1 },
      offsetMinutes: { bsonType: "int", minimum: 0 },
      isActive: { bsonType: "bool" },
    },
  },
  trips: {
    bsonType: "object",
    required: [
      "operatorId",
      "routeId",
      "busId",
      "seatLayoutId",
      "departureAt",
      "arrivalAt",
      "baseFareBdt",
      "bookingCutoffMinutes",
      "status",
      "seatLayoutSnapshot",
    ],
    properties: {
      operatorId: { bsonType: "objectId" },
      routeId: { bsonType: "objectId" },
      busId: { bsonType: "objectId" },
      seatLayoutId: { bsonType: "objectId" },
      departureAt: { bsonType: "date" },
      arrivalAt: { bsonType: "date" },
      baseFareBdt: { bsonType: "int", minimum: 1 },
      bookingCutoffMinutes: { bsonType: "int", minimum: 0, maximum: 360 },
      status: { enum: ["SCHEDULED", "DEPARTED", "COMPLETED", "CANCELLED_BY_OPERATOR"] },
      seatLayoutSnapshot: { bsonType: "object" },
    },
  },
  trip_seat_inventory: {
    bsonType: "object",
    required: ["tripId", "seatCode", "deckCode", "rowNum", "colNum", "seatType", "fareBdt", "status"],
    properties: {
      tripId: { bsonType: "objectId" },
      seatCode: { bsonType: "string", minLength: 1, maxLength: 16 },
      deckCode: { enum: ["LOWER", "UPPER"] },
      rowNum: { bsonType: "int", minimum: 1 },
      colNum: { bsonType: "int", minimum: 1 },
      seatType: { enum: ["REGULAR", "SLEEPER_LOWER", "SLEEPER_UPPER"] },
      fareBdt: { bsonType: "int", minimum: 1 },
      status: { enum: ["AVAILABLE", "LOCKED", "BOOKED", "BLOCKED"] },
      lockExpiresAt: { bsonType: ["date", "null"] },
      activeBookingId: { bsonType: ["objectId", "null"] },
    },
  },
  coupons: {
    bsonType: "object",
    required: ["code", "discountType", "discountValue", "minBookingBdt", "usedCount", "validFrom", "validUntil", "isActive"],
    properties: {
      code: { bsonType: "string", minLength: 2, maxLength: 32 },
      discountType: { enum: ["FIXED_BDT", "PERCENTAGE"] },
      discountValue: { bsonType: "int", minimum: 1 },
      minBookingBdt: { bsonType: "int", minimum: 0 },
      usedCount: { bsonType: "int", minimum: 0 },
      validFrom: { bsonType: "date" },
      validUntil: { bsonType: "date" },
      isActive: { bsonType: "bool" },
    },
  },
  bookings: {
    bsonType: "object",
    required: [
      "userId",
      "tripId",
      "operatorId",
      "boardingStopId",
      "droppingStopId",
      "contactName",
      "contactPhone",
      "seatCount",
      "subtotalBdt",
      "discountBdt",
      "serviceFeeBdt",
      "totalAmountBdt",
      "currency",
      "status",
      "holdExpiresAt",
      "tripSnapshot",
    ],
    properties: {
      pnrCode: { bsonType: ["string", "null"] },
      tripId: { bsonType: "objectId" },
      operatorId: { bsonType: "objectId" },
      boardingStopId: { bsonType: "objectId" },
      droppingStopId: { bsonType: "objectId" },
      contactPhone: { bsonType: "string", pattern: BD_PHONE_REGEX },
      seatCount: { bsonType: "int", minimum: 1, maximum: 4 },
      subtotalBdt: { bsonType: "int", minimum: 1 },
      discountBdt: { bsonType: "int", minimum: 0 },
      serviceFeeBdt: { bsonType: "int", minimum: 0 },
      totalAmountBdt: { bsonType: "int", minimum: 0 },
      currency: { enum: ["BDT"] },
      status: {
        enum: [
          "PENDING_PAYMENT",
          "CONFIRMED",
          "EXPIRED",
          "FAILED",
          "EXPIRED_PAYMENT_CONFLICT",
          "CANCELLED",
        ],
      },
      holdExpiresAt: { bsonType: "date" },
      tripSnapshot: { bsonType: "object" },
    },
  },
  booking_passengers: {
    bsonType: "object",
    required: [
      "bookingId",
      "tripSeatId",
      "seatCode",
      "fareBdt",
      "passengerName",
      "isActiveSeatClaim",
    ],
    properties: {
      bookingId: { bsonType: "objectId" },
      tripSeatId: { bsonType: "objectId" },
      seatCode: { bsonType: "string", minLength: 1, maxLength: 16 },
      fareBdt: { bsonType: "int", minimum: 1 },
      passengerName: { bsonType: "string", minLength: 1, maxLength: 120 },
      passengerPhone: { bsonType: ["string", "null"], pattern: BD_PHONE_REGEX },
      passengerGender: { enum: ["MALE", "FEMALE", "OTHER", null] },
      isActiveSeatClaim: { bsonType: "bool" },
    },
  },
  payments: {
    bsonType: "object",
    required: ["bookingId", "userId", "provider", "transactionRef", "amountBdt", "currency", "status"],
    properties: {
      bookingId: { bsonType: "objectId" },
      provider: { enum: ["SANDBOX", "SSLCOMMERZ"] },
      transactionRef: { bsonType: "string", minLength: 4, maxLength: 64 },
      gatewayValId: { bsonType: ["string", "null"] },
      amountBdt: { bsonType: "int", minimum: 0 },
      currency: { enum: ["BDT"] },
      status: { enum: ["INITIATED", "PAID", "FAILED", "EXPIRED", "PAID_CONFLICT"] },
    },
  },
  refunds: {
    bsonType: "object",
    required: ["paymentId", "bookingId", "initiatedByUserId", "amountBdt", "reason", "status"],
    properties: {
      paymentId: { bsonType: "objectId" },
      bookingId: { bsonType: "objectId" },
      amountBdt: { bsonType: "int", minimum: 1 },
      reason: { enum: ["EXPIRED_PAYMENT_CONFLICT", "OPERATOR_TRIP_CANCELLED", "ADMIN_ADJUSTMENT"] },
      status: { enum: ["PENDING", "PROCESSING", "COMPLETED", "REJECTED"] },
    },
  },
  notifications: {
    bsonType: "object",
    required: ["userId", "channel", "eventType", "titleEn", "titleBn", "bodyEn", "bodyBn", "status"],
    properties: {
      channel: { enum: ["IN_APP", "EMAIL", "SMS"] },
      status: { enum: ["PENDING", "SENT", "FAILED", "READ"] },
    },
  },
  audit_logs: {
    bsonType: "object",
    required: ["actorRole", "entityType", "entityId", "action", "createdAt"],
    properties: {
      actorRole: { bsonType: "string" },
      entityType: { bsonType: "string" },
      action: { bsonType: "string" },
      createdAt: { bsonType: "date" },
    },
  },
};

export const migration001 = {
  version: "001",
  name: "core_indexes_and_validators",

  /**
   * @param {import("mongodb").Db} db
   */
  async up(db) {
    for (const [collectionName, schema] of Object.entries(COLLECTION_VALIDATORS)) {
      await ensureCollectionWithValidator(db, collectionName, schema);
    }

    // 1. users
    await db.collection("users").createIndexes([
      { key: { email: 1 }, name: "uniq_users_email", unique: true },
      {
        key: { phone: 1 },
        name: "uniq_users_phone_string",
        unique: true,
        partialFilterExpression: { phone: { $type: "string" } },
      },
    ]);

    // 2. locations
    await db.collection("locations").createIndexes([
      { key: { slug: 1 }, name: "uniq_locations_slug", unique: true },
      { key: { isActive: 1, nameEn: 1 }, name: "idx_locations_active_name" },
    ]);

    // 3. operators
    await db.collection("operators").createIndexes([
      { key: { ownerUserId: 1 }, name: "uniq_operators_owner", unique: true },
      { key: { slug: 1 }, name: "uniq_operators_slug", unique: true },
      { key: { approvalStatus: 1 }, name: "idx_operators_approval" },
    ]);

    // 4. operator_staff
    await db.collection("operator_staff").createIndexes([
      { key: { operatorId: 1, userId: 1 }, name: "uniq_operator_staff", unique: true },
    ]);

    // 5. bus_seat_layouts
    await db.collection("bus_seat_layouts").createIndexes([
      { key: { operatorId: 1, isActive: 1 }, name: "idx_layouts_operator_active" },
    ]);

    // 6. buses
    await db.collection("buses").createIndexes([
      { key: { operatorId: 1, coachNumber: 1 }, name: "uniq_buses_operator_coach", unique: true },
    ]);

    // 7. routes
    await db.collection("routes").createIndexes([
      { key: { operatorId: 1, routeCode: 1 }, name: "uniq_routes_operator_code", unique: true },
      {
        key: { originLocationId: 1, destinationLocationId: 1, isActive: 1 },
        name: "idx_routes_corridor_active",
      },
    ]);

    // 8. route_stops
    await db.collection("route_stops").createIndexes([
      { key: { routeId: 1, stopOrder: 1 }, name: "uniq_route_stops_order", unique: true },
    ]);

    // 9. trips
    await db.collection("trips").createIndexes([
      { key: { routeId: 1, status: 1, departureAt: 1 }, name: "idx_trips_search" },
      { key: { operatorId: 1, departureAt: -1 }, name: "idx_trips_operator_recent" },
    ]);

    // 10. trip_seat_inventory (per-trip seat availability & concurrency)
    await db.collection("trip_seat_inventory").createIndexes([
      { key: { tripId: 1, seatCode: 1 }, name: "uniq_trip_seat_code", unique: true },
      {
        key: { tripId: 1, deckCode: 1, rowNum: 1, colNum: 1 },
        name: "idx_trip_seat_grid",
      },
      { key: { activeBookingId: 1 }, name: "idx_trip_seat_booking" },
    ]);

    // 11. coupons
    await db.collection("coupons").createIndexes([
      { key: { code: 1 }, name: "uniq_coupons_code", unique: true },
    ]);

    // 12. bookings
    await db.collection("bookings").createIndexes([
      {
        key: { pnrCode: 1 },
        name: "uniq_bookings_pnr_partial",
        unique: true,
        partialFilterExpression: { pnrCode: { $type: "string" } },
      },
      { key: { userId: 1, createdAt: -1 }, name: "idx_bookings_user_recent" },
      { key: { tripId: 1, status: 1 }, name: "idx_bookings_trip_status" },
      { key: { status: 1, updatedAt: -1 }, name: "idx_bookings_status_updated" },
    ]);

    // 13. booking_passengers (partial unique claim lock)
    await db.collection("booking_passengers").createIndexes([
      { key: { bookingId: 1, seatCode: 1 }, name: "uniq_booking_passenger_seat", unique: true },
      {
        key: { tripSeatId: 1 },
        name: "uniq_active_seat_claim",
        unique: true,
        partialFilterExpression: { isActiveSeatClaim: true },
      },
    ]);

    // 14. payments
    await db.collection("payments").createIndexes([
      { key: { transactionRef: 1 }, name: "uniq_payments_tran_ref", unique: true },
      {
        key: { bookingId: 1 },
        name: "uniq_payments_paid_booking",
        unique: true,
        partialFilterExpression: { status: { $in: ["PAID", "PAID_CONFLICT"] } },
      },
      {
        key: { gatewayValId: 1 },
        name: "uniq_payments_gateway_val_id",
        unique: true,
        partialFilterExpression: { gatewayValId: { $type: "string" } },
      },
    ]);

    // 15. refunds
    await db.collection("refunds").createIndexes([
      { key: { bookingId: 1 }, name: "idx_refunds_booking" },
    ]);

    // 16. notifications
    await db.collection("notifications").createIndexes([
      { key: { userId: 1, createdAt: -1 }, name: "idx_notifications_user_recent" },
      { key: { expireAt: 1 }, name: "ttl_notifications_read", expireAfterSeconds: 0 },
    ]);

    // 17. audit_logs
    await db.collection("audit_logs").createIndexes([
      {
        key: { entityType: 1, entityId: 1, createdAt: -1 },
        name: "idx_audit_entity_history",
      },
      { key: { createdAt: -1 }, name: "idx_audit_recent" },
    ]);
  },
};
