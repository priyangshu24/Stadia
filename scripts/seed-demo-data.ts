/**
 * Idempotent demo seed. Usage: npm run seed   (DATABASE_URL optional; defaults to the local dev DB)
 * Creates DEMO data only. In production, demo accounts are created only when SEED_PASSWORD is set to a
 * private password of your own (the public development password is refused).
 */
import { createPrisma } from "@stadia/database";
import { seedDemoData, DEMO_USERS, DEMO_DEVICE_SECRET, DEMO_GATES } from "../packages/database/src/seed";
import { hashPassword } from "../apps/api/src/lib/password";

const prod = process.env.NODE_ENV === "production";
const DEV_PASSWORD = "StadiaDemo2026";
const password = process.env.SEED_PASSWORD || (prod ? "" : DEV_PASSWORD);
if (prod && password && (password === DEV_PASSWORD || password.length < 12)) throw new Error("SEED_PASSWORD must be your own password of at least 12 characters in production");
const db = createPrisma();
try {
  const r = await seedDemoData(db, password ? { users: { password, hash: hashPassword } } : {});
  console.log(`Seeded ${r.stadium}, ${r.teams} teams, ${r.events} DEMO events; ${r.usersCreated} new demo users.`);
  if (prod && password) console.log("Demo accounts created with the password from SEED_PASSWORD.");
  if (!prod) { console.log(`Demo accounts (dev only, password "${password}"):`); for (const u of DEMO_USERS) console.log(`  ${u.role.padEnd(16)} ${u.email}`);
    console.log(`Demo scanner devices (dev only): ${DEMO_GATES.map((g) => `DEV-${g.code}-01`).join(", ")} — secret "${DEMO_DEVICE_SECRET}"`); }
} finally { await db.$disconnect(); }
