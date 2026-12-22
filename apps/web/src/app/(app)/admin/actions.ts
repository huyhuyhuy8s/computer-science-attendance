"use server";

import { type ActionResult, run } from "@lib/action";
import { requireRole } from "@lib/current-user";
import { createAccount, newAccount, setAccountActive } from "@server/accounts";
import type { z } from "zod";

export async function createAccountAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const admin = await requireRole("admin");
  const input = Object.fromEntries(form) as z.input<typeof newAccount>; // checked by createAccount
  return run(`Đã thêm ${String(input.name).trim()}`, () => createAccount(admin, input));
}

export async function setAccountActiveAction(userId: string, isActive: boolean): Promise<ActionResult> {
  const admin = await requireRole("admin");
  return run(isActive ? "Đã mở khoá tài khoản" : "Đã khoá tài khoản", () => setAccountActive(admin, userId, isActive));
}
