"use server";

import { headers } from "next/headers";
import { limit } from "@lib/api";
import { isPhone } from "@lib/device";
import type { Turn } from "@lib/face";
import { UserError } from "@lib/user-error";
import { position, startWalkUp } from "@server/check-in";

export async function beginWalkUpAction(input: unknown): Promise<{ token: string; turn: Turn } | { message: string }> {
  try {
    const from = await headers();
    if (!isPhone(from.get("user-agent"))) throw new UserError("Hãy dùng điện thoại để điểm danh");
    // Generous: a whole class shares the school Wi-Fi's address.
    limit(`walk-up ${from.get("x-forwarded-for")}`, 200);
    const where = position.safeParse(input);
    if (!where.success) throw new UserError("Cần cho phép truy cập vị trí để điểm danh");
    return await startWalkUp(where.data);
  } catch (error) {
    if (error instanceof UserError) return { message: error.message };
    throw error;
  }
}
