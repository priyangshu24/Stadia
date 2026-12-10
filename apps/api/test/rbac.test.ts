import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { ORIGIN, resetDb, setup, signIn } from "./helpers";

const { db, app } = setup();
beforeAll(() => resetDb(db));
afterAll(() => db.$disconnect());

describe("role-based access control (enforced by the API, not the UI)", () => {
  it("anonymous → 401, customer/gate staff → 403, support and super admin → 200 on the user list", async () => {
    expect((await request(app).get("/api/v1/admin/users")).status).toBe(401);
    for (const email of ["fan@stadia.test", "scanner@stadia.test", "finance@stadia.test"]) {
      const res = await (await signIn(app, email)).get("/api/v1/admin/users");
      expect(res.status, email).toBe(403);
    }
    for (const email of ["support@stadia.test", "superadmin@stadia.test"]) {
      const res = await (await signIn(app, email)).get("/api/v1/admin/users");
      expect(res.status, email).toBe(200);
      expect(res.body.items[0].passwordHash).toBeUndefined();
    }
  });

  it("only SUPER_ADMIN changes roles; the change revokes the target's sessions and is audited", async () => {
    const fan = await signIn(app, "fan@stadia.test");
    const fanId = (await fan.get("/api/v1/auth/me")).body.user.id;
    const support = await signIn(app, "support@stadia.test");
    expect((await support.patch(`/api/v1/admin/users/${fanId}/role`).set("Origin", ORIGIN).send({ role: "GATE_STAFF" })).status).toBe(403);

    const admin = await signIn(app, "superadmin@stadia.test");
    const res = await admin.patch(`/api/v1/admin/users/${fanId}/role`).set("Origin", ORIGIN).send({ role: "GATE_STAFF" });
    expect(res.status).toBe(200); expect(res.body.user.role).toBe("GATE_STAFF");
    expect((await fan.get("/api/v1/auth/me")).status).toBe(401); // old session no longer valid

    const log = await db.auditLog.findFirst({ where: { action: "user.role_change", entityId: fanId } });
    expect(log?.after).toEqual({ role: "GATE_STAFF" });
    await expect(db.auditLog.update({ where: { id: log!.id }, data: { action: "tampered" } })).rejects.toThrow(/append-only/);
  });

  it("a super admin can't change their own role", async () => {
    const admin = await signIn(app, "superadmin@stadia.test");
    const me = (await admin.get("/api/v1/auth/me")).body.user.id;
    expect((await admin.patch(`/api/v1/admin/users/${me}/role`).set("Origin", ORIGIN).send({ role: "CUSTOMER" })).status).toBe(409);
  });
});
