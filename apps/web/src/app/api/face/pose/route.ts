import { jpegField, studentUpload } from "@lib/api";
import { SCAN_STEPS } from "@lib/face";
import { UserError } from "@lib/user-error";
import { checkPose } from "@server/faces";

export const POST = studentUpload({ name: "pose", perMinute: 150 }, async (_, form) => {
  const step = SCAN_STEPS.find((s) => s === form.get("step"));
  if (!step) throw new UserError("Yêu cầu không hợp lệ");
  return Response.json(await checkPose(step, await jpegField(form, "image"), Number(form.get("frontPitch") ?? 0)));
});
