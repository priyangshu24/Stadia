/**
 * Local development PostgreSQL 17 (embedded binaries, no Docker). Port 15432 — 5432 is used by
 * another install on this machine. Data lives in packages/database/.pgdata (git-ignored).
 * Creates the `stadia` and `stadia_test` databases on first run. Keep the process running.
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.pgdata");
const port = Number(process.env.PGPORT_DEV ?? 15432);
const pg = new EmbeddedPostgres({ databaseDir: dir, user: "stadia", password: "stadia_dev", port, persistent: true });

const fresh = !existsSync(path.join(dir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();
for (const db of ["stadia", "stadia_test"]) {
  try { await pg.createDatabase(db); console.log(`created database ${db}`); } catch { /* already exists */ }
}
console.log(`PostgreSQL ready on 127.0.0.1:${port} (data: ${dir})`);
const stop = async () => { await pg.stop(); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
