import { revalidatePath } from "next/cache";
import { attendanceStatus } from "@lib/attendance";
import { jpegField, studentUpload } from "@lib/api";
import { deviceId, isPhone } from "@lib/device";
import { textField } from "@lib/form";
import { UserError } from "@lib/user-error";
import { checkIn, position } from "@server/check-in";
import { db } from "@db";

export const POST = studentUpload({ name: "check-in", perMinute: 10 }, async (student, form, request) => {
  if (!isPhone(request.headers.get("user-agent"))) throw new UserError("Hãy dùng điện thoại để điểm danh");
  const where = position.safeParse({
    latitude: form.get("latitude"),
    longitude: form.get("longitude"),
    accuracy: form.get("accuracy"),
  });
  if (!where.success) throw new UserError("Cần cho phép truy cập vị trí để điểm danh");
  const saved = await checkIn(student, textField(form, "sessionId"), {
    token: textField(form, "token"),
    position: where.data,
    front: await jpegField(form, "front"),
    turned: await jpegField(form, "turned"),
    deviceId: await deviceId(),
  });
  const session = (await db().query.sessions.findFirst({ where: (s, { eq }) => eq(s.id, saved.sessionId) }))!;
  revalidatePath("/", "layout");
  return Response.json({
    status: attendanceStatus(session, { checkIn: saved }),
    flags: saved.flags,
    at: saved.at,
    faceScore: saved.faceScore,
  });
});
