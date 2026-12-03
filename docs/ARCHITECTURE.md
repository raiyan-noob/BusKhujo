# BusKhujo — System Architecture

**Stack:** Plain JavaScript (ES Modules), Next.js (App Router, React), Express.js (Node.js), MongoDB (Official Native Driver), BetterAuth, Tailwind CSS + shadcn/ui (`tsx: false`).  
**Deployment Target:** Vercel (separate `web/` and `server/` projects) + MongoDB Atlas.

---

## 1. Repository Layout

The codebase is separated cleanly into two standalone applications plus documentation:

```text
BusKhujo/
├── docs/                   # PRD, Architecture, Data Model, ADRs
├── web/                    # Client-side Next.js (App Router, Plain JS/JSX, Tailwind + shadcn/ui)
│   ├── src/
│   │   ├── app/            # Bilingual routes, Passenger UI, Operator Portal, Admin Portal
│   │   ├── components/     # UI primitives (shadcn/ui JSX) & domain widgets (SeatMap, TicketCard)
│   │   ├── i18n/           # EN / BN dictionaries & formatting helpers (BDT, Asia/Dhaka)
│   │   └── lib/            # API client, BetterAuth client, validators
│   └── next.config.mjs     # API rewrite proxy to Express server (avoids cross-site cookie issues)
└── server/                 # Server-side Node.js + Express.js API (Plain JS ESM)
    ├── api/                # Vercel serverless entry wrapper exporting Express app
    └── src/
        ├── config/         # Env validation, CORS, timezone constants
        ├── db/             # Shared MongoDB client (global cached for serverless) & index bootstrap
        ├── auth/           # BetterAuth setup (MongoDB adapter, additionalFields, RBAC guards)
        ├── modules/        # Modular domain slices (locations, operators, coaches, trips, bookings, payments)
        ├── middlewares/    # Auth/RBAC, strict plain-JS request validation, central error handler
        └── utils/          # BD phone normalizer, Asia/Dhaka date utils, PNR generator
```

---

## 2. Key Architectural Decisions & Reasoning

### Decision 1: Separate `web/` (Next.js) and `server/` (Express.js) with Next.js Same-Origin Proxy on Vercel
- **Reasoning:** Satisfies the requirement for cleanly separated client (`web/`) and server (`server/`) folders with Express.js while keeping Vercel deployment simple.
- **Cross-Site Cookie Mitigation:** On `*.vercel.app`, `web` and `server` have different subdomains on the Public Suffix List, meaning browser cookies sent directly between them would be treated as third-party/cross-site and frequently blocked.
- **Solution:** `web/next.config.mjs` proxies `/api/auth/:path*` and `/api/v1/:path*` to `SERVER_URL` (`server/` on Vercel). From the browser's perspective, all auth cookies and API calls are **same-origin** (`SameSite=Lax; HttpOnly; Secure`). Meanwhile, `server/` remains a fully independent Express.js application that also supports standard CORS for local development (`http://localhost:3000` -> `http://localhost:5000`).

### Decision 2: Plain JavaScript (ESM) + Zero-Dependency Strict Boundary Validation
- **Reasoning:** User explicitly requested plain JavaScript (`javascript`) without `zod` and with simple-to-medium complexity without TypeScript compilation overhead.
- **Safeguard:** Use strict custom plain-JavaScript boundary validators (with explicit field allowlisting and type/range checks) on all Express request bodies/query params and JSDoc annotations on shared service contracts so runtime invariants remain strong without `.ts` build steps or external schema libraries.

### Decision 3: `shadcn/ui` (Plain JSX Mode) Instead of Mixing with `daisyUI`
- **Reasoning:** Mixing `shadcn/ui` and `daisyUI` creates Tailwind token/class collisions. `shadcn/ui` supports plain JavaScript (`"tsx": false` in `components.json`) and gives accessible, composable primitives (Dialog, Select, Table, Badge, Tabs, Calendar) well suited for seat maps, countdown checkout, and operator dashboards.

### Decision 4: Official `mongodb` Driver (Shared with BetterAuth) Instead of Mongoose
- **Reasoning:** BetterAuth's MongoDB adapter uses a native `mongodb` `Db` instance directly. Sharing one `MongoClient` / `Db` pool across BetterAuth and Express modules avoids dual connection pools (critical for MongoDB Atlas connection limits in serverless Vercel environments) and gives clean, direct control over atomic `findOneAndUpdate` and `session.withTransaction(...)`.

### Decision 5: MongoDB Atomic Seat Locking Without Redis
- **Reasoning:** Vercel serverless functions cannot hold in-memory locks or reliable `setTimeout`/`node-cron` timers across invocations, and adding Redis increases operational cost and complexity.
- **Solution:**
  1. Pre-seed 1 document per seat per trip in `trip_seat_states` with a unique compound index `{ tripId: 1, seatCode: 1 }`.
  2. Acquire locks for 1–4 seats inside a **MongoDB multi-document transaction** (`session.withTransaction`), sorting `seatCode` ascending to eliminate deadlocks.
  3. Treat `status === "LOCKED"` with `lockExpiresAt <= now` as `AVAILABLE` lazily on both reads and atomic writes.
  4. **Deployment Requirement:** MongoDB multi-document transactions require a **replica set**. MongoDB Atlas (including free M0) provides a replica set by default; local development requires MongoDB Atlas or a local single-node replica set (`--replSet rs0`).

### Decision 6: BetterAuth + Secure RBAC (`PASSENGER`, `OPERATOR`, `ADMIN`)
- Public signup creates `PASSENGER` accounts only (`role` is server-controlled with `input: false` in BetterAuth `additionalFields`).
- **Operator Onboarding:**
  - Flow A: Authenticated user submits an Operator Application (`operator_profiles` with `approvalStatus: "PENDING"`) -> Super-Admin approves -> transaction sets `approvalStatus: "APPROVED"` and promotes user `role` to `"OPERATOR"`.
  - Flow B: Super-Admin creates an Operator account/profile directly as `APPROVED`.
- Only `OPERATOR` users with `approvalStatus === "APPROVED"` can publish trips or block seats on their own trips (`trip.operatorId === session.operatorId`).

### Decision 7: Pluggable Payment Gateway Abstraction (Sandbox Now, SSLCommerz Later)
- Checkout creates a `PENDING_PAYMENT` booking + `INITIATED` payment attempt.
- A `PaymentProvider` interface (`initiatePayment`, `verifyCallback`) delegates to:
  - **`SandboxPaymentProvider` (v1):** Redirects to an internal mock payment page allowing `Simulate Success`, `Simulate Failure`, or `Cancel`, calling a signed/server-validated completion endpoint.
  - **`SslCommerzPaymentProvider` (Future):** Calls SSLCommerz Session API (`store_id`, `store_passwd`, `BDT`), redirects to SSLCommerz gateway, and verifies IPN/redirect callbacks via SSLCommerz Order Validation API (`val_id`) inside the idempotent confirmation transaction.

---

## 3. Booking & Payment State Machine

```text
[Seat: AVAILABLE]
       │
       │  Passenger selects 1..4 seats (MongoDB Transaction, sorted seatCodes)
       ▼
[Seat: LOCKED (5 min TTL)] + [Booking: PENDING_PAYMENT] + [Payment: INITIATED]
       │
       ├──► Hold expires (> 5 min) or Payment Failed/Cancelled
       │         └─► [Seat: AVAILABLE (lazy expiry / explicit release)]
       │             [Booking: EXPIRED / FAILED] + [Payment: FAILED / EXPIRED]
       │
       └──► Payment Verified (within 5 min & lock still owned by bookingId)
                 └─► [Seat: BOOKED] + [Booking: CONFIRMED + PNR] + [Payment: PAID]

Edge Case (late webhook after hold expiry & seat taken by someone else):
       └─► [Booking: EXPIRED_PAYMENT_CONFLICT] + [Payment: PAID_CONFLICT] (No double-booking!)
```

---

## 4. API Route Groups (`server/src/modules/`)

- `/api/auth/*` — BetterAuth endpoints (`sign-up`, `sign-in`, `sign-out`, `get-session`)
- `/api/v1/health` — DB connectivity & `Asia/Dhaka` server time check
- `/api/v1/locations` — Public standardized BD districts/hubs (`GET`), Admin CRUD (`POST`, `PATCH`)
- `/api/v1/trips` — Public trip search (`GET /search`), trip detail + live seat map (`GET /:tripId`)
- `/api/v1/bookings` — Passenger lock & initiate checkout (`POST /hold`), my bookings (`GET /my`), e-ticket (`GET /:bookingId`)
- `/api/v1/payments` — Payment initiation & sandbox/future-SSLCommerz callback (`POST /sandbox/complete`, future `POST /sslcommerz/ipn`)
- `/api/v1/operator/*` — Apply as operator, manage coaches/layouts, create/manage trips, counter seat block/unblock, trip manifest
- `/api/v1/admin/*` — Approve/suspend operators, create operator directly, manage locations, view conflict/audit overview

---

## 5. Serverless & Security Safeguards

- **Global MongoDB Client Cache:** Prevents opening new TCP connections on every serverless invocation in `server/api/index.js`.
- **Express Middleware Order:** Mount BetterAuth handler (`app.all("/api/auth/*splat", toNodeHandler(auth))`) **before** `express.json()`.
- **Strict Ownership Checks:** Operators can only mutate coaches, trips, and seat blocks belonging to their own `operatorId`; passengers can only view/pay their own bookings.
- **No Price Trust from Client:** Booking totals are always computed server-side from `trip.seatLayoutSnapshot` fares in BDT.
- **Booking Cutoff Enforcement:** Server rejects hold attempts if `now >= trip.departureAt - cutoffMinutes`.
