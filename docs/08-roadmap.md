# STADIA — Development Roadmap

Each phase ends with working, tested functionality that you can try locally. Nothing is reported as done without passing tests and a visual check.

| Phase | Deliverables | Exit criteria (demo-able) | Status |
|---|---|---|---|
| **0 — Definition** | PRD, user stories, journeys, architecture, DFD 0/1/2, ERD, 3D strategy, seat coordinate strategy, API spec, concurrency design, roadmap | Approved by you | ✅ Approved 2026-12-10 |
| **1 — UX & design system** | Wireframes for the 14 screens, design tokens (dark charcoal, electric green `#3DFF8A`-ish and blue accents, glass panels), typography, motion rules, component library (shadcn/ui), app shells + navigation for fan and admin apps | Clickable shells with real routes; landing hero; design review on desktop + mobile | ✅ Done — see 09-design-system.md |
| **2 — 3D stadium core** | `stadium-geometry` package (bowl-v1 generator, unit-tested), R3F scene: pitch (football + cricket), bowl, stairs, roof, floodlights, instanced seats, LOD, camera presets + fly-in, hover/select, 2D fallback map; runs on generated demo layouts in the browser | Aurora Arena (~32k seats) at ≥ 30 fps on mid-range mobile, 60 fps desktop; every seat selectable; performance budget met | ✅ Done — 28 geometry tests, explorer verified; **phone frame rate not yet measured on a device** (see notes) |
| **3 — Backend foundation** | Monorepo API (Express + TS), Prisma schema + migrations, auth (argon2id, sessions), RBAC, audit log, error model, OpenAPI, admin app shell, CI (lint, typecheck, unit + integration with Postgres) | Sign up / sign in for customer and admin; tests green in CI | ☐ |
| **4 — Stadiums, events, inventory** | Admin: stadium CRUD, layout builder with 3D preview + C-value heat-map, publish (server generates & stores seats), teams, events, categories & pricing, inventory generation, admin holds; public discovery + event detail from real data | Create a stadium → publish layout → create event → price it → see it listed with live price range | ☐ |
| **5 — Real-time booking engine** | Holds API (atomic), sweeper, WebSocket gateway + Redis pub/sub (in-memory adapter for single-instance dev), live seat colours, cart with countdown, concurrency test suite | 200-way race test passes; two browsers see each other's holds within 2 s | ☐ |
| **6 — Seat view, checkout, tickets** | Seat view simulator (metrics, visibility raycast, compare), quote + discounts + GST, Razorpay (test mode) orders, verify + webhook, idempotent confirm, late-payment refund, tickets with Ed25519 QR, PDF, Resend emails | Full journey in Razorpay test mode: explore → view → select → pay → QR ticket in email | ☐ |
| **7 — Dashboards & analytics** | Customer dashboard (upcoming/past, tickets, payments, cancellation + refunds, profile); admin bookings, payments, refunds, analytics (revenue, occupancy, sales curve), gate scan PWA | Cancel a booking and see the refund; admin analytics match DB totals | ☐ |
| **8 — Hardening & deployment** | Security review (OWASP ASVS L2 checklist), load tests (k6) for holds and WS fan-out, 3D performance pass, accessibility audit, Sentry, Docker images, GitHub Actions CD, cloud deployment (AWS or equivalent), backups, runbooks | Staging environment live; load and security reports | ☐ |
| **9 — Production pilot** | Licensed real stadium layout entered via the builder, live Razorpay keys, real event, monitoring, support process | One real event sold end-to-end | ☐ |

## What I need from you, and when

| Item | Needed by |
|---|---|
| Approval of Phase 0 docs (or changes) | Before Phase 1 |
| Brand decisions if you have them (name STADIA confirmed? logo?) | Phase 1 |
| Redis for local dev — install (Memurai / WSL / Docker) **or** approve the in-memory dev adapter | Phase 5 |
| Razorpay **test** keys + webhook secret | Phase 6 |
| Resend API key + sending domain | Phase 6 |
| Cloudinary or S3 credentials | Phase 6 |
| Cloud account + domain | Phase 8 |
| GST/tax confirmation from a tax advisor; cancellation policy | Before Phase 9 |
| A licence for any real stadium layout, team names or logos | Phase 9 |

## Recommended build order note

Phase 2 (3D) comes before the backend on purpose: the 3D explorer is the riskiest and most valuable part. Building it first, on generated demo layouts in the browser, proves performance on real phones early. The same geometry package is then reused unchanged by the API in Phase 4.

## Phase 2 notes (2026-12-10)

- `packages/stadium-geometry`: bowl-v1 generator, demo venues Aurora Arena (football, 37,580 seats) and Marina Oval (cricket, 37,004 seats), seat-view metrics, SHA-256 layout checksum. 28 unit tests: determinism, unique codes, no overlaps, seats face the field, left-to-right numbering, rows rise, C-value ≥ 60 mm on every row, exclusions, validation.
- The sightline test caught both demo layouts below standard (58 mm and 36 mm); rakes were raised to 0.48 m/row.
- Explorer: one instanced mesh per block, distance LOD (detailed chair < 75 m, simple block beyond), frustum culling per block, on-demand rendering. Measured: overview 62 draw calls / 543k triangles; block view 19 / 329k (budget ≤ 150 / 1.5M).
- Camera: presets (Overview, N/E/S/W, Broadcast), fly-in to blocks, portrait framing, centring between panels.
- 2D seat map: block overview + per-block grid with full keyboard support; default when WebGL is missing or reduced motion is on.
- **Not yet measured:** frame rate on a real mid-range phone GPU (headless checks use software rendering). Do this on a device before the Phase 8 performance pass.
- **Seat view camera pulled forward from Phase 6 (user request, 2026-12-10):** hovering a seat shows a live preview card (second scissored render from the seat's eye, same WebGL context, seats in neutral paint via a shader switch); clicking moves the camera to that seat's eye (tread + 1.15 m), facing the centre spot, 55° field of view. The eye is pinned: drag to look around (±75°), scroll/pinch to zoom, `[` / `]` or the arrows step to neighbouring seats, Esc returns to the block. Seats are drawn in neutral paint inside the view. Still in Phase 6: two-seat comparison, roof/column visibility %, and saved seat-view snapshots for tickets.
- **Famous stadiums + demo pricing (user request, 2026-12-10):** 10 approximate models (Camp Nou, Wembley, Santiago Bernabéu, Old Trafford, Anfield, Allianz Arena, Signal Iduna Park, San Siro, Maracanã, Estadio Azteca) built from public facts only — capacity, shape, tiers, roof, signature feature — with generated seats. Each is labelled "Unofficial approximate model … not affiliated". The builder auto-steepens tiers until every row meets C ≥ 75 mm; modelled capacities are within ±20% of the real figures (tested). Real sales at these venues need the venue's licence and official seat plan (Phase 9). Demo prices: four categories by viewing position (Premium/Gold/Silver/General) × a venue factor, GST shown separately; real prices come from the event (Phase 4) and are recalculated server-side.
