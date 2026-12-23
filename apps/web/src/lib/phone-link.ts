import { createHash, randomInt } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@db";
import { faceScans, users } from "@db/schema";
import { MINUTE } from "@lib/time";
import { audit } from "@server/audit";

/* Signs a student in on their phone with a one-time code instead of Google (ADR 0012). The code is
 * only ever given to someone already signed in with the school account. */

export const CODE_LIFETIME = 10 * MINUTE;
/** Without 0/O and 1/I/L, which people mix up when copying from a screen. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LENGTH = 8;

export const newCode = () => Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** Only a hash is stored. Case, spaces and dashes don't matter. */
export function codeIdentifier(code: string): string {
  const plain = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return `phone-link:${createHash("sha256").update(plain).digest("hex")}`;
}

export const phoneLink = () =>
  ({
    id: "phone-link",
    endpoints: {
      linkPhone: createAuthEndpoint(
        "/phone-link",
        { method: "POST", body: z.object({ code: z.string().max(50) }) },
        async (ctx) => {
          const { internalAdapter } = ctx.context;
          const found = await internalAdapter.consumeVerificationValue(codeIdentifier(ctx.body.code));
          const student = found && (await db().query.users.findFirst({ where: eq(users.id, found.value) }));
          if (!student?.isActive || student.role !== "student")
            throw new APIError("BAD_REQUEST", { message: "Mã không đúng hoặc đã hết hạn. Hãy lấy mã mới." });
          const session = await internalAdapter.createSession(student.id);
          await setSessionCookie(ctx, { session, user: student });
          await audit(db(), { actor: student, action: "link_phone", entity: "user", entityId: student.id });
          return ctx.json({ registered: (await db().$count(faceScans, eq(faceScans.studentId, student.id))) > 0 });
        },
      ),
    },
  }) satisfies BetterAuthPlugin;
