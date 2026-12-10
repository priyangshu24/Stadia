import { EventEmitter } from "node:events";

/** Public seat changes: [ordinal, statusCode] pairs (0 available, 1 locked, 2 booked, 3 unavailable). */
export interface InventoryChange { eventId: string; changes: [number, number][] }

/** In-process event bus (single API process). Swap for Redis pub/sub when running several instances. */
export class Bus extends EventEmitter {
  inventory(e: InventoryChange) { if (e.changes.length) this.emit("inventory", e); }
}
