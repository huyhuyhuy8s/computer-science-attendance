import { revalidatePath } from "next/cache";
import { UserError } from "@lib/user-error";

export type ActionResult = { ok: true; message: string } | { ok: false; message: string };

/** Runs a server action: a UserError is shown to the person, anything else is a real failure. */
export async function run(message: string, action: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await action();
  } catch (error) {
    if (error instanceof UserError) return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: true, message };
}
