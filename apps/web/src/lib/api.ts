import { currentUser } from "@lib/current-user";
import type { User } from "@db/schema";
import { env } from "@lib/env";
import { UserError } from "@lib/user-error";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** A photo field of an upload. The type is checked by content: JPEG starts with FF D8 FF. */
export async function jpegField(form: FormData, name: string): Promise<File> {
  const file = form.get(name);
  if (!(file instanceof File) || file.size > MAX_IMAGE_BYTES) throw new UserError("Ảnh không hợp lệ");
  const head = Buffer.from(await file.slice(0, 3).arrayBuffer()).toString("hex");
  if (head !== "ffd8ff") throw new UserError("Ảnh không hợp lệ");
  return file;
}

const recent = new Map<string, number[]>();

/** At most `max` calls a minute per user. In memory: one server runs the app. */
export function withinLimit(key: string, max: number): boolean {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const calls = (recent.get(key) ?? []).filter((t) => t > now - 60_000);
  recent.set(key, [...calls, now]);
  return calls.length < max;
}

type Limit = { name: string; perMinute: number };

export function limit(key: string, perMinute: number): void {
  if (!withinLimit(key, perMinute)) throw new UserError("Bạn thao tác quá nhanh, hãy đợi một phút");
}

/** For the camera screens' uploads: signed-in student, same site, limited rate, JSON errors. */
export const studentUpload = (
  { name, perMinute }: Limit,
  handle: (student: User, form: FormData, request: Request) => Promise<Response>,
) =>
  upload(async (request) => {
    const student = await currentUser();
    if (student?.role !== "student") return Response.json({ message: "Hãy đăng nhập lại" }, { status: 401 });
    limit(`${name} ${student.id}`, perMinute);
    return handle(student, await request.formData(), request);
  });

/** Same site, a sane size, and a UserError as JSON. The handler decides who may do this. */
export function upload(handle: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const fail = (status: number, message: string) => Response.json({ message }, { status });
    if (request.headers.get("origin") !== new URL(env().APP_URL).origin) return fail(403, "Yêu cầu không hợp lệ");
    if (Number(request.headers.get("content-length") ?? 0) > 6 * MAX_IMAGE_BYTES) return fail(413, "Ảnh quá lớn");
    try {
      return await handle(request);
    } catch (error) {
      if (error instanceof UserError) return fail(400, error.message);
      throw error;
    }
  };
}
