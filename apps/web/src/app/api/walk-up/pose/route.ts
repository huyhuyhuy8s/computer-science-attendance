import { jpegField, limit, upload } from "@lib/api";
import { SCAN_STEPS } from "@lib/face";
import { textField } from "@lib/form";
import { UserError } from "@lib/user-error";
import { readWalkUp } from "@server/check-in";
import { checkPose } from "@server/faces";

export const POST = upload(async (request) => {
  const form = await request.formData();
  const token = textField(form, "token");
  readWalkUp(token);
  limit(`walk-up pose ${token}`, 150);
  const step = SCAN_STEPS.find((s) => s === form.get("step"));
  if (!step) throw new UserError("Yêu cầu không hợp lệ");
  return Response.json(await checkPose(step, await jpegField(form, "image"), Number(form.get("frontPitch") ?? 0)));
});
