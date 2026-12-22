import { type Db } from "@db";
import { auditLogs, type User } from "@db/schema";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function audit(
  tx: Pick<Db, "insert">,
  entry: { actor: User | null; action: string; entity: string; entityId: string; before?: unknown; after?: unknown },
): Promise<void> {
  const { actor, ...rest } = entry;
  await tx.insert(auditLogs).values({ ...rest, actorId: actor?.id ?? null });
}
