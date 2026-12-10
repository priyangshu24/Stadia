/**
 * Idempotent demo seed. Usage: npm run seed   (DATABASE_URL optional; defaults to the local dev DB)
 * Creates DEMO data only. Demo staff accounts are created only outside production.
 */
import { createPrisma } from "@stadia/database";
import { seedDemoData, DEMO_USERS, DEMO_DEVICE_SECRET, DEMO_GATES } from "../packages/database/src/seed";
import { hashPassword } from "../apps/api/src/lib/password";

const prod = process.env.NODE_ENV === "production";
const password = process.env.SEED_PASSWORD ?? "StadiaDemo2026";
const db = createPrisma();
try {
  const r = await seedDemoData(db, prod ? {} : { users: { password, hash: hashPassword } });
  console.log(`Seeded ${r.stadium}, ${r.teams} teams, ${r.events} DEMO events; ${r.usersCreated} new demo users.`);
  if (!prod) { console.log(`Demo accounts (dev only, password "${password}"):`); for (const u of DEMO_USERS) console.log(`  ${u.role.padEnd(16)} ${u.email}`);
    console.log(`Demo scanner devices (dev only): ${DEMO_GATES.map((g) => `DEV-${g.code}-01`).join(", ")} — secret "${DEMO_DEVICE_SECRET}"`); }
} finally { await db.$disconnect(); }
