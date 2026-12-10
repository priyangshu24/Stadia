# STADIA — API Specification (v1)

Base URL `/api/v1` · JSON · errors as RFC 7807 `application/problem+json` `{type, title, status, code, details?, requestId}` · auth via httpOnly session cookie · state-changing requests require a same-site `Origin` · money in integer **paise** · times ISO-8601 UTC (display in the stadium's timezone).

A machine-readable OpenAPI 3.1 document will be served at `/api/openapi.json` from Phase 3, generated from the same Zod schemas the handlers use.

Legend: 🌐 public · 👤 customer · 🛠 admin · 🚪 gate

## 1. Auth & profile

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/auth/signup` | 🌐 | `{name, email, phone?, password}` → 201 user; sets cookie |
| POST | `/auth/signin` | 🌐 | `{email, password}` → user; 401 `invalid_credentials`; 429 `rate_limited` |
| POST | `/auth/signout` | 👤 | 204 |
| GET | `/me` | 👤 | user + role |
| PATCH | `/me` | 👤 | name, phone |
| POST | `/me/password` | 👤 | change password (re-auth) |

## 2. Catalogue (discovery)

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/events?sport=&from=&to=&stadium=&city=&minPrice=&maxPrice=&q=&page=&limit=` | 🌐 | Published events with `priceFrom`, `priceTo`, `categories[]`, `availability: {available, total, badge}` |
| GET | `/events/{slug}` | 🌐 | Event detail: teams, stadium, layout version id + checksum, categories with prices incl. tax, policy, sale window |
| GET | `/stadiums/{slug}` | 🌐 | Venue info |
| GET | `/teams/{id}` | 🌐 | Team |

## 3. Layout & inventory (3D explorer)

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/layouts/{layoutVersionId}/geometry` | 🌐 | Binary seat buffer + JSON tables (immutable, CDN-cached by checksum) |
| GET | `/layouts/{layoutVersionId}/structure` | 🌐 | Roof/bowl/pitch params + GLB URLs |
| GET | `/events/{id}/seat-state` | 🌐 | `{version, status: base64 Uint8Array, category: base64 Uint8Array, categories:[{index, name, pricePaise, taxPaise, color}]}` |
| GET | `/events/{id}/seats/{seatId}` | 🌐 | Single seat: label, category, price, state, sightline metrics |

## 4. Holds (temporary seat locks)

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/events/{id}/holds` | 👤 | `{seatIds: uuid[1..max]}` → 201 `{holdId, seats[], expiresAt}`; **all-or-nothing**. 409 `seats_unavailable {seatIds}`; 409 `hold_exists` (one active hold per user per event — client can extend/replace); 422 `too_many_seats`; 423 `sale_not_open` |
| GET | `/holds/{holdId}` | 👤 | Hold with seats, price preview, `expiresAt` |
| PATCH | `/holds/{holdId}` | 👤 | `{add?: uuid[], remove?: uuid[]}` — atomic change; expiry is **not** extended |
| DELETE | `/holds/{holdId}` | 👤 | Release all seats (204) |

## 5. Booking, pricing & discounts

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/holds/{holdId}/quote` | 👤 | `{discountCode?}` → full server-side price breakdown per seat; 422 `discount_invalid {reason}` |
| POST | `/bookings` | 👤 | `Idempotency-Key` header required. `{holdId, discountCode?}` → 201 `{bookingId, reference, totalPaise, razorpay: {orderId, keyId, amount, currency}}`; booking `PENDING_PAYMENT`, expiry = hold expiry |
| GET | `/bookings?status=&page=` | 👤 | My bookings |
| GET | `/bookings/{id}` | 👤 | Detail with seats, payments, tickets, refund state |
| POST | `/bookings/{id}/cancel` | 👤 | Applies the event's policy → refund amount; 409 if not cancellable |

## 6. Payments

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/payments/verify` | 👤 | `{bookingId, razorpay_order_id, razorpay_payment_id, razorpay_signature}` → verifies HMAC, fetches payment from Razorpay, confirms idempotently → booking state |
| POST | `/webhooks/razorpay` | Razorpay | Raw body; `X-Razorpay-Signature` verified with webhook secret; deduped by event id; handles `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`. Always 200 after durable record |

## 7. Tickets

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/tickets?upcoming=true` | 👤 | My tickets |
| GET | `/tickets/{id}` | 👤 | Ticket + QR payload (signed) |
| GET | `/tickets/{id}/pdf` | 👤 | PDF (generated on demand, cached in object storage) |
| POST | `/gate/scan` | 🚪 | `{qr}` → `VALID` (marks used) / `ALREADY_USED {at}` / `VOID` / `WRONG_EVENT` |

## 8. Realtime (WebSocket)

Endpoint `wss://…/ws` (cookie auth optional — guests can subscribe).

| Direction | Message |
|---|---|
| → server | `{"t":"sub","event":"<eventId>","v":<knownVersion>}` |
| ← client | `{"t":"snapshot_required"}` if the gap is too large (client re-fetches `/seat-state`) |
| ← client | `{"t":"delta","event":"<id>","v":1042,"c":[[index,status],…]}` (status: 0 available, 1 locked, 2 booked, 3 unavailable) |
| ← client | `{"t":"hold_expiring","holdId":"…","in":60}` (to the owner only) |
| ← client | `{"t":"hold_expired","holdId":"…"}` (owner only) |
| → server | `{"t":"unsub","event":"<id>"}` / ping-pong every 25 s |

Versions are monotonic per event; clients apply deltas in order and request a snapshot on gaps. If the socket is down, clients poll `/seat-state?since=v` every 10 s.

## 9. Admin (`/admin/*`, 🛠 only, all audited)

| Area | Endpoints |
|---|---|
| Stadiums | `GET/POST /admin/stadiums`, `GET/PATCH /admin/stadiums/{id}` |
| Layouts | `GET/POST /admin/stadiums/{id}/layouts` (create draft from params or clone), `PUT /admin/layouts/{id}` (draft params), `POST /admin/layouts/{id}/validate` (C-values, counts, errors), `POST /admin/layouts/{id}/publish`, `PATCH /admin/layouts/{id}/seats` (flags: accessible, obstructed — drafts only) |
| Teams | `GET/POST/PATCH /admin/teams` |
| Events | `GET/POST /admin/events`, `GET/PATCH /admin/events/{id}`, `POST /admin/events/{id}/status` (`ON_SALE`, `CLOSED`, `CANCELLED` → triggers refunds) |
| Pricing | `PUT /admin/events/{id}/categories` (categories + prices + assignments to blocks/rows) → generates/updates `event_seat` inventory (only for seats not locked/booked) |
| Inventory | `POST /admin/events/{id}/holds` `{seatIds, reason}` (mark UNAVAILABLE), `DELETE` to release; `GET /admin/events/{id}/occupancy` |
| Bookings & payments | `GET /admin/bookings?event=&status=&q=`, `GET /admin/bookings/{id}`, `POST /admin/bookings/{id}/refund`, `GET /admin/payments?status=` |
| Discounts | `GET/POST/PATCH /admin/discounts` |
| Analytics | `GET /admin/events/{id}/analytics` (sold, revenue gross/discount/tax/net, occupancy by block, sales by hour), `GET /admin/analytics/overview?from=&to=` |
| Audit | `GET /admin/audit?entity=&actor=` |

## 10. Error codes (selection)

| Code | Status | Meaning |
|---|---|---|
| `validation_error` | 400 | Zod failure, `details.fieldErrors` |
| `unauthorized` / `forbidden` | 401 / 403 | Auth / role |
| `not_found` | 404 | Also used for other users' resources |
| `seats_unavailable` | 409 | One or more seats not lockable; `details.seatIds` |
| `hold_exists` | 409 | User already has an active hold for this event |
| `hold_expired` | 410 | Hold timed out |
| `too_many_seats` | 422 | Above per-booking max |
| `discount_invalid` | 422 | Expired / exhausted / not applicable |
| `sale_not_open` | 423 | Outside sale window or event not on sale |
| `payment_mismatch` | 409 | Amount/order mismatch on verification |
| `rate_limited` | 429 | Too many requests |

## 11. Rate limits (initial)

| Endpoint group | Limit |
|---|---|
| Sign-in | 10 failures / 15 min per account+IP |
| Sign-up | 5 / 15 min per email+IP, 100 / h per IP |
| Holds (create/patch) | 20 / min per user, 60 / min per IP |
| Seat state | 120 / min per IP (WebSocket preferred) |
| Gate scan | 60 / min per device |
