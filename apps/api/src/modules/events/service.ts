import type { Db } from "@stadia/database";
import { Prisma } from "@stadia/database";
import { SEAT_CATEGORIES, SEAT_CATEGORY_LABEL, type EventsQuery } from "@stadia/shared";
import { ApiError } from "../../lib/errors";

/** Statuses customers may see. DRAFT is admin-only. */
const PUBLIC_STATUSES = ["PUBLISHED", "ON_SALE", "SALES_CLOSED", "COMPLETED", "CANCELLED", "POSTPONED"] as const;
const include = {
  homeTeam: { select: { code: true, name: true, shortName: true, primaryColor: true, isDemo: true, logoUrl: true } },
  awayTeam: { select: { code: true, name: true, shortName: true, primaryColor: true, isDemo: true, logoUrl: true } },
  stadium: { select: { id: true, code: true, name: true, city: true, country: true, timezone: true, isDemo: true } },
  pricing: { select: { category: true, pricePaise: true, currency: true } },
  entryWindows: { select: { category: true, opensAt: true, closesAt: true } },
} satisfies Prisma.EventInclude;
type Row = Prisma.EventGetPayload<{ include: typeof include }>;

function toDto(e: Row, now = new Date()) {
  const order = (c: string) => SEAT_CATEGORIES.indexOf(c as never);
  const categories = [...e.pricing].sort((a, b) => order(a.category) - order(b.category))
    .map((p) => ({ category: p.category, label: SEAT_CATEGORY_LABEL[p.category], pricePaise: p.pricePaise, currency: p.currency }));
  const prices = categories.map((c) => c.pricePaise);
  return {
    id: e.id, code: e.code, title: e.title, sport: e.sport, status: e.status, isDemo: e.isDemo, description: e.description,
    startsAt: e.startsAt, timezone: e.timezone,
    salesOpenAt: e.salesOpenAt, salesCloseAt: e.salesCloseAt,
    gatesOpenAt: e.gatesOpenAt, lastEntryAt: e.lastEntryAt, gatesCloseAt: e.gatesCloseAt,
    onSale: e.status === "ON_SALE" && e.salesOpenAt <= now && now < e.salesCloseAt,
    lockMinutes: e.lockMinutes, maxSeatsPerBooking: e.maxSeatsPerBooking,
    cancellationPolicy: e.cancellationPolicy,
    homeTeam: e.homeTeam, awayTeam: e.awayTeam, stadium: e.stadium,
    priceFromPaise: prices.length ? Math.min(...prices) : null, priceToPaise: prices.length ? Math.max(...prices) : null,
    categories, entryWindows: e.entryWindows,
  };
}
export type EventDto = ReturnType<typeof toDto>;

export async function listEvents(db: Db, q: EventsQuery) {
  const where: Prisma.EventWhereInput = {
    status: { in: [...PUBLIC_STATUSES] },
    ...(q.sport ? { sport: q.sport } : {}),
    ...(q.from || q.to ? { startsAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}),
    ...(q.minPrice !== undefined || q.maxPrice !== undefined ? { pricing: { some: { pricePaise: { ...(q.minPrice !== undefined ? { gte: q.minPrice } : {}), ...(q.maxPrice !== undefined ? { lte: q.maxPrice } : {}) } } } } : {}),
    ...(q.q ? { OR: [
      { title: { contains: q.q, mode: "insensitive" } },
      { homeTeam: { name: { contains: q.q, mode: "insensitive" } } },
      { awayTeam: { name: { contains: q.q, mode: "insensitive" } } },
    ] } : {}),
  };
  const [total, rows] = await db.$transaction([
    db.event.count({ where }),
    db.event.findMany({ where, include, orderBy: [{ startsAt: "asc" }, { code: "asc" }], skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
  ]);
  return { items: rows.map((r) => toDto(r)), page: q.page, pageSize: q.pageSize, total };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function getEvent(db: Db, idOrCode: string) {
  const e = await db.event.findFirst({ where: { status: { in: [...PUBLIC_STATUSES] }, ...(UUID.test(idOrCode) ? { id: idOrCode } : { code: idOrCode }) }, include });
  if (!e) throw new ApiError("NOT_FOUND", "Event not found");
  return toDto(e);
}
