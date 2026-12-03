# BusKhujo — Comprehensive Testing Strategy

**Document ID:** `BUSKHUJO-QA-STR-1.0`  
**Date:** `2026-12-02` (`Asia/Dhaka`)  
**Baseline References:** [PRD.md](../PRD.md) | [SRS.md](../requirements/SRS.md) | [ARCHITECTURE.md](../ARCHITECTURE.md) | [DATABASE_DESIGN.md](../database/DATABASE_DESIGN.md) | [DESIGN_SYSTEM.md](../design/DESIGN_SYSTEM.md) | [threat-model.md](../security/threat-model.md)

---

## 1. Quality Objectives & Testing Philosophy

BusKhujo is a financial and inventory-sensitive intercity bus ticketing platform. The testing strategy prioritizes **zero double-bookings**, **payment verification integrity**, **Bangladesh domain accuracy (`Asia/Dhaka`, `BDT`, `+8801...`, `EN/BN`)**, and **RBAC/tenant isolation** across two decoupled plain-JavaScript apps (`web/` and `server/`) backed by MongoDB.

**Core Principle:** Never mock away MongoDB transactions, indexes, or concurrency locks in integration/DB test suites—real replica-set semantics (`MongoMemoryReplSet` or Atlas test replica set) must be exercised.

---

## 2. Testing Pyramid & All 11 Test Disciplines

| # | Testing Discipline | Scope & Focus | Recommended Tooling (Plain JS / `npm`) |
|---|---|---|---|
| **1** | **Unit Testing** | Pure domain helpers: BD phone normalizer (`+8801...`), `Asia/Dhaka` date/cutoff calculations, BDT formatting (`en`/`bn`), deterministic seat sorting, PNR generator, plain-JS validation helpers, i18n dictionary completeness. | `Vitest` (or `node:test`) |
| **2** | **Integration Testing** | Express service modules wired to a real MongoDB Replica Set (`trip` creation + seat pre-seeding, `HOLD_SEATS`, `CONFIRM_PAYMENT`, operator approval promotion, `audit_logs` writes). | `Vitest` + `MongoMemoryReplSet` (or Atlas Test Cluster) |
| **3** | **API Testing** | Full HTTP contract testing on Express (`server/src/app.js`): status codes, headers, BetterAuth session cookies, boundary validator `400`/`422` errors, `401`/`403` RBAC, `409` conflicts, response DTO projections (no PII leaks). | `Vitest` + `Supertest` |
| **4** | **Frontend Component Testing** | `web/` React components (`SeatMapGrid`, `RouteSearchForm`, `HoldCountdownBanner`, `BdPhoneInput`, `DigitalTicketCard`, `LocaleSwitcher`): 4-seat cap enforcement, `en`/`bn` rendering, disabled states, print structure. | `Vitest` + `React Testing Library` + `@testing-library/user-event` |
| **5** | **End-to-End (E2E) Testing** | Full browser journeys through Next.js proxy -> Express -> MongoDB: Passenger search->seat->login->5m hold->Sandbox pay->E-ticket; Operator onboarding->admin approve->fleet->route->trip->counter block; Admin conflict queue. | `Playwright` |
| **6** | **Database Transaction Testing** | Atomicity & rollback of `session.withTransaction`: partial multi-seat failure rollback, unique `{ tripId, seatCode }`, partial unique `{ tripSeatId }` (`isActiveSeatClaim: true`), transient write-conflict retry behavior. | `Vitest` + `MongoMemoryReplSet` |
| **7** | **Concurrent Booking & Race-Condition Testing** | `Promise.all` burst tests (`10–50` concurrent callers) targeting overlapping seats, deadlocks (`["A2","A1"]` vs `["A1","A2"]`), hold-expiry boundary races, and simultaneous passenger hold vs. operator counter block. | `Vitest` parallel Promise bursts + `Playwright` 2-context E2E |
| **8** | **Payment Lifecycle Testing** | Sandbox `Success` / `Fail` / `Cancel`, server-computed BDT verification, hold-expired payment block, duplicate/concurrent callback idempotency, confirmation failure recovery, and late-payment `EXPIRED_PAYMENT_CONFLICT` -> `refunds` tracking. *(Plus SSLCommerz mock-server validation tests when integrated.)* | `Vitest` + `Supertest` + Mock Provider / `Playwright` |
| **9** | **Security Testing** | Automated negative tests mapped to `THREAT-01`–`THREAT-10`: mass-assignment (`role: "ADMIN"`), BOLA/IDOR across operators & bookings, NoSQLi (`$ne`/`$gt`), ReDoS, `?redirect=` open-redirect, XSS in operator/passenger text, `SANDBOX` production lockout, `npm audit`. | `Vitest` + `Supertest` + `Playwright` + `npm audit` |
| **10** | **Performance & Load Testing** | Baseline latency & concurrency stability for trip search, live seat map reads, and burst seat holds against `NFR-009` targets (`< 500ms` read p95, `< 800ms` hold p95 on staging). | `k6` (load scripts) / `autocannon` |
| **11** | **Cross-Browser & Responsive Testing** | Mobile-first `360x800` & `375x812` viewports (no horizontal scroll on `SeatMapGrid`, `>= 44px` tap targets, Bangla text non-truncation, sticky bars) + Desktop `1280px` across Chrome, Firefox, and Safari/WebKit + Print PDF preview. | `Playwright` device profiles + manual visual review |

---

## 3. Test Environments

| Environment | Purpose | Database & Payment Setup | Execution Trigger |
|---|---|---|---|
| **Local Dev / Unit** | Fast developer feedback for unit, component, and local API tests. | `MongoMemoryReplSet` (single-node replica set in memory) or local `mongod --replSet rs0`; `SANDBOX` payment. | Pre-commit / manual `npm test` |
| **CI Pipeline (GitHub Actions)** | Deterministic PR quality gate (Unit, Integration, API, DB Transactions, Concurrency, Component, Build, Security smoke). | Ephemeral MongoDB Replica Set container or `MongoMemoryReplSet`; `SANDBOX` payment; `next build` check. | Every Push & Pull Request |
| **Staging / Preview (Vercel + Atlas)** | Production-like serverless validation (`web/` proxy -> `server/` Express -> MongoDB Atlas M0/M10), E2E Playwright, k6 load baseline. | Dedicated MongoDB Atlas Staging cluster (never production data!); `SANDBOX` payment (`ALLOW_SANDBOX_PAYMENTS=true`). | Before release / after Slice milestones |
| **Production Pre-Live Gate** | Smoke healthcheck & `SANDBOX` lockout verification once live SSLCommerz is connected. | MongoDB Atlas Production cluster; `SANDBOX` blocked; SSLCommerz Sandbox -> Live validation. | Release cutover only |

---

## 4. Test Coverage Targets

*(Targets measure meaningful domain/branch coverage rather than vanity coverage on boilerplate UI files.)*

| Layer / Module | Minimum Target | Mandatory 100% Critical Paths |
|---|---|---|
| **Domain Utilities (`Asia/Dhaka`, BD Phone, BDT, Seat Sort)** | `>= 95%` line & branch | `100%` of phone regex, cutoff math, and Dhaka date window boundaries |
| **Booking, Seat Lock, Payment & Counter Sync Services** | `>= 90%` line & branch | `100%` of transaction rollback, expiry conflict, and idempotency branches |
| **Express Middlewares (Auth, RBAC, Validation, Error Sanitizer)** | `>= 90%` line & branch | `100%` of role/approval/ownership denial paths |
| **API Endpoints (`server/`)** | `>= 85%` route coverage | `100%` of happy + `400`/`401`/`403`/`409` paths for core booking & admin flows |
| **Frontend Domain Components (`web/`)** | `>= 75%` component logic | `100%` of `SeatMapGrid` 4-seat cap, `HoldCountdownBanner`, `BdPhoneInput`, `LocaleSwitcher` |
| **E2E Critical Journeys (`Playwright`)** | `100%` of MVP user journeys | All Passenger (1–8), Operator core (1–5), and Admin approval/conflict journeys |

---

## 5. Test Data Management & Isolation

- **Deterministic Seed Fixtures:** Standardized BD locations (`Dhaka`, `Chattogram`, `Cox's Bazar`, `Sylhet`), pre-approved test Operator, `PENDING` test Operator, `ADMIN` account, and `PASSENGER` accounts.
- **Per-Suite Cleanup:** Integration and E2E suites generate unique emails/phones/trips per test run or clean test collections between suites so parallel CI runs never collide.
- **No Production Secrets in Tests:** Dedicated test `BETTER_AUTH_SECRET` and test DB URIs injected via CI secrets / `.env.test`.

---

## 6. Release Acceptance Criteria (Go / No-Go Gate)

A build or milestone slice is **Ready for Release** only when **all** criteria pass:
1. **Zero Failed Critical Tests:** `100%` pass rate on Unit, API, DB Transaction, Concurrency, Security, and E2E critical suites.
2. **Zero Double-Bookings Under Contention:** `50`-way concurrent hold test and 2-browser Playwright race test produce exactly `1` winner per seat and `0` orphaned/partial locks.
3. **Payment & Expiry Safety Verified:** Expired holds cannot confirm seats; duplicate callbacks remain idempotent; late captured callbacks produce `EXPIRED_PAYMENT_CONFLICT` without overwriting new owners.
4. **RBAC & Security Gate:** All `THREAT-01`–`THREAT-10` automated checks pass; `npm audit --omit=dev` has `0` critical/high unmitigated vulnerabilities.
5. **Bilingual & Responsive Gate:** Zero horizontal overflow on `360px` viewport in both `en` and `bn`; `next build` exits `0`.
6. **Clean Unresolved Defect Policy:** `0` open P0/P1 defects; any P2 UI issue documented explicitly before release.
