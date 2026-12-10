# STADIA — Product Requirements Document

Status: **Draft for approval** · Phase 0 · Last updated 2026-12-09

## 1. Summary

STADIA is a ticket booking platform built around an interactive 3D stadium. Instead of picking seats from a flat map, a fan enters a 3D model of the venue, explores it, sees the real view of the pitch from any seat, and books the exact seats they want.

**Defining experience:** Explore the Stadium → Choose Your View → Select Your Seat → Book Your Experience.

## 2. Problem

| Who | Problem today |
|---|---|
| Fans | Flat seat maps don't show what you'll actually see. People overpay for "premium" seats with poor sightlines or pick cheap seats behind a pillar. |
| Fans | Popular matches sell out in minutes; seats shown as free are often already taken, and checkout fails late. |
| Venue / organiser | Seat layouts live in spreadsheets and PDFs; changing pricing by zone is slow; double bookings cause refunds and gate disputes. |

## 3. Goals and success measures

| Goal | Measure (pilot target) |
|---|---|
| Fans understand their view before paying | ≥ 60% of bookings open the seat-view preview at least once |
| Booking is fast and reliable | Median seat-selected → paid ≤ 3 min; checkout failure from seat conflicts < 1% |
| Zero double bookings | 0 seats with two confirmed tickets for the same event (hard invariant, tested) |
| 3D works on ordinary phones | ≥ 30 fps on a mid-range Android (e.g. 4 GB RAM, 2021 chipset) in the explorer; first 3D frame ≤ 4 s on 4G |
| Admins can run an event without engineering help | Create stadium layout + event + pricing in < 30 min |

## 4. Users and roles

| Role | Description | Can |
|---|---|---|
| **Guest** | Not signed in | Browse events, explore stadium in 3D, preview seat views, see prices and live availability |
| **Customer** | Signed-in fan | Everything a guest can, plus lock seats, check out, pay, hold tickets, cancel per policy, manage profile |
| **Admin** | Venue / organiser staff | Manage stadiums, layouts, events, teams, pricing, discounts, inventory; view bookings, payments, analytics |
| **Gate staff** *(Phase 7+)* | Entry scanning | Scan and validate QR tickets for one event |

Admin uses a **separate app** (`admin.` subdomain) with its own sign-in screen. Same user table, role-checked on every API call.

## 5. Scope

### In scope (v1)
1. Event discovery with filters (sport, date, stadium, price).
2. Event detail page with a prominent 3D booking entry.
3. 3D stadium explorer: orbit / zoom / pan, four stands, tiers, blocks, roof, floodlights, pitch markings (football **and** cricket ground variants).
4. Interactive seat selection on individual seats, live colours by state, hover tooltip (seat number + price), multi-select (max 10 per booking, configurable).
5. Camera fly-in from full stadium to a block.
6. Seat view simulator computed from real seat coordinates, with distance, elevation and angle metrics, and a two-seat comparison.
7. Cart → checkout → Razorpay payment → confirmation.
8. Temporary seat locks (10 min), automatic expiry, real-time availability over WebSockets.
9. Discount codes, GST calculation, convenience fee.
10. Digital tickets with signed QR codes; PDF download; email via Resend.
11. Customer dashboard: upcoming / past bookings, tickets, payments, profile, cancellation.
12. Admin: stadiums, layout builder (sections → blocks → rows → seats), events, teams, pricing tiers, inventory holds, bookings, payments, analytics.

### Out of scope (v1)
- Resale / ticket transfer marketplace.
- Season tickets and memberships.
- Native mobile apps (the web app is responsive and installable).
- Food & beverage, parking.
- Using real stadium names, logos or layouts **until licensed** (Phase 9). All demo stadiums and teams are original and labelled **DEMO**.

## 6. Functional requirements

IDs are referenced by user stories and tests.

### Discovery
- **FR-D1** List published upcoming events, paginated, sorted by date.
- **FR-D2** Filter by sport, date range, stadium/city, price range; filters reflected in URL.
- **FR-D3** Event card: poster, both teams/participants with logos, date/time in the venue's timezone, stadium, price range ("from ₹…"), categories available, availability badge (Selling fast / Few left / Sold out) derived from real inventory.
- **FR-D4** Event detail: match info, venue info, categories with prices, cancellation policy, "Choose your seats in 3D" call to action.

### 3D explorer and selection
- **FR-S1** Load the stadium model for the event's layout; show a 2D fallback seat map when WebGL is unavailable or the user prefers reduced motion/data.
- **FR-S2** Camera: orbit, zoom (clamped), pan (clamped); preset views (Overview, each stand); keyboard controls.
- **FR-S3** Every seat is individually rendered and clickable at block zoom level; each has a unique, human-readable label (e.g. `North · L1 · Block N3 · Row 12 · Seat 18`).
- **FR-S4** Seat colours: Available green, Selected (mine) blue, Locked by someone else yellow, Booked grey/red, Unavailable (held/blocked/obstructed-not-sold) dark grey. Colour is never the only signal (tooltip text + pattern in 2D fallback).
- **FR-S5** Hover / focus shows seat label, category, price incl. GST, and state.
- **FR-S6** Click toggles selection; up to the per-booking max; can't select non-available seats.
- **FR-S7** Selecting a block animates the camera into that block.
- **FR-S8** Section switcher (list + minimap) to jump between stands/blocks.
- **FR-S9** Availability updates live (≤ 2 s from change) without reload.

### Seat view simulator
- **FR-V1** For any seat, render the view toward the pitch from the seat's eye position using the same 3D scene.
- **FR-V2** Show metrics: distance to pitch centre and nearest touchline/boundary, eye height above field, viewing elevation angle, horizontal angle to centre line, roof/obstruction indicator.
- **FR-V3** Compare two seats side by side.
- **FR-V4** Available to guests (no sign-in) to encourage exploration.

### Booking and payment
- **FR-B1** "Reserve" locks the selected seats atomically for 10 minutes (all-or-nothing). Signed-in customers only.
- **FR-B2** A visible countdown; locks auto-release on expiry, on removal from cart, or on sign-out.
- **FR-B3** Price summary: base price per seat (from category), discount, convenience fee, GST per seat, total.
- **FR-B4** Discount codes: percentage or fixed, validity window, usage caps (global and per user), minimum seats, event/category scope.
- **FR-B5** Payment via Razorpay Checkout; order created server-side; confirmation **only** from verified signature + webhook, never from the client.
- **FR-B6** Idempotent payment handling: replaying a webhook or callback can't double-confirm or double-issue tickets.
- **FR-B7** If payment succeeds after the lock expired and the seats were taken, the payment is refunded automatically and the customer is told clearly.
- **FR-B8** Confirmation page + email with tickets.

### Tickets
- **FR-T1** One ticket per seat, each with a unique QR containing a signed token (not guessable, verifiable offline with the public key).
- **FR-T2** Download ticket PDF; add to wallet is out of scope v1.
- **FR-T3** Cancelled/refunded tickets are invalidated (scan shows "Void").
- **FR-T4** Gate scan endpoint marks a ticket used once (Phase 7).

### Customer dashboard
- **FR-C1** Upcoming bookings with tickets; past matches.
- **FR-C2** Payment history with Razorpay references and refund status.
- **FR-C3** Cancel per event policy (e.g. 100% minus fee until 48 h before, 50% until 24 h, none after); refund through Razorpay.
- **FR-C4** Profile: name, phone, email, password.

### Admin
- **FR-A1** Stadiums: create/edit, city, timezone, ground type (football/cricket/multi).
- **FR-A2** Layout builder: define stands → tiers → blocks → rows → seats by parameters (see 3D strategy); preview in 3D; mark seats unavailable/obstructed/accessible; **publish** freezes a layout version (events reference a version so later edits never move sold seats).
- **FR-A3** Teams: name, short code, logo, colours.
- **FR-A4** Events: sport, teams, stadium + layout version, start time, sale window, status (Draft → On sale → Sold out → Completed / Cancelled), per-booking max.
- **FR-A5** Pricing: categories (e.g. Premium, Gold, Silver, General) mapped to blocks/rows; price per category per event.
- **FR-A6** Inventory: hold/release seats (sponsors, press), see live occupancy map.
- **FR-A7** Bookings and payments: search, detail, refund.
- **FR-A8** Analytics: tickets sold, revenue (gross, discounts, GST, net), occupancy by block, sales over time, discount usage.
- **FR-A9** Discount management.
- **FR-A10** All admin changes audited.

## 7. Non-functional requirements

| Area | Requirement |
|---|---|
| Correctness | No double booking under any concurrency (DB-enforced, not just app logic). Money stored as integer paise. |
| Performance | API p95 < 300 ms for reads, < 600 ms for lock/confirm. Seat-state fan-out < 2 s. Explorer ≥ 30 fps mid-range mobile, 60 fps desktop. |
| Scale (pilot) | 40,000-seat stadium; 5,000 concurrent viewers on one event; 200 lock attempts/s burst. |
| Availability | 99.5% pilot; graceful degradation: if WebSockets drop, poll every 10 s. |
| Security | OWASP ASVS L2 targets: argon2id passwords, httpOnly cookies, CSRF protection, rate limits, RBAC on every route, webhook signature checks, signed QR tokens, audit log. |
| Privacy | Minimal PII (name, email, phone). No card data touches our servers (Razorpay hosted). |
| Accessibility | WCAG 2.2 AA for all 2D UI; 3D explorer has full 2D seat-map equivalent and keyboard seat navigation. |
| Compatibility | Latest 2 versions of Chrome, Edge, Firefox, Safari (desktop + iOS/Android). |
| Observability | Structured logs with request IDs, error monitoring (Sentry), metrics for locks/confirmations/payment failures. |

## 8. Pricing and tax rules (configurable)

- Price per seat = category price for the event.
- **GST:** Indian GST on admission to recognised sporting events is exempt up to ₹500 per ticket and 18% above that (as we understand the current rules). **This must be confirmed with a tax advisor before launch**; the rate and threshold are admin-configurable, not hard-coded.
- Convenience fee: configurable fixed or % per ticket, with GST on the fee.
- Discounts apply to the base price before tax.

## 9. Demo data policy

- Demo stadiums, teams and events are **original and fictional** (e.g. "Aurora Arena", "Northshore FC") and every demo record carries `isDemo = true`, shown as a **DEMO** badge in the UI.
- Seat availability is **always read from the database**. Demo events start fully available unless an admin holds seats or a real (test-mode) booking is made.
- Payments use Razorpay **test mode** until live keys are supplied; the UI shows "Test payment" in test mode. No success screen is ever shown without a verified payment.

## 10. Assumptions and open questions

| # | Item | Proposed default |
|---|---|---|
| Q1 | Currency / market | INR, India first; timezone per stadium |
| Q2 | Max seats per booking | 10 (admin-configurable per event) |
| Q3 | Lock duration | 10 minutes; Razorpay order expiry aligned to the same time |
| Q4 | Guest checkout | No — sign-in required to lock seats (needed for tickets and refunds). Exploration needs no account. |
| Q5 | Cancellation policy default | ≥ 48 h before: refund minus convenience fee; 24–48 h: 50%; < 24 h: none |
| Q6 | Real stadium layout for pilot (Phase 9) | Needs a licence from the venue; until then only original demo layouts |
| Q7 | Local Redis | Not installed on this machine. Need Redis for dev (Memurai on Windows or Docker/WSL), or I build an in-memory dev fallback (DB stays the source of truth either way) |
| Q8 | Keys needed later | Razorpay test keys, Resend API key, Cloudinary (or S3) credentials |

## 11. User stories

Format: *As a … I want … so that …* — acceptance criteria (AC).

**Discovery**
- **US-1** As a fan I want to filter events by sport and date so I can find matches I care about. AC: filters combine; URL shareable; empty state suggests clearing filters. (FR-D1–D2)
- **US-2** As a fan I want to see price range and how many seats are left so I can decide quickly. AC: values come from live inventory; "Sold out" disables booking. (FR-D3)

**Explore and choose**
- **US-3** As a fan I want to fly around the stadium in 3D so I understand the venue. AC: orbit/zoom/pan; presets; works on touch; 2D fallback offered. (FR-S1–S2)
- **US-4** As a fan I want to tap a block and zoom into it so I can pick individual seats. AC: camera transition ≤ 1.2 s; individual seats clickable; back to overview. (FR-S3, S7)
- **US-5** As a fan I want to see exactly what I'd see from a seat before paying. AC: view rendered from seat coordinates; metrics shown; works for guests. (FR-V1–V2, V4)
- **US-6** As a fan I want to compare two seats' views so I can choose between price points. (FR-V3)
- **US-7** As a fan I want seat colours to update live so I don't pick a seat someone just took. AC: change visible within 2 s; selecting a just-taken seat shows a clear message. (FR-S4, S9)

**Book and pay**
- **US-8** As a customer I want my chosen seats held while I pay. AC: all-or-nothing lock; 10-min countdown; seats released on expiry. (FR-B1–B2)
- **US-9** As a customer I want a clear price breakdown with GST and discounts. (FR-B3–B4)
- **US-10** As a customer I want to pay with UPI/cards/netbanking and get tickets immediately. AC: confirmation only after verified payment; email sent; QR per seat. (FR-B5, B8, T1)
- **US-11** As a customer, if my payment goes through but my hold had expired and the seats were sold, I want an automatic refund and a clear explanation. (FR-B7)

**After booking**
- **US-12** As a customer I want my upcoming tickets and PDFs in one place. (FR-C1, T2)
- **US-13** As a customer I want to cancel within the policy and see my refund status. (FR-C3)

**Admin**
- **US-14** As an admin I want to define a stadium's seating by stands, tiers, blocks and rows and preview it in 3D before publishing. (FR-A2)
- **US-15** As an admin I want to create an event, assign price categories to blocks and open sales. (FR-A4–A5)
- **US-16** As an admin I want to hold seats for sponsors and press. (FR-A6)
- **US-17** As an admin I want occupancy and revenue per event in real time. (FR-A8)
- **US-18** As an admin I want every change audited so I can investigate disputes. (FR-A10)
