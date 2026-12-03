# Software Requirements Specification (SRS) — BusKhujo

**Document ID:** `BUSKHUJO-SRS-1.0`  
**Version:** `1.0`  
**Date:** `2026-12-02` (`Asia/Dhaka`)  
**Baseline References:**  
- [PRD.md](../PRD.md) (Primary Product Baseline)  
- [ARCHITECTURE.md](../ARCHITECTURE.md) (Approved Technical Architecture)  
- [DATA_MODEL.md](../DATA_MODEL.md) (Approved Data & Concurrency Design)

---

## 1. System Overview and Scope

### 1.1 Purpose
**BusKhujo** is a production-oriented, simple-to-medium-complexity web platform for long-distance intercity bus ticket aggregation and booking in **Bangladesh**. It enables approved bus operators to configure bus layouts, publish intercity schedules, and synchronize physical counter seat blocks, while registered passengers search one-way trips, hold seats temporarily during checkout, complete payment, and access in-app printable/downloadable e-tickets.

### 1.2 System Context & Architecture Summary
- **Client Application (`web/`):** Next.js (App Router, React, Plain JavaScript, Tailwind CSS + `shadcn/ui`) providing bilingual (`en` / `bn`) interfaces for Passengers, Operators, and Super-Admin.
- **Backend API (`server/`):** Standalone Node.js + Express.js (Plain JavaScript ESM) exposing REST endpoints and BetterAuth authentication, proxied through `web/` on Vercel for same-origin cookie handling.
- **Database:** MongoDB (official `mongodb` driver shared with BetterAuth) running on a replica set (MongoDB Atlas) to support ACID multi-document transactions.
- **Payment Gateway:** Pluggable `PaymentProvider` abstraction using an internal **Sandbox Checkout** in v1, designed for **SSLCommerz** integration in a subsequent phase.

### 1.3 Scope & PRD Traceability

| Scope Item | Status in v1 | PRD Traceability |
|---|---|---|
| Operator-managed schedules, bus layouts (`AC`, `Non-AC`, `Sleeper`, `Business`), and counter seat blocking | **In Scope** | PRD §1, §2.2 |
| Registered passenger one-way trip search, 1–4 seat selection, 5-minute hold, and in-app e-ticket | **In Scope** | PRD §1, §2.1, §4 |
| Platform Super-Admin operator approval/creation, BD hub catalog, and conflict oversight | **In Scope** | PRD §2.3 |
| Bilingual UI (`en` / `bn`), `BDT` (`৳`) integer pricing, `Asia/Dhaka` time handling, BD phone validation | **In Scope** | PRD §3 |
| Sandbox payment checkout structured for future SSLCommerz integration | **In Scope** | PRD §1, §2.1 |
| Live third-party bus operator API integrations | **Out of Scope** | PRD §1 (v1 Boundaries) |
| Guest checkout (unauthenticated booking) | **Out of Scope** | PRD §1 (v1 Boundaries) |
| Round-trip / multi-leg booking | **Out of Scope** | PRD §1 (v1 Boundaries) |
| Self-service passenger cancellation or automated refunds | **Out of Scope** | PRD §1, §4 |
| SMS confirmation or SMS OTP delivery | **Out of Scope** | PRD §1, §3 |
| Platform convenience / service fee surcharges | **Out of Scope** | PRD §1, §3 |

---

## 2. Functional Requirements

Each functional requirement carries a unique ID (`FR-XXX`), priority (`Must`, `Should`, `Configurable`), and direct traceability to `PRD.md`.

### 2.1 Authentication & User Accounts

| ID | Requirement | Priority | PRD Ref |
|---|---|---|---|
| **FR-001** | The system **shall** require passengers to register and sign in before holding seats, initiating payment, or viewing bookings (no guest checkout). | Must | PRD §1, §2.1 |
| **FR-002** | Passenger registration **shall** require Full Name, Email Address, Password, and a valid Bangladeshi mobile number (`+8801[3-9]XXXXXXXX` after normalization). | Must | PRD §2.1, §3.4 |
| **FR-003** | The system **shall** reject invalid Bangladeshi phone numbers and normalize accepted formats (`01XXXXXXXXX`, `8801XXXXXXXXX`, `+8801XXXXXXXXX`) to `+8801XXXXXXXXX` before persistence. | Must | PRD §3.4 |
| **FR-004** | User role assignment (`PASSENGER`, `OPERATOR`, `ADMIN`) **shall** be controlled strictly on the server; public registration **shall** assign `PASSENGER` only and ignore/reject client-supplied role fields. | Must | PRD §2.1–2.3 |
| **FR-005** | Authenticated users **shall** be able to view and update basic profile details (Full Name, Phone, Preferred Locale `en`/`bn`) without altering their role. | Should | PRD §2.1, §3.1 |

### 2.2 Bilingual Localization (`en` / `bn`) & Bangladesh Formatting

| ID | Requirement | Priority | PRD Ref |
|---|---|---|---|
| **FR-006** | The web interface **shall** provide a persistent language switcher toggling between English (`en`) and Bangla (`bn`). | Must | PRD §3.1 |
| **FR-007** | All static navigation, labels, seat statuses, validation/error messages, checkout timers, and e-ticket headings **shall** render in the active locale (`en` or `bn`). | Must | PRD §3.1 |
| **FR-008** | Standardized intercity hubs/districts **shall** store and display both English (`nameEn`) and Bangla (`nameBn`) names according to active locale. | Must | PRD §2.3, §3.1 |
| **FR-009** | Operator-entered text (operator name, coach title, boarding/dropping point names) **shall** require a primary name and accept an optional Bangla (`nameBn`) label, falling back to the primary name when omitted. | Must | PRD §2.2, §3.1 |
| **FR-010** | All fares **shall** be displayed in Bangladeshi Taka (`৳` / `BDT`) as whole integers formatted appropriately for the active locale. | Must | PRD §3.3 |
| **FR-011** | All search dates, departure/arrival timestamps, and booking cutoffs **shall** be interpreted and displayed in `Asia/Dhaka` (`UTC+06:00`). | Must | PRD §3.2 |

### 2.3 Operator Onboarding & Platform Administration

| ID | Requirement | Priority | PRD Ref |
|---|---|---|---|
| **FR-012** | An authenticated user **shall** be able to submit an Operator Application (company name EN/optional BN, contact phone, optional trade license number), creating an operator profile in `PENDING` state. | Must | PRD §2.2 |
| **FR-013** | A Super-Admin (`ADMIN`) **shall** be able to review `PENDING` operator applications and transition them to `APPROVED` (promoting the owner's role to `OPERATOR`) or `SUSPENDED`. | Must | PRD §2.3 |
| **FR-014** | A Super-Admin (`ADMIN`) **shall** be able to directly create an `APPROVED` Operator account and profile. | Must | PRD §2.3 |
| **FR-015** | An Operator with `PENDING` or `SUSPENDED` status **shall NOT** be able to publish trips or have trips appear in passenger search results. | Must | PRD §2.2, §2.3 |
| **FR-016** | A Super-Admin (`ADMIN`) **shall** be able to create, update, and activate/deactivate standardized Bangladesh intercity locations (`locations`). | Must | PRD §2.3 |
| **FR-017** | A Super-Admin (`ADMIN`) **shall** be able to view platform-wide trips, bookings, and flagged payment/expiry conflict records (`EXPIRED_PAYMENT_CONFLICT`). | Must | PRD §2.3 |

### 2.4 Coach Layouts & Trip Scheduling (Operator)

| ID | Requirement | Priority | PRD Ref |
|---|---|---|---|
| **FR-018** | An `APPROVED` Operator **shall** be able to create and manage reusable coach/bus templates specifying coach type (`AC`, `NON_AC`, `SLEEPER`, `BUSINESS`), layout geometry (`2x2`, `2x1`, `SLEEPER_2x1`), decks (`LOWER`, optional `UPPER`), grid dimensions, and seat codes. | Must | PRD §1, §2.2 |
| **FR-019** | An `APPROVED` Operator **shall** be able to schedule one-way trips by selecting Origin Hub, Destination Hub (distinct from Origin), Coach Template, Departure Date/Time (`Asia/Dhaka`), Arrival Date/Time (`Asia/Dhaka`, strictly after Departure), base BDT fare (or per-seat/per-deck fare), boarding/dropping points, and booking cutoff minutes. | Must | PRD §2.2, §3.2 |
| **FR-020** | Upon trip creation, the system **shall** copy an immutable `seatLayoutSnapshot` onto the trip and atomically pre-seed one `trip_seat_states` record per seat (`status: "AVAILABLE"`). Editing or deactivating the coach template later **shall NOT** alter existing trips. | Must | PRD §2.2 |
| **FR-021** | An Operator **shall** only view and manage coaches, trips, counter seat blocks, and passenger manifests belonging to their own `operatorId`. | Must | PRD §2.2 |

### 2.5 Operator Inventory Synchronization (Counter Blocking & Manifest)

| ID | Requirement | Priority | PRD Ref |
|---|---|---|---|
| **FR-022** | An Operator **shall** be able to view the real-time seat map of any of their scheduled trips showing `AVAILABLE`, `LOCKED`, `BOOKED`, and `BLOCKED` seats. | Must | PRD §2.2 |
| **FR-023** | An Operator **shall** be able to atomically mark one or more `AVAILABLE` (or expired-`LOCKED`) seats as `BLOCKED` (Counter/Offline Sale) with an optional reason. | Must | PRD §2.2 |
| **FR-024** | The system **shall** reject any counter-block attempt on seats that are currently `BOOKED` or actively `LOCKED` (`lockExpiresAt > now`), returning the conflicting seat code(s). | Must | PRD §2.2, §4 |
| **FR-025** | An Operator **shall** be able to unblock `BLOCKED` seats back to `AVAILABLE`, and **shall NOT** be able to unblock `BOOKED` or `LOCKED` seats. | Must | PRD §2.2 |
| **FR-026** | An Operator **shall** be able to view the confirmed passenger manifest (PNR, passenger name, BD phone, seat codes, boarding/dropping point) for each of their trips. | Must | PRD §2.2 |

### 2.6 Search, Filtering & Sorting

| ID | Requirement | Priority | PRD Ref |
|---|---|---|---|
| **FR-027** | Users **shall** be able to search scheduled one-way trips by Origin, Destination, and Travel Date (`Asia/Dhaka` calendar date, not in the past). | Must | PRD §2.1, §3.2 |
| **FR-028** | Search results **shall** exclude cancelled trips, trips belonging to non-`APPROVED` operators, and trips past their online booking cutoff (`now >= departureAt - bookingCutoffMinutes`). | Must | PRD §2.2, §3.2 |
| **FR-029** | Search results **shall** display operator name, coach type, departure/arrival times (`Asia/Dhaka`), duration, minimum/base BDT fare, and real-time available seat count (treating expired locks as available). | Must | PRD §2.1 |
| **FR-030** | Passengers **shall** be able to filter search results by Coach Type, Operator, and Departure Time Window (`Asia/Dhaka`), and sort by Departure Time, Fare, or Available Seats. | Must | PRD §2.1 |

### 2.7 Seat Selection, Temporary Hold, Checkout & E-Ticket

| ID | Requirement | Priority | PRD Ref |
|---|---|---|---|
| **FR-031** | Authenticated passengers **shall** be able to view a trip's live seat map and select **1 to 4** `AVAILABLE` seats, a boarding point, and a dropping point. | Must | PRD §2.1, §4 |
| **FR-032** | On checkout initiation (`hold`), the system **shall** atomically lock all selected seats for **5 minutes** (`holdExpiresAt = now + 5m`) inside a database transaction, creating a `PENDING_PAYMENT` booking and an `INITIATED` payment record. | Must | PRD §2.1, §4 |
| **FR-033** | Total booking payable amount **shall** be calculated strictly on the server from database seat fares with **zero extra platform fee** (`BDT` integer). | Must | PRD §3.3 |
| **FR-034** | During checkout, the UI **shall** display a live countdown reflecting `holdExpiresAt` and block payment submission once the hold expires. | Must | PRD §2.1, §4 |
| **FR-035** | The system **shall** provide a Sandbox Payment interface (`Simulate Success`, `Simulate Failure`, `Cancel`) backed by a `PaymentProvider` abstraction that supports adding SSLCommerz later without changing core booking logic. | Must | PRD §1, §2.1 |
| **FR-036** | Upon verified payment within the active hold window, the system **shall** atomically transition seats to `BOOKED`, booking to `CONFIRMED` with a unique `pnrCode`, and payment to `PAID`. | Must | PRD §2.1 |
| **FR-037** | Confirmed passengers **shall** be able to view all their bookings in `My Bookings` and open a printable/downloadable E-Ticket displaying PNR, verification code, trip details, boarding/dropping points, passenger info, and seat codes. | Must | PRD §2.1 |

---

## 3. Non-Functional Requirements

| ID | Category | Requirement | PRD Ref |
|---|---|---|---|
| **NFR-001** | **Concurrency & Consistency** | Under concurrent requests targeting overlapping seats on the same trip, at most one booking transaction **shall** succeed in locking or booking any given seat; zero double-bookings **shall** occur. | PRD §4 |
| **NFR-002** | **Atomicity** | Multi-seat holds (2–4 seats) **shall** be all-or-nothing; partial seat locking on conflict **shall** roll back completely. | PRD §4 |
| **NFR-003** | **Deadlock Avoidance** | Multi-seat transaction updates **shall** acquire seat documents in deterministic lexicographical `seatCode` order. | PRD §4 |
| **NFR-004** | **Idempotency** | Repeated payment confirmation callbacks for the same `transactionRef` **shall** be idempotent and never create duplicate bookings, PNRs, or state regressions. | PRD §2.1 |
| **NFR-005** | **Timezone Determinism** | All date calculations **shall** produce identical results for `Asia/Dhaka` regardless of the host OS timezone (`UTC` on Vercel vs. local dev). | PRD §3.2 |
| **NFR-006** | **Serverless Compatibility** | Backend `server/` **shall** rely on zero in-memory timers, cron daemons, or local filesystem state for seat lock expiry, using timestamp-based lazy expiration and globally pooled MongoDB connections. | PRD §1 |
| **NFR-007** | **Security** | Passwords **shall** be salted and hashed via BetterAuth; session cookies **shall** be `HttpOnly`, `SameSite=Lax` (via same-origin proxy), and `Secure` in production; all protected endpoints **shall** enforce server-side authentication and RBAC. | PRD §2.1–2.3 |
| **NFR-008** | **Input Validation** | Every API endpoint **shall** validate payloads using strict allowlisted plain-JS schemas and reject malformed inputs with structured error responses. | PRD §3.4 |
| **NFR-009** | **Performance (Target)** | Under normal single-region load (MongoDB Atlas + Vercel), search and seat-map reads **should** target `< 500ms` p95 response time (excluding serverless cold starts), and atomic seat-hold transactions **should** target `< 800ms` p95. *(Targets to be benchmarked during verification.)* | PRD §1 |
| **NFR-010** | **Maintainability & Modularity** | `web/` and `server/` **shall** remain decoupled in separate directories with modular domain slices, clear separation of concerns, and no TypeScript build dependency (plain JS ESM). | PRD §1 |

---

## 4. Detailed Business Rules

### 4.1 Confirmed v1 Business Rules

| Rule ID | Rule |
|---|---|
| **BR-001** | **One-Way Only:** Each booking applies to a single `tripId` and single travel date. |
| **BR-002** | **Registered Users Only:** Unauthenticated users can browse search results and view seat maps (read-only), but must sign in to hold seats or pay. |
| **BR-003** | **Max Seats Cap:** A single booking **shall** contain between `1` and `4` seats inclusive. |
| **BR-004** | **Seat Hold TTL:** Temporary seat locks expire exactly `5` minutes (`300` seconds) after hold creation. |
| **BR-005** | **No Convenience Fee:** `totalAmountBdt` equals the exact sum of the selected seats' configured BDT fares. |
| **BR-006** | **No Cancellation / No Modification:** Confirmed bookings are final in v1; passengers cannot cancel, reschedule, swap seats, or obtain automated refunds. |
| **BR-007** | **Operator Approval Gate:** Only trips owned by `APPROVED` operators are searchable and bookable. |
| **BR-008** | **Distinct Endpoints:** Origin and Destination hubs of a trip **must** be different. |
| **BR-009** | **Arrival After Departure:** `arrivalAt` **must** be strictly greater than `departureAt`. |
| **BR-010** | **Online Booking Cutoff:** Online seat holds are blocked once current server UTC time reaches `departureAt - bookingCutoffMinutes`. |
| **BR-011** | **Immutable Trip & Booking Snapshots:** Changes to an operator's profile name or coach template **shall NOT** mutate previously created trips or already confirmed e-tickets. |
| **BR-012** | **Active Pending Hold Limit (Anti-Hoarding):** A passenger starting a new hold on the same trip while holding an unexpired `PENDING_PAYMENT` booking on that trip **shall** have their prior unpaid hold atomically released before acquiring the new seats (or be prompted to complete/abandon the existing checkout). *(Configurable limit: default 1 active pending hold per user per trip.)* |

### 4.2 Configurable Requirements & Open Questions (Operator-Specific Policies)

Where Bangladesh bus operators vary in operational policy and rules are not yet fixed, BusKhujo **shall NOT** hardcode arbitrary policies. Instead, they are modeled as **configurable parameters** or tracked as **Open Questions**:

| ID | Policy Area | Current Handling (Configurable / Open Question) |
|---|---|---|
| **OQ-001** | **Online Booking Cutoff Window** | **Configurable per trip** (`bookingCutoffMinutes`, e.g., `30` minutes default; operators may set `0`–`180` minutes depending on counter dispatch policy). |
| **OQ-002** | **Gender-Adjacent Seat Restrictions** | **Open Question / Deferred:** Some Bangladesh intercity operators restrict single female/male adjacent seat bookings. Not enforced in v1; schema allows adding seat metadata/policy flags later if operators request it. |
| **OQ-003** | **Per-Seat / Deck Pricing Variation** | **Configurable:** `baseFareBdt` applies by default, with optional per-seat or upper/lower sleeper deck fare configuration on trip creation. |
| **OQ-004** | **Operator-Initiated Trip Cancellation** | **Open Question:** Self-service passenger cancellation is disabled (`BR-006`), but if an operator cancels a whole scheduled trip (`CANCELLED_BY_OPERATOR`) that already has `CONFIRMED` bookings, refund/re-accommodation must currently be handled offline by the operator/admin. Automated bulk notifications/refund workflows are deferred until SSLCommerz integration. |
| **OQ-005** | **Luggage Allowance & Boarding Grace Period** | **Open Question / Informational:** Operator-specific rules (e.g., max kg luggage, boarding check-in window) are not enforced in software; optional informational notes per trip can be displayed if provided by the operator. |
| **OQ-006** | **Max Concurrent Pending Holds Across Different Trips** | **Configurable:** Default max `2` active `PENDING_PAYMENT` bookings across all trips per user to prevent seat-hoarding abuse. |

---

## 5. User Roles and Permissions

| Capability / Resource | Visitor (Unauth) | Passenger (`PASSENGER`) | Operator (`PENDING` / `SUSPENDED`) | Operator (`APPROVED`) | Super-Admin (`ADMIN`) |
|---|---|---|---|---|---|
| Browse Locations & Search Trips | Yes | Yes | Yes | Yes | Yes |
| View Live Trip Seat Map | Yes | Yes | Yes | Yes | Yes |
| Register / Sign In / Switch EN-BN | Yes | Yes | Yes | Yes | Yes |
| Apply for Operator Account | No | Yes | View own status | N/A | N/A |
| Hold Seats (1–4) & Checkout | No | Yes | Yes (as passenger) | Yes (as passenger) | Yes (as passenger) |
| View Own `My Bookings` & E-Ticket | No | Yes (own only) | Yes (own only) | Yes (own only) | Yes (own + all audit) |
| Manage Coach Templates | No | No | No | Yes (own `operatorId`) | Read / Audit |
| Schedule / Cancel Own Trips | No | No | No | Yes (own `operatorId`) | Read / Audit |
| Counter Seat Block / Unblock | No | No | No | Yes (own trips) | No |
| View Trip Passenger Manifest | No | No | No | Yes (own trips) | Yes |
| Approve / Suspend / Create Operators | No | No | No | No | Yes |
| Manage Standardized BD Locations | No | No | No | No | Yes |
| View `EXPIRED_PAYMENT_CONFLICT` Logs | No | No | No | No | Yes |

---

## 6. Booking Lifecycle and Payment Lifecycle

### 6.1 Booking Lifecycle States

| State | Description | Terminal? |
|---|---|---|
| `PENDING_PAYMENT` | Seats atomically locked (`LOCKED`) for 5 minutes; awaiting payment verification. | No |
| `CONFIRMED` | Payment verified within hold window; seats marked `BOOKED`; unique `pnrCode` assigned. | **Yes** (in v1) |
| `EXPIRED` | 5-minute hold elapsed before payment succeeded; seats eligible for re-locking. | **Yes** |
| `FAILED` | User cancelled payment or payment verification failed; seats explicitly released if still held by this booking. | **Yes** |
| `EXPIRED_PAYMENT_CONFLICT` | Payment provider confirmed funds *after* hold expired and ≥1 seat was already claimed by another user/counter block. Seats are **never** double-booked; flagged for Admin/Operator refund resolution. | **Yes (Manual Audit)** |

### 6.2 Payment Lifecycle States

| State | Description |
|---|---|
| `INITIATED` | Payment attempt created alongside `PENDING_PAYMENT` booking with unique `transactionRef`. |
| `PAID` | Gateway verification succeeded and booking atomically confirmed. |
| `FAILED` | Gateway/sandbox reported failure or cancellation; seats released. |
| `EXPIRED` | Hold expired without payment completion. |
| `PAID_CONFLICT` | Gateway captured payment after hold expiry and seat contention occurred (`EXPIRED_PAYMENT_CONFLICT`). |

### 6.3 Lifecycle Coordination & State Diagram

```text
  [Seats: AVAILABLE]
         │
         │ POST /bookings/hold (MongoDB Transaction, sorted seatCodes)
         ▼
  [Booking: PENDING_PAYMENT] ◄──► [Payment: INITIATED] ◄──► [Seats: LOCKED (5m)]
         │
         ├──(Payment verified & now <= holdExpiresAt & seats still LOCKED by bookingId)
         │       └─► [Booking: CONFIRMED + PNR] | [Payment: PAID] | [Seats: BOOKED]
         │
         ├──(Payment failed / cancelled & seats still LOCKED by bookingId)
         │       └─► [Booking: FAILED] | [Payment: FAILED] | [Seats: AVAILABLE]
         │
         ├──(5m elapsed without payment)
         │       └─► [Booking: EXPIRED] | [Payment: EXPIRED] | [Seats: AVAILABLE (lazy)]
         │
         └──(Late payment confirmation AFTER expiry & seat taken by another booking/block)
                 └─► [Booking: EXPIRED_PAYMENT_CONFLICT] | [Payment: PAID_CONFLICT]
                     (Existing seat owner preserved; Admin alerted for refund)
```

### 6.4 Preventing Duplicate Bookings & Payment Verification Safeguards
1. **No Client-Trusted Payment Success:** Even in Sandbox mode, confirmation requires invoking a dedicated server-side verification flow using `transactionRef`. When SSLCommerz is added, client browser redirects (`success_url`) **must** be verified server-to-server via SSLCommerz Order Validation API (`val_id`, matching `tran_id`, `amount`, and `currency === "BDT"`) before transitioning to `CONFIRMED`.
2. **Double-Submit Prevention:** If `POST /payments/.../complete` or an IPN webhook arrives twice concurrently, the MongoDB transaction checks `booking.status`: if already `CONFIRMED`, it returns the existing confirmation idempotently without generating a new PNR or duplicating records.
3. **Unique PNR Enforcement:** `bookings.pnrCode` has a unique sparse index (`BK-YYMMDD-XXXX`), regenerated on rare collision inside the confirmation flow.

---

## 7. Seat Selection and Temporary Reservation Rules

1. **Pre-Seeded Seat Inventory:** Every scheduled trip has exactly `N` documents in `trip_seat_states` with a unique index on `{ tripId: 1, seatCode: 1 }`.
2. **Seat States:**
   - `AVAILABLE`: Bookable by passengers or blockable by the owning operator.
   - `LOCKED`: Temporarily reserved with `lockExpiresAt`. Treated as `AVAILABLE` everywhere if `lockExpiresAt <= now`.
   - `BOOKED`: Permanently sold via confirmed booking (`bookingId` attached).
   - `BLOCKED`: Held offline by operator counter (`blockedReason` optional).
3. **Atomic Multi-Seat Lock Acquisition:**
   - Validate `1 <= seatCodes.length <= 4`, all unique, all belonging to the trip's `seatLayoutSnapshot`, and `now < departureAt - bookingCutoffMinutes`.
   - Sort `seatCodes` ascending (`A1`, `A2`, `B1`) prior to transactional updates.
   - Inside a single MongoDB transaction (`session.withTransaction`), each seat is matched conditionally on `{ tripId, seatCode, $or: [{ status: "AVAILABLE" }, { status: "LOCKED", lockExpiresAt: { $lte: now } }] }`.
   - If **any** seat fails to match, the entire transaction aborts and returns `409 Conflict` listing the unavailable seat code(s).
4. **Explicit Lock Release on Cancellation/Failure:** If a user cancels out of the Sandbox payment page (or payment fails), the server atomically releases only seats where `{ tripId, seatCode, status: "LOCKED", bookingId }` back to `AVAILABLE`—never affecting seats whose lock already expired and passed to another user.
5. **Operator Inventory Synchronization:**
   - Counter blocking uses the same atomic condition (`AVAILABLE` or expired `LOCKED`).
   - If a passenger currently holds an active 5-minute lock on seat `C1`, the operator's counter-block request for `C1` fails with `409 Conflict` until either the passenger pays (`BOOKED`) or the 5-minute hold expires (`AVAILABLE`).

---

## 8. Cancellation, Refund, and Ticket Modification Rules

1. **Passenger Cancellation:** **Not supported in v1.** Confirmed tickets (`CONFIRMED`) cannot be cancelled by passengers. UI must clearly state *"Tickets are non-cancellable and non-refundable after confirmation"* (`en` & `bn`) before payment.
2. **Refunds:** **No automated refunds in v1.**
   - Exception Audit Case: If `EXPIRED_PAYMENT_CONFLICT` occurs once a live gateway (SSLCommerz) is integrated, the system **shall** preserve the transaction evidence (`rawCallbackPayload`, `gatewayValId`, `amountBdt`) and surface it in the Super-Admin conflict queue for manual refund reconciliation.
3. **Ticket Modifications:** **Not supported in v1.** Passengers cannot change travel dates, trips, boarding points, or seat numbers after confirmation.
4. **Operator Trip Cancellation (`CANCELLED_BY_OPERATOR`):** Operators may cancel a scheduled trip that has **zero** `CONFIRMED` bookings freely; if a trip already has `CONFIRMED` bookings, see **OQ-004** (must require explicit confirmation warning and offline passenger resolution until automated refund policies are defined).

---

## 9. Search, Filtering, and Sorting Behavior

### 9.1 Search Inputs & Normalization
- **Origin Hub (`originLocationId` / `slug`)**: Required, active standardized hub.
- **Destination Hub (`destinationLocationId` / `slug`)**: Required, active standardized hub, must differ from Origin.
- **Travel Date (`date`)**: Required `YYYY-MM-DD` string evaluated as a 24-hour window in `Asia/Dhaka`:
  - Start: `YYYY-MM-DDT00:00:00+06:00`
  - End: `YYYY-MM-DDT23:59:59.999+06:00`
  - Reject dates earlier than today's date in `Asia/Dhaka` (`400 Bad Request`).

### 9.2 Eligibility Rules
A trip is returned if and only if:
- `trip.originLocationId === originLocationId` AND `trip.destinationLocationId === destinationLocationId`
- `trip.departureAt` falls within the `Asia/Dhaka` date window
- `trip.status === "SCHEDULED"`
- `trip.departureAt - bookingCutoffMinutes > now` (still open for online booking)
- Owning operator has `approvalStatus === "APPROVED"`

*(Configurable behavior: Trips with `0` available seats remain visible with a `"Sold Out"` badge by default, or can be hidden via an `"Available seats only"` toggle.)*

### 9.3 Filtering
- **Coach Type:** Multi-select (`AC`, `NON_AC`, `SLEEPER`, `BUSINESS`)
- **Operator:** Multi-select from operators serving the searched results
- **Departure Time Window (`Asia/Dhaka`):**
  - Morning (`05:00` – `11:59`)
  - Afternoon (`12:00` – `16:59`)
  - Evening (`17:00` – `20:59`)
  - Night (`21:00` – `04:59`)

### 9.4 Sorting
- `departure_asc` (**Default**): Earliest departure first
- `fare_asc`: Lowest fare first
- `fare_desc`: Highest fare first
- `seats_desc`: Most available seats first
- **Tie-breaker:** `departureAt ASC`, then `_id ASC` for stable pagination.

---

## 10. Notification Requirements

1. **No SMS Notifications (v1 Scope):** The system **shall NOT** integrate an SMS gateway or send SMS OTP/confirmations.
2. **In-App & Printable Confirmation:**
   - Immediate confirmation redirect to the booking's E-Ticket view upon `CONFIRMED`.
   - Persistent `My Bookings` list showing status (`PENDING_PAYMENT`, `CONFIRMED`, `EXPIRED`, `FAILED`, `EXPIRED_PAYMENT_CONFLICT`).
   - Print/Save-as-PDF E-Ticket layout containing: BusKhujo branding, PNR, Booking Date (`Asia/Dhaka`), Operator Name, Coach Type, Route (`Origin -> Destination`), Departure/Arrival (`Asia/Dhaka`), Boarding & Dropping Point, Passenger Name & BD Phone, Seat Codes, Total Paid (`BDT`), and verification code.
3. **Real-Time UI Feedback:**
   - Live 5-minute countdown timer during checkout.
   - Explicit inline toast/banner alerts when seats are taken concurrently, hold expires, or payment fails.
4. **Future Extensibility:** Notification calls should pass through a lightweight domain event/hook boundary so Email or SMS adapters can be added post-v1 without altering booking transactions.

---

## 11. Error Handling and Failure Scenarios

| Scenario | System Behavior | HTTP Status & User Feedback |
|---|---|---|
| **Concurrent Seat Contention** | Transaction aborts cleanly; zero partial locks saved. | `409 Conflict` with `SEAT_CONFLICT` code & conflicting `seatCodes`; UI auto-refreshes seat map. |
| **Hold Expires Before Payment** | Payment completion refuses to book seats if `now > holdExpiresAt`; marks `EXPIRED`. | `409` / `410 Gone` (`HOLD_EXPIRED`); redirects user to trip seat map to re-select. |
| **Late Payment After Seat Re-Claimed** | Never overwrites new holder's `LOCKED`/`BOOKED` seat; records `EXPIRED_PAYMENT_CONFLICT` + `PAID_CONFLICT`. | `409 Conflict` (`PAYMENT_EXPIRED_CONFLICT`); displays support reference & Admin queue alert. |
| **Duplicate Payment Callback** | Transaction sees `booking.status === "CONFIRMED"` and returns existing PNR idempotently. | `200 OK` (no duplicate booking/PNR). |
| **Operator Blocks Actively Locked Seat** | Conditional update skips `LOCKED`/`BOOKED`; rejects entire block batch or reports exact conflict. | `409 Conflict` listing seats currently held or booked online. |
| **Booking Cutoff Passed During Checkout** | Hold request rejected if `now >= departureAt - cutoffMinutes`; payment after valid hold still honors active 5m lock if within `holdExpiresAt`. | `422 Unprocessable Entity` (`BOOKING_CUTOFF_PASSED`). |
| **MongoDB Transient Transaction Error** | Driver `withTransaction` retries transient commit/write-conflict errors automatically up to driver limit, then returns safe failure. | `503 Service Unavailable` (`RETRYABLE_ERROR`); UI prompts user to retry. |
| **Unauthorized / Cross-Tenant Access** | RBAC middleware verifies session & `operatorId`/`userId` ownership before any DB write. | `401 Unauthorized` (unauthenticated) or `403 Forbidden` (wrong role/owner). |
| **Invalid BD Phone / Past Date / >4 Seats** | Strict boundary validator rejects request before starting any DB transaction. | `400 Bad Request` / `422` with localized `en`/`bn` field error messages. |

---

## 12. External System Dependencies

| Dependency | Role | Current v1 Status | Notes / Constraints |
|---|---|---|---|
| **MongoDB Atlas (Replica Set)** | Primary database & ACID transactions | **Required in v1** | Local dev must also use a replica set (`--replSet rs0`) or Atlas M0 because multi-document transactions fail on standalone `mongod`. |
| **BetterAuth** | Authentication & session management | **Required in v1** | Shares MongoDB native client; mounted before `express.json()`. |
| **Vercel Hosting** | Serverless hosting for `web/` & `server/` | **Required in v1** | Uses `web/` rewrite proxy to `server/` so auth cookies stay same-origin. |
| **SSLCommerz Payment Gateway** | Bangladesh MFS/Card payments (bKash, Nagad, Cards) | **Deferred (Post-v1)** | Isolated behind `PaymentProvider` interface; v1 uses `SandboxPaymentProvider`. Live credentials & IPN validation (`val_id`) will be plugged in later. |
| **Third-Party Bus Operator APIs** | External inventory feeds | **None (Out of Scope)** | No external operator APIs assumed or integrated. |
| **SMS Gateway / Redis** | SMS alerts / Distributed cache | **None (Out of Scope)** | Not used in v1. |

---

## 13. Data Privacy and Security Requirements

1. **Authentication & Session Hygiene:**
   - Passwords hashed securely by BetterAuth; never stored or logged in plaintext.
   - Session tokens stored in `HttpOnly`, `Secure` (production), `SameSite=Lax` cookies via Next.js same-origin proxy.
2. **Authorization & Tenant Isolation:**
   - Every mutating and private read endpoint enforces server-side authentication and role checks (`PASSENGER`, `OPERATOR`, `ADMIN`).
   - Operators can access passenger manifests **only** for trips matching their own `operatorId`.
   - Public trip/seat-map endpoints (`GET /api/v1/trips/:tripId`) **shall NEVER** expose `lockedByUserId`, `bookingId`, `blockedReason` PII, or passenger phone/names.
3. **Price & Financial Integrity:**
   - Client requests **never** dictate `fareBdt` or `totalAmountBdt`; totals are derived strictly from DB seat documents.
   - Sandbox and future SSLCommerz confirmation endpoints validate `amountBdt` and `currency === "BDT"` against the persisted `payments` record.
4. **PII Minimization & Logging:**
   - Application logs **shall NOT** log passwords, session cookies, or full payment gateway secrets.
   - Passenger phone numbers and emails are restricted to the passenger, owning operator manifest (name & phone for boarding verification), and Super-Admin.
5. **Abuse Prevention:**
   - Apply rate limiting on auth endpoints, `/bookings/hold`, and payment completion endpoints to mitigate automated seat-hoarding and brute-force attacks.
   - Enforce `helmet` security headers and strict CORS allowlists on `server/`.

---

## 14. Acceptance Criteria by Major Feature

### 14.1 Authentication & Registration (`FR-001`–`FR-005`)
- **AC-1:** Given an unauthenticated visitor attempts to lock seats, the system redirects/rejects with `401` and does not create a hold.
- **AC-2:** Given a user signs up with `01712345678`, the account is created with `role: "PASSENGER"` and `phone: "+8801712345678"`.
- **AC-3:** Given a signup request includes `{ role: "ADMIN" }` or invalid phone `01112345678`, `role` is ignored/rejected and invalid phone fails validation with a localized error.

### 14.2 Bilingual EN/BN & Bangladesh Localization (`FR-006`–`FR-011`)
- **AC-4:** Switching locale between `en` and `bn` updates UI labels, standardized hub names, `৳` fare formatting, and e-ticket labels without losing search/booking state.
- **AC-5:** Scheduling a trip for `2026-12-15 23:30` `Asia/Dhaka` stores `2026-12-15T17:30:00.000Z` and returns it under search date `2026-12-15` (not `2026-12-16` UTC).

### 14.3 Operator Governance, Coach Layouts & Counter Sync (`FR-012`–`FR-026`)
- **AC-6:** A `PENDING` operator cannot create trips or appear in search until an `ADMIN` approves the operator profile.
- **AC-7:** Creating a trip from a 36-seat coach template seeds exactly 36 `AVAILABLE` records in `trip_seat_states`; later editing the coach template leaves the existing trip's layout and fares unchanged.
- **AC-8:** Attempting to counter-block a seat that is actively `LOCKED` by a passenger returns `409 Conflict` and leaves the passenger's lock intact; blocking an `AVAILABLE` seat immediately renders it unavailable on the public seat map.

### 14.4 Search, Filter & Sort (`FR-027`–`FR-030`)
- **AC-9:** Searching `Dhaka -> Cox's Bazar` for a valid `Asia/Dhaka` date returns only `SCHEDULED` trips of `APPROVED` operators before their `bookingCutoffMinutes`, accurately reflects available seat count (including expired locks), and supports filtering by Coach Type/Operator/Time Window and sorting by Departure/Fare/Seats.

### 14.5 Concurrent Seat Hold & Payment Confirmation (`FR-031`–`FR-037`, `NFR-001`–`NFR-004`)
- **AC-10:** Selecting `5` seats is rejected (`400`/`422`); selecting `1–4` `AVAILABLE` seats locks all selected seats atomically for `5` minutes.
- **AC-11:** Firing two simultaneous `POST /bookings/hold` requests for overlapping seat `B2` results in exactly one `201 Created` and one `409 Conflict`, with zero partial locks left behind.
- **AC-12:** Waiting `> 5` minutes without payment causes the seats to appear `AVAILABLE` to subsequent searches/holds, and attempting to complete payment on the expired hold fails cleanly without double-booking.
- **AC-13:** Completing Sandbox `Simulate Success` within 5 minutes transitions seats to `BOOKED`, booking to `CONFIRMED` with a unique PNR, and makes the printable E-Ticket visible in `My Bookings`; repeating the callback returns the same confirmation idempotently.

---

## 15. PRD Traceability Matrix

| PRD Section | Covered SRS Requirements |
|---|---|
| **PRD §1 (Vision, Boundaries)** | §1.1–1.3, FR-001, FR-018, FR-027, FR-035, BR-001, BR-006, §8, §10, §12 |
| **PRD §2.1 (Passenger)** | FR-001–005, FR-027–037, §6, §7, §9, §14.1, §14.4, §14.5 |
| **PRD §2.2 (Operator)** | FR-012, FR-015, FR-018–026, §5, §7.5, §14.3 |
| **PRD §2.3 (Super-Admin)** | FR-004, FR-013–017, §5, §8.2, §14.3 |
| **PRD §3 (BD Requirements)** | FR-002–003, FR-006–011, FR-033, NFR-005, §9.1 |
| **PRD §4 (Rules & Edge Cases)** | FR-024, FR-031–036, NFR-001–004, BR-003–012, §6, §7, §11 |
