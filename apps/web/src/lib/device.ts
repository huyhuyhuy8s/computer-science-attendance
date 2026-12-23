import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

/** Check-in is for phones. A browser can lie about this; it only keeps people on the right screen. */
export function isPhone(userAgent: string | null): boolean {
  return /Android|iPhone|Mobile/i.test(userAgent ?? "");
}

/** Links opened inside a chat app: the camera is often blocked there and Google refuses to sign in. */
export function isInAppBrowser(userAgent: string | null): boolean {
  return /Zalo|FBAN|FBAV|Instagram|TikTok|Line\//i.test(userAgent ?? "");
}

/** A random id kept in this browser, only to notice one phone used for several students. */
export async function deviceId(): Promise<string> {
  const jar = await cookies();
  const id = jar.get("device")?.value ?? randomUUID();
  jar.set("device", id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 365 * 86_400 });
  return id;
}
