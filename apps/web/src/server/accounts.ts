import { and, desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { type Db, db } from "@db";
import { auditLogs, authSessions, ROLES, type User, users } from "@db/schema";
import { schoolDomains } from "@lib/auth";
import { isLecturerEmail, studentEmail } from "@lib/school-accounts";

/** A problem to show to the person using the app. */
export class UserError extends Error {}

type Executor = Pick<Db, "insert">;

export async function audit(
  tx: Executor,
  entry: { actor: User | null; action: string; entity: string; entityId: string; before?: unknown; after?: unknown },
): Promise<void> {
  const { actor, ...rest } = entry;
  await tx.insert(auditLogs).values({ ...rest, actorId: actor?.id ?? null });
}

export const newAccount = z
  .object({
    role: z.enum(ROLES),
    name: z.string().trim().min(2, "Nhập họ và tên").max(255),
    email: z.string().trim().toLowerCase().optional(),
    studentCode: z.string().trim().toUpperCase().optional(),
  })
  .transform((a, ctx) => {
    const domains = schoolDomains();
    if (a.role === "student") {
      if (!a.studentCode || !/^[A-Z0-9._-]{3,50}$/.test(a.studentCode)) {
        ctx.addIssue({ code: "custom", message: "Mã số sinh viên không hợp lệ" });
        return z.NEVER;
      }
      return { ...a, studentCode: a.studentCode, email: studentEmail(a.studentCode, domains) };
    }
    const email = z.email().safeParse(a.email);
    if (!email.success) {
      ctx.addIssue({ code: "custom", message: "Email không hợp lệ" });
      return z.NEVER;
    }
    if (a.role === "lecturer" && !isLecturerEmail(email.data, domains)) {
      ctx.addIssue({ code: "custom", message: `Email giảng viên phải có đuôi @${domains.lecturer}` });
      return z.NEVER;
    }
    return { ...a, email: email.data, studentCode: null };
  });

export async function createAccount(actor: User, input: z.input<typeof newAccount>): Promise<User> {
  const parsed = newAccount.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  return db().transaction(async (tx) => {
    // emailVerified: the admin vouches for the address, so the first Google sign-in links to it.
    const [user] = await tx
      .insert(users)
      .values({ ...parsed.data, emailVerified: true })
      .onConflictDoNothing()
      .returning();
    if (!user) throw new UserError("Email hoặc MSSV này đã có tài khoản");
    await audit(tx, { actor, action: "create", entity: "user", entityId: user.id, after: { role: user.role } });
    return user;
  });
}

/** Locking also ends every session of the account. */
export async function setAccountActive(actor: User, userId: string, isActive: boolean): Promise<void> {
  if (actor.id === userId) throw new UserError("Bạn không thể tự khoá tài khoản của mình");
  await db().transaction(async (tx) => {
    const [changed] = await tx
      .update(users)
      .set({ isActive })
      .where(and(eq(users.id, userId), eq(users.isActive, !isActive)))
      .returning({ id: users.id });
    if (!changed) return; // unknown, or already in that state
    if (!isActive) await tx.delete(authSessions).where(eq(authSessions.userId, userId));
    await audit(tx, { actor, action: isActive ? "unlock" : "lock", entity: "user", entityId: userId });
  });
}

export const ACCOUNTS_LISTED = 100;

export async function listAccounts(search: string): Promise<User[]> {
  const like = `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`;
  return db().query.users.findMany({
    where: search.trim()
      ? or(ilike(users.name, like), ilike(users.email, like), ilike(users.studentCode, like))
      : undefined,
    orderBy: desc(users.createdAt),
    limit: ACCOUNTS_LISTED,
  });
}

/** Creates the ADMIN_EMAIL account, or makes an existing lecturer an admin. Safe to repeat. */
export async function ensureAdmin(email: string): Promise<void> {
  await db().transaction(async (tx) => {
    const existing = await tx.query.users.findFirst({ where: eq(users.email, email) });
    if (existing?.role === "admin") return;
    if (existing?.role === "student") {
      // Its attendance hangs off the student role.
      console.error("ADMIN_EMAIL belongs to a student account; use another Google account.");
      return;
    }
    const [admin] = existing
      ? await tx.update(users).set({ role: "admin" }).where(eq(users.id, existing.id)).returning()
      : await tx.insert(users).values({ email, name: "Quản trị viên", role: "admin", emailVerified: true }).returning();
    await audit(tx, { actor: null, action: "make_admin", entity: "user", entityId: admin.id });
  });
}
