# BusKhujo — Product Requirements Document (PRD)

**Version:** 1.0 (Phase 1 Baseline)  
**Target Market:** Bangladesh (Long-Distance Intercity Bus Travel)  
**Timezone:** `Asia/Dhaka` (`UTC+06:00`)  
**Currency:** Bangladeshi Taka (`BDT` / `৳`)  

---

## 1. Product Vision & Scope

BusKhujo is a production-oriented, simple-to-medium-complexity intercity bus ticket aggregation and booking platform for Bangladesh.

Operators register/apply (subject to Super-Admin approval) or are onboarded by the platform Super-Admin, configure bus coach layouts (`AC`, `Non-AC`, `Sleeper`, etc.), publish intercity schedules, and manage counter seat blocks. Registered passengers search one-way intercity trips, select up to 4 available seats, hold them for 5 minutes during checkout, complete payment (via a sandbox checkout gateway now, structured for **SSLCommerz** integration later), and receive an in-app printable/downloadable e-ticket.

### Explicit v1 Boundaries (Out of Scope)
- No live third-party bus operator APIs (inventory is operator-managed within BusKhujo).
- No guest checkout (passengers must register and sign in).
- No round-trip booking flow (one-way trips only).
- No self-service ticket cancellation or automated refunds.
- No SMS confirmation or SMS OTP (in-app `My Bookings` and printable/downloadable e-ticket).
- No platform convenience/service fee (passengers pay exact BDT operator seat fare).

---

## 2. User Roles & Capabilities

### 2.1 Passenger (`PASSENGER`)
- **Registration & Auth:** Register using Name, Email, Password, and valid Bangladeshi mobile number (`+8801[3-9]XXXXXXXX`).
- **Search & Discovery:** Search one-way trips by Origin Hub/District, Destination Hub/District, and Travel Date (`Asia/Dhaka` calendar date), with optional filters (Coach Type: AC / Non-AC / Sleeper, Operator, Departure Window).
- **Interactive Seat Map:** View live seat layout (2x2, 2x1, Sleeper Lower/Upper deck), real-time seat status (`Available`, `Locked`, `Booked`, `Counter Blocked`), and per-seat BDT fare.
- **Seat Hold & Checkout:** Select **1 to 4 seats**, enter passenger contact/boarding-point details, and lock seats for **5 minutes** with a live countdown timer.
- **Payment (Sandbox -> SSLCommerz-Ready):** Complete simulated payment (`Success` / `Fail` / `Cancel`) through a gateway abstraction ready for SSLCommerz.
- **E-Ticket & Booking History:** View `My Bookings` and open/print/download confirmed e-tickets with unique PNR code, QR/verification code, trip details, boarding point, and seat numbers.

### 2.2 Bus Operator (`OPERATOR`)
- **Onboarding:**
  - Can submit an Operator Application (company name, contact phone, registration/details) -> remains `PENDING` until approved by Super-Admin.
  - Can also be created/approved directly by Super-Admin.
- **Bus / Coach Templates:** Create reusable bus configurations (`AC`, `Non-AC`, `Sleeper`, `Business Class`) with seat grid layout (`rows`, `cols`, aisle gap, optional upper deck, seat codes, optional per-seat fare overrides).
- **Schedule / Trip Publishing:** Create intercity trips linking Origin, Destination, Coach Template, Departure/Arrival times (`Asia/Dhaka`), Boarding & Dropping points (with optional Bangla labels), base BDT fare, and online booking cutoff (e.g., 30 mins before departure).
- **Seat Inventory & Counter Blocking:** View real-time seat status on any scheduled trip and **Block / Unblock seats** sold at physical counters (`BLOCKED_COUNTER`) without affecting already `BOOKED` or actively `LOCKED` online seats.
- **Trip Bookings & Passenger Manifest:** View confirmed bookings and passenger seat manifest per trip for boarding verification.

### 2.3 Platform Super-Admin (`ADMIN`)
- **Operator Governance:** Review pending Operator applications (`APPROVE` / `SUSPEND`) and directly create verified Operator accounts.
- **Route / City Catalog Management:** Maintain standardized Bangladesh intercity hubs/districts (`nameEn`, `nameBn`, `divisionEn`, `divisionBn`).
- **Platform Monitoring:** View trips, bookings, and payment/conflict audit logs across operators (e.g., flagging any `EXPIRED_PAYMENT_CONFLICT` bookings if a future gateway webhook arrives after seat hold expiry).

---

## 3. Bangladesh-Specific Functional Requirements

1. **Bilingual UI (`en` & `bn`):**
   - Language switcher accessible across all pages (default `en` or persisted preference).
   - All static UI copy, validation errors, seat statuses, and e-ticket labels translated into English and Bangla.
   - Standard district/city hubs include both English and Bangla names.
   - Operator-entered text (operator name, coach name, boarding/dropping point names) has a required primary field and an **optional Bangla (`bn`) field**, falling back gracefully to the primary field when omitted.
2. **Time & Date (`Asia/Dhaka`):**
   - All search dates, departure/arrival timestamps, and booking cutoffs evaluate in `Asia/Dhaka` (`UTC+06:00`), regardless of server/browser timezone.
   - Trips within the operator-configured booking cutoff before departure (default `30` minutes) are no longer bookable online.
3. **Currency (`BDT`):**
   - Whole integer Taka (`৳`), zero platform surcharge, formatted appropriately per active locale.
4. **Phone Validation:**
   - Accepts `01XXXXXXXXX`, `8801XXXXXXXXX`, or `+8801XXXXXXXXX` (prefixes `013`–`019`) and normalizes to `+8801XXXXXXXXX`.

---

## 4. Core Booking Rules & Edge Cases

- **Maximum Seats per Booking:** `4` seats.
- **Seat Hold Timeout:** `5` minutes from lock creation.
- **One Active Checkout Lock Policy (Optional Safeguard):** Prevent a single user from hoarding seats across multiple simultaneous pending holds (e.g., auto-cancel/replace user's own previous `PENDING_PAYMENT` hold on the same trip, or cap pending holds per user at 1–2).
- **No Self-Cancellation:** Once `CONFIRMED`, passengers cannot cancel via UI.
- **Concurrent Selection Conflict:** If two passengers select the same seat concurrently, the first atomic transaction acquires the 5-minute lock; the second receives an immediate conflict notice (`409`) and refreshed seat availability.
- **Hold Expiry Before Payment:** If the 5-minute timer expires before payment succeeds, the seats become available again and the booking transitions to `EXPIRED`.
