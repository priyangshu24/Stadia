import { Router } from "express";
import { z } from "zod";
import type { Db } from "@stadia/database";
import { ROLES } from "@stadia/shared";
import { assertRole, requireRole } from "../../middleware/auth";
import { parse } from "../../middleware/validate";
import { ApiError } from "../../lib/errors";
import { audit } from "../../lib/audit";

const listQuery = z.object({ q: z.string().trim().max(80).optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(25) });
const roleBody = z.object({ role: z.enum(ROLES) });

export function adminRoutes(db: Db) {
  const r = Router();
  r.get("/users", requireRole("CUSTOMER_SUPPORT"), async (req, res) => {
    assertRole(req.user, "CUSTOMER_SUPPORT");
    const q = parse(listQuery, req.query);
    const where = q.q ? { OR: [{ email: { contains: q.q, mode: "insensitive" as const } }, { name: { contains: q.q, mode: "insensitive" as const } }] } : {};
    const [total, items] = await db.$transaction([
      db.user.count({ where }),
      db.user.findMany({ where, select: { id: true, email: true, name: true, role: true, createdAt: true, disabledAt: true }, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    ]);
    res.json({ items, total, page: q.page, pageSize: q.pageSize });
  });
  /** Only SUPER_ADMIN can change roles; the user's sessions are revoked so the change applies at once. */
  r.patch("/users/:id/role", requireRole(), async (req, res) => {
    assertRole(req.user);
    const { role } = parse(roleBody, req.body);
    const id = parse(z.string().uuid(), req.params.id);
    if (id === req.user.id) throw new ApiError("CONFLICT", "You can't change your own role");
    const before = await db.user.findUnique({ where: { id }, select: { role: true } });
    if (!before) throw new ApiError("NOT_FOUND", "User not found");
    const user = await db.user.update({ where: { id }, data: { role, tokenVersion: { increment: 1 } }, select: { id: true, email: true, name: true, role: true } });
    await audit(db, { actorId: req.user.id, action: "user.role_change", entityType: "User", entityId: id, before, after: { role }, ip: req.ip });
    res.json({ user });
  });
  return r;
}
