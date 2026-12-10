import type { Db } from "@stadia/database";
export function audit(db: Pick<Db, "auditLog">, e: { actorId?: string | null; action: string; entityType: string; entityId: string; before?: unknown; after?: unknown; ip?: string }) {
  return db.auditLog.create({ data: { actorId: e.actorId ?? null, action: e.action, entityType: e.entityType, entityId: e.entityId, before: (e.before ?? undefined) as never, after: (e.after ?? undefined) as never, ip: e.ip } });
}
