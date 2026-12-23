"use server";

import { auth } from "@lib/auth";
import { requireRole } from "@lib/current-user";
import { CODE_LIFETIME, codeIdentifier, newCode } from "@lib/phone-link";
import { formatClock } from "@lib/time";

export async function phoneCodeAction(): Promise<{ code: string; until: string; expiresAt: number }> {
  const student = await requireRole("student");
  const code = newCode();
  const expiresAt = new Date(Date.now() + CODE_LIFETIME);
  const { internalAdapter } = await auth().$context;
  await internalAdapter.createVerificationValue({ identifier: codeIdentifier(code), value: student.id, expiresAt });
  return { code, until: formatClock(expiresAt), expiresAt: expiresAt.getTime() };
}

/** Has a phone used this code? A code disappears when it is used; the page stops asking once it expires. */
export async function phoneLinkedAction(code: string): Promise<boolean> {
  await requireRole("student");
  const { internalAdapter } = await auth().$context;
  return !(await internalAdapter.findVerificationValue(codeIdentifier(code)));
}
