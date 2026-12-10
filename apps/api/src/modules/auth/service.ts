import type { Db } from "@stadia/database";
import { Prisma } from "@stadia/database";
import type { LoginInput, RegisterInput } from "@stadia/shared";
import { ApiError } from "../../lib/errors";
import { burnVerify, hashPassword, verifyPassword } from "../../lib/password";
import { audit } from "../../lib/audit";

const publicUser = { id: true, email: true, name: true, phone: true, role: true, createdAt: true } as const;

/** Self-registration always creates a CUSTOMER. Staff roles are granted only by a SUPER_ADMIN. */
export async function register(db: Db, input: RegisterInput, ip?: string) {
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await db.user.create({ data: { email: input.email, name: input.name, phone: input.phone, passwordHash, role: "CUSTOMER" }, select: { ...publicUser, tokenVersion: true } });
    await audit(db, { actorId: user.id, action: "user.register", entityType: "User", entityId: user.id, ip });
    return user;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new ApiError("EMAIL_TAKEN", "An account with this email already exists");
    throw e;
  }
}

export async function login(db: Db, input: LoginInput) {
  const u = await db.user.findUnique({ where: { email: input.email }, select: { ...publicUser, tokenVersion: true, passwordHash: true, disabledAt: true } });
  if (!u) { await burnVerify(input.password); throw new ApiError("INVALID_CREDENTIALS", "Email or password is incorrect"); }
  if (!(await verifyPassword(input.password, u.passwordHash)) || u.disabledAt) throw new ApiError("INVALID_CREDENTIALS", "Email or password is incorrect");
  const { passwordHash: _p, disabledAt: _d, ...user } = u;
  return user;
}

/** Invalidates every existing session of the user. */
export async function revokeSessions(db: Db, userId: string) {
  await db.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
}
