# STADIA

A 3D stadium ticket booking platform: explore the stadium, choose your view, select your seat, book your experience.

**Status:** Booking → payment → tickets → gates → scanner work end to end (master brief Phases 2–8). Payments need Razorpay TEST keys. Progress: [docs/11-master-roadmap.md](docs/11-master-roadmap.md).

## Documents

| # | Document | What's inside |
|---|---|---|
| 1 | [PRD](docs/01-PRD.md) | Goals, roles, scope, functional and non-functional requirements, pricing/tax rules, demo data policy, open questions, user stories |
| 2 | [User journeys](docs/02-user-journeys.md) | Fan journey, seat state, checkout with failure paths, dashboard, admin journey, navigation map |
| 3 | [Architecture](docs/03-architecture.md) | Modular monolith, repo layout, ADRs, DFD levels 0/1/2, security, deployment |
| 4 | [Data model](docs/04-data-model.md) | ER diagram, enums, constraints, indexes, sizing |
| 5 | [3D stadium strategy](docs/05-3d-stadium-strategy.md) | Coordinate system, parametric bowl generator, seat IDs, rendering + LOD, camera, seat view simulator |
| 6 | [API spec](docs/06-api-spec.md) | REST endpoints, WebSocket protocol, errors, rate limits |
| 7 | [Booking concurrency](docs/07-booking-concurrency.md) | Invariants, atomic holds, idempotent payment confirmation, expiry jobs, tests |
| 8 | [Roadmap](docs/08-roadmap.md) | Phases 0–9 with exit criteria and what's needed from you |
| 9 | [Design system](docs/09-design-system.md) | Tokens, type, components, screen inventory, accessibility and placeholder rules |
| 10 | [Stadium research](docs/10-stadium-research.md) | Sourced facts behind the 10 approximate stadium models and their surroundings, with caveats |
| 11 | [Master roadmap](docs/11-master-roadmap.md) | Audit, decisions, architecture deltas and the 10-phase plan for payments + smart gate entry |

## Run locally

```bash
npm install
npm run db:start      # embedded PostgreSQL 17 on :15432 (keep running; or: docker compose up -d postgres)
npm run db:migrate    # apply migrations
npm run seed          # idempotent DEMO data + dev accounts
npm run dev:api       # API   → http://localhost:4000/api/v1   (needs apps/api/.env — copy .env.example, set JWT_SECRET)
npm run dev:web       # fans  → http://localhost:3000          (proxies /api/v1 to the API)
npm run dev:admin     # admin → http://localhost:3001
npm run dev:scanner   # gate scanner → http://localhost:3002 (staff + registered device)
npm test              # unit + API integration tests (API tests use the stadia_test database)
npm run typecheck
```

Dev accounts (created by `npm run seed`, never in production), password `StadiaDemo2026`:
`superadmin@`, `events@`, `finance@`, `gates@`, `scanner@`, `support@`, `fan@` — all `…@stadia.test`.
Demo scanner devices: `DEV-N1-01` … `DEV-W2-01` (one per gate), secret `scanner-demo-secret-2026`. Discount code: `DEMO10`.

Payments are Razorpay **TEST mode** only. Until `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` are set in `apps/api/.env`, paying is disabled with "Razorpay test keys not configured".

Repo layout: `apps/web` (fan app), `apps/admin` (admin app), `apps/api` (Express API), `packages/database` (Prisma schema, migrations, seed), `packages/shared` (validation, roles, money), `packages/ui`, `packages/stadium-geometry`, `scripts/`, `infrastructure/`, `docs/`.

Try the explorer: http://localhost:3000/events/demo/seats (football) and http://localhost:3000/events/demo-cricket/seats (cricket).

Diagrams are Mermaid; they render on GitHub and in VS Code's Markdown preview (with a Mermaid extension).
