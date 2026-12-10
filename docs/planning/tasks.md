# BusKhujo — Detailed Implementation Task Breakdown

**Document ID:** `BUSKHUJO-PLAN-TASKS-1.0`  
**Date:** `2026-12-02` (`Asia/Dhaka`)  
**Roadmap Reference:** [roadmap.md](./roadmap.md) | **QA Reference:** [test-cases.md](../testing/test-cases.md)  
**Rule:** Execute tasks strictly in dependency order; each task must pass its Testing Requirements before moving forward.

## Progress Tracker
- [x] `TASK-001` — Initialize Git Repository & Root Baseline *(Completed: commit `200c75a`)*
- [x] `TASK-002` — Scaffold `server/` Express ESM Core & Config *(Completed: zero-Zod core + base `web/` folder initialized)*
- [x] `TASK-003` — Implement MongoDB Client, Migration Runner & BD Seeders *(Completed: `2026-12-05`)*
- [x] `TASK-004` — Implement Bangladesh Domain & Security Utilities *(Completed: `2026-12-05`)*
- [x] `TASK-005` — Configure BetterAuth + RBAC Middlewares *(Completed: `2026-12-06`)*
- [x] `TASK-006` — Scaffold `web/` Next.js App, Proxy, Design System & EN/BN i18n *(Completed: `2026-12-03`)*
- [x] `TASK-007` — Build Frontend Auth Pages & Operator Application Flow *(Completed: `2026-12-06`)*
- [x] `TASK-008` — Backend Locations & Operator Onboarding/Approval APIs *(Completed: `2026-12-07`)*
- [x] `TASK-009` — Backend Operator Fleet, Layouts, Routes & Stops APIs *(Completed: `2026-12-07`)*
- [x] `TASK-010` — Backend Trip Scheduling & Pre-Seeded Per-Trip Seat Inventory *(Completed: `2026-12-07`)*
- [x] `TASK-011` — Frontend Admin Onboarding Portal (`/admin/operators`, `/admin/locations`) *(Completed: `2026-12-07`)*
- [x] `TASK-012` — Frontend Operator Supply Portal (`/operator/fleet`, `/routes`, `/trips`) *(Completed: `2026-12-07`)*
- [x] `TASK-013` — Backend Public Trip Search, Filter, Sort & Live Seat Map API *(Completed: `2026-12-07`)*
- [x] `TASK-014` — Backend Atomic `HOLD_SEATS` Transaction & `My Bookings` APIs *(Completed: `2026-12-07`)*
- [ ] `TASK-015` — Backend `PaymentProvider` Abstraction, Sandbox & Idempotent `CONFIRM_PAYMENT` *(Scaffolded `2026-12-07` — awaiting manual SSLCommerz implementation)*
- [x] `TASK-016` — Frontend Search Home, Results, Filters & Sort (`/`, `/search`) *(Completed: `2026-12-07`)*
- [x] `TASK-017` — Frontend Trip Details, `SeatMapGrid` & Auth-Preserving Flow (`/trips/[tripId]`) *(Completed: `2026-12-07`)*
- [x] `TASK-018` — Frontend Checkout, Pay UI, Digital E-Ticket & `My Bookings` *(Frontend completed `2026-12-07` — live pay redirect awaits manual SSLCommerz wiring)*
- [x] `TASK-019` — Backend & Frontend Operator Counter Seat Sync & Manifest *(Completed: `2026-12-10`)*
- [x] `TASK-020` — Backend & Frontend Operator Revenue Overview (`/operator/revenue`) *(Completed: `2026-12-10`)*
- [x] `TASK-021` — Backend & Frontend Admin Oversight, Conflict Queue, Users & Analytics *(Completed: `2026-12-10`)*
- [x] `TASK-022` — Full Security, Concurrency & Cross-Browser Responsive Verification *(Local audit, 50-way concurrency & Chromium E2E passed `2026-12-10`; staging k6 & Firefox/WebKit installs noted in verification report)*
- [ ] `TASK-023` — Vercel Deployment Setup & Production Runbook
- [ ] `TASK-024`–`TASK-026` — Post-MVP Extensions (`M6`)

---

## Milestone M0: Repository & Baseline Setup

### ✅ `TASK-001` — Initialize Git Repository & Root Baseline
- **Status:** ✅ Done (`2026-12-03`)
- **Priority / Milestone:** `P0` / `M0`
- **Description:** Initialize Git (`git init`), create root `.gitignore` (excluding `node_modules`, `.env*`, `.next`, test artifacts) and root `README.md`, and commit the approved `docs/` specification baseline.
- **Dependencies:** None
- **Expected Deliverables:** `.git/`, `.gitignore`, `README.md`, initial baseline commit.
- **Acceptance Criteria:** `git status` is clean; `docs/` baseline tracked; `.env*` patterns ignored.
- **Testing Requirements:** Verify `git log -n 1` and `.gitignore` matches `.env` test files.

---

## Milestone M1: Foundation, Database Setup & Authentication

### ✅ `TASK-002` — Scaffold `server/` Express ESM Core & Config
- **Status:** ✅ Done (`2026-12-03`) — *Updated: zero Zod; also created base `web/` Next.js scaffold*
- **Priority / Milestone:** `P0` / `M1`
- **Description:** Initialize `server/package.json` (`"type": "module"`, plain JS), install core deps (`express`, `mongodb`, `better-auth`, `helmet`, `cors`, `express-rate-limit`, `dotenv` — **no `zod`**), create `config/env.js` (fail-fast plain-JS env validator + `SANDBOX` prod guard), `vercel.json`, `api/index.js`, `src/app.js`, `src/index.js`, `middlewares/errorHandler.js`, and `GET /api/v1/health`, plus base `web/` Next.js app folder (`package.json`, `next.config.mjs` proxy, placeholder homepage).
- **Dependencies:** `TASK-001`
- **Expected Deliverables:** `server/` skeleton booting locally and exporting Express app for Vercel.
- **Acceptance Criteria:** Server starts cleanly; missing `BETTER_AUTH_SECRET` fails fast; `/api/v1/health` returns `{ ok: true, timezone: "Asia/Dhaka" }`.
- **Testing Requirements:** Unit/API tests for `env.js` fail-closed guards (`TC-046`), `errorHandler` sanitization, and `/api/v1/health`.

### ✅ `TASK-003` — Implement MongoDB Client, Migration Runner & BD Seeders
- **Status:** ✅ Done (`2026-12-05`)
- **Priority / Milestone:** `P0` / `M1`
- **Description:** Implement globally cached `MongoClient` + `withTransaction` retry helper (`src/db/client.js`), idempotent migration runner (`001_core_indexes_and_validators.js` creating all unique/partial-unique/query indexes and `$jsonSchema` validators from `DATA_DICTIONARY.md`), plus `seedLocations.js` (BD hubs EN/BN) and `seedAdmin.js`.
- **Dependencies:** `TASK-002`
- **Expected Deliverables:** `server/src/db/client.js`, `migrations/runner.js`, `migrations/001_core_indexes_and_validators.js`, `seeds/seedLocations.js`, `seeds/seedAdmin.js`.
- **Acceptance Criteria:** Running migrations twice is idempotent; partial unique indexes (`isActiveSeatClaim: true`, `pnrCode`, `PAID/PAID_CONFLICT`) exist; BD hubs seeded with `nameEn`/`nameBn`.
- **Testing Requirements:** Integration test on `MongoMemoryReplSet` verifying index creation, `$jsonSchema` rejection on bad data, and idempotent re-runs.

### ✅ `TASK-004` — Implement Bangladesh Domain & Security Utilities
- **Status:** ✅ Done (`2026-12-05`)
- **Priority / Milestone:** `P0` / `M1`
- **Description:** Implement `utils/phone.js` (`+8801[3-9]XXXXXXXX` validation/normalizer), `utils/dhakaTime.js` (`Asia/Dhaka` date-window & cutoff math), `utils/pnr.js`, `utils/audit.js` (`audit_logs` writer), and `middlewares/validate.js` (strict allowlisted plain-JS parser stripping NoSQL operators).
- **Dependencies:** `TASK-002`
- **Expected Deliverables:** `server/src/utils/*`, `server/src/middlewares/validate.js`.
- **Acceptance Criteria:** All date calculations produce identical UTC outputs regardless of `process.env.TZ`; invalid BD prefixes (`011`, `012`) rejected.
- **Testing Requirements:** Pass `TC-001`, `TC-002`, `TC-003`, `TC-004`, `TC-006`, `TC-008`, `TC-043`.

### ✅ `TASK-005` — Configure BetterAuth + RBAC Middlewares
- **Status:** ✅ Done (`2026-12-06`)
- **Priority / Milestone:** `P0` / `M1`
- **Description:** Configure BetterAuth with shared `mongodbAdapter(db)`, `additionalFields` (`phone`, `role` with `input: false`, `preferredLocale`, `status`), mount `toNodeHandler(auth)` **before** `express.json()`, and build `requireAuth`, `requireRole`, and `requireApprovedOperator` middlewares + user profile endpoint.
- **Dependencies:** `TASK-003`, `TASK-004`
- **Expected Deliverables:** `server/src/auth/betterAuth.js`, `server/src/middlewares/auth.js`, profile update endpoint.
- **Acceptance Criteria:** Public signup creates `PASSENGER` only; client-injected `role: "ADMIN"` is ignored; `SUSPENDED` users rejected; cookies set `HttpOnly`/`SameSite=Lax`.
- **Testing Requirements:** Pass `TC-009`, `TC-010`, `TC-011` (`Supertest` + `MongoMemoryReplSet`).

### ✅ `TASK-006` — Scaffold `web/` Next.js App, Proxy, Design System & EN/BN i18n
- **Status:** ✅ Done (`2026-12-03`)
- **Priority / Milestone:** `P0` / `M1`
- **Description:** Initialize `web/` (Next.js App Router, plain JS, Tailwind CSS, `shadcn/ui` with `tsx: false`), configure `next.config.mjs` rewrites (`/api/auth/*`, `/api/v1/*` -> `SERVER_URL`), add Google Fonts (`Plus Jakarta Sans`, `Inter`, `Hind Siliguri`, `JetBrains Mono`), color tokens from `DESIGN_SYSTEM.md`, `en.json`/`bn.json` dictionaries, `LocaleSwitcher`, `BdtPrice`, `DhakaDateTime`, `BdPhoneInput`, and responsive Navbar/Shell.
- **Dependencies:** `TASK-001`
- **Expected Deliverables:** `web/` foundation, base UI components, i18n provider, layout shell.
- **Acceptance Criteria:** `npm run build` succeeds; toggling `EN | বাং` updates UI labels and BDT numerals; zero secrets in `web/`.
- **Testing Requirements:** Pass `TC-005`, `TC-007` + component tests for `BdPhoneInput` & `LocaleSwitcher`.

### ✅ `TASK-007` — Build Frontend Auth Pages & Operator Application Flow
- **Status:** ✅ Done (`2026-12-06`)
- **Priority / Milestone:** `P0` / `M1`
- **Description:** Implement `/auth/login` (with open-redirect-safe `?redirect=` handling), `/auth/register` (with `BdPhoneInput`), and `/auth/apply-operator` UI wired to `POST /api/v1/operators/apply` (see `TASK-008`).
- **Dependencies:** `TASK-005`, `TASK-006`
- **Expected Deliverables:** Auth pages + `authClient.js` + `apiClient.js`.
- **Acceptance Criteria:** Unauthenticated redirect preserves target URL; external `?redirect=https://...` blocked back to `/`; registration normalizes BD phone.
- **Testing Requirements:** Pass `TC-045` + component/E2E auth smoke tests.

---

## Milestone M2: Admin Governance & Operator Inventory Supply (End-to-End Supply)

### ✅ `TASK-008` — Backend Locations & Operator Onboarding/Approval APIs
- **Status:** ✅ Done (`2026-12-07`)
- **Priority / Milestone:** `P0` / `M2`
- **Description:** Build `modules/locations/` (public active list, Admin CRUD) and `modules/operators/` (passenger application -> `PENDING`, Admin approve/suspend with role promotion + session check + `audit_logs`, Admin direct create operator).
- **Dependencies:** `TASK-005`
- **Expected Deliverables:** `locations` and `operators` Express routes, services, and strict plain-JS validators.
- **Acceptance Criteria:** `PENDING` operators blocked (`403`) from supply routes; Admin approval atomically sets `APPROVED` + `role: "OPERATOR"` + audit entry.
- **Testing Requirements:** Pass `TC-012`, `TC-013`, `TC-014`, `TC-015`.

### ✅ `TASK-009` — Backend Operator Fleet, Layouts, Routes & Stops APIs
- **Status:** ✅ Done (`2026-12-07`)
- **Priority / Milestone:** `P0` / `M2`
- **Description:** Implement `modules/fleet/` (`bus_seat_layouts` builder/presets `2x2`, `2x1`, `SLEEPER_2x1` + `buses` CRUD) and `modules/routes/` (`routes` with distinct hubs + ordered `route_stops` CRUD), strictly scoped by `req.operator._id`.
- **Dependencies:** `TASK-008`
- **Expected Deliverables:** `fleet` and `routes` Express modules.
- **Acceptance Criteria:** Operator A cannot read/mutate Operator B resources; `originLocationId === destinationLocationId` rejected; `stopOrder` unique per route.
- **Testing Requirements:** Pass `TC-016`, `TC-017`, `TC-018` (`Supertest`).

### ✅ `TASK-010` — Backend Trip Scheduling & Pre-Seeded Per-Trip Seat Inventory
- **Status:** ✅ Done (`2026-12-07`)
- **Priority / Milestone:** `P0` / `M2`
- **Description:** Implement `POST /api/v1/operator/trips` and trip list/cancel endpoints inside `session.withTransaction`: copies immutable `seatLayoutSnapshot`, bulk-inserts `trip_seat_inventory` rows (`AVAILABLE`), validates `arrivalAt > departureAt` in `Asia/Dhaka`, and writes `audit_logs`.
- **Dependencies:** `TASK-009`
- **Expected Deliverables:** `modules/trips/tripWrite.service.js` and operator trip routes.
- **Acceptance Criteria:** Creating a 36-seat trip creates 36 isolated `trip_seat_inventory` docs; editing coach template later does not alter existing trip; same bus on two trips keeps independent seat states.
- **Testing Requirements:** Pass `TC-019`, `TC-020`, `TC-041`.

### ✅ `TASK-011` — Frontend Admin Onboarding Portal (`/admin/operators`, `/admin/locations`)
- **Status:** ✅ Done (`2026-12-07`)
- **Priority / Milestone:** `P0` / `M2`
- **Description:** Build Admin layout/sidebar, Operator verification queue (`Pending`/`Approved`/`Suspended` tabs + Approve/Suspend + Direct Create Operator modal), and Bangladesh Hub Catalog manager (`/admin/locations`).
- **Dependencies:** `TASK-006`, `TASK-008`
- **Expected Deliverables:** Admin shell + `/admin/operators` + `/admin/locations` pages.
- **Acceptance Criteria:** Admin can approve a `PENDING` operator or create one directly; new locations appear immediately in search dropdowns.
- **Testing Requirements:** Playwright E2E onboarding test + responsive check.

### ✅ `TASK-012` — Frontend Operator Supply Portal (`/operator/fleet`, `/routes`, `/trips`)
- **Status:** ✅ Done (`2026-12-07`)
- **Priority / Milestone:** `P0` / `M2`
- **Description:** Build Operator shell (with `PENDING` / `SUSPENDED` status gate banner), Fleet & Seat Layout Builder (`2x2`, `2x1`, `SLEEPER_2x1` live preview), Route & Ordered Stop Builder, and Trip Scheduler (`Asia/Dhaka` inputs, base BDT fare, configurable `bookingCutoffMinutes`).
- **Dependencies:** `TASK-006`, `TASK-009`, `TASK-010`
- **Expected Deliverables:** `/operator`, `/operator/fleet`, `/operator/routes`, `/operator/trips`.
- **Acceptance Criteria:** Approved operator can create layout -> bus -> route/stops -> publish trip in both `en` and `bn`; `PENDING` operator sees locked gate banner.
- **Testing Requirements:** Component tests for Layout preview + E2E Operator trip creation test.

---

## Milestone M3: End-to-End Passenger Booking & Payment MVP

### ✅ `TASK-013` — Backend Public Trip Search, Filter, Sort & Live Seat Map API
- **Status:** ✅ Done (`2026-12-07`)
- **Priority / Milestone:** `P0` / `M3`
- **Description:** Implement `GET /api/v1/trips/search` (Origin, Destination, `Asia/Dhaka` 24h date window, `APPROVED` operator filter, cutoff filter, Coach/Operator/TimeWindow filters, deterministic sort, real-time available seat count accounting for lazy lock expiry) and `GET /api/v1/trips/:tripId` (sanitized DTO projection hiding all user/booking PII).
- **Dependencies:** `TASK-010`
- **Expected Deliverables:** `modules/trips/tripSearch.service.js` and public trip routes.
- **Acceptance Criteria:** Past `Asia/Dhaka` dates rejected; cutoff-passed trips excluded; expired `LOCKED` seats counted as `AVAILABLE`; zero PII returned in public seat map.
- **Testing Requirements:** Pass `TC-021`, `TC-022`, `TC-023`, `TC-044`.

### ✅ `TASK-014` — Backend Atomic `HOLD_SEATS` Transaction & `My Bookings` APIs
- **Status:** ✅ Done (`2026-12-07`)
- **Priority / Milestone:** `P0` / `M3`
- **Description:** Implement `POST /api/v1/bookings/hold` (`1..4` seats, sorted `seatCodes`, `withTransaction`, lazy lock reclamation updating stale `isActiveSeatClaim: false`, `BR-012` same-trip anti-hoarding, `OQ-006` global pending hold cap, server-computed BDT fare with `0` fee, 5-min `holdExpiresAt`, `tripSnapshot`) + `GET /api/v1/bookings/my` and `GET /api/v1/bookings/:id` (strict owner check).
- **Dependencies:** `TASK-013`
- **Expected Deliverables:** `modules/bookings/` service, routes, and strict plain-JS validators.
- **Acceptance Criteria:** Partial conflict rolls back cleanly (`409`); parallel requests for same seat yield exactly 1 winner; client-tampered prices ignored/rejected; non-owner `GET` returns `403`.
- **Testing Requirements:** Pass `TC-025`, `TC-026`, `TC-027`, `TC-028`, `TC-029`, `TC-032`, `TC-033`, `TC-047`.

### 🚧 `TASK-015` — Backend `PaymentProvider` Abstraction & SSLCommerz Integration
- **Status:** 🚧 Scaffolded (`2026-12-07` — stub files created in `server/src/modules/payments/` with `TODO(MANUAL-SSLCOMMERZ)` comments; awaiting manual SSLCommerz implementation)
- **Priority / Milestone:** `P0` / `M3`
- **Description:** Payment gateway adapter contract, SSLCommerz provider stub, IPN/callback route stubs (`501 SSLCOMMERZ_NOT_IMPLEMENTED`), and confirmation transaction documentation ready for manual SSLCommerz wiring.
- **Dependencies:** `TASK-014`
- **Expected Deliverables:** `modules/payments/` scaffold (`paymentProvider.js`, `sslcommerz.provider.js`, `paymentConfirm.service.js`, `payments.routes.js`).
- **Acceptance Criteria:** Routes return `501 SSLCOMMERZ_NOT_IMPLEMENTED` safely until manual SSLCommerz integration is completed.
- **Testing Requirements:** Full confirmation/conflict tests (`TC-034`–`TC-037`, `TC-046`) to run once manual SSLCommerz wiring is completed.

### ✅ `TASK-016` — Frontend Search Home, Results, Filters & Sort (`/`, `/search`)
- **Status:** ✅ Done (`2026-12-07`)
- **Priority / Milestone:** `P0` / `M3`
- **Description:** Build mobile-first Homepage (`RouteSearchForm` with BD hub combobox, swap button, `Asia/Dhaka` date quick-picks, popular routes) and `/search` (bottom `Sheet` filters on mobile, left sidebar on desktop, `TripSummaryCard` list, empty/error states).
- **Dependencies:** `TASK-006`, `TASK-013`
- **Expected Deliverables:** `/`, `/search`, `RouteSearchForm`, `TripSummaryCard`.
- **Acceptance Criteria:** Bilingual `EN`/`BN` search works; zero horizontal overflow on `360px`; sold-out and empty-date states clear.
- **Testing Requirements:** Component tests + Playwright search/filter/sort flow.

### ✅ `TASK-017` — Frontend Trip Details, `SeatMapGrid` & Auth-Preserving Flow (`/trips/[tripId]`)
- **Status:** ✅ Done (`2026-12-07`)
- **Priority / Milestone:** `P0` / `M3`
- **Description:** Build `SeatMapGrid` (right-hand-drive BD orientation, `2x2`/`2x1`/`Sleeper` Lower/Upper deck tabs, color+shape legend, 4-seat cap, sticky mobile bar), Stops & Policy tab, Passenger Info + Stop selector step (`POST /bookings/hold`), and auth redirect preserving `?seats=`.
- **Dependencies:** `TASK-007`, `TASK-014`, `TASK-016`
- **Expected Deliverables:** `/trips/[tripId]`, `SeatMapGrid`, `SeatCell`, `PassengerStepForm`.
- **Acceptance Criteria:** 5th seat tap blocked; unauthenticated `Continue` returns after login with seats preserved; `409 SEAT_CONFLICT` refreshes grid highlighting taken seat.
- **Testing Requirements:** Pass `TC-024`, `TC-025`, `TC-030`, `TC-051`.

### ✅ `TASK-018` — Frontend Checkout, Pay UI, Digital E-Ticket & `My Bookings`
- **Status:** ✅ Done (Frontend UI `2026-12-07`; SSLCommerz gateway execution deferred to manual `TASK-015` wiring)
- **Priority / Milestone:** `P0` / `M3`
- **Description:** Build `/checkout/[bookingId]` (`HoldCountdownBanner`, `BDT` 0-fee summary, explicit non-cancellable checkbox), `/checkout/[bookingId]/pay` (frontend SSLCommerz gateway screen with `TODO(MANUAL-SSLCOMMERZ)` comments), `/tickets/[bookingId]` (`DigitalTicketCard` with `@media print` single-page layout + verification code), and `/dashboard` (`My Bookings` tabs + active hold resume + profile/locale).
- **Dependencies:** `TASK-015`, `TASK-017`
- **Expected Deliverables:** Checkout, Pay UI, E-Ticket, and Passenger Dashboard pages.
- **Acceptance Criteria:** Timer hitting `00:00` blocks payment and offers re-select; printable E-Ticket layout works cleanly; self-cancellation absent (`BR-006`).
- **Testing Requirements:** Pass `TC-031`, `TC-040`, `TC-050` component checks + Playwright E2E once `TASK-015` is wired.

---

## Milestone M4: Operator Operations, Counter Sync & Admin Oversight

### ✅ `TASK-019` — Backend & Frontend Operator Counter Seat Sync & Manifest
- **Status:** ✅ Done (`2026-12-10`)
- **Priority / Milestone:** `P1` / `M4`
- **Description:** Implement `PATCH /api/v1/operator/trips/:tripId/seats/block` & `unblock` (atomic transaction rejecting active online `LOCKED`/`BOOKED` seats with `409`), `GET /operator/trips/:tripId/manifest`, and `/operator/trips/[tripId]` live seat control + printable manifest UI.
- **Dependencies:** `TASK-012`, `TASK-014`
- **Expected Deliverables:** Counter sync API + `/operator/trips/[tripId]` screen.
- **Acceptance Criteria:** Blocking `AVAILABLE` seat updates passenger map immediately; blocking actively `LOCKED` seat returns `409`; manifest shows confirmed passengers only.
- **Testing Requirements:** Pass `TC-038`, `TC-039` + E2E counter block race test.

### ✅ `TASK-020` — Backend & Frontend Operator Revenue Overview (`/operator/revenue`)
- **Status:** ✅ Done (`2026-12-10`)
- **Priority / Milestone:** `P1` / `M4`
- **Description:** Implement aggregation endpoint `GET /api/v1/operator/revenue` (gross confirmed BDT sales, online seats sold vs. counter-blocked counts by trip/date in `Asia/Dhaka`) and `/operator/revenue` dashboard screen.
- **Dependencies:** `TASK-015`, `TASK-019`
- **Expected Deliverables:** Operator revenue API + UI page.
- **Acceptance Criteria:** Totals match confirmed `PAID` bookings exactly (`৳0` fee); counter-blocked seats tracked separately from online revenue.
- **Testing Requirements:** Integration aggregation test + UI rendering check.

### ✅ `TASK-021` — Backend & Frontend Admin Oversight, Conflict Queue, Users & Analytics
- **Status:** ✅ Done (`2026-12-10`)
- **Priority / Milestone:** `P1` / `M4`
- **Description:** Implement Admin endpoints and UI screens for `/admin` (KPIs & alert badges), `/admin/bookings` (platform search + `EXPIRED_PAYMENT_CONFLICT` manual `refunds` resolution workflow), `/admin/users` (search + suspend/reactivate with session invalidation), and `/admin/analytics` (BDT volume, hold->paid conversion, top routes).
- **Dependencies:** `TASK-011`, `TASK-015`
- **Expected Deliverables:** Admin oversight APIs + `/admin`, `/admin/bookings`, `/admin/users`, `/admin/analytics`.
- **Acceptance Criteria:** Admin resolves flagged conflict refund with `audit_logs` entry; suspending user invalidates sessions; self-suspension blocked.
- **Testing Requirements:** Pass `TC-042` + RBAC Admin tests.

---

## Milestone M5: Hardening, Verification & Vercel Deployment

### ✅ `TASK-022` — Full Security, Concurrency & Cross-Browser Responsive Verification
- **Status:** ✅ Done (Local verification `2026-12-10` — see `docs/testing/verification-report.md`)
- **Priority / Milestone:** `P1` / `M5`
- **Description:** Execute complete `security-checklist.md` audit, `50`-way concurrent seat hold test, `k6` staging load test (`TC-048`), `npm audit --omit=dev`, and Playwright matrix across Chromium/Firefox/WebKit (`360px` mobile & `1280px` desktop) in `en` and `bn`.
- **Dependencies:** `TASK-018`, `TASK-019`, `TASK-020`, `TASK-021`
- **Expected Deliverables:** Verified test report confirming all Go/No-Go gates in `test-strategy.md §6`.
- **Acceptance Criteria:** `0` P0/P1 defects; `0` double-bookings; `< 500ms` read / `< 800ms` hold p95 on staging; `0` horizontal overflow on `360px`.
- **Testing Requirements:** Pass `TC-043`–`TC-051` + full regression suite.

### `TASK-023` — Vercel Deployment Setup & Production Runbook
- **Priority / Milestone:** `P1` / `M5`
- **Description:** Configure two Vercel projects (`server/` and `web/`), connect MongoDB Atlas cluster, run `db:migrate` & `db:seed`, verify same-origin proxy auth cookies over HTTPS, and update `README.md` + `docs/` with deployment verification notes.
- **Dependencies:** `TASK-022`
- **Expected Deliverables:** Live Staging/Production URLs on Vercel, verified healthcheck and E2E smoke test on deployed URL.
- **Acceptance Criteria:** Sign-up/login cookies persist on `*.vercel.app` via Next.js proxy; E2E booking succeeds against Atlas; `SANDBOX` lockout env flag verified.
- **Testing Requirements:** Post-deploy Playwright smoke + `/api/v1/health` verification.

---

## Milestone M6: Post-MVP Extensions (`P2` — Deferred Beyond v1)

- **`TASK-024` (`P2`):** Implement `SslCommerzPaymentProvider` (BDT session initiation, IPN webhook + server-to-server `val_id` validation, disable `SANDBOX` in prod).
- **`TASK-025` (`P2`):** Implement configurable cancellation/refund workflows using `refunds` collection & SSLCommerz Refund API (pending business policy resolution of `OQ-004`).
- **`TASK-026` (`P2`):** Activate `coupons`, `operator_staff` sub-accounts, and Email/SMS notification channel adapters.
