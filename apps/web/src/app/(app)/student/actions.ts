"use server";

import { redirect } from "next/navigation";
import { type ActionResult, run } from "@lib/action";
import { requireRole } from "@lib/current-user";
import type { Turn } from "@lib/face";
import { UserError } from "@lib/user-error";
import { startCheckIn } from "@server/check-in";
import { requestToJoin } from "@server/classes";
import { giveConsent, withdrawConsent } from "@server/faces";
import { appeal, askForLeave, cancelLeave } from "@server/requests";

export async function giveConsentAction(): Promise<void> {
  await giveConsent(await requireRole("student"));
  redirect("/student/face?start=1");
}

export async function withdrawConsentAction(): Promise<ActionResult> {
  const student = await requireRole("student");
  return run("Đã xoá dữ liệu khuôn mặt", () => withdrawConsent(student));
}

export async function joinAction(classId: string): Promise<ActionResult> {
  const student = await requireRole("student");
  return run("Đã gửi yêu cầu tham gia", () => requestToJoin(student, classId));
}

export async function askForLeaveAction(scheduleId: string, onDate: string, form: FormData): Promise<ActionResult> {
  const student = await requireRole("student");
  return run("Đã gửi đơn xin nghỉ", () => askForLeave(student, scheduleId, onDate, form.get("reason")));
}

export async function cancelLeaveAction(requestId: string): Promise<ActionResult> {
  const student = await requireRole("student");
  return run("Đã huỷ đơn", () => cancelLeave(student, requestId));
}

export async function appealAction(sessionId: string, form: FormData): Promise<ActionResult> {
  const student = await requireRole("student");
  return run("Đã gửi khiếu nại", () => appeal(student, sessionId, form.get("reason")));
}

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
