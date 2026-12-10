# STADIA — Design System (Phase 1)

Source of truth: [`packages/ui/src/tokens.css`](../packages/ui/src/tokens.css) and the components in [`packages/ui/src/components`](../packages/ui/src/components). Both apps import the same tokens, so fan and admin stay visually consistent.

## 1. Direction

Dark, cinematic, sports-tech. The 3D stadium is the hero of every booking screen; UI floats over it on frosted glass. Colour is used sparingly: **electric green** means "go / available / primary action", **electric blue** means "yours / selected / focus".

## 2. Colour tokens

| Token | Value | Use |
|---|---|---|
| `bg` | `#07090c` | Page background |
| `bg-elevated` | `#0d1116` | Footers, sidebars, inputs |
| `surface` / `surface-2` / `surface-3` | `#11161c` / `#171d25` / `#1f2630` | Cards, table headers, hover |
| `line` / `line-strong` | white 8% / 14% | Hairlines, borders |
| `fg` / `fg-muted` / `fg-subtle` | `#eef2f6` / `#93a0b0` / `#5f6b7a` | Text hierarchy |
| `pitch` | `#2bf07f` (ink `#031b0c`) | Primary buttons, success, available |
| `volt` | `#3da9ff` (ink `#021526`) | Selection, focus rings, "yours" |
| `warn` / `danger` | `#ffc53d` / `#ff5a5f` | Timers, holds / errors, destructive |

Contrast: `fg` on `bg` 17:1; `fg-muted` on `surface` 6.6:1; `pitch-ink` on `pitch` 12:1; `volt-ink` on `volt` 8:1 — all above WCAG AA.

### Seat states (shared by the 3D scene and 2D map)

| State | Token | Colour | Non-colour cue |
|---|---|---|---|
| Available | `seat-available` | green `#22d36b` | Tooltip "Available · ₹…" |
| Selected (yours) | `seat-selected` | blue `#3da9ff` | Raised + outlined, listed in "Your seats" |
| Being booked (locked) | `seat-locked` | yellow `#ffc53d` | Tooltip "Being booked"; diagonal hatch in 2D |
| Sold | `seat-booked` | grey `#4a5260` (red accent on hover) | Tooltip "Sold"; cross in 2D |
| Unavailable | `seat-unavailable` | dark `#232a33` | Tooltip reason; dotted in 2D |

## 3. Typography

| Role | Font | Notes |
|---|---|---|
| Display (headings, numbers on cards) | **Sora** 500–700 | Tight tracking (−0.02 to −0.035 em) for large sizes |
| Body / UI | **Inter** | 14–17 px body; 12 px captions |
| Data (codes, timers, ticket IDs) | **JetBrains Mono** | `.num` class enables tabular figures for prices and counts |

Scale: hero `clamp(2.3rem, 6vw, 5.2rem)` · page title 30–36 px · section title 16–18 px · body 14–17 px.

## 4. Shape, depth, motion

| | Value |
|---|---|
| Radius | 8 (controls) · 12 (cards) · 18 (panels) · 26 (hero cards) |
| Glass | `glass` class: 62% surface, 18 px blur, 10% white border, long soft shadow |
| Glow | `--glow-pitch` / `--glow-volt` on primary hover |
| Motion | 140 ms (hover), 240 ms (UI), 600 ms (camera/sections); ease-out `cubic-bezier(.16,1,.3,1)` |
| Reduced motion | Global override: animations off, hero auto-orbit off |

## 5. Components (packages/ui)

| Component | Variants / notes |
|---|---|
| `Button`, `buttonVariants` | primary, volt, secondary, ghost, glass, danger · sm/md/lg/xl/icon |
| `Badge` | neutral, pitch, volt, warn, danger, **demo** (dashed, used on all demo content) |
| `Panel`, `GlassPanel`, `PanelHeader` | Solid vs. over-3D surfaces |
| `Field`, `Input`, `Select` | Label + hint/error wiring, `aria-invalid` styling |
| `Skeleton` | Loading and wireframe blocks (never implies real data) |
| `SeatLegend` | Colour + text legend for seat states |
| `PhaseNote` | Marks regions whose data arrives in a later phase — used instead of fake data |
| `Logo`, `LogoMark` | Original mark: stadium bowl from above with the pitch in the centre |

## 6. Screen inventory (brief §12) and status

| # | Screen | Route | Phase 1 state |
|---|---|---|---|
| 1 | Landing with immersive stadium hero | web `/` | **Built**: live procedural 3D stadium, sections, CTAs |
| 2 | Discovery | web `/events` | Filters (URL-driven) + card wireframes |
| 3 | Event details | web `/events/[slug]` | Layout + live 3D entry card |
| 4–6 | 3D explorer, seat selection, seat view | web `/events/[slug]/seats` | Full-screen 3D (orbit/zoom/pan), section switcher, camera presets, legend, booking + seat-view panel, mobile bottom sheet, focus mode |
| 7–8 | Cart, checkout & payment | web `/checkout/[holdId]` | Steps, hold timer, contact, discount, price breakdown |
| 9 | Confirmation | web `/bookings/[id]/confirmed` | Labelled layout preview |
| 10 | Digital ticket | web `/tickets/[ticketId]` | Ticket card with non-scannable SAMPLE QR |
| 11 | Customer dashboard | web `/account/*` | Tickets, bookings, payments, profile |
| 12 | Admin dashboard | admin `/` | KPIs, sales chart frame, attention list |
| 13 | Stadium & seating configuration | admin `/stadiums`, `/stadiums/[id]/layout` | Parameter form, preview area, validation (C-value scale) |
| 14 | Event management & analytics | admin `/events`, `/events/[id]?tab=…`, `/analytics` | Tabs: details, pricing, inventory, bookings, analytics |
| — | Auth | web `/signin`, `/signup`; admin `/signin` | Forms (enabled in Phase 3) |

## 7. Accessibility rules

- Skip link on every page; landmarks (`header`, `nav`, `main`, `aside`) labelled.
- Visible focus ring (2 px volt) on every interactive element.
- Colour never carries meaning alone (seat states have text + pattern).
- 3D canvases have an accessible label; the 2D seat map (Phase 2) is the screen-reader path.
- Touch targets ≥ 40 px; mobile explorer uses a bottom sheet instead of side panels.

## 8. Honesty rules for placeholders

Until a feature's phase lands, screens show **structure, not data**: skeleton blocks, "—" values, and a `PhaseNote` saying which phase fills it. Demo venues carry the `DEMO` badge. Seat colours in the Phase 1 3D scene are neutral paint, not availability.
