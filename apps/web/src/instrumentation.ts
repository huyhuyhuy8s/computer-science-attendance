/** Runs once when the server starts, before it takes requests. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const [{ migrate }, { db }, { env }, { ensureAdmin }, { syncSessions }] = await Promise.all([
    import("drizzle-orm/node-postgres/migrator"),
    import("@db"),
    import("@lib/env"),
    import("@server/accounts"),
    import("@server/sessions"),
  ]);
  await migrate(db(), { migrationsFolder: "drizzle" });
  const admin = env().ADMIN_EMAIL;
  if (admin) await ensureAdmin(admin);

  // Sessions open and close by themselves (ADR 0009). One server runs the app, so a timer is enough.
  const sync = () =>
    syncSessions().catch((error: unknown) => console.error("Opening or closing sessions failed", error));
  await sync();
  setInterval(() => void sync(), 30_000);
}
