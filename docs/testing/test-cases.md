# BusKhujo — Detailed Test Cases & Scenarios

**Document ID:** `BUSKHUJO-QA-TC-1.0`  
**Date:** `2026-12-02` (`Asia/Dhaka`)  
**Traceability:** [SRS.md](../requirements/SRS.md) (`FR-*`, `NFR-*`, `BR-*`, `AC-*`) | [threat-model.md](../security/threat-model.md) (`THREAT-*`) | [test-strategy.md](./test-strategy.md)

---

## 1. Unit & Bangladesh Domain Logic (`TC-001` – `TC-008`)

| ID | Trace | Scenario & Steps | Expected Result | Layer |
|---|---|---|---|---|
| **TC-001** | `FR-003` | Normalize valid BD numbers: `"01712345678"`, `"8801812345678"`, `"+8801912345678"`, `"01312345678"`. | All normalize to `"+8801XXXXXXXXX"`. | Unit |
| **TC-002** | `FR-003` | Reject invalid BD numbers: `"01112345678"` (invalid prefix `011`), `"01212345678"`, `"0171234567"` (short), `"+14155551234"` (non-BD). | Throws validation error; never persisted. | Unit |
| **TC-003** | `FR-011`, `NFR-005` | Convert `Asia/Dhaka` input `"2026-12-15"` + `"23:30"` under host `TZ=UTC` and `TZ=America/New_York`. | Produces exact UTC `2026-12-15T17:30:00.000Z` and search date window `2026-12-14T18:00:00Z`..`2026-12-15T17:59:59.999Z`. | Unit |
| **TC-004** | `BR-010` | Evaluate `isWithinBookingCutoff` at `departureAt - 30m` (`cutoff=30`) vs `departureAt - 30m - 1s`. | Returns `true` (blocked) at exactly `<= 30m`, `false` (open) at `30m + 1s`. | Unit |
| **TC-005** | `FR-010`, `BR-005` | Format integer BDT fares (`1400`, `850`) in `en` and `bn` + verify total fare calculation (`3 * 1400`). | `en`: `"৳1,400"`, `bn`: `"৳১,৪০০"`; total = `4200` with `0` platform fee. | Unit |
| **TC-006** | `NFR-003` | Sort seat codes `["D4", "A2", "A1", "B1"]` before locking. | Deterministically returns `["A1", "A2", "B1", "D4"]`. | Unit |
| **TC-007** | `FR-007` | Compare `en.json` and `bn.json` i18n dictionary keys recursively. | Exact 100% key parity; zero missing or empty Bangla translations. | Unit |
| **TC-008** | `FR-036` | Generate `1,000` PNR codes (`BK-YYMMDD-XXXX`). | Matches format regex and uses safe unambiguous character set. | Unit |

---

## 2. Authentication, RBAC & Onboarding (`TC-009` – `TC-016`)

| ID | Trace | Scenario & Steps | Expected Result | Layer |
|---|---|---|---|---|
| **TC-009** | `FR-001`, `FR-002` | Passenger registers via BetterAuth with Name, Email, Password, and `"01712345678"`. | `201/200`; user stored with `role: "PASSENGER"`, `phone: "+8801712345678"`, `HttpOnly` cookie set. | API / Integration |
| **TC-010** | `FR-004`, `THREAT-02` | Attacker signs up passing `{ role: "ADMIN" }` or `{ role: "OPERATOR" }` in payload. | Server ignores/rejects client `role`; created user has `role: "PASSENGER"`. | Security / API |
| **TC-011** | `FR-001` | Unauthenticated user calls `POST /api/v1/bookings/hold` or visits `/checkout/...`. | API returns `401 Unauthorized`; UI redirects to `/auth/login?redirect=...`. | API / E2E |
| **TC-012** | `FR-012`, `FR-015` | Passenger submits Operator Application -> profile created as `PENDING`; tries `POST /api/v1/operator/coaches`. | Application saved (`PENDING`); coach creation rejected with `403 Forbidden`. | API |
| **TC-013** | `FR-013` | `ADMIN` approves `PENDING` operator via `PATCH /api/v1/admin/operators/:id/approve`. | Transaction sets `approvalStatus: "APPROVED"`, promotes owner `role: "OPERATOR"`, writes `audit_logs`. | Integration |
| **TC-014** | `FR-014` | `ADMIN` creates an operator directly from Admin Portal. | Operator & owner created with `APPROVED` status; immediately able to publish schedules. | E2E / API |
| **TC-015** | `FR-015`, `THREAT-09` | `ADMIN` suspends an `APPROVED` operator; operator immediately attempts `POST /api/v1/operator/trips` with old session. | Existing trips hidden from search; mutation rejected `403`; suspended user sessions invalidated. | Security / API |
| **TC-016** | `FR-021`, `THREAT-02` | `APPROVED` Operator A calls `GET /operator/trips/:opBTripId/manifest` or `PATCH /operator/trips/:opBTripId/seats/block`. | Rejected with `403` / `404`; Operator B data completely untouched. | Security / API |

---

## 3. Fleet, Routes, Trips & Search (`TC-017` – `TC-026`)

| ID | Trace | Scenario & Steps | Expected Result | Layer |
|---|---|---|---|---|
| **TC-017** | `FR-018` | Operator creates `2x2` (36 seats) and `SLEEPER_2x1` (2-deck, 30 seats) layouts and registers buses. | Stored in `bus_seat_layouts` and `buses`; zero availability fields on `buses`. | API |
| **TC-018** | `FR-019`, `BR-008`, `BR-009` | Operator schedules trip with `origin === destination` or `arrivalAt <= departureAt`. | Rejected with `400/422` validation error; no trip or seats created. | API |
| **TC-019** | `FR-020` | Operator publishes trip from 36-seat coach; then edits coach template to 40 seats. | Trip creation seeds `36` `AVAILABLE` docs in `trip_seat_inventory`; editing template later leaves existing trip at `36` seats. | Integration / DB |
| **TC-020** | Per-Trip Isolation | Same Bus #1 is assigned to Trip X (Dec 10) and Trip Y (Dec 11). Passenger books `A1` on Trip X. | Trip X `A1` is `BOOKED`; Trip Y `A1` remains `AVAILABLE`. | Integration / DB |
| **TC-021** | `FR-027`, `FR-028` | Search `Dhaka -> Cox's Bazar` for past `Asia/Dhaka` date, vs. today with trip inside `bookingCutoffMinutes`. | Past date rejected (`400`); cutoff-passed trip excluded from results; `PENDING` operator trips excluded. | API |
| **TC-022** | `FR-029` | Trip has `36` seats: `2` `BOOKED`, `1` active `LOCKED`, `1` expired `LOCKED` (`lockExpiresAt < now`), `2` `BLOCKED`. | Search & trip API report `31` available seats (`36 - 2 - 1 - 2`); expired lock counted as `AVAILABLE`. | Integration |
| **TC-023** | `FR-030` | Apply filters (`coachType=SLEEPER`, `window=NIGHT`) and sort (`fare_asc`, `seats_desc`). | Results strictly match filters and sort deterministically with tie-breaker. | API / E2E |
| **TC-024** | `FR-009` | Operator omits optional Bangla `nameBn` on boarding point `"Fakirapool"` and switches UI to `bn`. | UI renders Bangla static labels and falls back cleanly to `"Fakirapool"` without blank text or `undefined`. | Component / E2E |
| **TC-025** | `FR-031`, `BR-003` | In `SeatMapGrid`, user selects `A1, A2, B1, B2` then taps `C1` (5th seat). | 5th seat tap blocked; UI toast informs max 4 seats allowed; API also rejects `5` seats with `400`. | Component / API |
| **TC-026** | `FR-033` | Passenger submits `POST /bookings/hold` with forged `totalAmountBdt: 10` for 2x `৳1,400` seats. | Client price ignored/rejected (`.strict()`); server computes `totalAmountBdt: 2800`, `serviceFeeBdt: 0`. | Security / API |

---

## 4. Critical Concurrency, Expiry, Payment & Sync Scenarios (`TC-027` – `TC-042`)

### 4.1 Concurrency & Race Conditions

| ID | Trace | Scenario & Steps | Expected Result | Layer |
|---|---|---|---|---|
| **TC-027** | `NFR-002` | Passenger requests `["A1", "A2"]` where `A1` is `AVAILABLE` and `A2` is `BOOKED`. | Transaction rolls back completely; `A1` remains `AVAILABLE` (no partial lock); returns `409 Conflict` naming `A2`. | DB Transaction |
| **TC-028** | **CRITICAL** (`NFR-001`) | **Two passengers attempting to book the same seat:** Passenger 1 and Passenger 2 fire simultaneous `POST /bookings/hold` requests for `["B2"]` (and burst test of `20` parallel callers). | Exactly **1** request returns `201 Created` (`LOCKED`); all others return `409 SEAT_CONFLICT`. Exactly 1 active claim row exists in `booking_passengers`. | Concurrency / API |
| **TC-029** | **CRITICAL** (`NFR-003`) | Two passengers concurrently request overlapping reverse-ordered seats: User 1 sends `["C2", "C1"]`, User 2 sends `["C1", "C3"]`. | Both sort `seatCodes` ascending before locking (`C1` first) -> zero deadlock; 1 wins cleanly, 1 gets `409`. | Concurrency / DB |
| **TC-030** | **CRITICAL** (`NFR-001`) | **E2E Two-Browser Race:** Browser A and Browser B open same trip seat map; both select `D1` and click `Proceed` concurrently. | Browser A advances to Checkout with 5m timer; Browser B sees `Seat D1 was just taken` banner and refreshed `SeatMapGrid` showing `D1` locked. | E2E (Playwright) |

### 4.2 Hold Expiration During Checkout

| ID | Trace | Scenario & Steps | Expected Result | Layer |
|---|---|---|---|---|
| **TC-031** | **CRITICAL** (`BR-004`) | **Seat holds expiring during checkout (UI + Server):** Passenger locks `A3`, waits until `holdExpiresAt` passes (`> 5m` via test clock/short TTL config), then attempts `Simulate Success`. | Countdown hits `00:00` disabling Pay button; direct API payment call returns `409/410 HOLD_EXPIRED`; booking marked `EXPIRED`, `isActiveSeatClaim` -> `false`. | API / E2E |
| **TC-032** | `NFR-006` | Passenger 1's lock on `A3` expired `2` seconds ago (never explicitly cleaned by cron). Passenger 2 calls `POST /bookings/hold` for `["A3"]`. | Lazy expiry allows Passenger 2 to acquire `A3` atomically; Passenger 1's stale booking becomes `EXPIRED` (`isActiveSeatClaim: false`); Passenger 2's active claim succeeds (`201`). | DB Transaction |
| **TC-033** | `BR-012` | Same Passenger 1 holds `A1, A2` (`PENDING_PAYMENT`), goes back, selects `B1, B2`, and initiates new hold on same trip. | Prior unpaid hold on `A1, A2` is atomically released back to `AVAILABLE` and marked `EXPIRED` before locking `B1, B2`. | Integration |

### 4.3 Payment Success, Failure, Confirmation Failure & Duplicate Callbacks

| ID | Trace | Scenario & Steps | Expected Result | Layer |
|---|---|---|---|---|
| **TC-034** | `FR-035`, `FR-036` | Passenger clicks `Simulate Payment Failure` or `Cancel` on Sandbox page within 5m. | `payment.status -> FAILED`, `booking.status -> FAILED`, `isActiveSeatClaim -> false`, seats atomically return to `AVAILABLE`. | API / E2E |
| **TC-035** | **CRITICAL** (`THREAT-05`) | **Payment succeeding while booking confirmation request fails:** Simulate gateway capturing/approving payment, then inject transient DB/network failure during confirmation request, followed by client/IPN retry within hold window. | Retry safely succeeds idempotently (`CONFIRMED` + `PAID`) if within hold; if hold expired and seat was reclaimed before retry, records `EXPIRED_PAYMENT_CONFLICT` + `PAID_CONFLICT` + `PENDING` `refunds` doc—**zero double-booking**. | Integration / Fault Injection |
| **TC-036** | **CRITICAL** (`SRS §6.3`) | **Late payment callback after seat reclaimed:** Hold expires -> Passenger 2 books seat `B1` -> late payment callback arrives for Passenger 1's expired `transactionRef`. | Passenger 2's `BOOKED` seat is untouched; Passenger 1's booking becomes `EXPIRED_PAYMENT_CONFLICT`, payment `PAID_CONFLICT`, `refunds` (`PENDING`) created, `audit_logs` flagged for Admin. | DB Transaction |
| **TC-037** | **CRITICAL** (`NFR-004`) | **Duplicate payment callbacks:** Fire two simultaneous (and one delayed) `POST /payments/.../complete` callbacks for the same `transactionRef`. | First confirms (`CONFIRMED` + 1 PNR); concurrent/subsequent calls return existing `CONFIRMED` PNR idempotently (`200 OK`); only 1 `PAID` doc exists (partial unique index enforced). | Concurrency / API |

### 4.4 Operator Inventory Synchronization

| ID | Trace | Scenario & Steps | Expected Result | Layer |
|---|---|---|---|---|
| **TC-038** | **CRITICAL** (`FR-023`, `FR-024`) | **Operator inventory sync failure (online lock contention):** Passenger holds `C1` (`LOCKED`); Operator attempts to Counter-Block `["C1", "C2"]`. | Transaction rejects with `409 Conflict` identifying `C1`; neither `C1` nor `C2` is blocked (atomic); UI refreshes showing `C1` in online hold. | Concurrency / API / E2E |
| **TC-039** | **CRITICAL** (`FR-024`) | **Operator inventory sync failure (DB write/network outage):** Inject DB transient error during `COUNTER_SEAT_SYNC` for `["D1", "D2"]`. | Transaction rolls back; seat states remain unchanged; UI displays retryable error banner without showing false `BLOCKED` state. | Fault Injection / E2E |

### 4.5 Cancellation & Refund Processing

| ID | Trace | Scenario & Steps | Expected Result | Layer |
|---|---|---|---|---|
| **TC-040** | `BR-006`, `SRS §8` | Passenger with `CONFIRMED` ticket views `/tickets/:id` and `/dashboard` (and probes `DELETE /bookings/:id` or `/cancel`). | No cancel/modify button in UI; non-cancellable notice displayed; any direct API cancel probe returns `404`/`405`/`403`. | E2E / API |
| **TC-041** | **CRITICAL** (`SRS §8.4`, `OQ-004`) | **Operator trip cancellation (zero confirmed bookings):** Operator cancels a `SCHEDULED` trip with `0` `CONFIRMED` bookings. | Trip status transitions to `CANCELLED_BY_OPERATOR`; active unpaid holds expire cleanly; trip removed from passenger search; `audit_logs` updated. | Integration / API |
| **TC-042** | **CRITICAL** (`OQ-004`, `SRS §8.2`) | **Trip cancellation & refund processing (with confirmed bookings / conflict refund):** (a) In v1, Operator cancels trip with `CONFIRMED` bookings -> triggers explicit warning & flags bookings for offline/Admin resolution; (b) Admin inspects `EXPIRED_PAYMENT_CONFLICT` `PENDING` refund in `refunds` and marks resolution (`COMPLETED` + ref + notes). *(Post-v1 automated SSLCommerz refund API transitions tagged `Post-v1`.)* | (a) Trip hidden from new sales, existing PNR preserved for audit; (b) `refunds` status updates atomically with `audit_logs` trail (`REFUND_PROCESSED`). | Integration / E2E |

---

## 5. Security, Performance, Accessibility & Responsive Tests (`TC-043` – `TC-056`)

| ID | Trace | Scenario & Steps | Expected Result | Layer |
|---|---|---|---|---|
| **TC-043** | `THREAT-07` | Send NoSQL injection payload `{ "email": { "$ne": null } }` to login and `?coachType[$gt]=` to search. | Strict boundary validator rejects non-string inputs with `400`; zero unintended query execution. | Security / API |
| **TC-044** | `THREAT-08` | Unauthenticated user calls `GET /api/v1/trips/:tripId` on a trip with locked, booked, and counter-blocked seats. | Response contains seat status (`LOCKED`/`BOOKED`/`BLOCKED`) and fare only; zero `userId`, `bookingId`, `phone`, or `email`. | Security / API |
| **TC-045** | `THREAT-01` | Open `/auth/login?redirect=https://evil.example` and sign in. | Redirects safely to `/` (or `/dashboard`), blocking external domain redirect. | Security / E2E |
| **TC-046** | `THREAT-05` | Boot `server/` with `APP_ENV=production` and `PAYMENT_PROVIDER=SANDBOX` (without explicit test override). | Startup guard fails closed or blocks sandbox payment routes (`403`/`503`). | Security / Integration |
| **TC-047** | `THREAT-06` | Rapid-fire `25` `POST /bookings/hold` requests from 1 user across trips (`OQ-006` cap = `2`). | Exceeding cap rejected with `429` / `422` (`MAX_PENDING_HOLDS_REACHED`); rate limiter triggers cleanly. | Security / API |
| **TC-048** | `NFR-009` | Run `k6` load profile (`50` VUs searching trips & reading seat maps + `15` concurrent hold bursts for 2 minutes on Staging). | Search/seat-map p95 `< 500ms`, hold p95 `< 800ms`, error rate (excluding expected `409` seat conflicts) `< 1%`, zero connection exhaustion. | Performance / Load |
| **TC-049** | `DESIGN_SYSTEM` | Render Homepage, Search, Seat Map (`2x2` & `SLEEPER_2x1`), Checkout, and E-Ticket at `360x800` (Mobile Chrome & Safari WebKit) in `en` and `bn`. | Zero horizontal page overflow (`scrollWidth <= clientWidth`), seat tap targets `>= 44x44px`, Bangla `Hind Siliguri` text unclipped, sticky bottom bar visible. | Cross-Browser / E2E |
| **TC-050** | `DESIGN_SYSTEM` | Render E-Ticket (`/tickets/:id`) and trigger print layout (`emulateMedia({ media: 'print' })`) across Chromium & Firefox. | Navigation/buttons hidden; PNR, `Asia/Dhaka` times, boarding counter, and BDT fare fit cleanly on single print page. | Cross-Browser / E2E |
| **TC-051** | `DESIGN_SYSTEM §4.3` | Verify `SeatMapGrid` keyboard navigation and color+icon distinction (`Available`, `Selected ✓`, `Locked ⏱`, `Booked`, `Blocked ⊘`). | All available seats reachable via keyboard (`Tab`/`Enter`/`Space`); `aria-label` announces seat code + status + BDT fare in active locale. | Component / A11y |
