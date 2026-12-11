import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { resetDb, setup } from "./helpers";
import { seedDemoData } from "../../../packages/database/src/seed";

const { db, app } = setup();
beforeAll(() => resetDb(db, false));
afterAll(() => db.$disconnect());

describe("events (mandatory test 2: browse demo matches)", () => {
  it("lists the six DEMO events from the database with prices and categories", async () => {
    const res = await request(app).get("/api/v1/events");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(7); // 6 fictional DEMO fixtures + 1 real UCL fixture (demo-only, approx. venue)
    const ucl = res.body.items.find((x: { code: string }) => x.code === "UCL-2627-MD7-MUN-FCB");
    expect(ucl).toMatchObject({ title: "Manchester United vs Bayern München", startsAt: "2027-01-20T20:00:00.000Z", isDemo: true, timezone: "Europe/London" });
    expect(ucl.description).toMatch(/not affiliated with UEFA/);
    const titles = res.body.items.map((e: { title: string }) => e.title);
    expect(titles).toContain("Odisha Warriors vs Bengal Tigers");
    expect(titles).toContain("North City FC vs South City FC");
    for (const e of res.body.items.filter((x: { code: string }) => x.code.startsWith("DEMO-"))) {
      expect(e.isDemo).toBe(true);
      expect(e.stadium.name).toBe("STADIA Arena");
      expect(e.priceFromPaise).toBe(49_900);
      // Prices exist only for categories the layout has: the cricket bowl has no hospitality tier.
      if (e.sport === "FOOTBALL") { expect(e.priceToPaise).toBe(799_900); expect(e.categories.map((c: { label: string }) => c.label)).toEqual(["General", "Upper Stand", "Lower Stand", "Premium", "VIP", "Hospitality"]); }
      else { expect(e.priceToPaise).toBe(499_900); expect(e.categories.map((c: { label: string }) => c.label)).toEqual(["General", "Upper Stand", "Lower Stand", "Premium", "VIP"]); }
    }
    // Sorted by start time.
    const starts = res.body.items.map((e: { startsAt: string }) => Date.parse(e.startsAt));
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
  });

  it("filters by sport, date, price and text, and paginates", async () => {
    expect((await request(app).get("/api/v1/events?sport=CRICKET")).body.total).toBe(3);
    expect((await request(app).get("/api/v1/events?sport=FOOTBALL")).body.total).toBe(4);
    expect((await request(app).get("/api/v1/events?from=2027-02-01&to=2027-02-28")).body.total).toBe(3);
    expect((await request(app).get("/api/v1/events?maxPrice=40000")).body.total).toBe(0); // nothing under ₹400
    expect((await request(app).get("/api/v1/events?q=tigers")).body.items[0].code).toBe("DEMO-CRI-ODW-BGT");
    const p = await request(app).get("/api/v1/events?pageSize=4&page=2");
    expect(p.body.items).toHaveLength(3); // 7 events: page 2 of 4
    expect((await request(app).get("/api/v1/events?sport=TENNIS")).status).toBe(400);
  });

  it("returns one event by code or id, in UTC with the stadium timezone and entry windows", async () => {
    const byCode = await request(app).get("/api/v1/events/DEMO-CRI-ODW-BGT");
    expect(byCode.status).toBe(200);
    const e = byCode.body.event;
    expect(e.startsAt).toBe("2027-01-16T13:30:00.000Z"); // 19:00 IST
    expect(e.timezone).toBe("Asia/Kolkata");
    expect(e.gatesOpenAt).toBe("2027-01-16T10:30:00.000Z"); // 16:00 IST
    expect(e.entryWindows.find((w: { category: string }) => w.category === "VIP").opensAt).toBe("2027-01-16T10:00:00.000Z"); // 15:30 IST
    expect(e.onSale).toBe(true);
    expect((await request(app).get(`/api/v1/events/${e.id}`)).body.event.code).toBe("DEMO-CRI-ODW-BGT");
    expect((await request(app).get("/api/v1/events/NOPE")).status).toBe(404);
  });

  it("hides DRAFT events and reads prices from the DB (changing a price changes the API)", async () => {
    await db.event.update({ where: { code: "DEMO-FB-NCF-SCF" }, data: { status: "DRAFT" } });
    expect((await request(app).get("/api/v1/events")).body.total).toBe(6);
    expect((await request(app).get("/api/v1/events/DEMO-FB-NCF-SCF")).status).toBe(404);
    const ev = await db.event.findUniqueOrThrow({ where: { code: "DEMO-CRI-MUS-DLR" } });
    await db.eventPricing.update({ where: { eventId_category: { eventId: ev.id, category: "GENERAL" } }, data: { pricePaise: 59_900 } });
    expect((await request(app).get("/api/v1/events/DEMO-CRI-MUS-DLR")).body.event.priceFromPaise).toBe(59_900);
  });

  it("seeding again is idempotent (no duplicates; restores configured values)", async () => {
    const only = { fixtures: ["UCL-2627-MD7-MUN-FCB"] }; // other stadiums take minutes to generate
    await seedDemoData(db, only); await seedDemoData(db, only);
    expect(await db.event.count()).toBe(7);
    expect(await db.team.count()).toBe(14);
    expect(await db.eventPricing.count({ where: { event: { code: { startsWith: "DEMO-" } } } })).toBe(33); // 3 football × 6 + 3 cricket × 5 (no hospitality tier)
  });

  it("the database rejects invalid money and windows (CHECK constraints)", async () => {
    const ev = await db.event.findUniqueOrThrow({ where: { code: "DEMO-CRI-ODW-BGT" } });
    await expect(db.eventPricing.update({ where: { eventId_category: { eventId: ev.id, category: "GENERAL" } }, data: { pricePaise: -1 } })).rejects.toThrow();
    await expect(db.event.update({ where: { id: ev.id }, data: { lastEntryAt: new Date(ev.gatesOpenAt.getTime() - 1000) } })).rejects.toThrow();
  });
});
