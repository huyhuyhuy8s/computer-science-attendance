import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@lib/env";
import * as schema from "@db/schema";

const connect = () => drizzle(new Pool({ connectionString: env().DATABASE_URL, max: 10 }), { schema });
export type Db = ReturnType<typeof connect>;

// Kept on globalThis so a dev-server reload reuses the pool.
const store = globalThis as { attendanceDb?: Db };

export function db(): Db {
  return (store.attendanceDb ??= connect());
}
