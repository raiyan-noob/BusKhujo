# BusKhujo — Application Threat Model (STRIDE & OWASP)

**Document ID:** `BUSKHUJO-SEC-TM-1.0`  
**Date:** `2026-12-02` (`Asia/Dhaka`)  
**Scope:** Full-stack platform (`web/` Next.js + `server/` Express.js + BetterAuth + MongoDB Atlas + Sandbox/Future SSLCommerz)  
**Baseline References:** [PRD.md](../PRD.md) | [ARCHITECTURE.md](../ARCHITECTURE.md) | [SRS.md](../requirements/SRS.md) | [DATABASE_DESIGN.md](../database/DATABASE_DESIGN.md)  
**Standards Applied:** STRIDE Methodology, OWASP Top 10 (2021), OWASP API Security Top 10 (2023), OWASP ASVS (Level 1/2 baseline)

---

## 1. System Trust Boundaries & Data Flow

```text
[Untrusted: Browser / Mobile Client]
       │  HTTPS (Cookies, JSON, ?redirect=, Locale)
       ▼  ── Trust Boundary 1: Public Internet Edge ──
[web/ — Next.js App Router on Vercel]
       │  Same-Origin Proxy (/api/auth/*, /api/v1/*)
       ▼  ── Trust Boundary 2: Proxy-to-Backend Boundary ──
[server/ — Express.js + BetterAuth + Plain-JS Validators + Domain Services]
       │
       ├──► ── Trust Boundary 3: Database Network & TLS ──
       │         [MongoDB Atlas Replica Set (17 Collections)]
       │
       └──► ── Trust Boundary 4: External Payment Network (Post-v1) ──
                 [Sandbox Provider (v1) / SSLCommerz API & IPN (Future)]
```

### Critical Assets to Protect
1. **Seat Inventory Integrity (`trip_seat_inventory`):** No double-booking, unauthorized blocking, or inventory exhaustion.
2. **Financial & Payment State (`bookings`, `payments`, `refunds`):** Authoritative BDT totals, PNR integrity, verified payment callbacks.
3. **Authentication & Privilege Boundaries (`users`, `session`, `operators`):** `PASSENGER`, `OPERATOR (APPROVED)`, and `ADMIN` isolation.
4. **Passenger PII (`users`, `bookings`, `booking_passengers`):** Names, emails, Bangladeshi mobile numbers (`+8801...`), travel history.
5. **Auditability (`audit_logs`):** Tamper-resistant record of admin/operator/payment actions.

---

## 2. STRIDE Threat Summary Matrix

| STRIDE Category | Target Component | Key BusKhujo Threats | Primary Controls |
|---|---|---|---|
| **S — Spoofing** | Auth, Payment Callbacks, Proxy Headers | Credential stuffing, session hijacking, forged payment success callbacks, spoofed `X-Forwarded-For` | BetterAuth salted hashing, `HttpOnly`/`SameSite=Lax`/`Secure` cookies, server-to-server `val_id` verification, trusted proxy config |
| **T — Tampering** | Checkout Payload, Role Fields, NoSQL Queries | Client price/seat tampering, `role: "ADMIN"` mass assignment, NoSQL `$ne`/`$gt` injection, `boardingStopId` swap | Server-derived BDT fares, `role` `input: false`, strict allowlisted plain-JS validators, explicit `ObjectId` casting |
| **R — Repudiation** | Counter Blocks, Operator Approval, Payments | Operator denying counter seat block, Admin denying approval, duplicate payment callback disputes | Append-only `audit_logs` (`actorUserId`, `beforeState`, `afterState`, `requestId`), `payments.rawCallbackPayload` |
| **I — Information Disclosure** | Public Seat Map, Operator Manifests, Logs | Public API leaking `lockedByUserId`/phone, Operator A reading Operator B manifest, stack traces/secrets in logs | Strict DTO response projection, `operatorId` tenant filters, centralized sanitized error handler |
| **D — Denial of Service** | Seat Hold Endpoint, Search, Auth | Automated seat-hoarding bots locking all seats every 5 mins, ReDoS on search, connection pool exhaustion | `BR-012` single active hold per trip, cross-trip hold cap, rate limiting, cached `MongoClient`, strict input string limits |
| **E — Elevation of Privilege** | BetterAuth Signup, Operator Portal, Admin APIs | Passenger self-promoting to `OPERATOR`/`ADMIN`, `PENDING` operator publishing trips, BOLA on `/bookings/:id` | Server-enforced RBAC middleware, `approvalStatus === "APPROVED"` gate, resource ownership checks |

---

## 3. Detailed Threat Analysis (10 Required Domains)

---

### Threat 1: Authentication and Account Takeover (`THREAT-01`)
- **OWASP Mapping:** OWASP API2:2023 (Broken Authentication), OWASP A07:2021 (Identification and Authentication Failures)
- **Attack Scenario:**
  1. An attacker runs automated credential-stuffing or brute-force login attempts against `/api/auth/sign-in/email`.
  2. Alternatively, an attacker crafts a phishing link `/auth/login?redirect=https://evil-phishing.example` to redirect a victim immediately after sign-in, or registers with a weakly checked email/phone.
- **Potential Impact:** Unauthorized access to victim's `My Bookings`, PNR/e-tickets, active checkouts, or—if an `OPERATOR` or `ADMIN` account is compromised—fraudulent trip manipulation and platform-wide data exposure.
- **Likelihood:** High (publicly exposed login endpoints on internet-facing booking platforms are routinely targeted).
- **Risk Severity:** **High**
- **Mitigation Strategy:** Enforce rate limiting and progressive backoff on authentication endpoints, require strong password policies and BetterAuth salted hashing, validate `?redirect=` strictly as an internal relative path, and protect `ADMIN`/`OPERATOR` accounts with stricter rate/session controls.
- **Recommended Security Controls:**
  - Configure BetterAuth password policy (minimum 8+ chars, max length cap to prevent bcrypt/scrypt DoS) and secure hashing defaults.
  - Apply IP + email rate limiting on `/api/auth/sign-in/*`, `/api/auth/sign-up/*`, and password reset endpoints.
  - Validate post-login `redirect` query parameter with a strict allowlist check (must start with `/` and not `//` or contain a protocol scheme).
  - Record failed/suspicious admin logins in `audit_logs`.

---

### Threat 2: Unauthorized Operator and Administrator Access (`THREAT-02`)
- **OWASP Mapping:** OWASP API5:2023 (Broken Function Level Authorization), OWASP API3:2023 (Mass Assignment), OWASP A01:2021 (Broken Access Control)
- **Attack Scenario:**
  1. A user submits `POST /api/auth/sign-up/email` with `{ "role": "ADMIN" }` or `{ "role": "OPERATOR" }` in the JSON body.
  2. A `PENDING` or `SUSPENDED` operator calls `POST /api/v1/operator/trips` directly via `curl` bypassing the disabled frontend UI.
  3. An `APPROVED` Operator A calls `PATCH /api/v1/operator/trips/<operatorB_tripId>/seats/block` or `GET /api/v1/operator/trips/<operatorB_tripId>/manifest` (BOLA / IDOR).
- **Potential Impact:** Fraudulent bus schedules published by unverified actors, competitor sabotage (blocking another operator's seats), or complete administrative takeover.
- **Likelihood:** Medium–High (trivial to attempt via API replay if server checks are missing).
- **Risk Severity:** **Critical**
- **Mitigation Strategy:** Treat UI role gating as cosmetic only; enforce authentication, `role`, `operator.approvalStatus === "APPROVED"`, and tenant ownership (`resource.operatorId === actorOperator._id`) on every backend route handler and service call.
- **Recommended Security Controls:**
  - Set `role: { type: "string", defaultValue: "PASSENGER", input: false }` in BetterAuth `additionalFields`.
  - Implement explicit Express middlewares: `requireAuth`, `requireRole(["ADMIN"])`, `requireApprovedOperator` (fetches `operators` by `ownerUserId` and rejects `PENDING`/`SUSPENDED` with `403`).
  - Always scope operator DB queries with `{ _id: resourceId, operatorId: req.operator._id }` rather than querying by `_id` alone.
  - Prevent Admins from self-suspending or deleting the last active `ADMIN`.

---

### Threat 3: Booking Manipulation (`THREAT-03`)
- **OWASP Mapping:** OWASP API1:2023 (BOLA), OWASP API3:2023 (BOPLA), OWASP A04:2021 (Insecure Design)
- **Attack Scenario:**
  1. Attacker intercepts `POST /api/v1/bookings/hold` and alters `fareBdt: 1`, `totalAmountBdt: 1`, `seatCount: 10`, or injects a `tripId` past `bookingCutoffMinutes` / on a `CANCELLED_BY_OPERATOR` trip.
  2. Attacker supplies a `boardingStopId` belonging to a completely different route (cheaper stop mismatch) or accesses `GET /api/v1/bookings/:otherUsersBookingId` to steal another traveler's PNR and e-ticket.
- **Potential Impact:** Underpaid/free tickets, booking >4 seats (`BR-003` violation), invalid operational stops causing boarding disputes, and unauthorized ticket theft.
- **Likelihood:** High (price/parameter tampering in checkout JSON is among the most common web/API attacks).
- **Risk Severity:** **Critical**
- **Mitigation Strategy:** Never accept prices, totals, or seat statuses from client requests; compute all fares server-side from database `trip_seat_inventory` rows, validate stop ownership against `trip.routeId`, and enforce strict `booking.userId === req.user.id` ownership checks.
- **Recommended Security Controls:**
  - Whitelist input fields strictly (`tripId`, `seatCodes`, `boardingStopId`, `droppingStopId`, `contactName`, `contactPhone`, `passengers`). Reject unknown properties in plain-JS boundary validators.
  - Verify `boardingStopId` and `droppingStopId` belong to `trip.routeId`, `boardingStop.stopType` allows boarding, `droppingStop.stopType` allows dropping, and `boardingStop.stopOrder < droppingStop.stopOrder`.
  - Derive `subtotalBdt` and `totalAmountBdt` exclusively from `trip_seat_inventory.fareBdt` inside the hold transaction.
  - Enforce `userId === session.user.id` on all `GET /bookings/:id`, payment initiation, and e-ticket endpoints.

---

### Threat 4: Concurrent Seat Booking and Race Conditions (`THREAT-04`)
- **OWASP Mapping:** OWASP A04:2021 (Insecure Design), OWASP API6:2023 (Unrestricted Access to Sensitive Business Flows)
- **Attack Scenario:**
  1. Two passengers (or a passenger and an operator counter agent) simultaneously request the same seat `B2` via `POST /api/v1/bookings/hold` or `PATCH /operator/trips/:id/seats/block`.
  2. A passenger sends two simultaneous `POST /bookings/hold` requests for overlapping sets (`["A1","A2"]` and `["A2","A3"]`) hoping for partial locks or deadlock.
  3. A payment callback arrives milliseconds after the 5-minute `holdExpiresAt` while another passenger is locking the same seat.
- **Potential Impact:** Double-booked seats (two passengers issued valid PNRs for the same seat), stranded travelers at terminals, financial chargebacks, and reputational damage.
- **Likelihood:** High (guaranteed to occur naturally during Eid/holiday peak rushes or deliberately via parallel requests).
- **Risk Severity:** **Critical**
- **Mitigation Strategy:** Eliminate check-then-act (TOCTOU) gaps by executing pre-seeded `trip_seat_inventory` conditional updates in deterministic ascending `seatCode` order inside MongoDB ACID transactions, backed by storage-level unique and partial unique indexes.
- **Recommended Security Controls:**
  - Pre-seed all seat rows on trip creation with unique compound index `{ tripId: 1, seatCode: 1 }`.
  - Enforce partial unique index `{ tripSeatId: 1 }` (`partialFilterExpression: { isActiveSeatClaim: true }`) on `booking_passengers`.
  - Sort `seatCodes` ascending before acquiring locks inside `session.withTransaction` (`readConcern: "majority"`, `writeConcern: "majority"`).
  - Inside `CONFIRM_PAYMENT`, verify `now <= holdExpiresAt` AND atomically match `{ status: "LOCKED", activeBookingId: bookingId }`; route late captured payments to `EXPIRED_PAYMENT_CONFLICT` without overwriting any new holder's seat.

---

### Threat 5: Payment Fraud and Forged Payment Callbacks (`THREAT-05`)
- **OWASP Mapping:** OWASP A04:2021 (Insecure Design), OWASP A08:2021 (Software and Data Integrity Failures)
- **Attack Scenario:**
  1. **v1 Sandbox Exposure:** If Sandbox checkout routes (`/api/v1/payments/sandbox/complete`) remain enabled in a real production environment, anyone can mark bookings `PAID` without paying real money.
  2. **Future SSLCommerz Callback Forgery:** Attacker calls the redirect `success_url` directly or sends a forged `POST /api/v1/payments/sslcommerz/ipn` payload claiming `status: "VALID"` for an unpaid booking, or modifies `amount` to `৳10` on a `৳2,800` booking, or replays a valid `val_id` from a cheap ticket onto an expensive booking.
- **Potential Impact:** Free tickets issued (direct financial loss), duplicate booking confirmations, or mismatched ledger totals.
- **Likelihood:** High (once real money/gateways are connected, callback spoofing is actively probed).
- **Risk Severity:** **Critical**
- **Mitigation Strategy:** Isolate payment providers behind `PaymentProvider`, gate Sandbox endpoints strictly behind explicit non-production/test configuration, never trust browser redirects as proof of payment, and verify every live transaction server-to-server with exact amount, currency, and `transactionRef` matching plus replay protection.
- **Recommended Security Controls:**
  - Fail-closed startup guard: block `PAYMENT_PROVIDER=SANDBOX` when `ALLOW_SANDBOX_PAYMENTS !== "true"` or `APP_ENV === "production"` once live gateway launches.
  - For SSLCommerz: verify every `val_id` directly against SSLCommerz's server-to-server Order Validation API using merchant credentials, confirming `tran_id === payment.transactionRef`, `currency === "BDT"`, `Number(amount) === payment.amountBdt`, and `status === "VALID" | "VALIDATED"`.
  - Enforce unique `{ transactionRef: 1 }`, partial unique `{ gatewayValId: 1 }` (prevents `val_id` replay across bookings), and partial unique `{ bookingId: 1 }` where `status in ["PAID", "PAID_CONFLICT"]`.
  - Ensure `CONFIRM_PAYMENT` is idempotent across concurrent IPN + redirect callbacks.

---

### Threat 6: API Abuse and Automated Booking Attempts (`THREAT-06`)
- **OWASP Mapping:** OWASP API4:2023 (Unrestricted Resource Consumption), OWASP API6:2023 (Unrestricted Access to Sensitive Business Flows)
- **Attack Scenario:**
  1. **Inventory Exhaustion / Seat Hoarding Bot:** A competitor or scalper creates multiple passenger accounts and programmatically invokes `POST /api/v1/bookings/hold` every 5 minutes to lock all seats on popular routes (e.g., Dhaka–Cox's Bazar ahead of Eid), preventing legitimate travelers from buying tickets.
  2. **Search Scraping / Flooding:** Automated bots hammer `/api/v1/trips/search` with wide date sweeps, exhausting Vercel serverless invocations and MongoDB Atlas M0/connection limits.
- **Potential Impact:** Artificial "Sold Out" appearance causing lost operator revenue, degraded search latency, and unexpected serverless/DB billing spikes.
- **Likelihood:** Medium–High (common during Bangladesh festival peaks—Eid-ul-Fitr, Eid-ul-Adha, Puja holidays).
- **Risk Severity:** **High**
- **Mitigation Strategy:** Limit active pending holds per user (`BR-012` + `OQ-006`), apply tiered rate limits across auth/search/hold endpoints, cap body/query sizes, and keep `MongoClient` pooled globally.
- **Recommended Security Controls:**
  - Enforce `BR-012` (auto-supersede prior unpaid hold on the same trip) and `OQ-006` (max `2` concurrent `PENDING_PAYMENT` holds across all trips per `userId`).
  - Configure Express rate limiters (e.g., stricter per-user/IP limit on `POST /bookings/hold`, moderate limit on `/trips/search`). Note: on Vercel serverless, in-memory rate limits reset across cold instances, so consider Vercel Firewall/WAF rules or a lightweight persistent counter collection if sustained bot abuse occurs.
  - Configure `trust proxy` carefully on Express so rate limiters key on the verified proxy client IP rather than spoofed headers.
  - *(Future Post-v1 Option)* Add human verification on repeated unpaid hold churn if festival scalping is observed.

---

### Threat 7: Injection Attacks and Insecure Input Handling (`THREAT-07`)
- **OWASP Mapping:** OWASP A03:2021 (Injection), OWASP API8:2023 (Security Misconfiguration)
- **Attack Scenario:**
  1. **NoSQL Operator Injection:** Attacker sends JSON body `{ "email": { "$ne": null } }` or query string `?coachType[$gt]=` to Express; if passed unsanitized to MongoDB queries, it alters query semantics.
  2. **ReDoS (Regular Expression Denial of Service):** Attacker submits a crafted search string or long input evaluated against an unescaped `new RegExp(userInput)` in MongoDB `$regex`, freezing the Node.js event loop.
  3. **XSS / Ticket Injection:** Malicious script payload entered in operator `nameEn`, `boardingPoint.nameEn`, or `passengerName` (`<script>...`) rendered unsafely in admin manifest or printable e-ticket.
- **Potential Impact:** Unauthorized data filtering/extraction, API event-loop hang (DoS), or stored XSS leading to Admin/Operator session theft.
- **Likelihood:** Medium
- **Risk Severity:** **High**
- **Mitigation Strategy:** Validate and coerce every input strictly with plain-JS primitive type/allowlist checks before touching MongoDB, never construct `$regex` from raw unescaped input, and rely on React's default JSX escaping with zero `dangerouslySetInnerHTML`.
- **Recommended Security Controls:**
  - Parse `req.body`, `req.query`, and `req.params` with strict allowlisted plain-JS validators (requiring exact string, integer, enum, and `ObjectId` format checks) + strip `$`-prefixed keys / reject non-primitive query objects.
  - Enforce MongoDB `$jsonSchema` validation (`validationLevel: "strict"`) on collections as defense-in-depth.
  - Avoid `new RegExp(input)`; use exact standardized `locations._id` / `slug` lookups for search and escape regex metacharacters with strict max length (`<= 64`) for admin keyword filters.
  - Enforce `helmet` CSP/XSS headers and forbid `dangerouslySetInnerHTML` in `web/` (especially in printable e-ticket components).

---

### Threat 8: Personal Information Exposure (`THREAT-08`)
- **OWASP Mapping:** OWASP API3:2023 (BOPLA), OWASP A01:2021 (Broken Access Control), OWASP A09:2021 (Security Logging and Monitoring Failures)
- **Attack Scenario:**
  1. Public endpoint `GET /api/v1/trips/:tripId` returns raw `trip_seat_inventory` documents containing `lockedByUserId`, `activeBookingId`, or sensitive `blockedReason` notes.
  2. Server error handler returns raw MongoDB errors, stack traces, or environment connection strings in HTTP `500` responses.
  3. Application logs dump full `req.body` (passwords, BD phone numbers, emails) or full `payments.rawCallbackPayload` tokens into third-party log aggregators.
- **Potential Impact:** Privacy breach of Bangladeshi travelers' names/phones/travel itineraries (potential harassment/spam), credential exposure, and violation of user trust.
- **Likelihood:** Medium
- **Risk Severity:** **High**
- **Mitigation Strategy:** Apply explicit response DTO allowlisting (projection) at the service/controller layer, restrict passenger manifest access strictly to the owning approved operator or Admin, and redact PII/secrets in logs and error responses.
- **Recommended Security Controls:**
  - Public seat map projection returns **only** `{ seatCode, deckCode, rowNum, colNum, seatType, fareBdt, effectiveStatus }` (`AVAILABLE` / `LOCKED` / `BOOKED` / `BLOCKED`—never user/booking IDs).
  - `GET /operator/trips/:tripId/manifest` strictly requires `APPROVED` operator matching `trip.operatorId` and returns only confirmed boarding fields (`pnrCode`, `passengerName`, `contactPhone`, `seatCodes`, `boardingStop`).
  - Central error middleware strips stack traces and internal DB messages in non-development environments, returning safe error codes + `requestId`.
  - Redact `password`, `cookie`, `authorization`, `store_passwd`, and mask phone numbers (`+88017****5678`) in application logs.

---

### Threat 9: Session and Token Security (`THREAT-09`)
- **OWASP Mapping:** OWASP A07:2021 (Identification and Authentication Failures), OWASP A05:2021 (Security Misconfiguration)
- **Attack Scenario:**
  1. **Cross-Site Cookie Misconfiguration / CSRF:** Because `web/` (Next.js) and `server/` (Express) live in separate folders, setting overly permissive `CORS origin: "*"` with `credentials: true` or `SameSite=None` exposes authenticated state-changing endpoints (`POST /bookings/hold`, `PATCH /operator/...`) to Cross-Site Request Forgery (CSRF) or third-party cookie blocking.
  2. **Weak Auth Secret or Session Persistence:** Using a weak/default `BETTER_AUTH_SECRET` allows session/token forgery; failing to invalidate sessions on user suspension allows a `SUSPENDED` operator/user to keep making API calls until token expiry.
- **Potential Impact:** Account hijack via CSRF, forged sessions, or continued unauthorized actions by suspended operators/users.
- **Likelihood:** Medium
- **Risk Severity:** **High**
- **Mitigation Strategy:** Keep `web/` and `server/` same-origin in production via `web/next.config.mjs` rewrites, enforce strict BetterAuth `trustedOrigins` + CSRF protections, use high-entropy secrets, and check live `user.status === "ACTIVE"` on protected requests.
- **Recommended Security Controls:**
  - Issue BetterAuth session cookies with `HttpOnly`, `SameSite=Lax`, `Secure` (in HTTPS production), and short/sliding reasonable lifetimes.
  - Configure Express `cors` with an explicit allowlist (`process.env.CORS_ORIGINS`, never `*` with `credentials: true`) and configure BetterAuth `trustedOrigins`.
  - Verify `BETTER_AUTH_SECRET` >= 32 random bytes at server startup (fail fast if missing or default).
  - Reject requests in auth middleware if `user.status === "SUSPENDED"` (and revoke active sessions in `sessions` collection when Admin suspends a user).

---

### Threat 10: Third-Party Integration Vulnerabilities (`THREAT-10`)
- **OWASP Mapping:** OWASP API10:2023 (Unsafe Consumption of APIs), OWASP A06:2021 (Vulnerable and Outdated Components), OWASP A05:2021 (Security Misconfiguration)
- **Attack Scenario:**
  1. **Future SSLCommerz API Consumption:** Server blindly parses unvalidated/huge payloads from gateway callbacks, leaks `store_passwd` in client bundles (`NEXT_PUBLIC_*`), or trusts a client-supplied gateway URL (SSRF).
  2. **MongoDB Atlas Misconfiguration:** Overly broad IP allowlist paired with weak DB user credentials, or `NODE_TLS_REJECT_UNAUTHORIZED=0` disabling TLS certificate verification.
  3. **NPM Supply Chain:** Compromised or outdated Express/Next.js/BetterAuth dependency introduces known RCE or prototype pollution CVE.
- **Potential Impact:** Payment gateway credential compromise, database breach, or remote code execution on Vercel serverless functions.
- **Likelihood:** Low–Medium
- **Risk Severity:** **High**
- **Mitigation Strategy:** Keep all secrets strictly inside `server/` environment variables (never `NEXT_PUBLIC_*`), hardcode/allowlist payment gateway base URLs by environment, validate external responses with strict plain-JS schemas, enforce MongoDB TLS + least-privilege DB user, and audit npm dependencies continuously.
- **Recommended Security Controls:**
  - Prefix zero sensitive keys with `NEXT_PUBLIC_`; store `MONGODB_URI`, `BETTER_AUTH_SECRET`, and future `SSLCOMMERZ_STORE_ID` / `SSLCOMMERZ_STORE_PASSWD` exclusively in `server/` env vars.
  - Validate SSLCommerz validation API responses with strict timeouts (`<= 10s`), schema validation, and fixed official SSLCommerz sandbox/live base URLs (preventing SSRF).
  - Lock dependencies (`package-lock.json`), run `npm audit` in CI/pre-release checks, and keep Next.js, Express, `mongodb`, and `better-auth` patched.
