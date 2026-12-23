"use server";

import { redirect } from "next/navigation";
import { type ActionResult, run } from "@lib/action";
import { requireRole } from "@lib/current-user";
import { textField } from "@lib/form";
import { parsePastedStudents, type RosterRow } from "@lib/roster";
import { UserError } from "@lib/user-error";
import { crossCheckPhotos, decideCheckIn } from "@server/check-in";
import { addStudents, createClass, decideJoinRequest, removeStudent, updateSettings } from "@server/classes";
import { decideFaceScan } from "@server/faces";
import { decideAppeal, decideLeave } from "@server/requests";
import { correctAttendance, decideSession, openSessionNow } from "@server/sessions";
import { readRosterFile } from "@server/spreadsheet";
import { addSlot, changeMeeting, removeSlot } from "@server/timetable";

const lecturer = () => requireRole("lecturer", "admin");
const fields = (form: FormData): Record<string, unknown> => Object.fromEntries(form);
const fileIn = (form: FormData, name: string): File | null => {
  const file = form.get(name);
  return file instanceof File && file.size ? file : null;
};

/** The roster comes from an Excel file, from pasted lines, or both are left empty. */
async function rosterIn(form: FormData): Promise<RosterRow[]> {
  const file = fileIn(form, "file");
  if (file) return (await readRosterFile(file)).students;
  const { students, unreadable } = parsePastedStudents(textField(form, "students"));
  if (unreadable.length) throw new UserError(`Không đọc được dòng: ${unreadable.slice(0, 3).join(" | ")}`);
  return students;
}

/** Leaving a field empty takes it from the Excel file. */
export async function createClassAction(form: FormData): Promise<ActionResult> {
  const user = await lecturer();
  let classId = "";
  const result = await run("Đã tạo lớp", async () => {
    const file = fileIn(form, "file");
    const parsed = file ? await readRosterFile(file) : null;
    const typed = Object.fromEntries([...form].filter(([, value]) => typeof value === "string" && value.trim()));
    if (!file && !Object.keys(typed).length) throw new UserError("Chọn file Excel, hoặc nhập tay");
    const input = { ...parsed, semesterEnd: parsed?.semesterEnd ?? undefined, ...typed };
    classId = (await createClass(user, input, parsed?.students ?? (await rosterIn(form)))).id;
  });
  if (!result.ok) return result;
  redirect(`/lecturer/classes/${classId}`);
}

export async function addStudentsAction(classId: string, form: FormData): Promise<ActionResult> {
  const user = await lecturer();
  return run("Đã cập nhật danh sách lớp", async () => addStudents(user, classId, await rosterIn(form)));
}

export async function removeStudentAction(classId: string, studentId: string): Promise<ActionResult> {
  const user = await lecturer();
  return run("Đã xoá sinh viên khỏi lớp", () => removeStudent(user, classId, studentId));
}

export async function updateSettingsAction(classId: string, form: FormData): Promise<ActionResult> {
  const user = await lecturer();
  return run("Đã lưu cài đặt", () =>
    updateSettings(user, classId, {
      onTimeMinutes: form.get("onTimeMinutes"),
      closeMinutes: form.get("closeMinutes"),
      allowJoinRequests: form.get("allowJoinRequests") === "on",
    }),
  );
}

export async function addSlotAction(classId: string, form: FormData): Promise<ActionResult> {
  const user = await lecturer();
  return run("Đã thêm khung giờ", () => addSlot(user, classId, fields(form)));
}

export async function removeSlotAction(scheduleId: string): Promise<ActionResult> {
  const user = await lecturer();
  return run("Đã xoá khung giờ", () => removeSlot(user, scheduleId));
}

export async function changeMeetingAction(
  scheduleId: string,
  onDate: string,
  kind: "regular" | "cancelled" | "moved",
  form?: FormData,
): Promise<ActionResult> {
  const user = await lecturer();
  return run("Đã cập nhật buổi học", () =>
    changeMeeting(user, scheduleId, onDate, { ...(form ? fields(form) : {}), kind }),
  );
}

export async function openSessionAction(classId: string): Promise<ActionResult> {
  const user = await lecturer();
  let sessionId = "";
  const result = await run("Đã mở điểm danh", async () => {
    sessionId = (await openSessionNow(user, classId)).id;
  });
  if (!result.ok) return result;
  redirect(`/lecturer/sessions/${sessionId}`);
}

export async function decideSessionAction(
  sessionId: string,
  decision: "close" | "held" | "not_held",
): Promise<ActionResult> {
  const user = await lecturer();
  return run("Đã cập nhật buổi học", () => decideSession(user, sessionId, decision));
}

export async function correctAction(sessionId: string, studentId: string, form: FormData): Promise<ActionResult> {
  const user = await lecturer();
  return run("Đã sửa điểm danh", () => correctAttendance(user, sessionId, studentId, fields(form)));
}

export async function decideCheckInAction(checkInId: string, approve: boolean): Promise<ActionResult> {
  const user = await lecturer();
  return run(approve ? "Đã duyệt điểm danh" : "Đã từ chối điểm danh", () => decideCheckIn(user, checkInId, approve));
}

export async function approveCheckInsAction(checkInIds: string[]): Promise<ActionResult> {
  const user = await lecturer();
  return run("Đã duyệt tất cả", async () => {
    for (const id of checkInIds) await decideCheckIn(user, id, true);
  });
}

export async function decideJoinAction(requestId: string, approve: boolean): Promise<ActionResult> {
  const user = await lecturer();
  return run(approve ? "Đã thêm vào lớp" : "Đã từ chối", () => decideJoinRequest(user, requestId, approve));
}

export async function decideLeaveAction(requestId: string, approve: boolean, form?: FormData): Promise<ActionResult> {
  const user = await lecturer();
  return run(approve ? "Đã duyệt đơn" : "Đã từ chối đơn", () =>
    decideLeave(user, requestId, approve, form?.get("response") ?? undefined),
  );
}

export async function decideAppealAction(appealId: string, approve: boolean, form: FormData): Promise<ActionResult> {
  const user = await lecturer();
  return run("Đã xử lý khiếu nại", () => decideAppeal(user, appealId, approve, fields(form)));
}

export async function decideScanAction(studentId: string, right: boolean): Promise<ActionResult> {
  const user = await lecturer();
  return run(right ? "Đã xác minh khuôn mặt" : "Đã xoá, sinh viên phải quét lại", () =>
    decideFaceScan(user, studentId, right),
  );
}

export async function classPhotoAction(sessionId: string, form: FormData): Promise<ActionResult> {
  const user = await lecturer();
  const photos = form.getAll("photos").filter((p): p is File => p instanceof File && p.size > 0);
  let summary = "";
  const result = await run("", async () => {
    if (!photos.length || photos.length > 5) throw new UserError("Chọn từ 1 đến 5 ảnh");
    if (photos.some((p) => p.size > 10 * 1024 * 1024)) throw new UserError("Mỗi ảnh tối đa 10 MB");
    const { faces, seen, missing } = await crossCheckPhotos(user, sessionId, photos);
    summary = `Thấy ${faces} khuôn mặt, nhận ra ${seen} sinh viên. ${missing} bạn đã điểm danh nhưng không thấy trong ảnh.`;
  });
  return result.ok ? { ok: true, message: summary } : result;
}
