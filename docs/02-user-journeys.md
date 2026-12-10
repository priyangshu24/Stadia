# STADIA — User Journeys & Navigation

## 1. Core fan journey

```mermaid
flowchart LR
  A[Landing<br/>immersive stadium hero] --> B[Events<br/>filter sport/date/stadium/price]
  B --> C[Event detail<br/>match, venue, categories]
  C --> D[3D Explorer<br/>overview of stadium]
  D --> E[Fly into block<br/>individual seats]
  E --> F{Seat view<br/>simulator}
  F -->|compare| F
  F --> G[Select seats<br/>live colours]
  G --> H{Signed in?}
  H -- no --> I[Sign in / sign up<br/>returns to same seats] --> J
  H -- yes --> J[Reserve<br/>atomic 10-min lock]
  J -->|conflict| E
  J --> K[Cart & checkout<br/>discount, GST, total]
  K --> L[Razorpay payment]
  L -->|verified| M[Confirmation<br/>tickets + email]
  L -->|failed / cancelled| K
  K -->|timer expires| E
  M --> N[Dashboard<br/>QR tickets, PDF]
```

## 2. Seat state as the fan sees it

```mermaid
stateDiagram-v2
  [*] --> Available
  Available --> Selected: I click (client only)
  Selected --> Available: I click again
  Selected --> LockedByMe: Reserve succeeds
  Available --> LockedByOther: someone else reserves
  LockedByOther --> Available: their lock expires / released
  LockedByMe --> Available: timer expires / removed from cart
  LockedByMe --> Booked: payment verified
  LockedByOther --> Booked: their payment verified
  Booked --> Available: cancelled & refunded (policy)
  Available --> Unavailable: admin hold / blocked
  Unavailable --> Available: admin release
```

Colours: Available **green** · Selected / LockedByMe **blue** · LockedByOther **yellow** · Booked **grey** (red accent on hover) · Unavailable **dark grey**.

## 3. Checkout journey with failure paths

```mermaid
sequenceDiagram
  actor Fan
  participant Web
  participant API
  participant RZP as Razorpay
  Fan->>Web: Reserve 3 seats
  Web->>API: POST /holds {eventId, seatIds}
  alt all seats free
    API-->>Web: 201 hold (expiresAt)
  else any seat taken
    API-->>Web: 409 seats_unavailable [ids]
    Web-->>Fan: "2 seats were just taken" + refresh
  end
  Fan->>Web: Checkout (+ discount code)
  Web->>API: POST /bookings {holdId, code}
  API->>RZP: create order (amount, expiry = hold expiry)
  API-->>Web: booking PENDING + order id
  Web->>RZP: open Checkout
  RZP-->>Web: success (payment id, signature)
  Web->>API: POST /payments/verify
  RZP-->>API: webhook payment.captured
  API->>API: confirm once (idempotent)
  API-->>Web: CONFIRMED + tickets
  Note over API: if hold expired AND seats now taken -> refund automatically, booking FAILED_REFUNDED
```

## 4. Customer dashboard

```mermaid
flowchart TD
  D[My tickets] --> U[Upcoming]
  D --> P[Past matches]
  D --> PH[Payments & refunds]
  D --> PR[Profile]
  U --> T[Ticket: QR per seat, PDF, seat view replay]
  T --> X[Cancel per policy -> refund status]
```

## 5. Admin journey

```mermaid
flowchart LR
  S[Stadiums] --> L[Layout builder<br/>stands → tiers → blocks → rows]
  L --> PV[3D preview]
  PV --> PUB[Publish layout version<br/>seat coordinates frozen]
  T[Teams] --> E
  PUB --> E[Create event<br/>sport, teams, layout version, times]
  E --> PR[Pricing<br/>categories → blocks/rows]
  PR --> H[Holds<br/>sponsor/press seats]
  H --> OS[Open sales]
  OS --> M[Monitor<br/>live occupancy, bookings, payments]
  M --> AN[Analytics & refunds]
```

## 6. Navigation map

**Fan app (`stadia.app`)**

| Route | Screen (brief #) |
|---|---|
| `/` | Landing with immersive stadium hero (1) |
| `/events` | Discovery with filters (2) |
| `/events/[slug]` | Event detail (3) |
| `/events/[slug]/seats` | 3D explorer + seat selection + seat view panel (4, 5, 6) |
| `/checkout/[holdId]` | Cart + checkout + payment (7, 8) |
| `/bookings/[id]/confirmed` | Confirmation (9) |
| `/tickets/[ticketId]` | Digital ticket with QR (10) |
| `/account` · `/account/bookings` · `/account/payments` · `/account/profile` | Customer dashboard (11) |
| `/signin` · `/signup` | Auth (returns to `next`) |

**Admin app (`admin.stadia.app`)**

| Route | Screen |
|---|---|
| `/` | Overview: today's events, sales, alerts (12) |
| `/stadiums` · `/stadiums/[id]/layout` | Stadium + seating configuration (13) |
| `/events` · `/events/[id]` (tabs: details, pricing, inventory, bookings, analytics) | Event management & analytics (14) |
| `/teams` · `/discounts` · `/payments` · `/audit` | Supporting screens |
