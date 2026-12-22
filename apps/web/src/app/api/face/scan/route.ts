import { revalidatePath } from "next/cache";
import { jpegField, studentUpload } from "@lib/api";
import { saveFaceScan } from "@server/faces";

export const POST = studentUpload({ name: "scan", perMinute: 5 }, async (student, form) => {
  await saveFaceScan(student, {
    front: await jpegField(form, "front"),
    left: await jpegField(form, "left"),
    right: await jpegField(form, "right"),
    up: await jpegField(form, "up"),
    down: await jpegField(form, "down"),
  });
  revalidatePath("/", "layout");
  return Response.json({ ok: true });
});
