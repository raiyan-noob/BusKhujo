# BusKhujo — Application Security Verification Checklist

**Document ID:** `BUSKHUJO-SEC-CHK-1.0`  
**Date:** `2026-12-02` (`Asia/Dhaka`)  
**Traceability:** [threat-model.md](./threat-model.md) (`THREAT-01`–`THREAT-10`) | [SRS.md](../requirements/SRS.md)  
**Usage:** Gate every development slice, pull request, pre-deployment release, and future SSLCommerz integration against these controls. *(Items marked `[ ]` are target controls to implement and verify during Phase 2+.)*

---

## 1. Authentication, Passwords & Sessions (`THREAT-01`, `THREAT-09`)
- [ ] **Auth Mount Order:** BetterAuth handler (`toNodeHandler(auth)`) is mounted **before** `express.json()` in `server/`.
- [ ] **High-Entropy Secret:** `BETTER_AUTH_SECRET` is >= 32 random bytes; server refuses to boot if missing or placeholder.
- [ ] **Password Policy:** Minimum password length (`>= 8`) and maximum length cap (`<= 128`) enforced on registration/reset to prevent hashing DoS.
- [ ] **Cookie Hardening:** Session cookies set `HttpOnly`, `SameSite=Lax`, and `Secure` (`NODE_ENV === "production"`).
- [ ] **Same-Origin Proxy & Origins:** `web/` proxies `/api/auth/*` and `/api/v1/*` to `server/`; BetterAuth `trustedOrigins` and Express `cors` allowlist exact expected origins (never `*` with credentials).
- [ ] **Open-Redirect Protection:** Post-login `?redirect=` parameter strictly allows relative internal paths starting with single `/` (blocks `//`, `http://`, `javascript:`).
- [ ] **Suspended Account Enforcement:** Auth middleware verifies `user.status === "ACTIVE"` on protected requests; suspending a user deletes/invalidates active `session` records.
- [ ] **Auth Rate Limiting:** Brute-force/credential-stuffing limits configured on sign-in and sign-up endpoints.

## 2. Authorization, RBAC & Tenant Isolation (`THREAT-02`, `THREAT-08`)
- [ ] **Non-Injectable Role:** BetterAuth `additionalFields.role` has `input: false` and defaults to `"PASSENGER"`.
- [ ] **Server-Side RBAC Middleware:** Every non-public endpoint enforces `requireAuth` plus `requireRole(...)` (`PASSENGER`, `OPERATOR`, `ADMIN`).
- [ ] **Operator Approval Gate:** `requireApprovedOperator` verifies `operators.approvalStatus === "APPROVED"` before allowing coach creation, route creation, trip publishing, counter blocking, or manifest viewing.
- [ ] **Strict Tenant Scoping:** Every operator query/mutation filters by `{ _id, operatorId: req.operator._id }`—never by resource `_id` alone.
- [ ] **Passenger Ownership Checks:** `GET /bookings/:id`, payment initiation/status, and e-ticket routes verify `booking.userId === req.user.id` (unless `ADMIN`).
- [ ] **Admin Safeguards:** Admins cannot self-suspend or remove their own `ADMIN` role; all admin operator approvals/suspensions write to `audit_logs`.

## 3. Input Validation & Injection Defense (`THREAT-03`, `THREAT-07`)
- [ ] **Strict Boundary Schemas:** All `req.body`, `req.query`, and `req.params` validated with strict allowlisted plain-JS validators (no unknown keys) before service execution.
- [ ] **NoSQL Injection Guard:** Query builders reject unexpected objects/operators (`$ne`, `$gt`, `$where`) in string/ID fields and cast IDs explicitly via validated `ObjectId`.
- [ ] **ReDoS Prevention:** Search routes use exact `locations._id` / `slug` matching; any admin text filter escapes regex metacharacters and caps input length (`<= 64`).
- [ ] **BD Domain Validation:** BD phone numbers validated and normalized strictly to `^\+8801[3-9]\d{8}$`; dates evaluated deterministically in `Asia/Dhaka`.
- [ ] **XSS Prevention:** React JSX renders all operator-entered and passenger-entered strings safely with zero `dangerouslySetInnerHTML` (including printable e-tickets).
- [ ] **MongoDB `$jsonSchema`:** Strict collection validators applied as defense-in-depth on core collections.

## 4. Booking Integrity & Seat Concurrency (`THREAT-03`, `THREAT-04`)
- [ ] **Replica Set Verified:** Target MongoDB (Atlas or local `--replSet`) supports multi-document ACID transactions (`session.withTransaction`).
- [ ] **Per-Trip Seat Isolation:** Seat availability lives strictly in `trip_seat_inventory` (`UNIQUE { tripId: 1, seatCode: 1 }`), never globally on `buses`.
- [ ] **Partial Unique Active Claim Index:** `booking_passengers` enforces unique `{ tripSeatId: 1 }` with `partialFilterExpression: { isActiveSeatClaim: true }`.
- [ ] **Deterministic Lock Ordering:** `HOLD_SEATS` and `COUNTER_SEAT_SYNC` sort `seatCodes` ascending before locking rows inside transactions.
- [ ] **Server-Side Fare & Stop Validation:** Totals computed strictly from `trip_seat_inventory.fareBdt` (`serviceFeeBdt = 0`); `boardingStopId` and `droppingStopId` verified against `trip.routeId` and `stopOrder`.
- [ ] **Booking Cutoff & Seat Cap:** Rejects holds when `seatCodes.length < 1 || > 4` or `now >= departureAt - bookingCutoffMinutes`.
- [ ] **Lazy Expiry & Anti-Hoarding:** Expired locks (`lockExpiresAt <= now`) are reclaimed atomically while resetting stale `isActiveSeatClaim = false`; prior unpaid holds by the same user on the same trip are superseded (`BR-012`), and cross-trip pending holds are capped (`OQ-006`).
- [ ] **Concurrency Tests Passed:** Automated parallel hold tests (`N` simultaneous requests for overlapping seats) prove exactly 1 winner and 0 partial locks.

## 5. Payment Security & Future SSLCommerz Readiness (`THREAT-05`, `THREAT-10`)
- [ ] **No Client-Trusted Payment Status:** Booking confirmation occurs only after server-side `PaymentProvider` verification inside an ACID transaction.
- [ ] **Idempotent Confirmation:** Duplicate payment callbacks return existing `CONFIRMED` PNR cleanly without double-writing (`{ bookingId: 1 }` partial unique index on `PAID`/`PAID_CONFLICT`).
- [ ] **Late-Payment Conflict Safety:** If payment arrives after `holdExpiresAt` and seats were reclaimed, booking transitions to `EXPIRED_PAYMENT_CONFLICT` + `refunds` audit row without overwriting the new seat holder.
- [ ] **Sandbox Production Lockout Gate:** `SANDBOX` payment provider is strictly disabled/blocked whenever production live mode is active (`APP_ENV === "production"` once SSLCommerz launches).
- [ ] **Pre-Launch SSLCommerz Checklist (Deferred Until Integration):**
  - [ ] Server-to-server Order Validation API call using `val_id` over HTTPS against hardcoded official SSLCommerz endpoint.
  - [ ] Strict verification of `tran_id === payment.transactionRef`, `currency === "BDT"`, `amount === payment.amountBdt`, and `status === "VALID" | "VALIDATED"`.
  - [ ] Unique index on `payments.gatewayValId` prevents `val_id` replay across different bookings.
  - [ ] `SSLCOMMERZ_STORE_PASSWD` stored solely in `server/` env vars and masked in logs.

## 6. PII Protection, Error Handling & Auditability (`THREAT-08`)
- [ ] **Public Projection Hygiene:** `GET /trips/:tripId` strips `lockedByUserId`, `activeBookingId`, `blockedByUserId`, and passenger PII.
- [ ] **Sanitized Error Responses:** Production API hides stack traces, MongoDB internals, and env details; returns structured error codes + `requestId`.
- [ ] **Log Redaction:** Passwords, cookies, `BETTER_AUTH_SECRET`, payment credentials, and full phone numbers are never logged in plaintext.
- [ ] **Audit Logging:** Operator approvals/suspensions, trip creations/cancellations, counter seat blocks/unblocks, booking confirmations, and `EXPIRED_PAYMENT_CONFLICT` events write immutable `audit_logs` records.

## 7. API Hardening, Infrastructure & Supply Chain (`THREAT-06`, `THREAT-10`)
- [ ] **Security Headers:** `helmet` enabled on Express; appropriate security headers (`X-Content-Type-Options`, `X-Frame-Options` / `frame-ancestors`, `Referrer-Policy`) configured on `web/` and `server/`.
- [ ] **Body Size Limits:** Express `express.json({ limit: "100kb" })` caps oversized JSON payloads.
- [ ] **Proxy IP Handling:** Express `trust proxy` configured accurately for Vercel so IP rate-limiting and audit IP logging cannot be trivially spoofed.
- [ ] **Secret Isolation:** Zero sensitive secrets placed in `web/` `NEXT_PUBLIC_*` variables or committed to Git (`.env*` excluded in `.gitignore`).
- [ ] **Serverless MongoDB Pooling:** Global cached `MongoClient` with `serverSelectionTimeoutMS` and `maxPoolSize` tuned for Vercel serverless + Atlas limits.
- [ ] **Dependency Hygiene:** `package-lock.json` committed; `npm audit --omit=dev` passes with zero unresolved critical/high vulnerabilities prior to release.
