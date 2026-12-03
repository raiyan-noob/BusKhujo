# BusKhujo — MongoDB Data Dictionary

**Database Engine:** MongoDB 7+ (Official Node.js `mongodb` Driver)  
**Timezone Standard:** All `Date` fields store UTC instants; business calendar evaluation uses `Asia/Dhaka` (`UTC+06:00`).  
**Currency Standard:** Whole integer Bangladeshi Taka (`Int32` BDT / `৳`).  
**Validation Layer:** Enforced via MongoDB `$jsonSchema` collection validators + strict plain-JS Express boundary validators.

---

## 1. `users` *(v1 Active — Integrated with BetterAuth)*
Stores registered passengers, operator owners/staff, and platform Super-Admins. *(BetterAuth auxiliary collections `session`, `account`, `verification` reference `users._id`.)*

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Unique user identifier |
| `fullName` | `String` | YES | — | Min length `2`, max `120` | User display name |
| `email` | `String` | YES | — | **UNIQUE** `{ email: 1 }`, lowercased | Login email |
| `emailVerified` | `Boolean` | YES | `false` | — | BetterAuth verification flag |
| `phone` | `String` | YES | — | **UNIQUE** `{ phone: 1 }`, regex `^\+8801[3-9][0-9]{8}$` | Normalized BD mobile number |
| `role` | `String` | YES | `"PASSENGER"` | Enum `["PASSENGER","OPERATOR","ADMIN"]` | Server-controlled RBAC role |
| `preferredLocale` | `String` | YES | `"en"` | Enum `["en","bn"]` | UI language preference |
| `status` | `String` | YES | `"ACTIVE"` | Enum `["ACTIVE","SUSPENDED"]` | Account status |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp (UTC) |
| `updatedAt` | `Date` | YES | `now` | — | Last update timestamp (UTC) |

---

## 2. `locations` *(v1 Active — Standardized BD Intercity Hubs)*
Canonical bilingual lookup catalog of Bangladesh districts/major intercity hubs.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Unique hub identifier |
| `slug` | `String` | YES | — | **UNIQUE** `{ slug: 1 }` | URL-safe hub code (e.g. `dhaka`) |
| `nameEn` | `String` | YES | — | — | English hub name |
| `nameBn` | `String` | YES | — | — | Bangla hub name |
| `divisionEn` | `String` | YES | — | — | Division name (EN) |
| `divisionBn` | `String` | YES | — | — | Division name (BN) |
| `isActive` | `Boolean` | YES | `true` | Index `{ isActive: 1, nameEn: 1 }` | Selectable in search/routes |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |

---

## 3. `operators` *(v1 Active)*
Bus transport company profiles gated by Super-Admin approval.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Operator company ID |
| `ownerUserId` | `ObjectId` / `String` | YES | — | **Ref** `users._id`, **UNIQUE** `{ ownerUserId: 1 }` | Owner account ID |
| `nameEn` | `String` | YES | — | Min length `2`, max `150` | Primary operator name (EN) |
| `nameBn` | `String \| Null` | NO | `null` | — | Optional Bangla operator name |
| `slug` | `String` | YES | — | **UNIQUE** `{ slug: 1 }` | Unique operator slug |
| `contactPhone` | `String` | YES | — | Regex `^\+8801[3-9][0-9]{8}$` | Operator support/counter hotline |
| `tradeLicenseNo` | `String \| Null` | NO | `null` | — | Optional verification reference |
| `approvalStatus` | `String` | YES | `"PENDING"` | Enum `["PENDING","APPROVED","SUSPENDED"]`, index `{ approvalStatus: 1 }` | Onboarding governance state |
| `approvedByAdminId` | `ObjectId \| Null` | NO | `null` | **Ref** `users._id` | Approving Super-Admin |
| `approvedAt` | `Date \| Null` | NO | `null` | — | Approval timestamp |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |
| `updatedAt` | `Date` | YES | `now` | — | Last update timestamp |

---

## 4. `operator_staff` *(Schema-Ready / Post-v1 Multi-Staff Support)*
Allows an approved operator to delegate counter blocking or boarding manifest verification to staff accounts.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Staff assignment ID |
| `operatorId` | `ObjectId` | YES | — | **Ref** `operators._id` | Employer operator |
| `userId` | `ObjectId` | YES | — | **Ref** `users._id`, **UNIQUE** `{ operatorId: 1, userId: 1 }` | Staff user account |
| `staffRole` | `String` | YES | `"COUNTER_AGENT"` | Enum `["MANAGER","COUNTER_AGENT","CHECKER"]` | Operational capability tier |
| `assignedStopId` | `ObjectId \| Null` | NO | `null` | **Ref** `route_stops._id` | Optional counter location scope |
| `isActive` | `Boolean` | YES | `true` | — | Active employment flag |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |
| `updatedAt` | `Date` | YES | `now` | — | Last update timestamp |

---

## 5. `bus_seat_layouts` *(v1 Active)*
Reusable seat geometry templates (`2x2`, `2x1`, `SLEEPER_2x1`) owned by an operator.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Seat layout template ID |
| `operatorId` | `ObjectId` | YES | — | **Ref** `operators._id`, index `{ operatorId: 1, isActive: 1 }` | Owning operator |
| `nameEn` | `String` | YES | — | — | Template name (e.g. `Hino 1J 36-Seat AC`) |
| `nameBn` | `String \| Null` | NO | `null` | — | Optional Bangla template name |
| `layoutType` | `String` | YES | — | Enum `["2x2","2x1","SLEEPER_2x1"]` | Seating arrangement |
| `deckCount` | `Int32` | YES | `1` | Min `1`, max `2` | Single or double/sleeper deck |
| `totalSeats` | `Int32` | YES | — | Min `10`, max `80` | Total seats in template |
| `decks` | `Array<Object>` | YES | — | `deckCode`, `rows`, `cols`, `seats[{ seatCode, rowNum, colNum, seatType, fareMultiplier }]` | Embedded geometric seat grid |
| `isActive` | `Boolean` | YES | `true` | — | Soft-archive toggle |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |
| `updatedAt` | `Date` | YES | `now` | — | Last update timestamp |

---

## 6. `buses` *(v1 Active)*
Fleet vehicles registered by an operator and linked to a layout template. Holds **no** trip availability state.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Fleet bus ID |
| `operatorId` | `ObjectId` | YES | — | **Ref** `operators._id` | Owning operator |
| `seatLayoutId` | `ObjectId` | YES | — | **Ref** `bus_seat_layouts._id` | Default seat layout |
| `coachNumber` | `String` | YES | — | **UNIQUE** `{ operatorId: 1, coachNumber: 1 }` | Fleet/registration code |
| `titleEn` | `String` | YES | — | — | Coach model / display title |
| `titleBn` | `String \| Null` | NO | `null` | — | Optional Bangla title |
| `coachType` | `String` | YES | — | Enum `["AC","NON_AC","SLEEPER","BUSINESS"]` | Service class |
| `isActive` | `Boolean` | YES | `true` | — | Active fleet toggle |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |
| `updatedAt` | `Date` | YES | `now` | — | Last update timestamp |

---

## 7. `routes` *(v1 Active)*
Operator-managed intercity corridor connecting two distinct standardized hubs.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Route ID |
| `operatorId` | `ObjectId` | YES | — | **Ref** `operators._id` | Owning operator |
| `originLocationId` | `ObjectId` | YES | — | **Ref** `locations._id` | Departure city/hub |
| `destinationLocationId` | `ObjectId` | YES | — | **Ref** `locations._id`, `!= originLocationId` | Arrival city/hub |
| `routeCode` | `String` | YES | — | **UNIQUE** `{ operatorId: 1, routeCode: 1 }` | Operator corridor code |
| `distanceKm` | `Int32 \| Null` | NO | `null` | Min `1` when present | Approximate distance |
| `estimatedDurationMins` | `Int32 \| Null` | NO | `null` | Min `1` when present | Typical travel duration |
| `isActive` | `Boolean` | YES | `true` | Index `{ originLocationId: 1, destinationLocationId: 1, isActive: 1 }` | Active route toggle |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |
| `updatedAt` | `Date` | YES | `now` | — | Last update timestamp |

---

## 8. `route_stops` *(v1 Active)*
Ordered boarding and dropping counters/points along a route.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Route stop ID |
| `routeId` | `ObjectId` | YES | — | **Ref** `routes._id` | Parent route |
| `locationId` | `ObjectId \| Null` | NO | `null` | **Ref** `locations._id` | Associated city/hub |
| `nameEn` | `String` | YES | — | — | Counter/stop name (EN) |
| `nameBn` | `String \| Null` | NO | `null` | — | Optional counter/stop name (BN) |
| `stopType` | `String` | YES | — | Enum `["BOARDING","DROPPING","BOTH"]` | Allowed passenger usage |
| `stopOrder` | `Int32` | YES | — | Min `1`, **UNIQUE** `{ routeId: 1, stopOrder: 1 }` | Sequence along route |
| `offsetMinutes` | `Int32` | YES | `0` | Min `0` | Minutes relative to trip departure |
| `isActive` | `Boolean` | YES | `true` | — | Active stop flag |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |

---

## 9. `trips` *(v1 Active)*
Specific scheduled one-way departure. Stores an immutable layout snapshot and links to per-trip seat inventory.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Scheduled trip ID |
| `operatorId` | `ObjectId` | YES | — | **Ref** `operators._id`, index `{ operatorId: 1, departureAt: -1 }` | Operating company |
| `routeId` | `ObjectId` | YES | — | **Ref** `routes._id`, index `{ routeId: 1, status: 1, departureAt: 1 }` | Corridor & stops |
| `busId` | `ObjectId` | YES | — | **Ref** `buses._id` | Assigned fleet bus |
| `seatLayoutId` | `ObjectId` | YES | — | **Ref** `bus_seat_layouts._id` | Source layout template |
| `departureAt` | `Date` | YES | — | UTC instant derived from `Asia/Dhaka` | Scheduled departure |
| `arrivalAt` | `Date` | YES | — | Service rule: `arrivalAt > departureAt` | Estimated arrival |
| `baseFareBdt` | `Int32` | YES | — | Min `1` | Base integer Taka fare |
| `bookingCutoffMinutes` | `Int32` | YES | `30` | Min `0`, max `360` | Configurable minutes before departure to close online sales |
| `status` | `String` | YES | `"SCHEDULED"` | Enum `["SCHEDULED","DEPARTED","COMPLETED","CANCELLED_BY_OPERATOR"]` | Trip operational status |
| `seatLayoutSnapshot` | `Object` | YES | — | Immutable copy of `bus_seat_layouts` geometry | Preserves trip layout if template changes |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |
| `updatedAt` | `Date` | YES | `now` | — | Last update timestamp |

---

## 10. `trip_seat_inventory` *(v1 Active — Critical Concurrency Collection)*
Pre-seeded per-trip seat availability. Ensures seat availability is isolated per `tripId`.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Trip-seat inventory row ID |
| `tripId` | `ObjectId` | YES | — | **Ref** `trips._id`, **UNIQUE** `{ tripId: 1, seatCode: 1 }` | Parent scheduled trip |
| `seatCode` | `String` | YES | — | Max `16` chars | Seat label (`A1`, `U-B2`) |
| `deckCode` | `String` | YES | `"LOWER"` | Enum `["LOWER","UPPER"]` | Deck identifier |
| `rowNum` | `Int32` | YES | — | Min `1` | Grid row coordinate |
| `colNum` | `Int32` | YES | — | Min `1` | Grid column coordinate |
| `seatType` | `String` | YES | `"REGULAR"` | Enum `["REGULAR","SLEEPER_LOWER","SLEEPER_UPPER"]` | Seat category |
| `fareBdt` | `Int32` | YES | — | Min `1` | Authoritative BDT fare for seat |
| `status` | `String` | YES | `"AVAILABLE"` | Enum `["AVAILABLE","LOCKED","BOOKED","BLOCKED"]` | Seat state |
| `lockedByUserId` | `ObjectId \| Null` | NO | `null` | **Ref** `users._id` | Holding passenger ID |
| `lockExpiresAt` | `Date \| Null` | NO | `null` | Required when `status === "LOCKED"` | 5-minute lock expiry instant |
| `activeBookingId` | `ObjectId \| Null` | NO | `null` | **Ref** `bookings._id`, index `{ activeBookingId: 1 }` | Locking/owning booking |
| `blockedByUserId` | `ObjectId \| Null` | NO | `null` | **Ref** `users._id` | Operator/staff blocking seat |
| `blockedReason` | `String \| Null` | NO | `null` | Max `200` chars | Optional note (`Counter Sale`) |
| `updatedAt` | `Date` | YES | `now` | Index `{ tripId: 1, deckCode: 1, rowNum: 1, colNum: 1 }` | Last state change timestamp |

---

## 11. `coupons` *(Schema-Ready / Post-v1)*
Promotional discount definitions; disabled by default in v1 (`BR-005`).

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Coupon ID |
| `operatorId` | `ObjectId \| Null` | NO | `null` | **Ref** `operators._id` | `null` = platform-wide; set = operator-only |
| `code` | `String` | YES | — | **UNIQUE** `{ code: 1 }`, uppercase | Promo code |
| `discountType` | `String` | YES | — | Enum `["FIXED_BDT","PERCENTAGE"]` | Discount mode |
| `discountValue` | `Int32` | YES | — | Min `1` | Fixed BDT or % integer |
| `maxDiscountBdt` | `Int32 \| Null` | NO | `null` | Min `1` when present | Percentage discount cap |
| `minBookingBdt` | `Int32` | YES | `0` | Min `0` | Minimum subtotal threshold |
| `usageLimit` | `Int32 \| Null` | NO | `null` | Min `1` when present | Max redemptions allowed |
| `usedCount` | `Int32` | YES | `0` | Min `0` | Current redemptions |
| `validFrom` | `Date` | YES | — | — | Start validity timestamp |
| `validUntil` | `Date` | YES | — | Service rule: `validUntil > validFrom` | End validity timestamp |
| `isActive` | `Boolean` | YES | `false` | — | Activation toggle |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |
| `updatedAt` | `Date` | YES | `now` | — | Last update timestamp |

---

## 12. `bookings` *(v1 Active)*
Booking header storing lock expiry, PNR, pricing totals, and immutable trip snapshot for e-tickets.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Booking ID |
| `pnrCode` | `String \| Null` | NO | `null` | **Partial UNIQUE** `{ pnrCode: 1 }` (`$type: "string"`) | Unique PNR assigned on `CONFIRMED` |
| `userId` | `ObjectId` | YES | — | **Ref** `users._id`, index `{ userId: 1, createdAt: -1 }` | Registered passenger |
| `tripId` | `ObjectId` | YES | — | **Ref** `trips._id`, index `{ tripId: 1, status: 1 }` | Selected one-way trip |
| `operatorId` | `ObjectId` | YES | — | **Ref** `operators._id` | Fulfilling operator |
| `boardingStopId` | `ObjectId` | YES | — | **Ref** `route_stops._id` | Selected boarding stop |
| `droppingStopId` | `ObjectId` | YES | — | **Ref** `route_stops._id`, `!= boardingStopId` | Selected dropping stop |
| `couponId` | `ObjectId \| Null` | NO | `null` | **Ref** `coupons._id` | Applied coupon (`null` in v1) |
| `contactName` | `String` | YES | — | — | Primary passenger contact name |
| `contactPhone` | `String` | YES | — | Regex `^\+8801[3-9][0-9]{8}$` | Primary BD contact number |
| `seatCount` | `Int32` | YES | — | Min `1`, max `4` (`BR-003`) | Number of seats |
| `subtotalBdt` | `Int32` | YES | — | Min `1` | Sum of seat fares |
| `discountBdt` | `Int32` | YES | `0` | Min `0` | Discount (`0` in v1) |
| `serviceFeeBdt` | `Int32` | YES | `0` | Min `0` (`0` in v1 per `BR-005`) | Platform fee |
| `totalAmountBdt` | `Int32` | YES | — | Min `0`, `subtotal - discount + serviceFee` | Payable total BDT |
| `currency` | `String` | YES | `"BDT"` | Enum `["BDT"]` | Currency code |
| `status` | `String` | YES | `"PENDING_PAYMENT"` | Enum `["PENDING_PAYMENT","CONFIRMED","EXPIRED","FAILED","EXPIRED_PAYMENT_CONFLICT","CANCELLED"]` | Lifecycle state |
| `holdExpiresAt` | `Date` | YES | — | — | `createdAt + 5 minutes` |
| `confirmedAt` | `Date \| Null` | NO | `null` | — | Confirmation timestamp |
| `tripSnapshot` | `Object` | YES | — | Operator, route, stops, departure/arrival snapshot | Immutable e-ticket display data |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |
| `updatedAt` | `Date` | YES | `now` | Index `{ status: 1, updatedAt: -1 }` | Last update timestamp |

---

## 13. `booking_passengers` *(v1 Active)*
Per-seat passenger records linked to a booking and specific `trip_seat_inventory` row.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Passenger-seat record ID |
| `bookingId` | `ObjectId` | YES | — | **Ref** `bookings._id`, **UNIQUE** `{ bookingId: 1, seatCode: 1 }` | Parent booking |
| `tripSeatId` | `ObjectId` | YES | — | **Ref** `trip_seat_inventory._id`, **Partial UNIQUE** `{ tripSeatId: 1 }` (`isActiveSeatClaim: true`) | Enforces max 1 active claim per seat |
| `seatCode` | `String` | YES | — | — | Seat label |
| `fareBdt` | `Int32` | YES | — | Min `1` | Seat fare charged |
| `passengerName` | `String` | YES | — | — | Seat occupant name |
| `passengerPhone` | `String \| Null` | NO | `null` | Regex `^\+8801[3-9][0-9]{8}$` when string | Optional per-seat BD phone |
| `passengerGender` | `String \| Null` | NO | `null` | Enum `["MALE","FEMALE","OTHER", null]` | Optional (supports future `OQ-002`) |
| `isActiveSeatClaim` | `Boolean` | YES | `true` | Drives partial unique index on `tripSeatId` | `true` while `PENDING_PAYMENT`/`CONFIRMED`; `false` on terminal unpaid states |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |

---

## 14. `payments` *(v1 Active — Sandbox & Future SSLCommerz)*
Tracks payment attempts and gateway verification evidence per booking.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Payment record ID |
| `bookingId` | `ObjectId` | YES | — | **Ref** `bookings._id`, **Partial UNIQUE** `{ bookingId: 1 }` (`status in ["PAID","PAID_CONFLICT"]`) | Prevents duplicate paid confirmations |
| `userId` | `ObjectId` | YES | — | **Ref** `users._id` | Paying user |
| `provider` | `String` | YES | — | Enum `["SANDBOX","SSLCOMMERZ"]` | Active payment provider |
| `transactionRef` | `String` | YES | — | **UNIQUE** `{ transactionRef: 1 }` | Merchant `tran_id` |
| `gatewayValId` | `String \| Null` | NO | `null` | **Partial UNIQUE** `{ gatewayValId: 1 }` (`$type: "string"`) | SSLCommerz `val_id` or sandbox ref |
| `amountBdt` | `Int32` | YES | — | Min `0` | Verified BDT transaction amount |
| `currency` | `String` | YES | `"BDT"` | Enum `["BDT"]` | Currency code |
| `status` | `String` | YES | `"INITIATED"` | Enum `["INITIATED","PAID","FAILED","EXPIRED","PAID_CONFLICT"]` | Payment lifecycle state |
| `rawCallbackPayload` | `Object \| Null` | NO | `null` | — | Sanitized IPN/validation payload |
| `paidAt` | `Date \| Null` | NO | `null` | — | Confirmation timestamp |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |
| `updatedAt` | `Date` | YES | `now` | — | Last update timestamp |

---

## 15. `refunds` *(v1 Conflict Audit + Post-v1 Automated Refunds)*
Tracks manual conflict refunds in v1 and automated refund workflows post-v1.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Refund record ID |
| `paymentId` | `ObjectId` | YES | — | **Ref** `payments._id` | Original captured payment |
| `bookingId` | `ObjectId` | YES | — | **Ref** `bookings._id`, index `{ bookingId: 1 }` | Associated booking |
| `initiatedByUserId` | `ObjectId` | YES | — | **Ref** `users._id` | Initiator user/admin |
| `amountBdt` | `Int32` | YES | — | Min `1` | Refund amount in BDT |
| `reason` | `String` | YES | — | Enum `["EXPIRED_PAYMENT_CONFLICT","OPERATOR_TRIP_CANCELLED","ADMIN_ADJUSTMENT"]` | Refund reason |
| `status` | `String` | YES | `"PENDING"` | Enum `["PENDING","PROCESSING","COMPLETED","REJECTED"]` | Refund workflow state |
| `gatewayRefundRef` | `String \| Null` | NO | `null` | — | Gateway refund reference |
| `notes` | `String \| Null` | NO | `null` | — | Admin reconciliation notes |
| `processedAt` | `Date \| Null` | NO | `null` | — | Completion timestamp |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |
| `updatedAt` | `Date` | YES | `now` | — | Last update timestamp |

---

## 16. `notifications` *(v1 In-App Feed + Post-v1 Email/SMS Channels)*
Stores bilingual user notifications without requiring SMS integration in v1.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Notification ID |
| `userId` | `ObjectId` | YES | — | **Ref** `users._id`, index `{ userId: 1, createdAt: -1 }` | Recipient user |
| `bookingId` | `ObjectId \| Null` | NO | `null` | **Ref** `bookings._id` | Optional booking reference |
| `channel` | `String` | YES | `"IN_APP"` | Enum `["IN_APP","EMAIL","SMS"]` | Delivery channel (`IN_APP` active in v1) |
| `eventType` | `String` | YES | — | — | Event key (e.g. `BOOKING_CONFIRMED`) |
| `titleEn` | `String` | YES | — | — | Title (EN) |
| `titleBn` | `String` | YES | — | — | Title (BN) |
| `bodyEn` | `String` | YES | — | — | Body (EN) |
| `bodyBn` | `String` | YES | — | — | Body (BN) |
| `status` | `String` | YES | `"SENT"` | Enum `["PENDING","SENT","FAILED","READ"]` | Delivery/read state |
| `readAt` | `Date \| Null` | NO | `null` | — | Read timestamp |
| `sentAt` | `Date \| Null` | NO | `null` | — | Dispatch timestamp |
| `expireAt` | `Date \| Null` | NO | `null` | Optional TTL index `{ expireAt: 1 }` (`expireAfterSeconds: 0`) | Auto-prune read notifications |
| `createdAt` | `Date` | YES | `now` | — | Creation timestamp |

---

## 17. `audit_logs` *(v1 Active — Append-Only)*
Immutable security, governance, and seat-inventory audit trail.

| Field | BSON Type | Required | Default | Indexes / Validation Rules | Description |
|---|---|---|---|---|---|
| `_id` | `ObjectId` | YES | Generated | **PK** | Unique audit event ID |
| `actorUserId` | `ObjectId \| Null` | NO | `null` | **Ref** `users._id` (`null` for system) | Acting user |
| `actorRole` | `String` | YES | — | — | Role at time of action |
| `entityType` | `String` | YES | — | Index `{ entityType: 1, entityId: 1, createdAt: -1 }` | Target collection/domain |
| `entityId` | `ObjectId` | YES | — | — | Target document ID |
| `action` | `String` | YES | — | — | Action key (e.g. `SEAT_BLOCKED`) |
| `beforeState` | `Object \| Null` | NO | `null` | — | PII-sanitized prior state |
| `afterState` | `Object \| Null` | NO | `null` | — | PII-sanitized next state |
| `ipAddress` | `String \| Null` | NO | `null` | — | Client IP address |
| `requestId` | `String \| Null` | NO | `null` | — | Correlation trace ID |
| `createdAt` | `Date` | YES | `now` | Index `{ createdAt: -1 }` | Event timestamp (UTC) |

