# BusKhujo — Operator & Administrator Journeys and Low-Fidelity Wireframes

**Scope:**  
- **Operator Portal (Screens 1–6):** `/operator/*`  
- **Administrator Portal (Screens 1–5):** `/admin/*`  
**Baseline:** [PRD.md](../PRD.md) | [SRS.md](../requirements/SRS.md) | [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)

---

## PART A: OPERATOR PORTAL (`/operator`)

### Operator Access & Governance States
- **`PENDING` Operator:** Sees an informative status banner *"Application Under Review by BusKhujo Admin"* with submitted details; scheduling/fleet tabs are locked until `APPROVED`.
- **`SUSPENDED` Operator:** Read-only view of historical trips/manifests with warning banner; cannot publish new trips.
- **`APPROVED` Operator:** Full access to fleet, routes, schedules, counter seat blocking, manifests, and revenue overview—strictly scoped to their own `operatorId`.

---

### Operator Screen 1: Operator Dashboard (`/operator`)

#### Desktop & Mobile Summary Layout
```text
+-------------------------------------------------------------------+
| [Sidebar]        Operator Dashboard (Green Bangla)     [EN|বাং]   |
|  • Dashboard     +----------------------------------------------+ |
|  • Fleet &Seats  | Today's Trips: 4  | Booked Seats: 98 / 144   | |
|  • Routes        | Counter Blocked:12| Gross Sales Today:৳137k  | |
|  • Trips         +----------------------------------------------+ |
|  • Revenue                                                        |
|                  Quick Actions: [+ Schedule Trip] [+ Block Seat]  |
|                  Upcoming Departures (Asia/Dhaka)                 |
|                  +----------------------------------------------+ |
|                  | 10 Dec 10:30 PM | DHK->CXB | AC | 28/36 |Manage|
|                  | 10 Dec 11:15 PM | DHK->SYL | AC | 19/36 |Manage|
|                  +----------------------------------------------+ |
+-------------------------------------------------------------------+
```
*(Mobile `< 1024px`: KPI cards stack 2x2; sidebar moves into top-left `Sheet` drawer; departures render as tap-friendly cards.)*

---

### Operator Screen 2: Bus & Seat Layout Management (`/operator/fleet`)

#### User Journey
Create reusable Seat Layout Templates (`2x2`, `2x1`, `SLEEPER_2x1`) -> Register fleet buses referencing a template -> Assign buses to trips without affecting other trips' availability.

#### Wireframe (`Desktop 2-Column / Mobile Stacked`)
```text
+-------------------------------------------------------------------+
| Fleet & Seat Layouts                  [+ New Layout] [+ Add Bus]  |
| [ Layouts (3) ]   [ Fleet Buses (5) ]                             |
+-------------------------------------------------------------------+
| Layout Builder Modal / Split View:                                |
| Left: Form                        | Right: Live Layout Preview    |
| Name (EN)*: [Hino 1J AC 36 Seat]  |  [Front]            [Driver]  |
| Name (BN) : [হিনো ১জে এসি]        |   A1   A2  |  A3   A4         |
| Type*     : [ 2x2 Standard    v ] |   B1   B2  |  B3   B4         |
| Decks     : (●) 1 Deck ( ) 2 Deck |   ... (9 rows x 4 = 36)       |
| Rows      : [ 9 ]                 |                               |
| [ Save Layout Template ]          |  Total Seats: 36              |
+-------------------------------------------------------------------+
| Fleet Buses Table:                                                |
| Coach No.      | Title          | Type     | Layout     | Status  |
| DM-BA-11-4402  | Hino 1J Gold   | AC       | 2x2 (36)   | Active  |
| DM-BA-11-9010  | Volvo Sleeper  | SLEEPER  | 2x1 (30)   | Active  |
+-------------------------------------------------------------------+
```

---

### Operator Screen 3: Route Management (`/operator/routes`)

#### User Journey
Select standardized Origin & Destination BD hubs (`locations`) -> Define corridor code -> Add ordered `route_stops` (`BOARDING`, `DROPPING`, `BOTH`) with time offsets and optional Bangla names.

#### Wireframe
```text
+-------------------------------------------------------------------+
| Routes & Boarding/Dropping Stops                 [+ Create Route] |
+-------------------------------------------------------------------+
| Route: Dhaka -> Cox's Bazar (DHK-CXB-01) • Est: 10h 00m • Active  |
| Ordered Stops:                                                    |
| #1 [BOARDING] Gabtoli Terminal (গাবতলী)        +0 min   [Edit]    |
| #2 [BOARDING] Fakirapool Counter (ফকিরাপুল)    +45 min  [Edit]    |
| #3 [DROPPING] Dampara Counter (Chattogram)     +360 min [Edit]    |
| #4 [DROPPING] Kolatoli Point (কলাতলী)          +600 min [Edit]    |
| [+ Add Stop]                                                      |
+-------------------------------------------------------------------+
```

---

### Operator Screen 4: Trip Scheduling (`/operator/trips`)

#### User Journey
Pick Route + Bus + Departure/Arrival (`Asia/Dhaka`) + Base Fare (`BDT`) + Online Booking Cutoff (`bookingCutoffMinutes`, default `30`) -> Publish Trip (atomically creates trip-specific `trip_seat_inventory`).

#### Wireframe
```text
+-------------------------------------------------------------------+
| Schedule New Trip                                                 |
+-------------------------------------------------------------------+
| Route*      : [ Dhaka -> Cox's Bazar (DHK-CXB-01)             v ] |
| Fleet Bus*  : [ DM-BA-11-4402 • Hino 1J Gold (AC, 36 seats)   v ] |
|-------------------------------------------------------------------|
| Departure (Asia/Dhaka)* : [ 2026-12-10 ] [ 22:30 ]                |
| Arrival (Asia/Dhaka)*   : [ 2026-12-11 ] [ 08:30 ]                |
| Base Fare (BDT ৳)*      : [ 1400 ]                                |
| Online Cutoff (mins)*   : [ 30 ] (Stops online sales 30m prior)   |
| (Optional Sleeper Deck Pricing if 2-deck layout selected)         |
|-------------------------------------------------------------------|
| [ Publish Trip & Initialize 36 Seats ]                            |
+-------------------------------------------------------------------+
```

---

### Operator Screen 5: Booking, Counter Sync & Passenger Management (`/operator/trips/[tripId]`)

#### User Journey
Select scheduled trip -> Inspect live seat map (`Available`, `Locked`, `Booked`, `Blocked`) -> Tap `Available` seats to **Block for Counter Sale** (or unblock `Blocked` seats) -> View/Print Confirmed Passenger Manifest.

#### Wireframe (`Desktop 2-Column / Mobile Tabs`)
```text
+-------------------------------------------------------------------+
| [<] Trip: DHK -> CXB • 10 Dec, 10:30 PM • AC        [Print List]  |
+-------------------------------------------------------------------+
| [ Seat Control & Counter Sync ]  [ Passenger Manifest (22) ]      |
+-------------------------------------------------------------------+
| Left: Live Seat Map              | Right: Counter Action / Detail |
|  [A1▪] [A2▪]  |  [A3 ] [A4 ]     | Selected to Block: A3, A4      |
|  [B1⏱] [B2 ]  |  [B3⊘] [B4⊘]     | Reason: [ Counter Sale       ] |
|  ...                             | [ Block Selected Seats ]       |
|                                  |                                |
|  (If tapping B1⏱ Locked online:) | Selected Blocked: B3           |
|  ⚠ B1 is in active online hold!  | [ Unblock B3 to Available ]    |
+-------------------------------------------------------------------+
| Passenger Manifest Tab:                                           |
| PNR            | Passenger    | BD Phone       | Seats | Boarding |
| BK-261202-8K4P | Rahim Uddin  | +8801712345678 | A1,A2 | Fakirapl |
+-------------------------------------------------------------------+
```
- **Conflict Guard Feedback (`FR-024`):** Attempting to block a seat that just entered an active 5-minute online hold shows `409 Conflict` banner: *"Seat B1 is currently locked in an online checkout."*

---

### Operator Screen 6: Revenue Overview (`/operator/revenue`)

#### Wireframe
```text
+-------------------------------------------------------------------+
| Revenue Overview (BDT ৳)    [ Date Range: Last 30 Days v ]        |
+-------------------------------------------------------------------+
| Gross Online Ticket Sales: ৳4,82,000                              |
| Confirmed Bookings: 184   | Online Seats Sold: 342                |
| Platform Fee Deducted: ৳0 (v1 Direct Fare)                        |
+-------------------------------------------------------------------+
| Trip Breakdown Table:                                             |
| Date (Dhaka) | Route     | Online Sold | Counter Blk | Gross BDT  |
| 10 Dec 22:30 | DHK->CXB  | 22 seats    | 6 seats     | ৳30,800    |
| 09 Dec 22:30 | DHK->CXB  | 30 seats    | 6 seats     | ৳42,000    |
+-------------------------------------------------------------------+
```
*(Explicit note in UI: Revenue reflects confirmed online BusKhujo bookings; physical counter cash sales (`BLOCKED`) are excluded from online BDT totals.)*

---

## PART B: ADMINISTRATOR PORTAL (`/admin`)

### Admin Screen 1: Admin Dashboard (`/admin`)

```text
+-------------------------------------------------------------------+
| [Sidebar]        BusKhujo Super-Admin Dashboard        [EN|বাং]   |
|  • Dashboard     +----------------------------------------------+ |
|  • Operators (3) | Pending Operators: 3   | Conflict Queue: 1   | |
|  • Locations     | Active Trips Today: 48 | Confirmed Today:312 | |
|  • Bookings      +----------------------------------------------+ |
|  • Users         Attention Required:                              |
|  • Analytics     [!] 1 Booking in EXPIRED_PAYMENT_CONFLICT -> View|
|                  [!] 3 Operator Applications awaiting review ->Go |
+-------------------------------------------------------------------+
```

---

### Admin Screen 2: Operator Verification & Management (`/admin/operators`)

```text
+-------------------------------------------------------------------+
| Operator Governance                        [+ Create Operator]    |
| [ Pending (3) ]  [ Approved (14) ]  [ Suspended (1) ]             |
+-------------------------------------------------------------------+
| +---------------------------------------------------------------+ |
| | Star Line Special (স্টার লাইন)                 [PENDING]      | |
| | Owner: Hasan Mahmud • +8801811223344 • License: TL-44912      | |
| | [ ✓ Approve Operator ]   [ ✕ Reject / Suspend ]               | |
| +---------------------------------------------------------------+ |
+-------------------------------------------------------------------+
```
- **`+ Create Operator` Modal:** Allows Super-Admin to directly provision an `APPROVED` operator profile + user account without waiting for self-application (`FR-014`).
- **Locations Sub-Module (`/admin/locations`):** Manage standardized Bangladesh hubs (`nameEn`, `nameBn`, `divisionEn`, `divisionBn`, `slug`, `isActive`).

---

### Admin Screen 3: Platform-Wide Trip & Booking Management (`/admin/bookings`)

```text
+-------------------------------------------------------------------+
| Platform Trips, Bookings & Conflict Resolution                    |
| Search PNR / Phone / Operator: [____________________] [Filter v]  |
| [ All Bookings ] [ Conflict Queue (1) ] [ Platform Trips ]        |
+-------------------------------------------------------------------+
| ⚠ EXPIRED_PAYMENT_CONFLICT Queue:                                 |
| PNR: N/A | Booking: #bk_91a | Trip: DHK->SYL (10 Dec)             |
| Paid via SSLCommerz AFTER 5m hold expired; seat reclaimed.        |
| Amount: ৳1,200 | Payment Ref: TXN-99102                           |
| [ Inspect Payload & Mark Refund Resolved ]                        |
+-------------------------------------------------------------------+
```

---

### Admin Screen 4: User Management (`/admin/users`)

```text
+-------------------------------------------------------------------+
| User Directory                                                    |
| Search Email / BD Phone: [__________________] Role: [ All     v ] |
+-------------------------------------------------------------------+
| Name          | Email / Phone         | Role      | Status | Act  |
| Rahim Uddin   | rahim@.. / +88017...  | PASSENGER | ACTIVE | Susp |
| Hasan Mahmud  | hasan@.. / +88018...  | OPERATOR  | ACTIVE | View |
+-------------------------------------------------------------------+
```
*(Self-suspension of the currently signed-in Admin account is disabled to prevent lockouts.)*

---

### Admin Screen 5: Reports & Analytics (`/admin/analytics`)

```text
+-------------------------------------------------------------------+
| Platform Reports & Analytics          [ Period: Last 30 Days v ]  |
+-------------------------------------------------------------------+
| Gross Ticket Volume: ৳24,50,000 | Hold->Paid Conversion: 74.2%    |
| Expired Holds: 19.8%            | Payment Conflicts: 0.1%         |
+-------------------------------------------------------------------+
| Top Routes (BDT & Seats):                                         |
| 1. Dhaka -> Cox's Bazar   | 940 seats  | ৳13,16,000               |
| 2. Dhaka -> Chattogram    | 610 seats  | ৳5,49,000                |
| 3. Dhaka -> Sylhet        | 480 seats  | ৳3,84,000                |
+-------------------------------------------------------------------+
```
*(Note: In v1, payment conversion funnel tracks Sandbox completions; once SSLCommerz is live, gateway success/fail breakdown populates automatically from `payments.provider`.)*
