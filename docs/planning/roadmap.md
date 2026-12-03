# BusKhujo — Implementation Roadmap & Prioritized Backlog

**Document ID:** `BUSKHUJO-PLAN-RM-1.0`  
**Date:** `2026-12-02` (`Asia/Dhaka`)  
**Package Manager:** `npm` (Node `24+`)  
**Baseline References:** [PRD.md](../PRD.md) | [ARCHITECTURE.md](../ARCHITECTURE.md) | [SRS.md](../requirements/SRS.md) | [DATABASE_DESIGN.md](../database/DATABASE_DESIGN.md) | [DESIGN_SYSTEM.md](../design/DESIGN_SYSTEM.md) | [threat-model.md](../security/threat-model.md) | [test-strategy.md](../testing/test-strategy.md)

---

## 1. Repository Structure (Two-App Repo, Independent `npm` Projects)

To keep Vercel deployment simple (one Vercel project per app directory) and avoid monorepo build tooling overhead, BusKhujo uses a **single Git repository containing two self-contained plain-JavaScript applications**:

```text
BusKhujo/
├── .gitignore
├── README.md
├── docs/                       # Approved PRD, Architecture, SRS, DB, UX, Security, QA, Planning
├── server/                     # Express.js + BetterAuth + MongoDB API (Root Dir for API Vercel project)
│   ├── package.json
│   ├── .env.example
│   ├── vercel.json
│   ├── api/index.js            # Vercel serverless entry exporting Express app
│   ├── src/                    # Modular backend source + DB migrations/seeders
│   └── tests/                  # Vitest + Supertest + MongoMemoryReplSet suites
└── web/                        # Next.js App Router + Tailwind + shadcn/ui JSX (Root Dir for Web Vercel project)
    ├── package.json
    ├── .env.example
    ├── next.config.mjs         # Proxies /api/auth/* & /api/v1/* -> SERVER_URL
    ├── components.json         # shadcn/ui config ("tsx": false)
    ├── src/                    # App Router pages, components, i18n, hooks, lib
    └── tests/                  # Vitest + RTL component tests & Playwright E2E
```

**Why this over npm workspaces/Turborepo?**  
Each folder installs cleanly with `npm install`, builds independently on Vercel (`Root Directory = web` and `Root Directory = server`), and avoids cross-directory bundler issues in serverless deployments.

---

## 2. Frontend Module Breakdown (`web/src/`)

| Module / Directory | Responsibility |
|---|---|
| `app/` (Public & Passenger) | `/` (Search Home), `/search` (Results + Filters + Sort), `/trips/[tripId]` (Details + Seat Map), `/checkout/[bookingId]` (+ `/pay` Sandbox), `/tickets/[bookingId]` (Printable E-Ticket), `/dashboard` (My Bookings + Profile) |
| `app/auth/` | `/auth/login` (safe `?redirect=`), `/auth/register` (`BdPhoneInput`), `/auth/apply-operator` |
| `app/operator/` | `/operator` (Dashboard + `PENDING` gate), `/fleet` (Layouts & Buses), `/routes` (Corridors & Stops), `/trips` (Scheduler & List), `/trips/[tripId]` (Counter Block & Manifest), `/revenue` |
| `app/admin/` | `/admin` (Dashboard & Alerts), `/operators` (Approval Queue & Direct Create), `/locations` (BD Hubs), `/bookings` (Platform Trips & `EXPIRED_PAYMENT_CONFLICT` Queue), `/users`, `/analytics` |
| `components/ui/` | Plain `.jsx` `shadcn/ui` primitives (`button`, `input`, `select`, `dialog`, `sheet`, `tabs`, `table`, `badge`, `alert`, `skeleton`) |
| `components/domain/` | `LocaleSwitcher`, `BdPhoneInput`, `BdtPrice`, `DhakaDateTime`, `RouteSearchForm`, `TripSummaryCard`, `SeatMapGrid`, `HoldCountdownBanner`, `DigitalTicketCard`, `StateBlocks` |
| `i18n/` | `en.json`, `bn.json`, `LocaleProvider.jsx`, localized numeral/date helpers (`Asia/Dhaka`, `BDT`) |
| `lib/` | `apiClient.js` (same-origin fetch wrapper), `authClient.js` (BetterAuth React client), `constants.js`, `validators.js` |

---

## 3. Backend Module Breakdown (`server/src/`)

| Module / Directory | Responsibility |
|---|---|
| `config/` | `env.js` (fail-fast env schema validation), `constants.js` (`Asia/Dhaka`, `HOLD_TTL_SECONDS`, `MAX_SEATS=4`, `SANDBOX` production lockout guard) |
| `db/` | `client.js` (global cached `MongoClient` + `withTransaction` retry helper), `migrations/` (idempotent index & `$jsonSchema` runner), `seeds/` (standardized BD hubs & bootstrap Admin) |
| `auth/` | `betterAuth.js` (`mongodbAdapter(db)`, `additionalFields` with `role` `input: false`, `trustedOrigins`) |
| `middlewares/` | `requireAuth.js`, `requireRole.js`, `requireApprovedOperator.js`, `validate.js` (strict allowlisted plain-JS parser), `rateLimiter.js`, `errorHandler.js` (sanitized errors + `requestId`) |
| `utils/` | `phone.js` (BD `+8801...` normalizer), `dhakaTime.js`, `pnr.js`, `audit.js` (`audit_logs` writer), `regex.js` |
| `modules/locations/` | Public active hubs + Admin CRUD |
| `modules/operators/` | Operator application (`PENDING`), profile lookup, Admin approval/suspension/direct creation |
| `modules/fleet/` | `bus_seat_layouts` (`2x2`, `2x1`, `SLEEPER_2x1`) & `buses` CRUD (scoped by `operatorId`) |
| `modules/routes/` | `routes` & ordered `route_stops` CRUD (scoped by `operatorId`) |
| `modules/trips/` | Trip creation (snapshots + pre-seeded `trip_seat_inventory`), public search/filter/sort, live seat map DTO projection, operator counter block/unblock, manifest, trip cancellation |
| `modules/bookings/` | Atomic `HOLD_SEATS` transaction (`1..4` seats, sorted, 5m lock, `BR-012` anti-hoarding), `My Bookings`, E-Ticket retrieval |
| `modules/payments/` | Pluggable `PaymentProvider` interface, `SandboxPaymentProvider`, idempotent `CONFIRM_PAYMENT` transaction, `EXPIRED_PAYMENT_CONFLICT` -> `refunds` audit handler |
| `modules/admin/` | Platform trips/bookings/conflicts list, refund resolution update, user status management, analytics aggregations |

---

## 4. Shared Contracts & Validation Strategy (Plain JS + JSDoc, Zero Zod)

Because `web/` and `server/` deploy as isolated Vercel Root Directories without a shared monorepo build step:
1. **Authoritative Runtime Boundary (`server/`):** Every Express endpoint validates `params`, `query`, and `body` using zero-dependency strict plain-JavaScript boundary validators (explicit field allowlisting, type/enum/range checks, and rejection of unknown fields or NoSQL `$`-operator payloads), backed by MongoDB `$jsonSchema` validators.
2. **Client Validation Mirror (`web/src/lib/`):** `web/` maintains lightweight client-side plain-JS helper validators (`constants.js`, `validators.js`) matching business constants (`MAX_SEATS = 4`, `HOLD_TTL_MINUTES = 5`, BD phone regex, `COACH_TYPES`) for instant mobile UX feedback.
3. **Contract Synchronization:** JSDoc typedefs in `server/src/` + API integration tests (`Supertest`) and `TC-001`–`TC-008` verify parity between client and server rules on every slice.

---

## 5. Database Migration & Seeding Strategy (MongoDB)

MongoDB does not use SQL table DDL migrations, yet **indexes, `$jsonSchema` validators, and reference data** still require deterministic versioning:
- **Migration Runner (`server/src/db/migrations/runner.js`):**
  - Tracks applied migrations in a `schema_migrations` collection (`{ version, name, appliedAt }`).
  - Each numbered migration (`001_core_indexes_and_validators.js`, etc.) is **idempotent** (`createIndex`, `collMod` for `$jsonSchema`) and safe to run during CI and pre-deploy release hooks.
- **Seed Scripts (`server/src/db/seeds/`):**
  - `seedLocations.js`: Idempotent upsert (`slug` key) of standardized Bangladesh intercity hubs (`Dhaka`, `Chattogram`, `Cox's Bazar`, `Sylhet`, `Rajshahi`, `Khulna`, `Rangpur`, `Barishal`, `Bogura`, `Cumilla`, `Mymensingh`, `Jessore`, etc.) with `nameEn` and `nameBn`.
  - `seedAdmin.js`: Idempotent bootstrap of initial `ADMIN` user from explicit `SEED_ADMIN_*` env vars (never hardcoded credentials in code).

---

## 6. Development Environment Setup

### Prerequisites
- `Node.js >= 24.x` (`v24.18.0` verified locally) & `npm >= 12.x` (`12.2.0` verified locally)
- `Git` (`2.52.0` verified locally)
- **MongoDB Replica Set** (required for `session.withTransaction`):
  - **Option A (Recommended):** Free MongoDB Atlas `M0` cluster (replica set enabled by default).
  - **Option B (Local):** Docker or local `mongod --replSet rs0` initialized via `rs.initiate()`.

### Local Run Flow
1. `cd server && npm install` -> configure `server/.env` -> `npm run db:migrate && npm run db:seed` -> `npm run dev` (Express on `http://localhost:5000`).
2. `cd web && npm install` -> configure `web/.env.local` (`SERVER_URL=http://localhost:5000`) -> `npm run dev` (Next.js on `http://localhost:3000`, proxying `/api/*` to `:5000`).

---

## 7. Environment Variable Structure

### `server/.env.example` (Strictly Backend Secrets)
```dotenv
NODE_ENV=development
APP_ENV=development
PORT=5000
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/buskhujo?retryWrites=true&w=majority
BETTER_AUTH_SECRET=<min-32-byte-random-hex>
BETTER_AUTH_URL=http://localhost:5000
CORS_ORIGINS=http://localhost:3000
TRUST_PROXY=1
PAYMENT_PROVIDER=SANDBOX
ALLOW_SANDBOX_PAYMENTS=true
HOLD_TTL_SECONDS=300
MAX_SEATS_PER_BOOKING=4
MAX_ACTIVE_HOLDS_PER_USER=2
# Bootstrap admin seeding only (optional after first run)
SEED_ADMIN_EMAIL=
SEED_ADMIN_PASSWORD=
SEED_ADMIN_PHONE=
```

### `web/.env.example` (Zero Secrets)
```dotenv
SERVER_URL=http://localhost:5000
NEXT_PUBLIC_APP_NAME=BusKhujo
NEXT_PUBLIC_DEFAULT_LOCALE=en
```

---

## 8. Git Branching & Commit Conventions

- **Branching Model (Trunk-Based Lightweight):**
  - `main`: Always deployable; passes full CI & build checks.
  - Feature/Slice branches: `feat/slice-1-foundation`, `feat/slice-2-operator-supply`, `feat/slice-3-booking-mvp`, `fix/<issue>`, `docs/<topic>`.
- **Conventional Commits:**
  - `docs(planning): add roadmap and task breakdown`
  - `feat(server): implement atomic hold_seats transaction`
  - `feat(web): build bilingual seat map grid component`
  - `test(bookings): add 50-way concurrent seat lock race tests`
  - `fix(payments): handle expired hold payment conflict idempotently`

---

## 9. Development Milestones & Prioritized Backlog

> **MVP-First Priority:** Milestones **M0–M3** deliver a complete end-to-end working booking flow (Admin approves Operator -> Operator publishes Bus/Route/Trip -> Passenger searches, locks seats for 5m, pays via Sandbox, gets E-Ticket) *before* operational analytics, advanced admin reports, or post-v1 features.

### Prioritized Backlog Tiers
- **P0 (MVP End-to-End Core — M0 to M3):** Git/scaffold, DB migrations & BD seeds, BetterAuth + BD phone + RBAC, Admin approve operator, Operator layout/bus/route/trip creation, Search/Filter/Sort, Live Seat Map, Atomic 5-min Hold, Sandbox Payment + Idempotent Confirm, Digital E-Ticket + My Bookings, Bilingual `EN`/`BN`.
- **P1 (Operational Completeness & Hardening — M4 to M5):** Operator Counter Seat Block/Unblock + Conflict Guard, Passenger Manifest, Operator Revenue Overview, Admin Conflict/Refund Audit Queue, User Management, Analytics, Full Concurrency/Security/Playwright/Load verification, Vercel Staging & Production setup.
- **P2 (Post-MVP Extensions — M6, Out of v1 Scope):** SSLCommerz Payment Gateway + IPN Validation, Automated Passenger Cancellation & Refund Workflows, Promotional Coupons, Multi-Staff Operator Accounts (`operator_staff`), Email/SMS Notification Adapters.

---

## 10. Milestone Order & Testing Checkpoints

| Milestone | Scope | Primary Testing Checkpoint (`test-cases.md`) |
|---|---|---|
| **M0: Baseline & Repo Init** | Git init, `.gitignore`, `README.md`, commit `docs/` | Verify clean repo status & toolchain |
| **M1: Foundation & Auth** | `server/` & `web/` skeletons, DB migrations/seeds, BD/Dhaka utils, BetterAuth, EN/BN shell | `TC-001`–`TC-011`, `TC-043`, `TC-045` (Unit, Auth, Security) |
| **M2: Operator Supply & Admin Gate** | Locations CRUD, Operator apply/approve/create, Coach layouts, Buses, Routes/Stops, Trips + pre-seeded seats | `TC-012`–`TC-020`, `TC-041` (RBAC, Snapshot, Per-Trip Isolation) |
| **M3: End-to-End Booking MVP** | Search/Filter/Sort, Live Seat Map, `HOLD_SEATS` (5m), Sandbox Checkout, `CONFIRM_PAYMENT`, E-Ticket, My Bookings | `TC-021`–`TC-037`, `TC-044` (Concurrency, Expiry, Idempotency, E2E) |
| **M4: Counter Sync & Dashboards** | Counter block/unblock, Manifest, Operator Revenue, Admin Conflict/Refund Queue, User Mgmt, Analytics | `TC-038`–`TC-042` (Sync failure, Conflict refund audit) |
| **M5: Hardening & Vercel Launch** | Security audit, `k6` load test, Playwright cross-browser/mobile `en`/`bn`, Vercel Staging -> Production | `TC-046`–`TC-051` + Full Go/No-Go Gate (`test-strategy.md §6`) |

---

## 11. Deployment Milestones

1. **Local Replica-Set Verification:** Full `M1–M4` tested locally with `MongoMemoryReplSet` / local Atlas dev DB (`web` `:3000` -> `server` `:5000`).
2. **CI Automated Gate (GitHub Actions):** Runs Unit, Integration, API, DB Transaction, Concurrency, Component tests, `npm audit`, and `next build` on every push/PR.
3. **Vercel Preview / Staging Deployment:**
   - Deploy `server/` Vercel project (`Root Directory: server`, connected to Atlas Staging Cluster, `ALLOW_SANDBOX_PAYMENTS=true`).
   - Deploy `web/` Vercel project (`Root Directory: web`, `SERVER_URL=<server-staging-url>`).
   - Run Playwright E2E + `k6` baseline against Staging (`TC-048`–`TC-050`).
4. **Production Readiness Cutover:** Dedicated Atlas Production cluster, `SEED_ADMIN_*` initial admin bootstrap, verify `SANDBOX` lockout plan (`THREAT-05`) before connecting live SSLCommerz credentials in **M6**.
