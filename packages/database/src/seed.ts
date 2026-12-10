/**
 * Idempotent demo seed: safe to run repeatedly (upserts by stable codes / emails).
 * Everything here is FICTIONAL demo data and flagged isDemo = true.
 */
import { randomUUID } from "node:crypto";
import { ARENA_CONFIG, TIER_NAME, arenaLayout, layoutHash, seatCategory } from "@stadia/stadium-engine";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { buildArenaGraph, localToGps, routeTo, shortestRoutes } from "@stadia/gate-engine";
import type { Db } from "./index";
import type { Role, SeatCategory, Sport } from "./generated/prisma/client";

export const DEMO_STADIUM = { code: "STADIA-ARENA", name: "STADIA Arena", city: "Bhubaneswar", country: "India", timezone: "Asia/Kolkata", latitude: 20.2867, longitude: 85.8187 };

export const DEMO_TEAMS: { code: string; name: string; shortName: string; sport: Sport; primaryColor: string }[] = [
  { code: "ODW", name: "Odisha Warriors", shortName: "ODW", sport: "CRICKET", primaryColor: "#f97316" },
  { code: "BGT", name: "Bengal Tigers", shortName: "BGT", sport: "CRICKET", primaryColor: "#eab308" },
  { code: "MUS", name: "Mumbai Strikers", shortName: "MUS", sport: "CRICKET", primaryColor: "#2563eb" },
  { code: "DLR", name: "Delhi Royals", shortName: "DLR", sport: "CRICKET", primaryColor: "#dc2626" },
  { code: "CHF", name: "Chennai Falcons", shortName: "CHF", sport: "FOOTBALL", primaryColor: "#facc15" },
  { code: "KOK", name: "Kolkata Kings", shortName: "KOK", sport: "FOOTBALL", primaryColor: "#7c3aed" },
  { code: "HYC", name: "Hyderabad Chargers", shortName: "HYC", sport: "FOOTBALL", primaryColor: "#0ea5e9" },
  { code: "PUL", name: "Punjab Lions", shortName: "PUL", sport: "FOOTBALL", primaryColor: "#b91c1c" },
  { code: "INB", name: "India Blue", shortName: "IND-B", sport: "CRICKET", primaryColor: "#1d4ed8" },
  { code: "ING", name: "India Gold", shortName: "IND-G", sport: "CRICKET", primaryColor: "#ca8a04" },
  { code: "NCF", name: "North City FC", shortName: "NCFC", sport: "FOOTBALL", primaryColor: "#16a34a" },
  { code: "SCF", name: "South City FC", shortName: "SCFC", sport: "FOOTBALL", primaryColor: "#0f766e" },
];

/** Brief's sample prices (₹), configurable per event — stored in paise. */
export const DEMO_PRICES: Record<SeatCategory, number> = { GENERAL: 49_900, UPPER: 79_900, LOWER: 129_900, PREMIUM: 249_900, VIP: 499_900, HOSPITALITY: 799_900 };

/** Local IST date-time → UTC Date. */
const ist = (s: string) => new Date(`${s}:00+05:30`);
export const DEMO_EVENTS = [
  { code: "DEMO-CRI-ODW-BGT", home: "ODW", away: "BGT", sport: "CRICKET" as Sport, start: "2027-01-16T19:00" },
  { code: "DEMO-CRI-MUS-DLR", home: "MUS", away: "DLR", sport: "CRICKET" as Sport, start: "2027-01-23T19:00" },
  { code: "DEMO-FB-CHF-KOK", home: "CHF", away: "KOK", sport: "FOOTBALL" as Sport, start: "2027-01-30T19:30" },
  { code: "DEMO-FB-HYC-PUL", home: "HYC", away: "PUL", sport: "FOOTBALL" as Sport, start: "2027-02-06T19:30" },
  { code: "DEMO-CRI-INB-ING", home: "INB", away: "ING", sport: "CRICKET" as Sport, start: "2027-02-13T19:00" },
  { code: "DEMO-FB-NCF-SCF", home: "NCF", away: "SCF", sport: "FOOTBALL" as Sport, start: "2027-02-20T19:30" },
];

export const DEMO_USERS: { email: string; name: string; role: Role }[] = [
  { email: "superadmin@stadia.test", name: "Demo Super Admin", role: "SUPER_ADMIN" },
  { email: "events@stadia.test", name: "Demo Event Admin", role: "EVENT_ADMIN" },
  { email: "finance@stadia.test", name: "Demo Finance Admin", role: "FINANCE_ADMIN" },
  { email: "gates@stadia.test", name: "Demo Gate Manager", role: "GATE_MANAGER" },
  { email: "scanner@stadia.test", name: "Demo Gate Staff", role: "GATE_STAFF" },
  { email: "support@stadia.test", name: "Demo Customer Support", role: "CUSTOMER_SUPPORT" },
  { email: "fan@stadia.test", name: "Demo Fan", role: "CUSTOMER" },
];

const H = 3600_000;

/** STADIA Arena gates (local frame: +X east, −Z north). Each admits its side's stands + adjacent corners. */
export const DEMO_GATES = [
  { code: "N1", name: "North Gate 1", x: 40, z: -152, stepFree: true, stands: ["N", "NE", "NW"] },
  { code: "N2", name: "North Gate 2", x: -40, z: -152, stepFree: true, stands: ["N", "NE", "NW"] },
  { code: "E1", name: "East Gate 1", x: 168, z: -28, stepFree: true, stands: ["E", "NE", "SE"] },
  { code: "E2", name: "East Gate 2", x: 168, z: 28, stepFree: false, stands: ["E", "NE", "SE"] },
  { code: "S1", name: "South Gate 1", x: 40, z: 152, stepFree: true, stands: ["S", "SE", "SW"] },
  { code: "S2", name: "South Gate 2", x: -40, z: 152, stepFree: true, stands: ["S", "SE", "SW"] },
  { code: "W1", name: "West Gate 1", x: -168, z: -28, stepFree: true, stands: ["W", "NW", "SW"] },
  { code: "W2", name: "West Gate 2", x: -168, z: 28, stepFree: true, stands: ["W", "NW", "SW"] },
];
/** Dev-only scanner devices (one per gate). The secret is printed by the seed script; never in production. */
export const DEMO_DEVICE_SECRET = "scanner-demo-secret-2026";
export const deviceSecretHash = (secret: string) => createHash("sha256").update(secret, "utf8").digest("hex");

async function seedGates(db: Db, stadium: { id: string; latitude: number; longitude: number }) {
  const out = [];
  for (const g of DEMO_GATES) {
    const gps = localToGps({ lat: stadium.latitude, lng: stadium.longitude }, g.x, g.z);
    const data = { name: g.name, latitude: gps.lat, longitude: gps.lng, entranceX: g.x, entranceZ: g.z, stepFree: g.stepFree, geofenceRadiusM: 40, capacityPerHour: 3000 };
    out.push(await db.gate.upsert({ where: { stadiumId_code: { stadiumId: stadium.id, code: g.code } }, update: data, create: { stadiumId: stadium.id, code: g.code, ...data } }));
  }
  return out;
}

/** Per-layout access graph, gate↔stand access and precomputed gate→block routes (idempotent). */
async function seedAccess(db: Db, layoutId: string, gates: { id: string; code: string }[]) {
  if (await db.accessNode.count({ where: { layoutId } })) return;
  const blocks = await db.block.findMany({ where: { layoutId }, include: { stand: true } });
  const seatExt = await db.seat.aggregate({ where: { layoutId }, _max: { x: true, z: true }, _min: { x: true, z: true } });
  const rx = Math.max(Math.abs(seatExt._max.x ?? 0), Math.abs(seatExt._min.x ?? 0)) + 6, rz = Math.max(Math.abs(seatExt._max.z ?? 0), Math.abs(seatExt._min.z ?? 0)) + 6;
  const cents = await db.$queryRaw<{ blockId: string; cx: number; cy: number; cz: number }[]>`SELECT "blockId", avg(x) AS cx, avg(y) AS cy, avg(z) AS cz FROM "Seat" WHERE "layoutId" = ${layoutId}::uuid GROUP BY "blockId"`;
  const c = new Map(cents.map((r) => [r.blockId, [Number(r.cx), Number(r.cy), Number(r.cz)] as [number, number, number]]));
  const g = buildArenaGraph(
    blocks.map((b) => ({ code: b.code, label: b.label, sectionCode: b.stand.code, sectionName: b.stand.name, tier: b.tier, centroid: c.get(b.id)! })),
    DEMO_GATES.map((x) => ({ code: x.code, name: x.name, x: x.x, z: x.z, stepFree: x.stepFree })), { rx, rz });
  const gateId = new Map(gates.map((x) => [x.code, x.id])), blockId = new Map(blocks.map((b) => [b.code, b.id]));
  const nodeId = new Map(g.nodes.map((n) => [n.code, randomUUID()]));
  await db.$transaction(async (tx) => {
    await tx.accessNode.createMany({ data: g.nodes.map((n) => ({ id: nodeId.get(n.code)!, layoutId, code: n.code, kind: n.kind, label: n.label, x: n.x, z: n.z, level: n.level, gateId: n.gateCode ? gateId.get(n.gateCode) : null, blockId: n.blockCode ? blockId.get(n.blockCode) : null })) });
    await tx.accessEdge.createMany({ data: g.edges.map((e) => ({ fromId: nodeId.get(e.from)!, toId: nodeId.get(e.to)!, distanceM: e.distanceM, stepFree: e.stepFree })) });
    const stands = new Map(blocks.map((b) => [b.stand.code, b.standId]));
    for (const dg of DEMO_GATES) for (const sc of dg.stands) { const sid = stands.get(sc); if (sid) await tx.gateSectionAccess.create({ data: { gateId: gateId.get(dg.code)!, standId: sid } }); }
    const routes = [];
    for (const dg of DEMO_GATES) {
      const r = shortestRoutes(g, `G-${dg.code}`);
      for (const b of blocks) { const rt = routeTo(g, r, `V-${b.code}`); if (rt) routes.push({ gateId: gateId.get(dg.code)!, blockId: b.id, distanceM: rt.distanceM, walkSeconds: rt.walkSeconds, stepFree: rt.stepFree, path: rt.path }); }
    }
    await tx.gateRoute.createMany({ data: routes });
  }, { timeout: 120_000 });
}

/**
 * Persists one STADIA Arena configuration as an immutable, versioned layout (stands → blocks → rows → seats
 * with world coordinates and ticket category). Re-running is a no-op; a changed generator is refused —
 * create a new version instead so existing bookings keep their seat mapping.
 */
async function seedLayout(db: Db, stadiumId: string, version: number, sport: Sport, configKey: string) {
  const l = arenaLayout(configKey), hash = layoutHash(l);
  const existing = await db.stadiumLayout.findUnique({ where: { stadiumId_version: { stadiumId, version } } });
  if (existing) {
    if (existing.paramsHash !== hash) throw new Error(`Layout v${version} (${configKey}) no longer matches the generator. Create a new layout version instead of changing a published one.`);
    return { id: existing.id, categories: new Set((await db.seat.groupBy({ by: ["category"], where: { layoutId: existing.id } })).map((g) => g.category)) };
  }
  const layoutId = randomUUID();
  const standIds = new Map(l.sections.map((s) => [s.code, randomUUID()]));
  const blockIds = l.blocks.map(() => randomUUID());
  const rowIds = new Map<string, string>();
  const rows: { id: string; blockId: string; rowNumber: number; label: string }[] = [];
  const seats: { id: string; layoutId: string; blockId: string; rowId: string; code: string; ordinal: number; seatNumber: number; x: number; y: number; z: number; rotationY: number; category: SeatCategory; accessible: boolean }[] = [];
  const categories = new Set<SeatCategory>();
  for (const s of l.seats) {
    const b = l.blocks[s.blockIndex]!, rk = `${s.blockIndex}:${s.row}`;
    let rowId = rowIds.get(rk);
    if (!rowId) { rowId = randomUUID(); rowIds.set(rk, rowId); rows.push({ id: rowId, blockId: blockIds[s.blockIndex]!, rowNumber: s.row, label: `Row ${s.row}` }); }
    const category = seatCategory(s, b) as SeatCategory; categories.add(category);
    seats.push({ id: randomUUID(), layoutId, blockId: blockIds[s.blockIndex]!, rowId, code: s.code, ordinal: s.index, seatNumber: s.number, x: s.x, y: s.y, z: s.z, rotationY: s.yaw, category, accessible: s.flags === 1 });
  }
  await db.$transaction(async (tx) => {
    await tx.stadiumLayout.create({ data: { id: layoutId, stadiumId, version, status: "ACTIVE", generatorKey: configKey, paramsHash: hash, seatCount: l.seats.length, sport } });
    await tx.stand.createMany({ data: l.sections.map((s) => ({ id: standIds.get(s.code)!, layoutId, code: s.code, name: s.name, sortOrder: s.index })) });
    await tx.block.createMany({ data: l.blocks.map((b, i) => ({ id: blockIds[i]!, layoutId, standId: standIds.get(b.sectionCode)!, code: b.code, tier: b.tier, tierName: TIER_NAME[b.tierCode] ?? `Tier ${b.tier}`, label: b.label })) });
    for (let i = 0; i < rows.length; i += 5000) await tx.seatingRow.createMany({ data: rows.slice(i, i + 5000) });
    for (let i = 0; i < seats.length; i += 4000) await tx.seat.createMany({ data: seats.slice(i, i + 4000) });
  }, { timeout: 180_000, maxWait: 30_000 });
  return { id: layoutId, categories };
}

export interface SeedOptions {
  users?: { password: string; hash: (pw: string) => Promise<string> };
  /** Create seat inventory only for these event codes (tests). Default: every demo event. */
  inventoryFor?: string[];
}

export async function seedDemoData(db: Db, opts: SeedOptions = {}) {
  const stadium = await db.stadium.upsert({ where: { code: DEMO_STADIUM.code }, update: { ...DEMO_STADIUM, isDemo: true }, create: { ...DEMO_STADIUM, isDemo: true } });
  const layouts = {
    FOOTBALL: await seedLayout(db, stadium.id, 1, "FOOTBALL", ARENA_CONFIG.FOOTBALL),
    CRICKET: await seedLayout(db, stadium.id, 2, "CRICKET", ARENA_CONFIG.CRICKET),
  };
  const gates = await seedGates(db, stadium);
  await seedAccess(db, layouts.FOOTBALL.id, gates);
  await seedAccess(db, layouts.CRICKET.id, gates);

  const teams = new Map<string, string>();
  for (const t of DEMO_TEAMS) {
    const row = await db.team.upsert({ where: { code: t.code }, update: { ...t, isDemo: true }, create: { ...t, isDemo: true } });
    teams.set(t.code, row.id);
  }

  for (const e of DEMO_EVENTS) {
    const startsAt = ist(e.start);
    const home = DEMO_TEAMS.find((t) => t.code === e.home)!, away = DEMO_TEAMS.find((t) => t.code === e.away)!;
    const data = {
      title: `${home.name} vs ${away.name}`,
      sport: e.sport,
      homeTeamId: teams.get(e.home)!, awayTeamId: teams.get(e.away)!,
      stadiumId: stadium.id,
      layoutId: layouts[e.sport as "FOOTBALL" | "CRICKET"].id,
      startsAt, timezone: DEMO_STADIUM.timezone,
      salesOpenAt: ist("2026-12-01T10:00"), salesCloseAt: startsAt,
      gatesOpenAt: new Date(startsAt.getTime() - 3 * H), lastEntryAt: startsAt, gatesCloseAt: new Date(startsAt.getTime() + 4 * H),
      lockMinutes: 8, maxSeatsPerBooking: 10,
      status: "ON_SALE" as const, isDemo: true,
      description: "DEMO EVENT — a fictional fixture for demonstrating STADIA. Not a real match; no real tickets are sold.",
      cancellationPolicy: { refundableUntilHours: 48, refundPercent: 90, note: "Demo policy: cancel up to 48 hours before the start for a 90% refund (test mode)." },
    };
    const ev = await db.event.upsert({ where: { code: e.code }, update: data, create: { code: e.code, ...data } });
    // Prices only for categories that exist in this layout (the cricket bowl has no hospitality tier).
    const present = layouts[e.sport as "FOOTBALL" | "CRICKET"].categories;
    await db.eventPricing.deleteMany({ where: { eventId: ev.id, category: { notIn: [...present] } } });
    await db.eventEntryWindow.deleteMany({ where: { eventId: ev.id, category: { notIn: [...present] } } });
    for (const [category, pricePaise] of Object.entries(DEMO_PRICES) as [SeatCategory, number][]) {
      if (!present.has(category)) continue;
      await db.eventPricing.upsert({ where: { eventId_category: { eventId: ev.id, category } }, update: { pricePaise }, create: { eventId: ev.id, category, pricePaise } });
    }
    // Event inventory: one EventSeat per physical seat of the pinned layout (single INSERT … SELECT).
    if (!opts.inventoryFor || opts.inventoryFor.includes(e.code)) {
      const have = await db.eventSeat.count({ where: { eventId: ev.id } });
      if (have === 0) await db.$executeRaw`INSERT INTO "EventSeat" (id, "eventId", "seatId", status, version, "updatedAt") SELECT gen_random_uuid(), ${ev.id}::uuid, s.id, 'AVAILABLE', 0, now() FROM "Seat" s WHERE s."layoutId" = ${data.layoutId}::uuid`;
    }
    // Premium-tier early entry (brief example: VIP 15:30 for a 19:00 start).
    for (const category of (["VIP", "HOSPITALITY"] as SeatCategory[]).filter((c) => present.has(c))) {
      const w = { opensAt: new Date(startsAt.getTime() - 3.5 * H), closesAt: startsAt };
      await db.eventEntryWindow.upsert({ where: { eventId_category: { eventId: ev.id, category } }, update: w, create: { eventId: ev.id, category, ...w } });
    }
  }

  // Demo discount code (10% off), clearly a test code.
  await db.discount.upsert({ where: { code: "DEMO10" }, update: {}, create: { code: "DEMO10", kind: "PERCENT", value: 10, validFrom: ist("2026-12-01T00:00"), validTo: ist("2027-03-31T23:59") } });

  const featured = await seedFeaturedFixture(db, opts);

  let users = 0;
  if (opts.users) {
    // Dev-only scanner devices, one per gate.
    for (const g of [...gates, ...featured.gates]) {
      const deviceCode = g.stadiumId === stadium.id ? `DEV-${g.code}-01` : `DEV-OT-${g.code}-01`;
      await db.gateDevice.upsert({ where: { deviceCode }, update: { gateId: g.id }, create: { deviceCode, name: `${g.name} scanner (demo)`, gateId: g.id, secretHash: deviceSecretHash(DEMO_DEVICE_SECRET) } });
    }
    for (const u of DEMO_USERS) {
      const exists = await db.user.findUnique({ where: { email: u.email }, select: { id: true } });
      if (exists) { await db.user.update({ where: { id: exists.id }, data: { role: u.role, name: u.name } }); continue; }
      await db.user.create({ data: { ...u, passwordHash: await opts.users.hash(opts.users.password) } });
      users++;
    }
  }
  return { stadium: stadium.code, teams: teams.size, events: DEMO_EVENTS.length + 1, usersCreated: users };
}

/**
 * One real UEFA Champions League fixture, for demonstration only:
 * 2026/27 league phase, Matchday 7 — Manchester United v Bayern München, Wed 20 Jan 2027, 21:00 CET
 * (source: uefa.com "2026/27 Champions League: All the league phase fixtures", dated 9 Dec 2026; the page
 * gives 21:00 CET as the default kick-off and no venue — Old Trafford is United's home ground).
 * Played at the UNOFFICIAL approximate Old Trafford model. Not affiliated with UEFA or either club; no real
 * tickets are sold (test mode). No club crests or UEFA marks are used.
 */
export const FEATURED_FIXTURE = {
  code: "UCL-2627-MD7-MUN-FCB",
  stadium: { code: "OLD-TRAFFORD-APPROX", name: "Old Trafford (approx. model)", city: "Manchester", country: "England", timezone: "Europe/London", latitude: 53.4631, longitude: -2.2913 },
  home: { code: "MUN", name: "Manchester United", shortName: "MUN", sport: "FOOTBALL" as Sport, primaryColor: "#da291c" },
  away: { code: "FCB", name: "Bayern München", shortName: "FCB", sport: "FOOTBALL" as Sport, primaryColor: "#dc052d" },
  startsAt: new Date("2027-01-20T20:00:00Z"), // 21:00 CET = 20:00 GMT
  source: "https://www.uefa.com/uefachampionsleague/news/02a8-2174c9e9019d-f909a77bd77a-1000--2026-27-champions-league-all-the-league-phase-fixtures-a/",
};

/**
 * Official crests are linked only if their files were placed in apps/web/public/crests/<CODE>.(svg|png|webp)
 * — i.e. by someone who has the club's permission. STADIA ships none; otherwise a generated badge is shown.
 */
const CRESTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../apps/web/public/crests");
function crestFor(code: string) {
  for (const ext of ["svg", "png", "webp"]) if (existsSync(path.join(CRESTS_DIR, `${code}.${ext}`))) return `/crests/${code}.${ext}`;
  return null;
}

async function seedFeaturedFixture(db: Db, opts: SeedOptions) {
  const f = FEATURED_FIXTURE;
  const stadium = await db.stadium.upsert({ where: { code: f.stadium.code }, update: { ...f.stadium, isDemo: true }, create: { ...f.stadium, isDemo: true } });
  const layout = await seedLayout(db, stadium.id, 1, "FOOTBALL", "old-trafford");
  const gates = await seedGates(db, stadium);
  await seedAccess(db, layout.id, gates);
  const home = await db.team.upsert({ where: { code: f.home.code }, update: { ...f.home, isDemo: false, logoUrl: crestFor(f.home.code) }, create: { ...f.home, isDemo: false, logoUrl: crestFor(f.home.code) } });
  const away = await db.team.upsert({ where: { code: f.away.code }, update: { ...f.away, isDemo: false, logoUrl: crestFor(f.away.code) }, create: { ...f.away, isDemo: false, logoUrl: crestFor(f.away.code) } });
  const startsAt = f.startsAt;
  const data = {
    title: `${f.home.name} vs ${f.away.name}`, sport: "FOOTBALL" as Sport, homeTeamId: home.id, awayTeamId: away.id,
    stadiumId: stadium.id, layoutId: layout.id, startsAt, timezone: f.stadium.timezone,
    salesOpenAt: new Date("2026-12-01T00:00:00Z"), salesCloseAt: startsAt,
    gatesOpenAt: new Date(startsAt.getTime() - 2 * H), lastEntryAt: startsAt, gatesCloseAt: new Date(startsAt.getTime() + 3 * H),
    lockMinutes: 8, maxSeatsPerBooking: 6, status: "ON_SALE" as const, isDemo: true,
    description: "UEFA Champions League 2026/27 · League phase · Matchday 7 (fixture as published on uefa.com). DEMO ONLY: played on an unofficial, approximate model of Old Trafford; STADIA is not affiliated with UEFA, Manchester United or FC Bayern München, and no real tickets are sold.",
    cancellationPolicy: { refundableUntilHours: 48, refundPercent: 90, note: "Demo policy (test mode)." },
  };
  const ev = await db.event.upsert({ where: { code: f.code }, update: data, create: { code: f.code, ...data } });
  for (const [category, pricePaise] of Object.entries(DEMO_PRICES) as [SeatCategory, number][]) {
    if (!layout.categories.has(category)) continue;
    await db.eventPricing.upsert({ where: { eventId_category: { eventId: ev.id, category } }, update: { pricePaise }, create: { eventId: ev.id, category, pricePaise } });
  }
  if ((!opts.inventoryFor || opts.inventoryFor.includes(f.code)) && (await db.eventSeat.count({ where: { eventId: ev.id } })) === 0) {
    await db.$executeRaw`INSERT INTO "EventSeat" (id, "eventId", "seatId", status, version, "updatedAt") SELECT gen_random_uuid(), ${ev.id}::uuid, s.id, 'AVAILABLE', 0, now() FROM "Seat" s WHERE s."layoutId" = ${layout.id}::uuid`;
  }
  return { event: ev, gates };
}
