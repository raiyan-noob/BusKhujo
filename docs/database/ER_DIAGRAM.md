# BusKhujo — MongoDB Entity Relationship (ER) Diagram

**Baseline:** [DATABASE_DESIGN.md](./DATABASE_DESIGN.md) (MongoDB 7+)  
**Note:** `trip_seat_inventory` isolates seat availability strictly per `tripId`, never globally on `buses`.

```mermaid
erDiagram
    USERS {
        objectId _id PK
        string fullName
        string email UK
        boolean emailVerified
        string phone UK
        string role
        string preferredLocale
        string status
        date createdAt
        date updatedAt
    }

    LOCATIONS {
        objectId _id PK
        string slug UK
        string nameEn
        string nameBn
        string divisionEn
        string divisionBn
        boolean isActive
        date createdAt
    }

    OPERATORS {
        objectId _id PK
        objectId ownerUserId FK
        string nameEn
        string nameBn
        string slug UK
        string contactPhone
        string tradeLicenseNo
        string approvalStatus
        objectId approvedByAdminId FK
        date approvedAt
        date createdAt
        date updatedAt
    }

    OPERATOR_STAFF {
        objectId _id PK
        objectId operatorId FK
        objectId userId FK
        string staffRole
        objectId assignedStopId FK
        boolean isActive
        date createdAt
        date updatedAt
    }

    BUS_SEAT_LAYOUTS {
        objectId _id PK
        objectId operatorId FK
        string nameEn
        string nameBn
        string layoutType
        int deckCount
        int totalSeats
        array decks
        boolean isActive
        date createdAt
        date updatedAt
    }

    BUSES {
        objectId _id PK
        objectId operatorId FK
        objectId seatLayoutId FK
        string coachNumber
        string titleEn
        string titleBn
        string coachType
        boolean isActive
        date createdAt
        date updatedAt
    }

    ROUTES {
        objectId _id PK
        objectId operatorId FK
        objectId originLocationId FK
        objectId destinationLocationId FK
        string routeCode
        int distanceKm
        int estimatedDurationMins
        boolean isActive
        date createdAt
        date updatedAt
    }

    ROUTE_STOPS {
        objectId _id PK
        objectId routeId FK
        objectId locationId FK
        string nameEn
        string nameBn
        string stopType
        int stopOrder
        int offsetMinutes
        boolean isActive
        date createdAt
    }

    TRIPS {
        objectId _id PK
        objectId operatorId FK
        objectId routeId FK
        objectId busId FK
        objectId seatLayoutId FK
        date departureAt
        date arrivalAt
        int baseFareBdt
        int bookingCutoffMinutes
        string status
        object seatLayoutSnapshot
        date createdAt
        date updatedAt
    }

    TRIP_SEAT_INVENTORY {
        objectId _id PK
        objectId tripId FK
        string seatCode
        string deckCode
        int rowNum
        int colNum
        string seatType
        int fareBdt
        string status
        objectId lockedByUserId FK
        date lockExpiresAt
        objectId activeBookingId FK
        objectId blockedByUserId FK
        string blockedReason
        date updatedAt
    }

    COUPONS {
        objectId _id PK
        objectId operatorId FK
        string code UK
        string discountType
        int discountValue
        int maxDiscountBdt
        int minBookingBdt
        int usageLimit
        int usedCount
        date validFrom
        date validUntil
        boolean isActive
        date createdAt
        date updatedAt
    }

    BOOKINGS {
        objectId _id PK
        string pnrCode UK
        objectId userId FK
        objectId tripId FK
        objectId operatorId FK
        objectId boardingStopId FK
        objectId droppingStopId FK
        objectId couponId FK
        string contactName
        string contactPhone
        int seatCount
        int subtotalBdt
        int discountBdt
        int serviceFeeBdt
        int totalAmountBdt
        string currency
        string status
        date holdExpiresAt
        date confirmedAt
        object tripSnapshot
        date createdAt
        date updatedAt
    }

    BOOKING_PASSENGERS {
        objectId _id PK
        objectId bookingId FK
        objectId tripSeatId FK
        string seatCode
        int fareBdt
        string passengerName
        string passengerPhone
        string passengerGender
        boolean isActiveSeatClaim
        date createdAt
    }

    PAYMENTS {
        objectId _id PK
        objectId bookingId FK
        objectId userId FK
        string provider
        string transactionRef UK
        string gatewayValId
        int amountBdt
        string currency
        string status
        object rawCallbackPayload
        date paidAt
        date createdAt
        date updatedAt
    }

    REFUNDS {
        objectId _id PK
        objectId paymentId FK
        objectId bookingId FK
        objectId initiatedByUserId FK
        int amountBdt
        string reason
        string status
        string gatewayRefundRef
        string notes
        date processedAt
        date createdAt
        date updatedAt
    }

    NOTIFICATIONS {
        objectId _id PK
        objectId userId FK
        objectId bookingId FK
        string channel
        string eventType
        string titleEn
        string titleBn
        string bodyEn
        string bodyBn
        string status
        date readAt
        date sentAt
        date expireAt
        date createdAt
    }

    AUDIT_LOGS {
        objectId _id PK
        objectId actorUserId FK
        string actorRole
        string entityType
        objectId entityId
        string action
        object beforeState
        object afterState
        string ipAddress
        string requestId
        date createdAt
    }

    USERS ||--o| OPERATORS : "owns"
    USERS ||--o{ OPERATORS : "approves"
    OPERATORS ||--o{ OPERATOR_STAFF : "employs"
    USERS ||--o{ OPERATOR_STAFF : "assigned as"
    ROUTE_STOPS ||--o{ OPERATOR_STAFF : "scopes counter"

    OPERATORS ||--o{ BUS_SEAT_LAYOUTS : "defines"
    OPERATORS ||--o{ BUSES : "operates"
    BUS_SEAT_LAYOUTS ||--o{ BUSES : "configures"

    LOCATIONS ||--o{ ROUTES : "origin hub"
    LOCATIONS ||--o{ ROUTES : "destination hub"
    OPERATORS ||--o{ ROUTES : "serves"
    ROUTES ||--|{ ROUTE_STOPS : "contains"
    LOCATIONS ||--o{ ROUTE_STOPS : "situated in"

    OPERATORS ||--o{ TRIPS : "schedules"
    ROUTES ||--o{ TRIPS : "runs on"
    BUSES ||--o{ TRIPS : "assigned to"
    BUS_SEAT_LAYOUTS ||--o{ TRIPS : "snapshots"

    TRIPS ||--|{ TRIP_SEAT_INVENTORY : "owns per-trip seats"
    USERS ||--o{ TRIP_SEAT_INVENTORY : "locks or blocks"

    OPERATORS ||--o{ COUPONS : "issues"
    COUPONS ||--o{ BOOKINGS : "discounts"

    USERS ||--o{ BOOKINGS : "places"
    TRIPS ||--o{ BOOKINGS : "booked for"
    OPERATORS ||--o{ BOOKINGS : "fulfills"
    ROUTE_STOPS ||--o{ BOOKINGS : "boarding stop"
    ROUTE_STOPS ||--o{ BOOKINGS : "dropping stop"

    BOOKINGS ||--|{ BOOKING_PASSENGERS : "details seats"
    TRIP_SEAT_INVENTORY ||--o{ BOOKING_PASSENGERS : "claimed by"
    BOOKINGS ||--o{ TRIP_SEAT_INVENTORY : "holds active"

    BOOKINGS ||--|{ PAYMENTS : "paid via"
    USERS ||--o{ PAYMENTS : "initiates"
    PAYMENTS ||--o{ REFUNDS : "refunds"
    BOOKINGS ||--o{ REFUNDS : "references"
    USERS ||--o{ REFUNDS : "initiates"

    USERS ||--o{ NOTIFICATIONS : "receives"
    BOOKINGS ||--o{ NOTIFICATIONS : "triggers"
    USERS ||--o{ AUDIT_LOGS : "performs"
```

