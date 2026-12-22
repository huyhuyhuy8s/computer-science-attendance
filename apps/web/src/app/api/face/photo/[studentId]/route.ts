import { currentUser } from "@lib/current-user";
import { facePhotoFor } from "@server/faces";

/** The photo of an unverified scan, only for a lecturer who teaches the student. */
export async function GET(_: Request, { params }: { params: Promise<{ studentId: string }> }) {
  const user = await currentUser();
  const photo = user && (await facePhotoFor(user, (await params).studentId));
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, no-store" },
  });
}
