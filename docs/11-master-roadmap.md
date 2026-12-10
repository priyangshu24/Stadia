# STADIA — Master brief: audit, architecture deltas and roadmap (2026-12-10)

This document answers the "STADIA master system" brief (payments + smart gate entry). It records what
exists, what is missing, the decisions taken, and the phase plan with the brief's 24 mandatory tests mapped
to the phase that proves them. Earlier docs (01–10) still apply where not superseded here.

## 1. Audit of the repository (before Phase 1)

| Area | State | Notes |
|---|---|---|
| `apps/web` (Next 16, React 19, Tailwind 4) | Working UI | Landing, events, explorer, checkout/ticket/account screens. Every data screen is a placeholder ("arrives in Phase n"). |
| 3D explorer (`components/stadia3d/engine.ts`) | Working | Ported STADIA 3D prototype, 10 approximate famous stadiums + Aurora/Marina demo venues, hover preview, seat view, mouse-look, city surroundings. `// @ts-nocheck`. Seats are generated in the browser only. |
| `packages/stadium-geometry` | Working, tested (166 tests) | The old generator. No longer drives the explorer; still drives hero scenes. |
| `apps/admin` | UI shell | Screens only, no data. |
| `packages/ui` | Working | Shared components. |
| Backend / API | **Missing** | No Express app, no auth, no DB. |
| Database | **Missing** | No Prisma schema, migrations or seed. |
| Payments, tickets, gates, scanner | **Missing** | Nothing exists. |
| Tests | Geometry only | No API, concurrency, payment or gate tests. |
| Infra | **Missing** | No Docker files, no CI. |

Placeholders to replace as phases land: event lists, prices ("DEMO PRICES" from `pricing.ts`), availability
(every seat shows available), checkout, ticket QR ("SAMPLE"), account pages, admin data.

**Inconsistency to resolve in Phase 2:** the explorer's seats come from the engine, not from the tested
geometry package. The brief requires stable DB seat IDs, so seat generation moves into
`packages/stadium-engine` (pure TS, Node-runnable, tested) and the DB is seeded from it; the browser then
loads seats from the API.

## 2. Decisions (confirmed by the user, 2026-12-10)

1. **Build the full brief from Phase 1, in the brief's phase order.**
2. **Razorpay: build now, keys later.** Orders are created only server-side. Until `RAZORPAY_KEY_ID`,
   `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` are set in `apps/api/.env`, the Pay button is disabled
   with "Razorpay test keys not configured". Signature and webhook logic is tested with payloads signed by a
   local test secret. Nothing ever marks a payment successful without a verified signature.
3. **No Redis on this machine.** PostgreSQL is the lock authority (transactions + unique constraints +
   conditional updates). A sweeper releases expired holds. Live updates are pushed by the API process
   (Socket.IO). Redis can be added later for fan-out and caching without changing correctness.
   `docker-compose.yml` still ships Postgres + Redis for other environments.
4. **Local Postgres:** embedded PostgreSQL 17 on port **15432** (5432 is another install; Docker unavailable).
5. **Fictional data only:** the six DEMO EVENTS from the brief at "STADIA Arena", labelled DEMO everywhere.
   The famous-stadium models stay as unofficial approximate explorer models and are **not sellable** venues.

## 3. Architecture deltas

Modular monolith. Business logic lives in packages; `apps/api` is a thin HTTP/WebSocket shell.

```
apps/
  web/        customer site (existing)
  admin/      operations dashboard (existing shell → Phase 9)
  api/        Express 5 + TS, /api/v1, Socket.IO      (Phase 1)
  scanner/    mobile-first staff scanner (Next)        (Phase 8)
packages/
  database/       Prisma schema, migrations, client, embedded-PG dev runner   (Phase 1)
  shared/         zod schemas, enums, error codes, money helpers              (Phase 1)
  stadium-engine/ seat + gate + access-graph generation (from geometry pkg)   (Phase 2)
  booking-engine/ inventory, holds, checkout, pricing                         (Phase 3–4)
  payment-engine/ Razorpay client, signature/webhook verification, ledger     (Phase 4)
  ticket-engine/  tickets, booking QR tokens, PDF                             (Phase 5)
  gate-engine/    gate assignment, gate credentials, verification             (Phase 6–8)
scripts/seed-demo-data.ts   idempotent seed
infrastructure/docker/      Dockerfiles; docker-compose.yml at repo root
```

**Auth:** email + password (Node `scrypt`, per-user salt), session JWT (HS256, `jose`) in an httpOnly,
SameSite=Lax cookie; mutating requests must send JSON and pass an Origin check (CSRF). Roles:
SUPER_ADMIN, EVENT_ADMIN, FINANCE_ADMIN, GATE_MANAGER, GATE_STAFF, CUSTOMER_SUPPORT, CUSTOMER — enforced in
middleware *and* service methods. Scanner devices authenticate separately (device ID + device secret) in
addition to the staff session.

**Money:** integer paise everywhere; GST per configurable rule; amounts computed only on the server.

**Credentials:** booking QR and gate QR are different opaque random tokens (32 bytes, base64url) with a
type prefix (`STB_` booking, `STG_` gate). Only a SHA-256 hash is stored; verification looks up the hash.
Tokens never contain personal or payment data. Revocation = status flip + new token.

**Outbox:** booking confirmation writes `OutboxEvent` rows in the same transaction (email, PDF,
WebSocket broadcast); a worker loop processes them with retries.

## 4. Phases, exit criteria and the 24 mandatory tests

| Phase | Delivers | Mandatory tests proved |
|---|---|---|
| 1 Foundation | API skeleton, Prisma schema (all core models), embedded PG, auth + RBAC, idempotent seed (STADIA Arena, stands, teams, 6 DEMO events, pricing), web login/register wired to the API, events list from the DB | 1 (register/login), 2 (browse demo matches) |
| 2 3D stadium | `stadium-engine` package; STADIA Arena seats/blocks/rows seeded with world coords; layout versioning; explorer loads seats from the API | 3 (explore), 4 (select available seats) |
| 3 Inventory | EventSeat per event, holds with expiry (8 min, per-event config), sweeper, Socket.IO seat events, concurrency tests | 5, 6, 7 |
| 4 Booking & payment | Checkout session, pricing engine, discount codes, Razorpay order, verify, webhook (dedupe by event ID), ledger, late-payment-after-expiry handling, refunds, reconciliation | 8, 9, 10 |
| 5 Tickets | Tickets, booking QR, PDF, customer dashboard, email via Resend (logged to outbox if no key), cancellation/revocation | 11, 18 (revocation part), 24 |
| 6 Gate assignment | Gates, gate↔section access, access graph, shortest route (Dijkstra), walking time, stored assignment | 13, 14 |
| 7 Gate credentials | Gate QR bound to ticket/event/gate/window, device registry, geofence check, revocation on reassignment | 12, 17, 19, 20, 23 |
| 8 Scanner app | Staff login, camera scan, atomic redemption, history, incidents, manual lookup | 15, 16, 21, 22 |
| 9 Admin & analytics | Events, stadiums, gates, devices, bookings, payments, live ops, analytics from real rows | — |
| 10 Production readiness | Security audit, perf, Docker, CI, monitoring, backups, docs set | full regression |

Each phase ends with: summary, changed files, test results, known issues, next phase.

## 5. Known limitations (stated up front)

- **GPS is not proof of presence.** It's one check alongside registered device, staff session and
  server time; production should add fixed gate hardware / NFC / BLE.
- **No real payments.** Test mode only; "TEST MODE" banner shown throughout.
- **Email:** without a Resend key, emails are stored in the outbox/notification log, not sent.
- **Redis absent locally:** single API process only for live updates until Redis is added.

## 6. Progress (2026-12-11): Phases 2–8 functional end to end

| Phase | Status | What exists |
|---|---|---|
| 2 3D stadium | Done | `packages/stadium-engine` (engine moved from the web app). STADIA Arena: v1 football 48,282 seats / v2 cricket 46,434, seeded as immutable versioned layouts with world coords + category; browser checks a layout fingerprint before selling. |
| 3 Inventory | Done | One EventSeat per seat per event; atomic all-or-nothing holds (single conditional UPDATE), 8-min holds, sweeper every 10 s, Socket.IO `inventory:updated`. |
| 4 Booking & payment | Done (keys pending) | Server-side pricing + GST + DEMO10; Razorpay order/verify/webhook (`packages/payment-engine`); idempotent confirmation with row locks; late-payment → re-acquire or NEEDS_REVIEW + full refund via outbox. |
| 5 Tickets | Done | Ticket + booking QR (`STB_`), PDF, My tickets/bookings/payments, policy cancellation with refunds and revocation. Email via outbox (sent only with RESEND_API_KEY). |
| 6 Gate assignment | Done | `packages/gate-engine`: access graph (concourses, stairs, lifts, north barrier), Dijkstra routes, step-free for accessible seats, stored assignment. |
| 7 Gate credentials | Done | Separate gate QR (`STG_`) bound to ticket/event/gate/window; devices; geofence; reassignment revokes + reissues. |
| 8 Scanner app | Done (core) | `apps/scanner` (:3002): staff login, device registration, GPS zone indicator, camera (BarcodeDetector/jsQR) + manual entry, atomic redemption, history. Incident reporting UI not built yet. |
| 9 Admin & analytics | Not started | Only the gate-reassignment API exists. |
| 10 Production readiness | Not started | |

**QR tokens** are `prefix + base64url(HMAC(QR_SECRET, kind:credentialId))`; only sha256(token) is stored.

**Bug found and fixed:** the Prisma pg adapter exchanges timestamps without an offset; with the server in Asia/Kolkata
every stored time was 5.5 h early (holds looked expired instantly). Sessions are now pinned to `TimeZone=UTC`.

**E2E harness:** `apps/api/test/e2e-server.ts` runs the API on :4100 against `stadia_test` with a test payment
gateway (tests only). A browser test drove: 3D select → hold → DEMO10 → pay → confirm → ticket (gate S1 route)
→ scanner: booking QR denied, gate QR granted, re-scan "already used".
