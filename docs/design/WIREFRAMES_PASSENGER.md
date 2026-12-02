# BusKhujo — Passenger User Journeys & Low-Fidelity Wireframes

**Scope:** Passenger Screens 1–8 (`/` through `/dashboard`)  
**Conventions:** Mobile (`375px`) shown first as primary design target, paired with Desktop (`1280px`) layout notes. All labels support `EN` / `BN`, prices in integer `BDT (৳)`, and times in `Asia/Dhaka`.

---

## End-to-End Passenger Journey Flow

```text
[1. Homepage & Search] ──► [2. Search Results] ──► [3. Trip Details & 4. Interactive Seat Map]
                                                                 │
        (If unauthenticated -> /auth/login?redirect=... ─────────┤)
                                                                 ▼
[8. User Dashboard / My Bookings] ◄── [7. Confirmation & E-Ticket] ◄── [6. Checkout & Sandbox Pay] ◄── [5. Passenger Info]
```

**Critical Edge Journeys:**
- **Auth Gate (`FR-001`):** Unauthenticated visitors can browse search results & seat maps; tapping `Continue` on selected seats redirects to Login/Register preserving `?seats=C1,C2` so they land right back ready to lock seats.
- **Seat Contention (`409`):** If a seat is locked/booked while the user taps `Proceed to Checkout`, an inline alert highlights the conflicting seat(s) and refreshes the map immediately.
- **5-Min Hold Expiry:** Checkout shows a live countdown; if `00:00` is reached, payment buttons disable and prompt returning to the trip seat map.

---

## Screen 1: Homepage & Bus Search (`/`)

### Mobile Wireframe (`375px`)
```text
+---------------------------------------+
| [=] BusKhujo              [EN|বাং] [👤]|
+---------------------------------------+
|  Intercity Bus Tickets Across         |
|  Bangladesh (সরাসরি বাসের টিকিট)       |
|                                       |
|  +---------------------------------+  |
|  | From (যাত্রা শুরু)              |  |
|  | [ ঢাকা / Dhaka             v ]  |  |
|  +---------------------------------+  |
|              [ ⇅ Swap ]               |
|  +---------------------------------+  |
|  | To (গন্তব্য)                    |  |
|  | [ কক্সবাজার / Cox's Bazar  v ]  |  |
|  +---------------------------------+  |
|  | Travel Date (Asia/Dhaka)        |  |
|  | [ 📅 10 Dec 2026 ] [Today][Tmrw]|  |
|  +---------------------------------+  |
|  | [   Search Buses (বাস খুঁজুন)  ] |  |
|  +---------------------------------+  |
|                                       |
|  Popular Routes (জনপ্রিয় রুট)         |
|  [Dhaka -> Cox's Bazar] [Dhaka->Syl]  |
|                                       |
|  How BusKhujo Works (3 simple steps)  |
|  1. Search  2. Pick Seat (5m) 3. E-Tkt|
+---------------------------------------+
```
- **Desktop (`1280px`):** Centered horizontal search card (`From` | `Swap` | `To` | `Date` | `Search Buses`) inside a crisp emerald-tinted header band, followed by 3-column popular route quick-launch cards and trust badges (`Verified Operators`, `Exact Counter Fare`, `Instant E-Ticket`).
- **States:** Disabled submit if Origin === Destination; date picker disables dates before today (`Asia/Dhaka`).

---

## Screen 2: Search Results (`/search?from=dhaka&to=coxs-bazar&date=2026-12-10`)

### Mobile Wireframe (`375px`)
```text
+---------------------------------------+
| [<] Dhaka -> Cox's Bazar   [EN|বাং]   |
|     10 Dec 2026 • 12 Buses [Edit]     |
+---------------------------------------+
| [⚙ Filters (2)]  [↕ Sort: Earliest v] |
+---------------------------------------+
| +-----------------------------------+ |
| | Green Bangla Paribahan   [AC]     | |
| | Hino 1J • 2x2                     | |
| |                                   | |
| | 10:30 PM ── (10h 00m) ── 08:30 AM | |
| | Dhaka (Gabtoli)      Cox's Bazar  | |
| |-----------------------------------| |
| | 18 seats left          ৳1,400     | |
| | [ View Seats (সিট দেখুন)        ] | |
| +-----------------------------------+ |
|                                       |
| +-----------------------------------+ |
| | Desh Express        [SLEEPER]     | |
| | 2x1 Double Decker                 | |
| | 11:00 PM ── (09h 30m) ── 08:30 AM | |
| |-----------------------------------| |
| | Sold Out (সিট নেই)     ৳2,000     | |
| | [ Sold Out (Disabled)           ] | |
| +-----------------------------------+ |
+---------------------------------------+
```
- **Desktop (`1280px`):** Left sticky Filter Sidebar (`280px` — Coach Type checkboxes, Operator checkboxes, `Asia/Dhaka` Departure Window pills: Morning/Afternoon/Evening/Night, `Available Only` toggle) + Right Results Column (`Sort` dropdown + Trip cards).
- **Mobile Filter Sheet:** Bottom `Sheet` with `Apply Filters` & `Reset`.
- **Empty State:** *"No scheduled buses found for this date"* + button *"Check Next Day (11 Dec)"*.

---

## Screen 3 & 4: Trip Details & Interactive Seat Selection (`/trips/[tripId]`)

*(Combined on desktop as 2-column split; stacked smoothly on mobile with tabbed Trip Info / Seat Map or summary header + interactive grid.)*

### Mobile Wireframe (`375px`)
```text
+---------------------------------------+
| [<] Green Bangla • AC     [EN|বাং]    |
|     Dhaka -> Cox's Bazar • 10:30 PM   |
+---------------------------------------+
| [ Seat Map ]  [ Stops & Policy ]      |
+---------------------------------------+
| Legend: [□ Avail] [■ Yours] [⏱ Hold]  |
|         [▪ Sold]  [⊘ Counter]         |
|                                       |
| (If Sleeper/Double Decker:)           |
| [ Lower Deck ]   [ Upper Deck ]       |
|                                       |
| +-----------------------------------+ |
| | [Front]                  [Driver] | |
| |  [A1] [A2]    |    [A3] [A4]      | |
| |  [B1] [B2✓]   |    [B3⏱] [B4]     | |
| |  [C1✓][C2]    |    [C3▪] [C4⊘]    | |
| |  ...                              | |
| +-----------------------------------+ |
|  Max 4 seats per booking.             |
|  * Non-cancellable once confirmed.    |
+=======================================+
| Selected: B2, C1 (2)   Total: ৳2,800  |
| [ Continue (এগিয়ে যান)             ]  |
+=======================================+
```
- **Screen 3 Tab (`Stops & Policy`):** Shows ordered Boarding Points with time offsets (`Gabtoli 10:30 PM`, `Fakirapool 11:15 PM`), Dropping Points (`Kolatoli`, `Sugandha`), Coach layout type, online booking cutoff (`Closes 30m before departure`), and explicit non-cancellable notice (`BR-006`).
- **Desktop (`1280px`):** Left (`60%`) = Interactive `SeatMapGrid` (with deck tabs if applicable); Right (`40%`) = Trip Details card (stops timeline, policy notice) + Live Selected Seats breakdown + `Continue` button.
- **Validation & Edge States:**
  - Tapping a 5th seat shows toast: *"Maximum 4 seats allowed per booking"* (`BR-003`).
  - If unauthenticated and tapping `Continue`, redirects to `/auth/login?redirect=/trips/[tripId]?seats=B2,C1`.

---

## Screen 5: Passenger Information & Hold Initiation (`/trips/[tripId]` step or `/checkout/prepare`)

*(Step 1 of checkout before creating the 5-minute lock—or immediately locks upon confirming boarding stop & passenger info so the 5-minute payment timer isn't wasted typing names!)*
> **UX Architect Choice:** Capture Boarding/Dropping stop + Contact Info **before** calling `POST /bookings/hold` (or lock on submit of Passenger Info), so the passenger gets the full **5 minutes** exclusively for payment! Let's show a clear step indicator: `1. Seats -> 2. Passenger & Stops -> 3. Pay (5m Hold)`.

### Mobile Wireframe (`375px`)
```text
+---------------------------------------+
| [<] Passenger Details      Step 2 / 3 |
+---------------------------------------+
| Trip: Dhaka -> Cox's Bazar (10:30 PM) |
| Seats: B2, C1 • Total: ৳2,800 (0 Fee) |
+---------------------------------------+
| Boarding & Dropping                   |
| Boarding Point *                      |
| [ Fakirapool Counter (11:15 PM)  v ]  |
| Dropping Point *                      |
| [ Kolatoli Point                 v ]  |
+---------------------------------------+
| Contact Details (Pre-filled from Prof)|
| Full Name *    [ Rahim Uddin        ] |
| BD Mobile *    [+880][ 1712345678   ] |
+---------------------------------------+
| Passenger Names per Seat              |
| Seat B2: [ Rahim Uddin              ] |
| Seat C1: [ Karim Uddin              ] |
+---------------------------------------+
| [ Lock Seats & Proceed to Pay (5m) ]  |
+---------------------------------------+
```
- **Error Handling:** If seats were taken while filling form, `POST /bookings/hold` returns `409 SEAT_CONFLICT` -> displays alert *"Seat B2 was just booked/held by another traveler"* + `"Return to Seat Map"` button.

---

## Screen 6: Checkout & Payment (`/checkout/[bookingId]` + Sandbox Pay)

### Mobile Wireframe (`375px`)
```text
+---------------------------------------+
| ⏱ Hold Expires In: 04:48   Step 3 / 3 |
| (Amber bar; turns Red below 01:00)    |
+---------------------------------------+
| Fare Summary (কোনো অতিরিক্ত ফি নেই)    |
|---------------------------------------|
| Seats (B2, C1) x ৳1,400      ৳2,800  |
| Platform / Service Fee            ৳0  |
|---------------------------------------|
| Total Payable (মোট)          ৳2,800  |
+---------------------------------------+
| Trip & Stop Summary                   |
| Green Bangla • AC • 10 Dec, 10:30 PM  |
| Board: Fakirapool | Drop: Kolatoli    |
+---------------------------------------+
| ⚠ Important Policy Notice             |
| Tickets cannot be cancelled, changed, |
| or refunded once payment succeeds.    |
| [x] I agree to the booking terms      |
+---------------------------------------+
| Payment Method                        |
| (●) Sandbox Checkout (v1 Test Mode)   |
| ( ) SSLCommerz (bKash/Nagad - Soon)   |
|                                       |
| [   Pay ৳2,800 Now (পেমেন্ট করুন)  ] |
+---------------------------------------+
```
- **Sandbox Payment Simulator Screen (`/checkout/[bookingId]/pay`):**
  - Clearly labeled **"BusKhujo Payment Sandbox (SSLCommerz Placeholder)"**, showing `Transaction Ref`, `Amount: ৳2,800`, remaining timer, and 3 explicit test actions:
    1. `[ Simulate Payment Success ]` (Green)
    2. `[ Simulate Payment Failure ]` (Red)
    3. `[ Cancel & Release Seats ]` (Outline)
- **Expired State (`00:00`):** Blocking dialog *"Your 5-minute seat hold has expired"* with button `[ Re-select Seats ]`.

---

## Screen 7: Booking Confirmation & Digital Ticket (`/tickets/[bookingId]`)

### Mobile Wireframe (`375px`)
```text
+---------------------------------------+
| ✓ Booking Confirmed! (টিকিট নিশ্চিত)  |
|   No SMS sent — save or print ticket. |
+---------------------------------------+
| +===================================+ |
| | BUSKHUJO E-TICKET   PNR:          | |
| |                     BK-261202-8K4P| |
| |-----------------------------------| |
| | Dhaka ──────────► Cox's Bazar     | |
| | 10 Dec 2026 • 10:30 PM (Dhaka)    | |
| |                                   | |
| | Operator: Green Bangla (AC 2x2)   | |
| | Boarding: Fakirapool (11:15 PM)   | |
| | Dropping: Kolatoli Point          | |
| |-----------------------------------| |
| | Seats:  B2, C1                    | |
| | Passenger: Rahim Uddin (+88017...)| |
| | Paid:   ৳2,800 (BDT) • PAID       | |
| |-----------------------------------| |
| | [ QR / Verification Code ]        | |
| | Show PNR at counter before board. | |
| +===================================+ |
|                                       |
| [ 🖨 Print / Save PDF ] [My Bookings] |
+---------------------------------------+
```
- **Print Styles (`@media print`):** Hides navbar and action buttons, renders crisp single-page black-and-emerald ticket layout with PNR barcode/QR verification block.

---

## Screen 8: User Dashboard & Booking History (`/dashboard`)

### Mobile Wireframe (`375px`)
```text
+---------------------------------------+
| My Account (আমার অ্যাকাউন্ট) [EN|বাং] |
+---------------------------------------+
| Rahim Uddin • +8801712345678          |
| [ Profile & Locale ] [ Become Operator]
+---------------------------------------+
| [ Confirmed ] [ Pending ] [ Expired ] |
+---------------------------------------+
| +-----------------------------------+ |
| | PNR: BK-261202-8K4P   [CONFIRMED] | |
| | Dhaka -> Cox's Bazar              | |
| | 10 Dec, 10:30 PM • Seats: B2, C1  | |
| | Paid: ৳2,800                      | |
| | [ View E-Ticket ]                 | |
| +-----------------------------------+ |
|                                       |
| +-----------------------------------+ |
| | Hold: 02:15 left [PENDING_PAYMENT]| |
| | Dhaka -> Sylhet • Seats: D1       | |
| | [ Resume Payment ]                | |
| +-----------------------------------+ |
+---------------------------------------+
```
- **Auth Pages (`/auth/login`, `/auth/register`, `/auth/apply-operator`):** Clean centered card (`max-w-md`) with `BdPhoneInput` validation on registration and instant redirect back to `?redirect=...`.
