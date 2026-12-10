# STADIA — System Architecture

## 1. Shape: modular monolith

One API process (horizontally scalable, stateless) with clear internal modules, two Next.js front-ends, PostgreSQL as the source of truth, Redis for short-lived coordination. No microservices.

```mermaid
flowchart TB
  subgraph Clients
    FW[Fan web app<br/>Next.js + R3F]
    AW[Admin app<br/>Next.js + R3F preview]
  end
  subgraph Edge
    CDN[CDN<br/>static assets, GLB models, posters]
    LB[Load balancer / reverse proxy<br/>TLS, sticky-less]
  end
  subgraph API["API (Node + Express + TS) — modular monolith"]
    AUTH[auth]
    CAT[catalog<br/>events, teams, stadiums]
    LAY[layout<br/>seat geometry generator]
    INV[inventory<br/>seat state, holds]
    BOOK[booking<br/>pricing, discounts]
    PAY[payments<br/>Razorpay, webhooks, refunds]
    TIX[tickets<br/>QR signing, PDF]
    NOTIF[notifications<br/>Resend email]
    RT[realtime<br/>WebSocket gateway]
    ADM[admin & analytics]
    JOBS[jobs<br/>lock expiry, reconciliation]
  end
  PG[(PostgreSQL<br/>source of truth)]
  RD[(Redis<br/>pub/sub, cache, rate limits)]
  RZP[Razorpay]
  RS[Resend]
  OBJ[Cloudinary / S3]

  FW --> CDN
  AW --> CDN
  FW -- REST + WS --> LB
  AW -- REST --> LB
  LB --> API
  API --> PG
  API --> RD
  PAY <--> RZP
  NOTIF --> RS
  TIX --> OBJ
  CAT --> OBJ
```

### Repository layout

```
apps/
  web/        Next.js fan app (App Router, R3F explorer)
  admin/      Next.js admin app (layout builder, analytics)
  api/        Express API + WebSocket gateway + jobs
packages/
  shared/            Zod schemas, types, money/tax helpers, seat-state enums
  stadium-geometry/  Deterministic seat-layout generator (used by API to compute coordinates, by web/admin to render)
  ui/                Shared shadcn/ui components and design tokens
infra/               Docker, compose, CI workflows
docs/
```

`stadium-geometry` is the key shared package: the **same code** that renders seats in the browser computes the coordinates stored in the database, so the seat-view simulator and the 3D scene can never disagree.

## 2. Key architecture decisions (ADRs)

| # | Decision | Why | Alternatives rejected |
|---|---|---|---|
| ADR-1 | Modular monolith, single API deployable | Small team, transactional booking needs one DB transaction | Microservices: distributed transactions for booking, more ops |
| ADR-2 | **PostgreSQL is the only authority on seat state**; Redis is never the source of truth | Double-booking prevention must survive Redis restarts/evictions | Redis-only locks (`SET NX PX`): fast but can lose locks on failover |
| ADR-3 | Per-event seat inventory table (`event_seat`) with conditional `UPDATE … WHERE status = …` for locking, plus a partial unique index on confirmed booking seats | Atomic all-or-nothing locking in one statement; DB-level guarantee | Row-level `SELECT … FOR UPDATE` loops (slower, deadlock-prone); advisory locks |
| ADR-4 | Redis pub/sub fans out seat-state changes to all API instances; WS clients receive versioned deltas | Live availability across instances | Postgres LISTEN/NOTIFY (OK for one instance, 8 KB payload limit) — kept as dev fallback |
| ADR-5 | Seat coordinates are generated procedurally from layout parameters and **persisted** when a layout version is published | Exact, reproducible geometry; small payloads; seat view uses real coordinates | Hand-modelled seats in Blender (40k objects, impossible to keep in sync with DB) |
| ADR-6 | Static stadium architecture (roof, structure, floodlights) as Draco-compressed GLB; seats as `InstancedMesh` generated at runtime | Visual richness + performance | Everything in GLB (huge file, no per-seat interaction) |
| ADR-7 | Payment confirmation only via server-verified Razorpay signature **and/or** webhook, processed idempotently | Client callbacks can be forged or lost | Trusting client "success" |
| ADR-8 | Session cookies (httpOnly, SameSite=Lax) + Origin check; argon2id | Simple, secure for first-party apps | JWT in localStorage (XSS exposure) |
| ADR-9 | QR = compact signed token (Ed25519) with ticket id + event id + version | Gate can verify offline; revocation via version bump | Random id only (needs online lookup for every scan) |
| ADR-10 | Layout versions are immutable once an event uses them | Moving a sold seat would invalidate tickets | Editable layouts |

## 3. DFD Level 0 — context

```mermaid
flowchart LR
  FAN([Fan]) -- browse, select seats, pay --> S((STADIA))
  S -- events, 3D layout, live availability, tickets --> FAN
  ADMIN([Admin]) -- stadiums, layouts, events, pricing, holds --> S
  S -- bookings, payments, analytics --> ADMIN
  S -- orders, refunds --> RZP([Razorpay])
  RZP -- payment status, webhooks --> S
  S -- ticket & booking emails --> RS([Resend])
  S -- posters, logos, ticket PDFs --> OBJ([Object storage])
  GATE([Gate staff]) -- scan QR --> S
  S -- valid / used / void --> GATE
```

## 4. DFD Level 1 — main processes

```mermaid
flowchart TB
  FAN([Fan]); ADMIN([Admin]); RZP([Razorpay]); RS([Resend]); GATE([Gate])
  P1[1.0 Authenticate]
  P2[2.0 Catalogue & discovery]
  P3[3.0 Stadium layout & geometry]
  P4[4.0 Inventory & seat holds]
  P5[5.0 Booking & pricing]
  P6[6.0 Payment processing]
  P7[7.0 Ticketing]
  P8[8.0 Realtime broadcast]
  P9[9.0 Admin & analytics]
  D1[(D1 Users & sessions)]
  D2[(D2 Events, teams, stadiums)]
  D3[(D3 Layouts & seats)]
  D4[(D4 Event seat inventory)]
  D5[(D5 Bookings & discounts)]
  D6[(D6 Payments & webhooks)]
  D7[(D7 Tickets)]
  D8[(D8 Audit log)]

  FAN --> P1 --> D1
  FAN --> P2 --> D2
  P2 --> D4
  FAN --> P3 --> D3
  FAN -- reserve --> P4 --> D4
  P4 -- state change --> P8 --> FAN
  FAN -- checkout --> P5 --> D5
  P5 --> P6 <--> RZP
  P6 --> D6
  P6 -- confirm --> P4
  P6 -- confirmed --> P7 --> D7
  P7 --> RS
  GATE --> P7
  ADMIN --> P9
  P9 --> D2 & D3 & D4 & D5 & D8
```

## 5. DFD Level 2 — 4.0 Inventory/holds + 6.0 Payment (the critical path)

```mermaid
flowchart TB
  FAN([Fan]); RZP([Razorpay]); JOB([Expiry job, every 15 s])
  subgraph P4[4.0 Inventory & seat holds]
    P41["4.1 Validate request<br/>auth, event on sale, ≤ max seats, rate limit"]
    P42["4.2 Atomic lock<br/>UPDATE event_seat … WHERE status AVAILABLE or expired-LOCKED<br/>RETURNING; all-or-nothing"]
    P43["4.3 Create hold<br/>hold row, expires_at = now + 10 min"]
    P44["4.4 Release<br/>user removes / expiry / failure"]
    P45["4.5 Publish delta<br/>channel event:ID, version+1"]
  end
  subgraph P6[6.0 Payment processing]
    P61["6.1 Create order<br/>amount from server-side price calc"]
    P62["6.2 Verify callback signature"]
    P63["6.3 Receive webhook<br/>verify HMAC, dedupe by event id"]
    P64["6.4 Confirm booking — one transaction<br/>hold still mine & unexpired?<br/>event_seat LOCKED→BOOKED, booking CONFIRMED,<br/>insert booking_seat (partial unique), payment CAPTURED"]
    P65["6.5 Late-payment path<br/>try re-acquire seats; else refund"]
  end
  D4[(event_seat)]; DH[(seat_hold)]; DB[(booking / booking_seat)]; DP[(payment / webhook_event)]
  FAN --> P41 --> P42
  P42 -- rows locked --> D4
  P42 --> P43 --> DH
  P43 --> P45
  P44 --> D4
  P44 --> P45
  JOB --> P44
  FAN --> P61 --> RZP
  P61 --> DP
  RZP --> P62 --> P64
  RZP --> P63 --> DP
  P63 --> P64
  P64 --> D4 & DB & DP
  P64 --> P45
  P64 -- hold expired & seats taken --> P65 --> RZP
```

## 6. Security architecture

| Threat | Control |
|---|---|
| Account takeover | argon2id, rate limits per IP + per account, generic errors, session rotation on login |
| CSRF | SameSite=Lax cookies + Origin/Referer check on state-changing requests |
| Broken access control | Role middleware (`CUSTOMER`, `ADMIN`, `GATE`) on every route; customers only ever query by their own `userId`; IDs are UUIDs; 404 for other users' resources |
| Seat-lock abuse / scalping bots | Max seats per hold, max active holds per user (1 per event), per-user + per-IP rate limits, hold expiry, optional Turnstile CAPTCHA at high load |
| Price tampering | Server recomputes all prices; client totals are display only |
| Payment forgery | Razorpay signature (HMAC-SHA256) + webhook secret verification; amount/currency/order id cross-checked |
| Webhook replay | `webhook_event` table with unique Razorpay event id; processing idempotent |
| Ticket forgery | Ed25519-signed QR payload; revocation via ticket version |
| Data leaks | Minimal PII, no card data, structured logs scrub PII, least-privilege DB role |
| Admin misuse | Full audit log of admin actions with before/after |

## 7. Deployment (Phase 8 target)

```mermaid
flowchart LR
  GH[GitHub] -- Actions: lint, typecheck, unit, integration (Postgres+Redis services), e2e (Playwright) --> REG[Container registry]
  REG --> AWS
  subgraph AWS
    ALB[ALB + ACM TLS] --> ECS[ECS Fargate<br/>api × 2+, web, admin]
    ECS --> RDS[(RDS PostgreSQL 16, Multi-AZ)]
    ECS --> EC[(ElastiCache Redis)]
    CF[CloudFront] --> S3[(S3: GLB, images, PDFs)]
  end
```

Equivalent on any cloud (e.g. Fly/Render + managed Postgres/Redis) is acceptable; the app has no AWS-specific code.

## 8. Local development

- PostgreSQL 16/17 (Docker or embedded) on port **15432** on this machine.
- Redis: required for multi-instance pub/sub. For single-instance local dev the API can run with an **in-memory adapter** (pub/sub + rate-limit store) behind the same interface; the DB still enforces all seat guarantees. Production refuses to start without Redis.
- Razorpay **test mode** keys in `.env`; webhook testing via a tunnel when needed.
