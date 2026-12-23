import { revalidatePath } from "next/cache";
import { jpegField, limit, upload } from "@lib/api";
import { attendanceStatus } from "@lib/attendance";
import { deviceId } from "@lib/device";
import { textField } from "@lib/form";
import { readWalkUp, walkUpCheckIn } from "@server/check-in";

export const POST = upload(async (request) => {
  const form = await request.formData();
  const token = textField(form, "token");
  readWalkUp(token);
  limit(`walk-up check-in ${token}`, 5);
  const { saved, session, name, className } = await walkUpCheckIn({
    token,
    front: await jpegField(form, "front"),
    turned: await jpegField(form, "turned"),
    deviceId: await deviceId(),
  });
  revalidatePath("/", "layout");
  return Response.json({
    status: attendanceStatus(session, { checkIn: saved }),
    flags: saved.flags,
    at: saved.at,
    faceScore: saved.faceScore,
    name,
    className,
  });
});
