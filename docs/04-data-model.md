# STADIA — Database Design (PostgreSQL + Prisma)

Conventions: UUID primary keys · `snake_case` tables · `timestamptz` · money as `BIGINT` paise · soft state via enums · every table has `created_at`, mutable ones `updated_at`.

The brief's entity list maps to tables as follows; a few extra tables are required for correctness and are marked ★.

| Brief entity | Table(s) |
|---|---|
| Users | `user` |
| Stadiums | `stadium`, ★`layout_version` (immutable published layouts) |
| StadiumSections | `stadium_section` (a stand: North/East/South/West) |
| SeatingBlocks | `seating_block` (tier + block within a section) |
| SeatingRows | `seating_row` |
| Seats | `seat` (physical seat, coordinates) |
| Events | `event`, ★`event_team` |
| Teams | `team` |
| EventStadiums | `event_stadium` (event ↔ stadium + layout version) |
| SeatPricing | ★`seat_category`, `seat_pricing` (price per category per event), ★`category_assignment` (which blocks/rows belong to which category for an event) |
| SeatLocks | `seat_lock` (a hold of N seats by one user) + ★`event_seat` (per-event inventory state, the lock authority) |
| Bookings, BookingSeats | `booking`, `booking_seat` |
| Payments | `payment`, ★`refund`, ★`webhook_event` |
| Tickets | `ticket` |
| Discounts | `discount`, ★`discount_redemption` |
| AuditLogs | `audit_log` |
| — | ★`outbox` (side effects written in the same transaction: seat deltas, emails, refunds; delivered by a worker — see 07-booking-concurrency) |
| — | ★`idempotency_key` (stores the response of `POST /bookings` per user + key for 24 h) |

`event` also carries `seat_state_version BIGINT` — the monotonic version used to order live seat deltas.

## 1. ER diagram

```mermaid
erDiagram
  USER ||--o{ SEAT_LOCK : holds
  USER ||--o{ BOOKING : makes
  USER ||--o{ AUDIT_LOG : acts

  STADIUM ||--o{ LAYOUT_VERSION : has
  LAYOUT_VERSION ||--o{ STADIUM_SECTION : contains
  STADIUM_SECTION ||--o{ SEATING_BLOCK : contains
  SEATING_BLOCK ||--o{ SEATING_ROW : contains
  SEATING_ROW ||--o{ SEAT : contains

  TEAM ||--o{ EVENT_TEAM : plays
  EVENT ||--o{ EVENT_TEAM : features
  EVENT ||--|| EVENT_STADIUM : "held at"
  STADIUM ||--o{ EVENT_STADIUM : hosts
  LAYOUT_VERSION ||--o{ EVENT_STADIUM : "used by"

  EVENT ||--o{ SEAT_CATEGORY : defines
  SEAT_CATEGORY ||--|| SEAT_PRICING : "priced by"
  SEAT_CATEGORY ||--o{ CATEGORY_ASSIGNMENT : "applies to"
  SEATING_BLOCK ||--o{ CATEGORY_ASSIGNMENT : "assigned in"

  EVENT ||--o{ EVENT_SEAT : inventory
  SEAT ||--o{ EVENT_SEAT : "stocked as"
  SEAT_CATEGORY ||--o{ EVENT_SEAT : "category of"
  SEAT_LOCK ||--o{ EVENT_SEAT : "locks (current)"

  BOOKING ||--|{ BOOKING_SEAT : includes
  EVENT_SEAT ||--o{ BOOKING_SEAT : "sold as"
  BOOKING ||--o{ PAYMENT : "paid by"
  PAYMENT ||--o{ REFUND : "refunded by"
  BOOKING_SEAT ||--o| TICKET : issues
  DISCOUNT ||--o{ DISCOUNT_REDEMPTION : used
  BOOKING ||--o| DISCOUNT_REDEMPTION : applies
  SEAT_LOCK ||--o| BOOKING : "checked out as"

  USER {
    uuid id PK
    citext email UK
    text name
    text phone
    text password_hash
    enum role
    bool is_active
  }
  STADIUM {
    uuid id PK
    text name
    text slug UK
    text city
    text timezone
    enum ground_type
    bool is_demo
  }
  LAYOUT_VERSION {
    uuid id PK
    uuid stadium_id FK
    int version
    enum status
    jsonb params
    int seat_count
    timestamptz published_at
  }
  STADIUM_SECTION {
    uuid id PK
    uuid layout_version_id FK
    text code
    text name
    enum side
  }
  SEATING_BLOCK {
    uuid id PK
    uuid section_id FK
    text code
    int tier
    jsonb geometry
  }
  SEATING_ROW {
    uuid id PK
    uuid block_id FK
    text label
    int index
  }
  SEAT {
    uuid id PK
    uuid row_id FK
    text code UK
    text label
    int number
    real x
    real y
    real z
    real yaw
    text flags
  }
  TEAM {
    uuid id PK
    text name
    text short_code
    text logo_url
    text color
    bool is_demo
  }
  EVENT {
    uuid id PK
    text slug UK
    enum sport
    text title
    timestamptz starts_at
    timestamptz sale_starts_at
    timestamptz sale_ends_at
    enum status
    int max_seats_per_booking
    jsonb cancellation_policy
    bool is_demo
  }
  EVENT_STADIUM {
    uuid event_id PK, FK
    uuid stadium_id FK
    uuid layout_version_id FK
  }
  SEAT_CATEGORY {
    uuid id PK
    uuid event_id FK
    text name
    text color
    int sort
  }
  SEAT_PRICING {
    uuid category_id PK, FK
    bigint price_paise
    int gst_bps
    bigint fee_paise
  }
  CATEGORY_ASSIGNMENT {
    uuid id PK
    uuid category_id FK
    uuid block_id FK
    int row_from
    int row_to
  }
  EVENT_SEAT {
    uuid event_id PK, FK
    uuid seat_id PK, FK
    uuid category_id FK
    enum status
    uuid lock_id FK
    timestamptz lock_expires_at
    uuid booking_id FK
    bigint version
  }
  SEAT_LOCK {
    uuid id PK
    uuid event_id FK
    uuid user_id FK
    enum status
    int seat_count
    timestamptz expires_at
  }
  BOOKING {
    uuid id PK
    text reference UK
    uuid user_id FK
    uuid event_id FK
    uuid lock_id FK
    enum status
    bigint subtotal_paise
    bigint discount_paise
    bigint fee_paise
    bigint tax_paise
    bigint total_paise
    timestamptz expires_at
  }
  BOOKING_SEAT {
    uuid id PK
    uuid booking_id FK
    uuid event_id
    uuid seat_id
    bigint price_paise
    bigint tax_paise
    enum status
  }
  PAYMENT {
    uuid id PK
    uuid booking_id FK
    text rzp_order_id UK
    text rzp_payment_id UK
    enum status
    bigint amount_paise
    text method
  }
  REFUND {
    uuid id PK
    uuid payment_id FK
    text rzp_refund_id UK
    bigint amount_paise
    enum status
    text reason
  }
  WEBHOOK_EVENT {
    uuid id PK
    text provider_event_id UK
    text type
    jsonb payload
    timestamptz processed_at
  }
  TICKET {
    uuid id PK
    uuid booking_seat_id UK
    text code UK
    int version
    enum status
    timestamptz used_at
  }
  DISCOUNT {
    uuid id PK
    text code UK
    enum kind
    int value
    bigint max_discount_paise
    int max_uses
    int per_user_limit
    int min_seats
    timestamptz valid_from
    timestamptz valid_to
    uuid event_id
    bool active
  }
  DISCOUNT_REDEMPTION {
    uuid id PK
    uuid discount_id FK
    uuid booking_id UK
    uuid user_id FK
  }
  AUDIT_LOG {
    uuid id PK
    uuid actor_id FK
    text action
    text entity
    uuid entity_id
    jsonb before
    jsonb after
    inet ip
    timestamptz at
  }
```

## 2. Enums

| Enum | Values |
|---|---|
| `role` | `CUSTOMER`, `ADMIN`, `GATE` |
| `ground_type` | `FOOTBALL`, `CRICKET`, `MULTI` |
| `sport` | `FOOTBALL`, `CRICKET`, `OTHER` |
| `layout_status` | `DRAFT`, `PUBLISHED`, `RETIRED` |
| `event_status` | `DRAFT`, `ON_SALE`, `SOLD_OUT`, `CLOSED`, `COMPLETED`, `CANCELLED` |
| `event_seat_status` | `AVAILABLE`, `LOCKED`, `BOOKED`, `UNAVAILABLE` *(`SELECTED` is client-only and never stored)* |
| `seat_lock_status` | `ACTIVE`, `CHECKED_OUT`, `RELEASED`, `EXPIRED`, `CONVERTED` |
| `booking_status` | `PENDING_PAYMENT`, `CONFIRMED`, `EXPIRED`, `FAILED`, `CANCELLED`, `REFUNDED`, `FAILED_REFUNDED` |
| `booking_seat_status` | `ACTIVE`, `CANCELLED` |
| `payment_status` | `CREATED`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `REFUNDED`, `PARTIALLY_REFUNDED` |
| `ticket_status` | `VALID`, `USED`, `VOID` |

## 3. Integrity constraints (the important ones)

```sql
-- One physical seat code per layout version (e.g. AUR-N-L1-N3-R12-S18).
UNIQUE (seat.code)                                     -- code embeds stadium + layout version

-- Inventory: exactly one row per seat per event.
PRIMARY KEY (event_seat.event_id, event_seat.seat_id)

-- State/column consistency for inventory rows.
CHECK (
  (status = 'AVAILABLE'   AND lock_id IS NULL AND booking_id IS NULL) OR
  (status = 'LOCKED'      AND lock_id IS NOT NULL AND lock_expires_at IS NOT NULL AND booking_id IS NULL) OR
  (status = 'BOOKED'      AND booking_id IS NOT NULL AND lock_id IS NULL) OR
  (status = 'UNAVAILABLE' AND lock_id IS NULL AND booking_id IS NULL)
)

-- Last line of defence: a seat can be in at most ONE active booking per event.
CREATE UNIQUE INDEX booking_seat_one_active
  ON booking_seat (event_id, seat_id) WHERE status = 'ACTIVE';

-- One active hold per user per event (anti-hoarding).
CREATE UNIQUE INDEX seat_lock_one_active_per_user
  ON seat_lock (event_id, user_id) WHERE status = 'ACTIVE';

-- Payments are idempotent on provider ids.
UNIQUE (payment.rzp_order_id), UNIQUE (payment.rzp_payment_id), UNIQUE (webhook_event.provider_event_id)

-- A discount is redeemed at most once per booking.
UNIQUE (discount_redemption.booking_id)

-- Money is never negative; totals add up.
CHECK (total_paise = subtotal_paise - discount_paise + fee_paise + tax_paise AND total_paise >= 0)

-- A published layout version is immutable (trigger rejects UPDATE/DELETE on its sections/blocks/rows/seats).
```

## 4. Indexes for the hot paths

| Query | Index |
|---|---|
| Live seat states for an event / block | `event_seat (event_id, status)`; seats joined via `seat (row_id)` → `seating_row (block_id)` |
| Expire stale locks | `event_seat (lock_expires_at) WHERE status = 'LOCKED'`; `seat_lock (expires_at) WHERE status = 'ACTIVE'` |
| Discovery | `event (status, starts_at)`; `event (sport, starts_at)`; trigram on `event.title` |
| My bookings | `booking (user_id, created_at DESC)` |
| Payment lookup from webhook | unique `payment (rzp_order_id)` |

## 5. Sizing

A 40,000-seat stadium × 50 events/season = 2 M `event_seat` rows/season — comfortably small for PostgreSQL. `seat` rows are created once per layout version. Event inventory is created in bulk (`INSERT … SELECT`) when an event's pricing is finalised.

## 6. Data lifecycle

- Expired/released `seat_lock` rows kept 30 days for analytics, then purged.
- `webhook_event` payloads kept 180 days.
- `audit_log` kept 2 years.
- Demo data (`is_demo = true`) can be reset by a seed command without touching real data.
