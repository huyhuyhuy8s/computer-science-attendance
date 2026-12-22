import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@db";
import { type Role, type User, users } from "@db/schema";
import { auth } from "@lib/auth";

export const HOME: Record<Role, string> = { admin: "/admin", lecturer: "/lecturer", student: "/student" };

/** The signed-in user, or null. A locked account counts as signed out. */
export const currentUser = cache(async (): Promise<User | null> => {
  // First, so `next build` sees a per-request page before anything needs the environment.
  const requestHeaders = await headers();
  const session = await auth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const user = await db().query.users.findFirst({ where: eq(users.id, session.user.id) });
  return user?.isActive ? user : null;
});

/** Every page and server action starts here: sends anyone without the role away. */
export async function requireRole(...roles: Role[]): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect(HOME[user.role]);
  return user;
}
