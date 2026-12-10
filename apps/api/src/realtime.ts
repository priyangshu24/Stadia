import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { z } from "zod";
import type { Bus } from "./lib/bus";

/**
 * Live seat availability over Socket.IO. Public channel: carries only seat ordinals and status codes —
 * never user, booking or payment data. Clients join one room per event.
 */
export function attachRealtime(http: HttpServer, bus: Bus, origins: string[]) {
  const io = new Server(http, { path: "/socket.io", cors: { origin: origins, credentials: false }, serveClient: false });
  io.on("connection", (socket) => {
    socket.on("subscribe", (raw: unknown) => {
      const p = z.object({ eventId: z.string().uuid() }).safeParse(raw);
      if (!p.success) return;
      for (const r of socket.rooms) if (r.startsWith("event:")) socket.leave(r);
      socket.join(`event:${p.data.eventId}`);
    });
  });
  bus.on("inventory", (e) => io.to(`event:${e.eventId}`).emit("inventory:updated", e));
  return io;
}
