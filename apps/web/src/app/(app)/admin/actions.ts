"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@lib/current-user";
import { createAccount, setAccountActive, UserError } from "@server/accounts";

export type ActionResult = { ok: true; message: string } | { ok: false; message: string };

async function run(action: () => Promise<string>): Promise<ActionResult> {
  try {
    const message = await action();
    revalidatePath("/admin");
    return { ok: true, message };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, message: error.message };
    throw error;
  }
}

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : undefined;
};

export async function createAccountAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const admin = await requireRole("admin");
  return run(async () => {
    const user = await createAccount(admin, {
      role: field(form, "role") as "lecturer", // checked by the schema
      name: field(form, "name") ?? "",
      email: field(form, "email"),
      studentCode: field(form, "studentCode"),
    });
    return `Đã thêm ${user.name}`;
  });
}

export async function setAccountActiveAction(userId: string, isActive: boolean): Promise<ActionResult> {
  const admin = await requireRole("admin");
  return run(async () => {
    await setAccountActive(admin, String(userId), isActive === true);
    return isActive ? "Đã mở khoá tài khoản" : "Đã khoá tài khoản";
  });
}
