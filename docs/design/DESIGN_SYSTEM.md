# BusKhujo — UX Architecture & Design System Specification

**Document ID:** `BUSKHUJO-UX-1.0`  
**Target Platform:** Mobile-First Responsive Web (`web/` — Next.js App Router, Tailwind CSS + `shadcn/ui`)  
**Locales:** Bilingual English (`en`) & Bangla (`bn`)  
**Baseline References:** [PRD.md](../PRD.md) | [SRS.md](../requirements/SRS.md) | [ARCHITECTURE.md](../ARCHITECTURE.md)

---

## 1. UX Principles (Bangladesh Intercity Context)

1. **Thumb-First Mobile Usability:** Overwhelming majority of Bangladeshi intercity travelers search and book on mid-range Android smartphones (`360px–412px` width). Primary CTAs, search inputs, seat taps (`>= 44x44px`), and checkout summaries live cleanly within mobile reach with sticky bottom action bars.
2. **Sunlight & Low-Bandwidth Resilience:** High-contrast typography and clean vector/CSS UI (no heavy hero videos or bloated illustrations) ensure readability at bus counters/terminals and fast loading on 3G/4G mobile data.
3. **Bilingual Parity (`en` / `bn`):** Bangla is a first-class experience, not a cramped afterthought. Layouts accommodate ~20–30% wider Bangla button/label strings without truncation, and numerals/BDT/times adapt cleanly per locale while keeping seat codes (`A1`, `B2`) and PNR codes (`BK-...`) universally legible.
4. **Trust Through Radical Clarity:** Show exact BDT fare (`৳1,200` / `৳১,২০০`), zero hidden fees (`BR-005`), explicit non-cancellable notice before payment (`BR-006`), and a live 5-minute countdown during seat hold (`BR-004`).
5. **Screenshot-Friendly Digital Ticket:** Even without SMS confirmation in v1, travelers frequently screenshot or save PDFs on WhatsApp/Messenger for counter/conductor verification; the E-Ticket view must fit cleanly on a single mobile viewport/A4 print sheet.

---

## 2. Information Architecture & Page Hierarchy

```text
/ (Homepage & Search)
├── /search                         # Search results + filters + sort (query params preserved)
├── /trips/[tripId]                 # Trip details, stops, policies & Interactive Seat Map
├── /auth
│   ├── /auth/login                 # Sign In (supports ?redirect= back to seat selection)
│   ├── /auth/register              # Passenger Registration (Name, Email, BD Phone, Password)
│   └── /auth/apply-operator        # Authenticated Passenger -> Operator Application form
├── /checkout/[bookingId]           # Passenger Info + 5-min Hold Countdown + Payment Launcher
│   └── /checkout/[bookingId]/pay   # Sandbox Payment Simulator (future SSLCommerz redirect)
├── /tickets/[bookingId]            # Booking Confirmation & Printable/Downloadable E-Ticket
├── /dashboard                      # Passenger Dashboard: My Bookings, E-Tickets, Profile, Locale
│
├── /operator                       # Operator Portal (Role: OPERATOR + APPROVED; gate for PENDING)
│   ├── /operator                   # Operator Dashboard (Today's trips, occupancy, alerts)
│   ├── /operator/fleet             # Buses & Seat Layout Templates (2x2, 2x1, Sleeper)
│   ├── /operator/routes            # Routes & Ordered Boarding/Dropping Stops
│   ├── /operator/trips             # Trip Scheduler & Trip List
│   ├── /operator/trips/[tripId]    # Live Seat Map (Counter Block/Unblock) & Passenger Manifest
│   └── /operator/revenue           # Revenue Overview (Gross BDT confirmed sales & seat breakdown)
│
└── /admin                          # Super-Admin Portal (Role: ADMIN)
    ├── /admin                      # Admin Dashboard & Conflict/Approval Alerts
    ├── /admin/operators            # Pending Verification Queue, Operator List, Create Operator
    ├── /admin/locations            # Standardized Bangladesh Intercity Hub Catalog (EN/BN)
    ├── /admin/bookings             # Platform-Wide Trips, Bookings & EXPIRED_PAYMENT_CONFLICT Queue
    ├── /admin/users                # User Directory & Account Status Management
    └── /admin/analytics            # Reports & Analytics (Route demand, hold conversion, BDT GMV)
```

---

## 3. Navigation Structure

### 3.1 Passenger & Public Navigation
- **Mobile (`< 768px`):**
  - **Top Header (`56px`):** Brand logo (`BusKhujo` / `বাসখুঁজো`) | `EN | বাং` pill toggle | Hamburger / Account Avatar menu.
  - **Contextual Sticky Bottom Bar** on `/trips/[tripId]` (selected seats + total BDT + `Continue`) and `/checkout/[bookingId]` (countdown + `Pay Now`).
  - **Bottom Nav (Logged-in Passenger Dashboard contexts):** `Search` | `My Bookings` | `Profile`.
- **Desktop (`>= 1024px`):**
  - **Top Navbar (`64px`):** Logo | `Search Buses` | `My Bookings` (if logged in) | `For Operators` (apply or portal shortcut) | `EN | বাং` toggle | Auth CTA (`Sign In / Register` or User Avatar dropdown with Role Portal switch).

### 3.2 Operator & Admin Portals
- **Mobile (`< 1024px`):** Top bar (`Portal Title` + `EN | বাং` + Drawer trigger) + Slide-over Navigation Drawer (`shadcn Sheet`).
- **Desktop (`>= 1024px`):** Fixed Left Sidebar (`240px`) with role badge (`Operator: Green Bangla` / `Super-Admin`), active route highlight, quick link back to `Passenger View`, and bottom user/logout footer.

---

## 4. Design System: Typography & Color Palette

### 4.1 Typography (Dual-Script EN + BN Pairing)
- **Latin / UI Sans:** `Plus Jakarta Sans` (headings) + `Inter` (body/tables) via `next/font/google`.
- **Bangla Sans:** `Hind Siliguri` (weights `400, 500, 600, 700`) via `next/font/google` — tuned for crisp screen rendering alongside Latin metrics without vertical baseline clipping.
- **Monospace / Tabular Data:** `JetBrains Mono` + `font-variant-numeric: tabular-nums` for PNR codes (`BK-261202-7F3A`), countdown timer (`04:32`), BDT fares (`৳1,200`), and seat codes (`A1`).

| Token | Mobile Size / Line-Height | Desktop Size / Line-Height | Weight | Usage |
|---|---|---|---|---|
| `display` | `24px / 32px` | `32px / 40px` | `700` | Hero headline, E-Ticket route title |
| `h1` | `20px / 28px` | `24px / 32px` | `700` | Page headers |
| `h2` | `18px / 26px` | `20px / 28px` | `600` | Section / Card titles |
| `body` | `15px / 22px` | `15px / 22px` | `400` | Forms, trip metadata (`1.55` line-height safe for Bangla vowel signs) |
| `caption` | `13px / 18px` | `13px / 18px` | `500` | Badges, counter addresses, timestamps |
| `mono-price` | `18px / 24px` | `20px / 26px` | `700` | BDT fares & timer |

### 4.2 Color Palette (WCAG AA Accessible)
Inspired by Bangladesh transit trust and highway clarity—emerald green primary paired with warm amber urgency accents and high-contrast slate surfaces:

| Semantic Token | Hex | Contrast Role | Usage |
|---|---|---|---|
| `--bg-canvas` | `#F8FAFC` | Light surface | App background |
| `--bg-surface` | `#FFFFFF` | Card surface | Cards, seat map container, ticket |
| `--text-primary` | `#0F172A` | `15.9:1` on white | Headings, route names, prices |
| `--text-secondary` | `#475569` | `7.1:1` on white | Timestamps, bus types, stops |
| `--brand-primary` | `#047857` (Emerald 700) | `5.4:1` white text | Primary CTAs (`Search`, `Continue`, `Pay`), brand accent |
| `--brand-hover` | `#065F46` | `7.3:1` white text | Hover/pressed state |
| `--accent-warm` | `#D97706` (Amber 600) | Warnings / Holds | `5-min` hold timer (`< 60s` turns danger), `PENDING` badges |
| `--status-success` | `#15803D` | `CONFIRMED` / `PAID` | Ticket confirmed, operator approved |
| `--status-danger` | `#B91C1C` | `5.9:1` white text | Errors, `409` seat conflict, urgent timer, `EXPIRED_PAYMENT_CONFLICT` |
| `--border-subtle` | `#E2E8F0` | Card/input borders | Dividers, seat grid outlines |

### 4.3 Seat State Visual Semantics (Color + Shape/Icon Accessibility)
Never rely on color alone for seat availability:

| Seat Status | Visual Style | Label / Indicator | Interactive? |
|---|---|---|---|
| **Available** | White fill (`#FFFFFF`), Emerald border (`#059669`), dark text | Seat code (`A1`) | **Yes** (Tap to select) |
| **Selected (Yours)** | Solid Emerald fill (`#047857`), white bold text + subtle check dot | `A1 ✓` | **Yes** (Tap to deselect) |
| **Locked (In Checkout)** | Soft Amber fill (`#FEF3C7`), dashed Amber border, clock icon | Small `⏱` mark | **No** (Disabled) |
| **Booked (Sold)** | Slate fill (`#CBD5E1`), muted text, lock/person mark | Crossed/solid muted | **No** (Disabled) |
| **Blocked (Counter)** | Striped/Slate-Dark (`#E2E8F0` hatch), counter badge (`C`) | Counter/slash mark | **No** (Operator toggleable only) |

---

## 5. Reusable Component Inventory (`shadcn/ui` JSX + Domain Components)

- **Base Primitives (`web/src/components/ui/`):** `Button`, `Input`, `Label`, `Select`, `Combobox` (searchable BD districts), `Card`, `Badge`, `Dialog`, `Sheet` (mobile filter/nav drawers), `Tabs` (Upper/Lower deck & booking status filters), `Table`, `Alert`, `Skeleton`, `Toast`.
- **Domain Components (`web/src/components/domain/`):**
  - `LocaleSwitcher` — Persists `en` / `bn` preference and re-renders localized strings + numerals.
  - `BdPhoneInput` — `+880` fixed prefix badge, accepts `017...` or `17...`, validates `01[3-9]XXXXXXXX` live.
  - `BdtPrice` — Formats integer Taka cleanly (`৳1,200` in EN, `৳১,২০০` in BN).
  - `DhakaDateTime` — Formats UTC instants strictly in `Asia/Dhaka` (`10:30 PM`, `০২ ডিসেম্বর ২০২৬`).
  - `RouteSearchForm` — Origin/Destination swap button, searchable BD hub combobox, `Asia/Dhaka` date quick-picks (`Today`, `Tomorrow`, Calendar).
  - `TripSummaryCard` — Operator name, coach badge (`AC`/`Sleeper`), departure/duration/arrival timeline, available seats count, BDT fare, `View Seats` CTA.
  - `SeatMapGrid` — Renders `2x2`, `2x1`, or `SLEEPER_2x1` with driver wheel icon at top-right (Bangladesh right-hand drive buses!), aisle gap, and `LOWER`/`UPPER` deck tabs.
  - `HoldCountdownBanner` — Server-synchronized `holdExpiresAt` countdown with amber->red transition at `< 60s`.
  - `DigitalTicketCard` — Printable (`@media print`) E-Ticket with PNR, QR/verification box, trip snapshot, boarding/dropping counters, and passenger seat list.
  - `StateBlocks` (`LoadingSkeleton`, `EmptyState`, `ErrorBanner`) — Standardized across all views.

---

## 6. Responsive Breakpoints & Layout Behavior

| Breakpoint | Width | Key Layout Adaptations |
|---|---|---|
| **Mobile (Base)** | `360px – 767px` | Single-column stacked search form; filter controls inside bottom `Sheet`; seat map centered with `44px` tap targets; sticky bottom checkout bar; operator/admin tables collapse into summary cards. |
| **Tablet** | `768px – 1023px` | 2-column search bar; trip details + seat map side-by-side (`50% / 50%`); collapsible sidebar drawer. |
| **Desktop** | `1024px+` | Centered `1200px` max-width container; persistent left filter sidebar (`280px`) on `/search`; 2-column seat map (`60%`) + sticky booking summary (`40%`) on `/trips/[tripId]`; persistent left nav (`240px`) for Operator/Admin. |

---

## 7. Standard State Matrix (Loading, Empty, Error, Success)

| State Type | Pattern & User Guidance |
|---|---|
| **Loading** | Skeleton cards matching exact layout geometry (`TripSummaryCard` skeletons, seat-grid pulse placeholder) so layout shift (`CLS`) stays near zero. Spinners inside submit buttons (`Locking seats...` / `সিট লক হচ্ছে...`) prevent double-taps. |
| **Empty** | Friendly icon + plain-language explanation + next action: e.g., Search empty -> *"No buses found for this route/date"* + quick buttons for *"Next Day"* or *"Clear Filters"*; My Bookings empty -> *"No trips booked yet"* + *"Search Buses"* CTA. |
| **Error (Validation / Network)** | Inline field errors below inputs (e.g., invalid BD phone) + dismissible top `Alert` with `Retry` button on transient `503` / network failures. |
| **Conflict (`409 SEAT_CONFLICT`)** | Inline danger banner listing conflicting seat code(s) (e.g., *"Seat B2 was just taken"*), automatic refresh of `SeatMapGrid`, and preserved selection for remaining valid seats. |
| **Hold Expired (`HOLD_EXPIRED`)** | Blocking modal/banner on checkout when timer hits `00:00`, disabling payment CTA and offering one-tap *"Re-select Seats on This Trip"* back to `/trips/[tripId]`. |
| **Success** | Clear green confirmation banner, instant transition to Digital Ticket (`/tickets/[bookingId]`), and toast confirmations for Operator actions (Trip published, Seat blocked). |
