import { createServer } from "node:http";
import { createPrisma } from "@stadia/database";
import { loadConfig } from "./config";
import { createApp } from "./app";
import { attachRealtime } from "./realtime";
import { sweepExpired } from "./modules/inventory/service";
import { startOutbox } from "./lib/outbox";

const cfg = loadConfig();
const db = createPrisma(cfg.DATABASE_URL);
const app = createApp(db, cfg);
const server = createServer(app);
attachRealtime(server, app.bus, cfg.webOrigins);
const log = (msg: string, extra?: object) => console.log(JSON.stringify({ level: "warn", msg, ...extra }));

// Expired holds are released every 10 s (reads also treat them as available immediately).
const sweeper = setInterval(() => { sweepExpired(db).then((cs) => cs.forEach((c) => app.bus.inventory(c))).catch((e) => log("sweeper failed", { err: String(e) })); }, 10_000);
const outbox = startOutbox(db, cfg, app.gateway, log);

server.listen(cfg.PORT, () => console.log(`STADIA API on http://localhost:${cfg.PORT}/api/v1 (TEST MODE payments${app.gateway ? "" : ", Razorpay keys not configured"})`));
const shutdown = () => { clearInterval(sweeper); outbox.stop(); server.close(async () => { await db.$disconnect(); process.exit(0); }); };
process.on("SIGINT", shutdown); process.on("SIGTERM", shutdown);
