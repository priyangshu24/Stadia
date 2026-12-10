# STADIA — Booking Concurrency Design

## 1. Invariants (must hold under any interleaving)

| # | Invariant | Enforced by |
|---|---|---|
| I-1 | A seat has **at most one active booking** per event | Partial unique index `booking_seat (event_id, seat_id) WHERE status='ACTIVE'` |
| I-2 | A seat's inventory state is consistent (`LOCKED` ⇒ has lock + expiry; `BOOKED` ⇒ has booking) | `CHECK` constraint on `event_seat` |
| I-3 | A hold is all-or-nothing | Single transaction; rollback if any seat can't be locked |
| I-4 | A booking is confirmed **at most once**, and only after a verified payment | Row lock on booking + status check; unique provider payment id; signature verification |
| I-5 | Money charged = money computed on the server | Server-side quote stored on the booking; amount cross-checked with Razorpay order and payment |
| I-6 | No customer is charged without either tickets or a refund | Late-payment path + outbox-driven refund + reconciliation job |

**PostgreSQL is the only authority.** Redis is used for fan-out (pub/sub), caching the seat-state snapshot, and rate-limit counters. Losing Redis can delay live updates, but can never cause a double booking.

## 2. Seat lifecycle (server side)

```mermaid
stateDiagram-v2
  [*] --> AVAILABLE: inventory generated
  AVAILABLE --> LOCKED: hold (atomic)
  LOCKED --> AVAILABLE: release / expiry job
  LOCKED --> LOCKED: takeover after expiry by another hold
  LOCKED --> BOOKED: confirm (lock_id matches)
  AVAILABLE --> BOOKED: late-payment re-acquire
  BOOKED --> AVAILABLE: cancellation + refund
  AVAILABLE --> UNAVAILABLE: admin hold
  UNAVAILABLE --> AVAILABLE: admin release
```

`SELECTED` exists only in the browser.

## 3. Creating a hold (atomic, all-or-nothing)

Isolation: `READ COMMITTED`. One transaction:

```sql
-- 0. Guard: one active hold per user per event (partial unique index) → 409 hold_exists
INSERT INTO seat_lock (id, event_id, user_id, status, seat_count, expires_at)
VALUES ($lock, $event, $user, 'ACTIVE', cardinality($seats), now() + interval '10 minutes');

-- 1. Lock candidate rows in a deterministic order; skip rows another transaction is touching
--    right now (fail fast instead of queueing behind it).
SELECT seat_id
FROM event_seat
WHERE event_id = $event
  AND seat_id = ANY($seats)
  AND (status = 'AVAILABLE' OR (status = 'LOCKED' AND lock_expires_at < now()))
ORDER BY seat_id
FOR UPDATE SKIP LOCKED;

-- 2. If rows returned ≠ seats requested → ROLLBACK, respond 409 seats_unavailable
--    (a follow-up read reports which seats failed).

-- 3. Take them.
UPDATE event_seat
SET status = 'LOCKED', lock_id = $lock, lock_expires_at = now() + interval '10 minutes', version = version + 1
WHERE event_id = $event AND seat_id = ANY($seats);

-- 4. Bump the event's seat-state version (short row lock, gives a total order for deltas)
UPDATE event SET seat_state_version = seat_state_version + 1 WHERE id = $event RETURNING seat_state_version;

-- 5. Outbox row: {type: 'seat_delta', event, version, changes}
COMMIT;
```

Why this is safe:
- Two transactions racing for the same seat: one gets the row lock; the other **skips** it, returns fewer rows and rolls back. No partial holds, no waiting chains, no deadlocks (consistent `ORDER BY`, and `SKIP LOCKED` never waits).
- Expired locks are taken over in the same statement, so the expiry job is a cleanup optimisation, not a correctness requirement.

## 4. Checkout and payment

1. `POST /bookings` (with `Idempotency-Key`): recompute the quote from DB prices + discount rules, create `booking (PENDING_PAYMENT)` with the totals, create a Razorpay order (amount, `receipt = booking.reference`, notes), store `payment (CREATED, rzp_order_id)`.
   - At this point the hold gets a **one-time payment grace**: `lock_expires_at = max(lock_expires_at, now() + 5 min)`, capped at 15 min from the original hold. The UI countdown reflects it.
2. Customer pays in Razorpay Checkout.
3. Two signals arrive, in any order and possibly repeatedly:
   - Client → `POST /payments/verify` (signature `HMAC_SHA256(order_id|payment_id, key_secret)`).
   - Razorpay → webhook `payment.captured` / `order.paid` (signature `HMAC_SHA256(raw_body, webhook_secret)`), stored first in `webhook_event` (unique provider event id → duplicates ignored).
4. Both call the same **`confirmBooking(bookingId, rzpPaymentId)`**:

```sql
BEGIN;
SELECT * FROM booking WHERE id = $b FOR UPDATE;          -- serialise confirmations for this booking
-- If already CONFIRMED / FAILED_REFUNDED → return current state (idempotent).
-- Fetch payment from Razorpay API (server-to-server): status captured, amount = booking.total, currency INR, order id matches.

UPDATE event_seat
SET status = 'BOOKED', booking_id = $b, lock_id = NULL, lock_expires_at = NULL, version = version + 1
WHERE event_id = $event AND lock_id = $lock AND seat_id = ANY($seats)
RETURNING seat_id;
-- lock_id still ours ⇒ nobody took the seat, even if the clock passed expiry: accept.

-- If some seats were taken over after expiry: try to re-acquire them if AVAILABLE
--   (same SELECT … FOR UPDATE SKIP LOCKED pattern). If still incomplete:
--   ROLLBACK the seat changes, mark booking FAILED_REFUNDED, outbox 'refund' + 'email'.

INSERT INTO booking_seat (...) ;                          -- partial unique index = final guard (I-1)
INSERT INTO ticket (...) ;                                -- one per seat, signed QR token
UPDATE booking SET status = 'CONFIRMED';
UPDATE payment SET status = 'CAPTURED', rzp_payment_id = $p;
UPDATE seat_lock SET status = 'CONVERTED';
-- redeem discount (unique per booking), bump event version, outbox: seat_delta, email, pdf
COMMIT;
```

Razorpay is configured with **auto-capture**, so an authorised payment is captured without a second call.

## 5. Expiry and abandoned checkouts

| Job | Interval | Action |
|---|---|---|
| Lock sweeper | 15 s | `UPDATE event_seat SET status='AVAILABLE' … WHERE status='LOCKED' AND lock_expires_at < now() - interval '5 seconds' RETURNING …` (batched with `FOR UPDATE SKIP LOCKED`, 1,000 rows per batch); mark holds `EXPIRED`; publish deltas; notify owners |
| Booking expirer | 60 s | `PENDING_PAYMENT` bookings past expiry + 10 min with no captured payment → `EXPIRED`; cancel the Razorpay order |
| Payment reconciler | 5 min | For `PENDING_PAYMENT`/`EXPIRED` bookings with a Razorpay order, fetch order payments from Razorpay; any captured payment not reflected → run `confirmBooking` (which confirms or refunds). Covers lost webhooks |
| Outbox worker | continuous | Deliver outbox rows (WS publish via Redis, emails via Resend, refunds via Razorpay) with retries + exponential backoff; each action idempotent (Razorpay refund uses an idempotency key = outbox id) |

Jobs take a Postgres advisory lock so only one API instance runs each job at a time.

## 6. Real-time fan-out

```mermaid
sequenceDiagram
  participant TX as Transaction (any API instance)
  participant OB as Outbox worker
  participant R as Redis pub/sub
  participant G as WS gateways (all instances)
  participant C as Browsers watching event
  TX->>TX: commit (event version v, changes)
  OB->>R: PUBLISH event:{id} {v, changes}
  R-->>G: message
  G-->>C: delta v
  Note over C: gap in v → fetch /seat-state snapshot
```

The snapshot endpoint is served from a Redis cache keyed by `(event, version)` and rebuilt from Postgres on miss, so thousands of viewers don't hit the DB.

## 7. Abuse controls

- Max seats per hold (event setting, default 10); one active hold per user per event.
- Rate limits on hold creation (per user and IP); exponential back-off hints on 409.
- At very high demand: optional queue page (virtual waiting room) and Turnstile CAPTCHA before holds — designed as a switch, built in Phase 8 if pilot load needs it.

## 8. Test plan for concurrency (Phase 5/8)

| Test | Expectation |
|---|---|
| 200 parallel holds on the **same** seat | Exactly 1 succeeds, 199 get 409, no partial rows |
| 100 parallel holds on **overlapping** multi-seat sets | Every success is complete; no seat in two holds; union of successes ≤ seats |
| Hold vs sweeper vs takeover at the expiry boundary | No seat both LOCKED by A and BOOKED by B; I-2 holds |
| Webhook delivered 5× + verify called 3× concurrently | One confirmation, one set of tickets, one email |
| Payment captured after hold expired and seats re-sold | Booking `FAILED_REFUNDED`, refund issued once, other buyer unaffected |
| Lost webhook | Reconciler confirms within 5 min |
| Randomised model test (thousands of interleaved ops) | After each step: invariants I-1…I-6 checked by SQL assertions |
| Redis down | Bookings still correct; live updates fall back to polling |
