"use server";

import { requireRole } from "@lib/current-user";
import type { Turn } from "@lib/face";
import { UserError } from "@lib/user-error";
import { startCheckIn } from "@server/check-in";

export async function beginCheckInAction(
  sessionId: string,
): Promise<{ token: string; turn: Turn } | { message: string }> {
  const student = await requireRole("student");
  try {
    const { token, turn } = await startCheckIn(student, sessionId);
    return { token, turn };
  } catch (error) {
    if (error instanceof UserError) return { message: error.message };
    throw error;
  }
}
