# BusKhujo — Complete MongoDB Database Architecture & Design

**Document ID:** `BUSKHUJO-DB-2.0`  
**Database Engine:** **MongoDB 7+ (Official Node.js `mongodb` Driver)** *(Locked Project Decision)*  
**Date:** `2026-12-02` (`Asia/Dhaka`)  
**Baseline References:** [PRD.md](../PRD.md) | [SRS.md](../requirements/SRS.md) | [ARCHITECTURE.md](../ARCHITECTURE.md)

---

## 1. Engine Evaluation & Locked Decision (PostgreSQL vs. MongoDB)

### 1.1 Comparative Evaluation

| Evaluation Criterion | MongoDB (7+ / Atlas Replica Set) | PostgreSQL (16+) |
|---|---|---|
| **Schema & Layout Modeling** | Native BSON documents fit variable coach geometries (`2x2`, `2x1`, `SLEEPER_2x1`, multi-deck) and immutable trip/e-ticket snapshots cleanly without ORM impedance. | Strong relational tables; variable layouts stored via `JSONB` alongside relational rows. |
| **Referential Integrity Across 16 Entities** | No database-enforced foreign keys across collections; referential integrity and cascade/restrict guards **must** be enforced in the Node.js service layer and transactions. | Native foreign keys (`ON DELETE RESTRICT/CASCADE`) enforced at the storage layer. |
| **Concurrency & Double-Booking Prevention** | Supported reliably via **pre-seeded `trip_seat_inventory`**, compound unique index `{ tripId: 1, seatCode: 1 }`, partial unique index on active seat claims (`partialFilterExpression: { isActiveSeatClaim: true }`), atomic `findOneAndUpdate`, and replica-set multi-document ACID transactions. | Native row-level `SELECT ... FOR UPDATE`, partial unique indexes, and ACID transactions. |
| **Validation Constraints** | Collection-level `$jsonSchema` validators + strict plain-JS boundary validation in Express services. | Native `CHECK` constraints, `ENUM`s, and `NOT NULL` enforced in SQL. |
| **BetterAuth & Serverless (Vercel) Fit** | Official `mongodbAdapter(db)` shares one globally cached `MongoClient` pool across BetterAuth and Express modules with zero extra ORM layer. | Official `pg` adapter; typically requires PgBouncer/HTTP pooler on serverless. |
| **Operational Requirement** | Requires a **MongoDB Replica Set** (included out-of-the-box on MongoDB Atlas M0+; local `mongod` requires `--replSet rs0`) for multi-document transactions. | Single PostgreSQL instance supports transactions out of the box. |

### 1.2 Locked Architectural Decision: **MongoDB Only**
Per project requirements, **MongoDB is the sole database engine** for BusKhujo. To achieve relational-grade ticketing consistency inside MongoDB, this design enforces five mandatory safeguards:
1. **Normalize operational collections** (`trip_seat_inventory`, `booking_passengers`, `payments`, `route_stops`, `audit_logs`) instead of embedding unbounded arrays.
2. **Enforce partial unique indexes** (`partialFilterExpression`) so two active bookings can never claim the same trip seat or record duplicate captured payments.
3. **Use multi-document ACID transactions (`session.withTransaction`)** on a replica set for `CREATE_TRIP`, `HOLD_SEATS`, `CONFIRM_PAYMENT`, and `COUNTER_SEAT_SYNC`.
4. **Enforce `$jsonSchema` collection validators + strict plain-JS boundary validators** to compensate for the absence of SQL `CHECK` and `FOREIGN KEY` constraints.
5. **Embed immutable snapshots** (`seatLayoutSnapshot`, `tripSnapshot`) where historical e-ticket immutability is required (`BR-011`).

---

## 2. Entity Scope & v1 Alignment

All 16 requested domain entities (plus `locations` as the standardized Bangladesh hub catalog and BetterAuth's auxiliary auth collections `session`, `account`, `verification`) are modeled in MongoDB:

| Activation Tier | Collections |
|---|---|
| **v1 Active Core** | `users`, `locations`, `operators`, `buses`, `bus_seat_layouts`, `routes`, `route_stops`, `trips`, `trip_seat_inventory`, `bookings`, `booking_passengers`, `payments`, `audit_logs` |
| **v1 Minimal / Schema-Ready (Post-v1 Expansion)** | `operator_staff` (future multi-counter staff accounts), `refunds` (manual `EXPIRED_PAYMENT_CONFLICT` tracking in v1; automated refunds post-v1), `coupons` (inactive `isActive: false` in v1 per `BR-005`), `notifications` (in-app feed in v1; SMS/email channels post-v1 per `SRS §10`) |

---

## 3. Relationships & Cardinalities (Referencing vs. Embedding)

Since MongoDB does not enforce foreign keys natively, relationships use typed `ObjectId` (or BetterAuth string `userId`) references validated in the service layer:

1. **`users` 1 — 0..1 `operators`**: `operators.ownerUserId` uniquely references `users._id`.
2. **`users` (Admin) 1 — 0..N `operators`**: `operators.approvedByAdminId` references approving Admin `users._id`.
3. **`operators` 1 — 0..N `operator_staff` — 1 `users`**: Staff memberships scoped optionally to `route_stops._id` (`assignedStopId`).
4. **`operators` 1 — 0..N `bus_seat_layouts`**: Reusable coach layout templates with bounded embedded `decks[]` geometry.
5. **`operators` 1 — 0..N `buses`** & **`bus_seat_layouts` 1 — 0..N `buses`**: Fleet vehicles reference a template; `buses` holds **no** seat availability.
6. **`locations` 1 — 0..N `routes`** (`originLocationId`, `destinationLocationId`) & **`operators` 1 — 0..N `routes`**.
7. **`routes` 1 — 2..N `route_stops`**: Ordered boarding/dropping stops per route (`stopOrder`).
8. **`trips` N — 1 `operators` / `routes` / `buses` / `bus_seat_layouts`**.
9. **`trips` 1 — N `trip_seat_inventory`**: **Seat availability is associated strictly with a specific `tripId`, never globally with a bus.**
10. **`users` 1 — 0..N `bookings`** & **`trips` 1 — 0..N `bookings`**: One-way bookings referencing `boardingStopId`, `droppingStopId`, and optional `couponId`.
11. **`bookings` 1 — 1..4 `booking_passengers`** & **`trip_seat_inventory` 1 — 0..N `booking_passengers`**: Per-seat passenger rows (at most 1 active seat claim per `tripSeatId`).
12. **`bookings` 1 — 1..N `payments`**: Payment attempts (`INITIATED`, `PAID`, `FAILED`, `EXPIRED`, `PAID_CONFLICT`), max 1 `PAID`/`PAID_CONFLICT` per booking.
13. **`payments` 1 — 0..N `refunds`** & **`bookings` 1 — 0..N `refunds`**.
14. **`users` 1 — 0..N `notifications`** (optionally linked to `bookingId`).
15. **`users` 0..1 — 0..N `audit_logs`**: Append-only state change trail.

---

## 4. Database Normalization vs. Controlled Embedding

### 4.1 Normalized Collections (Avoiding MongoDB Anti-Patterns)
- **Why `trip_seat_inventory` is a separate collection (not an embedded array inside `trips`):**
  - Updating two concurrent seat locks inside a single `trips.seats[]` array causes document-level write contention on the entire trip document and makes partial unique indexing impossible.
  - Separating `trip_seat_inventory` (30–50 tiny documents per trip) enables per-seat atomic `findOneAndUpdate`, clean `{ tripId: 1, seatCode: 1 }` uniqueness, and zero document growth on `trips`.
- **Why `booking_passengers` is a separate collection:**
  - Keeps 1NF atomic per-seat passenger records and allows a MongoDB **partial unique index** `{ tripSeatId: 1 }` with `partialFilterExpression: { isActiveSeatClaim: true }` to guarantee at most one active hold/booking per seat.
- **Why `route_stops`, `payments`, `refunds`, `notifications`, and `audit_logs` are separate collections:**
  - Avoids exceeding MongoDB's 16 MB document limit (especially `audit_logs` and `payments` retries) and supports independent indexing and retention/archival.

### 4.2 Controlled Embedding (Bounded & Immutable)
- **`bus_seat_layouts.decks`:** Bounded 1–2 decks (10–80 seats) read and rendered together as one layout unit.
- **`trips.seatLayoutSnapshot` & `bookings.tripSnapshot`:** Intentional historical snapshots so later edits to coach templates, operator names, or stop labels never corrupt live trips or already issued e-tickets (`BR-011`).

---

## 5. Data Validation Constraints (MongoDB `$jsonSchema` + Service Layer)

Every collection uses a MongoDB `$jsonSchema` validator (`validationLevel: "strict"`, `validationAction: "error"`) paired with strict plain-JS boundary validators in Express:
- **BD Phone Format:** `pattern: "^\\+8801[3-9][0-9]{8}$"` on `users.phone`, `operators.contactPhone`, `bookings.contactPhone`, and `booking_passengers.passengerPhone` (when string).
- **Currency & Integer BDT:** `currency: { enum: ["BDT"] }`, `bsonType: "int"`, `minimum: 1` on fares (`fareBdt`, `baseFareBdt`, `subtotalBdt`).
- **Seat Count Cap (`BR-003`):** `seatCount: { bsonType: "int", minimum: 1, maximum: 4 }` on `bookings`.
- **Enums:** Strict `enum` lists for `role`, `approvalStatus`, `coachType`, `layoutType`, `status`, `provider`, `preferredLocale`.
- **Cross-Field Invariants (Enforced in Service + Transaction Layer, as `$jsonSchema` cannot compare two fields):**
  - `originLocationId !== destinationLocationId` (`BR-008`)
  - `arrivalAt > departureAt` (`BR-009`)
  - `boardingStopId !== droppingStopId`
  - `totalAmountBdt === subtotalBdt - discountBdt + serviceFeeBdt`
  - Referential existence checks before inserts/updates inside transactions (`operatorId`, `routeId`, `busId`, `tripId`).

---

## 6. Unique Constraints & Indexing Strategy

1. **Critical Uniqueness Indexes:**
   - `users`: `{ email: 1 }` (unique), `{ phone: 1 }` (unique)
   - `locations`: `{ slug: 1 }` (unique)
   - `operators`: `{ ownerUserId: 1 }` (unique), `{ slug: 1 }` (unique)
   - `operator_staff`: `{ operatorId: 1, userId: 1 }` (unique)
   - `buses`: `{ operatorId: 1, coachNumber: 1 }` (unique)
   - `routes`: `{ operatorId: 1, routeCode: 1 }` (unique)
   - `route_stops`: `{ routeId: 1, stopOrder: 1 }` (unique)
   - `trip_seat_inventory`: `{ tripId: 1, seatCode: 1 }` (**unique**)
   - `booking_passengers`: `{ tripSeatId: 1 }` (**unique**, `partialFilterExpression: { isActiveSeatClaim: true }`), `{ bookingId: 1, seatCode: 1 }` (unique)
   - `bookings`: `{ pnrCode: 1 }` (**unique**, `partialFilterExpression: { pnrCode: { $type: "string" } }`)
   - `payments`: `{ transactionRef: 1 }` (unique), `{ bookingId: 1 }` (**unique**, `partialFilterExpression: { status: { $in: ["PAID", "PAID_CONFLICT"] } }`), `{ gatewayValId: 1 }` (**unique**, `partialFilterExpression: { gatewayValId: { $type: "string" } }`)
   - `coupons`: `{ code: 1 }` (unique)
2. **Hot-Path Query Indexes:**
   - `trips`: `{ routeId: 1, status: 1, departureAt: 1 }`, `{ operatorId: 1, departureAt: -1 }`
   - `routes`: `{ originLocationId: 1, destinationLocationId: 1, isActive: 1 }`
   - `trip_seat_inventory`: `{ tripId: 1, deckCode: 1, rowNum: 1, colNum: 1 }`, `{ activeBookingId: 1 }`
   - `bookings`: `{ userId: 1, createdAt: -1 }`, `{ tripId: 1, status: 1 }`, `{ status: 1, updatedAt: -1 }`
   - `notifications`: `{ userId: 1, createdAt: -1 }`, TTL index `{ expireAt: 1 }` (`expireAfterSeconds: 0`) for read notifications
   - `audit_logs`: `{ entityType: 1, entityId: 1, createdAt: -1 }`, `{ createdAt: -1 }`

---

## 7. Transaction Boundaries (`session.withTransaction`)

*(Requires MongoDB Replica Set — Atlas M0+ or local `--replSet rs0`.)*

### 7.1 Trip Creation (`CREATE_TRIP`)
1. Start session & transaction.
2. Verify `operator.approvalStatus === "APPROVED"`, `bus.operatorId === operatorId`, `route.operatorId === operatorId`, and `bus.seatLayoutId` exists.
3. Insert `trips` document with immutable `seatLayoutSnapshot`.
4. Pre-seed all `N` `trip_seat_inventory` rows (`status: "AVAILABLE"`, `fareBdt`) via `insertMany(..., { session })`.
5. Insert `audit_logs` (`TRIP_CREATED`).
6. Commit (a trip can never exist without its full per-trip seat inventory).

### 7.2 Seat Hold & Checkout Initiation (`HOLD_SEATS`)
1. Validate trip is `SCHEDULED`, operator is `APPROVED`, and `now < departureAt - bookingCutoffMinutes`.
2. Start transaction (`readConcern: "majority"`, `writeConcern: "majority"`):
   - **Anti-Hoarding (`BR-012`):** Find any existing `PENDING_PAYMENT` booking for `{ userId, tripId }`, release its `trip_seat_inventory` rows (`status: "AVAILABLE"`), set its `bookings.status = "EXPIRED"`, and set its `booking_passengers.isActiveSeatClaim = false`.
   - Sort `seatCodes` ascending (`["A1", "A2"]`) to guarantee deterministic lock order and prevent write conflicts/deadlocks.
   - Generate `bookingId = new ObjectId()` and `holdExpiresAt = now + 5 * 60 * 1000`.
   - For each `seatCode` in sorted `seatCodes`:
     - Execute `trip_seat_inventory.findOneAndUpdate` matching:
       `{ tripId, seatCode, $or: [{ status: "AVAILABLE" }, { status: "LOCKED", lockExpiresAt: { $lte: now } }] }`
       setting `{ status: "LOCKED", lockExpiresAt: holdExpiresAt, lockedByUserId: userId, activeBookingId: bookingId, updatedAt: now }`.
     - If `null` is returned, abort transaction and throw `409 Conflict` listing the unavailable seat(s).
     - If the superseded seat previously held an expired `activeBookingId`, mark that stale booking `EXPIRED` and set `booking_passengers.isActiveSeatClaim = false` **before** inserting the new active claim (preserving the partial unique index invariant).
   - Compute `subtotalBdt` strictly from matched `trip_seat_inventory` docs (`serviceFeeBdt = 0`, `discountBdt = 0`).
   - Insert `bookings` (`PENDING_PAYMENT`), `booking_passengers` (`isActiveSeatClaim: true`), and `payments` (`INITIATED`).
3. Commit transaction.

### 7.3 Payment Verification & Confirmation (`CONFIRM_PAYMENT`)
1. Verify payment externally first (Sandbox decision or SSLCommerz server-to-server `val_id` validation).
2. Start transaction:
   - Load `payments` by `transactionRef` and `bookings` by `bookingId`.
   - **Idempotency:** If `booking.status === "CONFIRMED"` and `payment.status === "PAID"`, commit and return existing PNR.
   - Check `now <= booking.holdExpiresAt` AND update all `seatCodes` where `{ tripId, seatCode: { $in: seatCodes }, status: "LOCKED", activeBookingId: bookingId }` -> `{ status: "BOOKED", lockExpiresAt: null, updatedAt: now }`.
   - **Happy Path (`modifiedCount === seatCodes.length`):** Set `bookings.status = "CONFIRMED"`, unique `pnrCode`, `confirmedAt = now`; `payments.status = "PAID"`, `paidAt = now`; insert `notifications` (`BOOKING_CONFIRMED`) and `audit_logs`.
   - **Conflict Path (Late Payment After Expiry):** If gateway captured funds (`PAID`) after expiry and `modifiedCount < seatCodes.length`, **throw/abort partial seat updates** or check before updating seats; in a clean second step/branch inside the transaction without touching `trip_seat_inventory`: set `bookings.status = "EXPIRED_PAYMENT_CONFLICT"`, `booking_passengers.isActiveSeatClaim = false`, `payments.status = "PAID_CONFLICT"`, insert a `PENDING` `refunds` doc (`reason: "EXPIRED_PAYMENT_CONFLICT"`), and log `PAYMENT_CONFLICT_FLAGGED` in `audit_logs`.
3. Commit transaction.

### 7.4 Operator Counter Sync (`COUNTER_SEAT_SYNC`)
- Inside transaction: sort `seatCodes` ascending; block only seats matching `{ tripId, seatCode, $or: [{ status: "AVAILABLE" }, { status: "LOCKED", lockExpiresAt: { $lte: now } }] }` (superseding any expired booking's `isActiveSeatClaim` first); unblock only `{ status: "BLOCKED" }`; log in `audit_logs`.

---

## 8. Seat Reservation & Expiration Mechanisms

- **Do NOT put a MongoDB TTL index on `trip_seat_inventory` or `bookings`:** MongoDB TTL indexes **delete** documents and run asynchronously (~60s sweep), which would destroy audit/booking history or delete seat rows.
- **Serverless-Safe Lazy Expiration:**
  - On **Read**: Any `trip_seat_inventory` doc with `status === "LOCKED" && lockExpiresAt <= now` is projected as `AVAILABLE`.
  - On **Write**: Atomic `findOneAndUpdate` filters explicitly match `{ status: "LOCKED", lockExpiresAt: { $lte: now } }`, immediately reclaiming expired seats with zero background cron dependency.
- **TTL Index Only Where Auto-Deletion Is Safe:** `notifications` may optionally set an `expireAt` date on `READ` items (`expireAfterSeconds: 0`) to auto-prune old read alerts after 90 days.

---

## 9. Booking Concurrency & Duplicate Prevention Summary

1. **Pre-Seeded Seats + Unique `{ tripId: 1, seatCode: 1 }`:** Eliminates `upsert` race conditions.
2. **Partial Unique Claim Index on `booking_passengers`:** `{ tripSeatId: 1 }` unique where `isActiveSeatClaim: true` acts as a second storage-level lock ensuring two active bookings can never point to the same seat.
3. **Deterministic Sorted Seat Acquisition:** Prevents MongoDB write-conflict deadlocks across overlapping multi-seat holds.
4. **Partial Unique Payment Index:** `{ bookingId: 1 }` unique where `status IN ["PAID", "PAID_CONFLICT"]` prevents duplicate charges or double PNRs.
5. **Retry-Safe Transactions:** Wrap `session.withTransaction` with bounded transient-error retry handling (`TransientTransactionError` / `UnknownTransactionCommitResult`).

---

## 10. Data Retention Considerations

| Collection Category | Retention Policy | Implementation Notes |
|---|---|---|
| **`bookings`, `booking_passengers`, `payments`, `refunds`** | **7+ years (Never hard-delete)** | Required for Bangladesh financial reconciliation, tax records, and payment disputes. |
| **`audit_logs`** | **Hot 1–2 years; archive older to object storage** | Time-series/monthly collection archival or cold JSON export; keep append-only. |
| **`trips`, `trip_seat_inventory`** | **Hot while upcoming + 90 days** | Past `trip_seat_inventory` can be archived after 90 days while `bookings.tripSnapshot` preserves full e-ticket rendering. |
| **`EXPIRED` / `FAILED` Holds** | **Keep 90–180 days for conversion analytics** | `isActiveSeatClaim: false` keeps them out of partial unique indexes with minimal overhead. |
| **`notifications`** | **90 days after `readAt`** | Optional MongoDB TTL index on `expireAt` for read notifications. |
| **User Account Deletion / PII** | **Anonymize PII while retaining ledger** | Scrub `users.name`, `email`, `phone` and `bookings` contact PII upon verified deletion request while preserving `ObjectId` references and BDT amounts. |

