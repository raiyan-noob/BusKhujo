# BusKhujo — Pre-Deployment Verification Report (`TASK-022`)

**Date:** `2026-12-10` (`Asia/Dhaka`)  
**Scope:** Milestones M0–M5 local verification (`TASK-001`–`TASK-022`, excluding manual SSLCommerz runtime wiring in `TASK-015`, Vercel deploy in `TASK-023`, and Post-MVP `TASK-024`–`TASK-026`).

---

## 1. Automated Test Summary

| Suite | Command | Scope Covered | Result |
|---|---|---|---|
| **Server Vitest (Unit + Integration + Concurrency)** | `cd server && npm test` (`vitest run --maxWorkers=2`) | Core utils (`Asia/Dhaka`, BD phone, PNR), DB migrations/schemas, BetterAuth RBAC, onboarding, fleet/routes, trip scheduling, public search (`TC-021..023`, `TC-044`), `HOLD_SEATS` (`TC-025..029`, `TC-032`, `TC-033`, `TC-047`), counter sync/manifest (`TC-038`, `TC-039`), operator revenue (`TASK-020`), admin oversight/refunds/analytics (`TC-042`), **50-way concurrent seat hold stress test** | **PASSED** (`10` files, `46/46` tests, `0` double-bookings) |
| **Web Vitest (Components + i18n)** | `cd web && npm test` | EN/BN key parity (`TC-007`), `BdtPrice`/`DhakaDateTime`/`BdPhoneInput`/`LocaleSwitcher`, Auth forms (`TC-045`), Admin & Operator portals (`TASK-011`, `TASK-012`), Search/SeatMap/Checkout/Pay stub/E-Ticket/Dashboard (`TC-024`, `TC-025`, `TC-031`, `TC-040`, `TC-051`), Counter sync/manifest UI (`TASK-019`), Revenue & Admin oversight UI (`TASK-020`, `TASK-021`) | **PASSED** (`7` files, `23/23` tests) |
| **Next.js Production Build** | `cd web && npm run build` | All 23 routes compiled (`Next.js 15.5.29`, `20/20` static pages prerendered) with security headers in `next.config.mjs` | **PASSED** (`exit code 0`) |
| **Playwright E2E (Chromium Desktop & Mobile 360px)** | `cd web && npx playwright test --project=chromium-desktop-1280 --project=chromium-mobile-360` | `TC-049` zero horizontal overflow in `EN`/`BN` at `1280x800` & `360x800`, `TC-045` open-redirect blocking, `TC-050` print CSS header hiding | **PASSED** (`6/6` tests in `8.0s`) |

---

## 2. Security & Dependency Audit

- **Codebase XSS Scan:** Verified zero occurrences of `dangerouslySetInnerHTML` across `web/src/` and `server/src/`.
- **Web Security Headers:** Configured `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy` in `web/next.config.mjs`.
- **Dependency Audit (`npm audit --omit=dev`):**
  - **`server/`:** `4` vulnerabilities reported (`1` moderate `@vitest/mocker` dev-tree entry surfaced in audit metadata, `mongodb` `<7.8.0` SRV advisory fixable via breaking upgrade to `mongodb@7.10.0`, `tinypool` dev dependency).
  - **`web/`:** `2` vulnerabilities reported (`postcss <=8.5.22` via `next`, fixable via breaking upgrade to `next@16.5.1`).
  - *Action Note:* Production dependency major-version upgrades (`mongodb@7.10.0`, `next@16.5.1`) are intentionally deferred for dedicated compatibility verification before cutover.

---

## 3. Items Deferred / Not Executed Locally

- **`TASK-015` Live SSLCommerz Payment Runtime (`TC-034`–`TC-037`):** Intentionally scaffolded with `TODO(MANUAL-SSLCOMMERZ)` comments returning `501 SSLCOMMERZ_NOT_IMPLEMENTED` per user instruction to integrate SSLCommerz manually.
- **`TC-048` `k6` Staging Load Test:** Executable `k6` script created at `docs/testing/k6-load-test.js`; staging run awaits live Staging cluster deployment (`TASK-023`).
- **Firefox / WebKit Playwright Browser Binaries:** Configured in `web/playwright.config.mjs` (`firefox-desktop`, `webkit-mobile-375`); only `chromium` was installed and executed locally (`6/6`).
- **`TASK-023` Vercel Deployment Setup:** Excluded per current scope request.
