/** Runs once when the server starts, before it takes requests. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const [{ migrate }, { db }, { env }, { ensureAdmin }] = await Promise.all([
    import("drizzle-orm/node-postgres/migrator"),
    import("@db"),
    import("@lib/env"),
    import("@server/accounts"),
  ]);
  await migrate(db(), { migrationsFolder: "drizzle" });
  const admin = env().ADMIN_EMAIL;
  if (admin) await ensureAdmin(admin);
}
