import { currentUser } from "@lib/current-user";
import { findClass } from "@server/classes";
import { classReport } from "@server/spreadsheet";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  const cls = user && (await findClass(user, (await params).id));
  if (!cls) return new Response(null, { status: 404 });
  const filename = encodeURIComponent(`Chuyên cần ${cls.courseCode}.xlsx`);
  return new Response(new Uint8Array(await classReport(cls)), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename*=UTF-8''${filename}`,
      "cache-control": "private, no-store",
    },
  });
}
