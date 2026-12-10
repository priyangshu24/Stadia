import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

export * from "./generated/prisma/client";

export const DEFAULT_DATABASE_URL = "postgresql://stadia:stadia_dev@127.0.0.1:15432/stadia";

/**
 * Creates a Prisma client over the node-postgres driver adapter (Prisma 7).
 * Every session is pinned to UTC: the adapter exchanges timestamps without a zone offset, so a server
 * whose default TimeZone isn't UTC would shift stored times (breaking comparisons with now()).
 */
export function createPrisma(url = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, options: "-c TimeZone=UTC" }) });
}
export type Db = ReturnType<typeof createPrisma>;
