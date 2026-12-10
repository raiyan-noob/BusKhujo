# BusKhujo — Application Security Verification Checklist

**Document ID:** `BUSKHUJO-SEC-CHK-1.0`  
**Date:** `2026-12-02` *(Audited `2026-12-10`, `Asia/Dhaka`)*  
**Traceability:** [threat-model.md](./threat-model.md) (`THREAT-01`–`THREAT-10`) | [SRS.md](../requirements/SRS.md)  
**Usage:** Gate every development slice, pull request, pre-deployment release, and future SSLCommerz integration against these controls. *(Payment integration items remain `[ ]` pending manual SSLCommerz setup.)*

---

## 1. Authentication, Passwords & Sessions (`THREAT-01`, `THREAT-09`)
- [x] **Auth Mount Order:** BetterAuth handler (`toNodeHandler(auth)`) is mounted **before** `express.json()` in `server/`.
- [x] **High-Entropy Secret:** `BETTER_AUTH_SECRET` is >= 32 random bytes; server refuses to boot if missing or placeholder.
- [x] **Password Policy:** Minimum password length (`>= 8`) and maximum length cap (`<= 128`) enforced on registration/reset to prevent hashing DoS.
- [x] **Cookie Hardening:** Session cookies set `HttpOnly`, `SameSite=Lax`, and `Secure` (`NODE_ENV === "production"`).
- [x] **Same-Origin Proxy & Origins:** `web/` proxies `/api/auth/*` and `/api/v1/*` to `server/`; BetterAuth `trustedOrigins` and Express `cors` allowlist exact expected origins (never `*` with credentials).
- [x] **Open-Redirect Protection:** Post-login `?redirect=` parameter strictly allows relative internal paths starting with single `/` (blocks `//`, `http://`, `javascript:`).
- [x] **Suspended Account Enforcement:** Auth middleware verifies `user.status === "ACTIVE"` on protected requests; suspending a user deletes/invalidates active `session` records.
- [x] **Auth Rate Limiting:** Brute-force/credential-stuffing limits configured on sign-in and sign-up endpoints.

## 2. Authorization, RBAC & Tenant Isolation (`THREAT-02`, `THREAT-08`)
- [x] **Non-Injectable Role:** BetterAuth `additionalFields.role` has `input: false` and defaults to `"PASSENGER"`.
- [x] **Server-Side RBAC Middleware:** Every non-public endpoint enforces `requireAuth` plus `requireRole(...)` (`PASSENGER`, `OPERATOR`, `ADMIN`).
- [x] **Operator Approval Gate:** `requireApprovedOperator` verifies `operators.approvalStatus === "APPROVED"` before allowing coach creation, route creation, trip publishing, counter blocking, or manifest viewing.
- [x] **Strict Tenant Scoping:** Every operator query/mutation filters by `{ _id, operatorId: req.operator._id }`—never by resource `_id` alone.
- [x] **Passenger Ownership Checks:** `GET /bookings/:id` and passenger routes verify `booking.userId === req.user.id` (unless `ADMIN`).
- [x] **Admin Safeguards:** Admins cannot self-suspend or remove their own `ADMIN` role (`ADMIN_SELF_SUSPEND_FORBIDDEN`); all admin operator approvals/suspensions/refund resolutions write to `audit_logs`.

## 3. Input Validation & Injection Defense (`THREAT-03`, `THREAT-07`)
- [x] **Strict Boundary Schemas:** All `req.body`, `req.query`, and `req.params` validated with strict allowlisted plain-JS validators (`middlewares/validate.js`) before service execution.
- [x] **NoSQL Injection Guard:** Query builders reject unexpected objects/operators (`$ne`, `$gt`, `$where`) in string/ID fields and cast IDs explicitly via validated `ObjectId`.
- [x] **ReDoS Prevention:** Search routes use exact `locations._id` / `slug` matching; admin text filters use `escapeRegex` with length capped `<= 64`.
- [x] **BD Domain Validation:** BD phone numbers validated and normalized strictly to `^\+8801[3-9]\d{8}$`; dates evaluated deterministically in `Asia/Dhaka`.
- [x] **XSS Prevention:** React JSX renders all operator-entered and passenger-entered strings safely with zero `dangerouslySetInnerHTML` (verified via codebase scan).
- [x] **MongoDB `$jsonSchema`:** Strict collection validators applied as defense-in-depth on core collections (`001_core_indexes_and_validators.js`).

## 4. Booking Integrity & Seat Concurrency (`THREAT-03`, `THREAT-04`)
- [x] **Replica Set Verified:** Target MongoDB supports multi-document ACID transactions (`session.withTransaction`).
- [x] **Per-Trip Seat Isolation:** Seat availability lives strictly in `trip_seat_inventory` (`UNIQUE { tripId: 1, seatCode: 1 }`), never globally on `buses`.
- [x] **Partial Unique Active Claim Index:** `booking_passengers` enforces unique `{ tripSeatId: 1 }` with `partialFilterExpression: { isActiveSeatClaim: true }`.
- [x] **Deterministic Lock Ordering:** `HOLD_SEATS` and `COUNTER_SEAT_SYNC` sort `seatCodes` ascending before locking rows inside transactions.
- [x] **Server-Side Fare & Stop Validation:** Totals computed strictly from `trip_seat_inventory.fareBdt` (`serviceFeeBdt = 0`); `boardingStopId` and `droppingStopId` verified against `trip.routeId` and `stopOrder`.
- [x] **Booking Cutoff & Seat Cap:** Rejects holds when `seatCodes.length < 1 || > 4` or `now >= departureAt - bookingCutoffMinutes`.
- [x] **Lazy Expiry & Anti-Hoarding:** Expired locks (`lockExpiresAt <= now`) are reclaimed atomically while resetting stale `isActiveSeatClaim = false`; prior unpaid holds by the same user on the same trip are superseded (`BR-012`), and cross-trip pending holds are capped (`OQ-006`).
- [x] **Concurrency Tests Passed:** Automated parallel hold burst tests (`50` simultaneous callers in `task020-022.revenue-admin-concurrency.test.js`) proved `1` winner, `49` `409 SEAT_CONFLICT`, and `0` double-bookings.

## 5. Payment Security & Future SSLCommerz Readiness (`THREAT-05`, `THREAT-10`)
- [ ] **No Client-Trusted Payment Status:** *(Pending manual SSLCommerz implementation in `TASK-015`; routes currently fail closed with `501 SSLCOMMERZ_NOT_IMPLEMENTED`.)*
- [ ] **Idempotent Confirmation:** *(Scaffold documented in `paymentConfirm.service.js`; unique partial index `uniq_payments_paid_booking` already active in DB.)*
- [ ] **Late-Payment Conflict Safety:** *(Schema and Admin resolution UI implemented; gateway callback wiring pending manual `TASK-015`.)*
- [x] **Sandbox Production Lockout Gate:** `SANDBOX` payment provider is blocked when `APP_ENV=production` without explicit override (`env.js`, verified by `TC-046`).
- [ ] **Pre-Launch SSLCommerz Checklist (Deferred Until Integration):**
  - [ ] Server-to-server Order Validation API call using `val_id` over HTTPS against hardcoded official SSLCommerz endpoint.
  - [ ] Strict verification of `tran_id === payment.transactionRef`, `currency === "BDT"`, `amount === payment.amountBdt`, and `status === "VALID" | "VALIDATED"`.
  - [ ] Unique index on `payments.gatewayValId` prevents `val_id` replay across different bookings.
  - [ ] `SSLCOMMERZ_STORE_PASSWD` stored solely in `server/` env vars and masked in logs.

## 6. PII Protection, Error Handling & Auditability (`THREAT-08`)
- [x] **Public Projection Hygiene:** `GET /trips/:tripId` strips `lockedByUserId`, `activeBookingId`, `blockedByUserId`, and passenger PII (`TC-044`).
- [x] **Sanitized Error Responses:** Production API hides stack traces, MongoDB internals, and env details; returns structured error codes + `requestId`.
- [x] **Log Redaction:** Passwords, cookies, `BETTER_AUTH_SECRET`, payment credentials, and full phone numbers are masked/redacted in audit snapshots (`audit.js`).
- [x] **Audit Logging:** Operator approvals/suspensions, trip creations/cancellations, counter seat blocks/unblocks, hold creation, user suspension, and refund resolutions write immutable `audit_logs` records.

## 7. API Hardening, Infrastructure & Supply Chain (`THREAT-06`, `THREAT-10`)
- [x] **Security Headers:** `helmet` enabled on Express; `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` configured in `web/next.config.mjs`.
- [x] **Body Size Limits:** Express `express.json({ limit: "100kb" })` caps oversized JSON payloads.
- [x] **Proxy IP Handling:** Express `trust proxy` configured via `TRUST_PROXY` env setting.
- [x] **Secret Isolation:** Zero sensitive secrets placed in `web/` `NEXT_PUBLIC_*` variables or committed to Git (`.env*` excluded in `.gitignore`).
- [x] **Serverless MongoDB Pooling:** Global cached `MongoClient` with `serverSelectionTimeoutMS` and `maxPoolSize` in `server/src/db/client.js`.
- [ ] **Dependency Hygiene:** `npm audit --omit=dev` flagged major-upgrade advisories (`mongodb <7.8.0` SRV advisory in `server/`, `postcss`/`next` advisory in `web/`) requiring planned major version evaluation (`mongodb@7.10.0`, `next@16.5.1`) prior to production launch.
