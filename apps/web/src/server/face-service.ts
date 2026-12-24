import { env } from "@lib/env";
import { type Face, selfieFace } from "@lib/face";
import { MIN_FACE_QUALITY } from "@lib/thresholds";
import { UserError } from "@lib/user-error";

export type Analysis = { model_version: string; faces: Face[] };

/** Photos are sent to the face service and forgotten; it stores nothing either. */
export async function analyze(image: Blob, selfie: boolean): Promise<Analysis> {
  let response: Response;
  try {
    response = await fetch(`${env().FACE_SERVICE_URL}/analyze?selfie=${selfie}`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: await image.arrayBuffer(),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new UserError("Hệ thống nhận diện đang bận, vui lòng thử lại sau ít phút");
  }
  if (response.status === 422 || response.status === 413) throw new UserError("Không đọc được ảnh này");
  if (!response.ok) throw new UserError("Hệ thống nhận diện đang bận, vui lòng thử lại sau ít phút");
  return (await response.json()) as Analysis;
}

export async function analyzeSelfie(image: Blob): Promise<Face & { modelVersion: string }> {
  const { faces, model_version } = await analyze(image, true);
  const face = selfieFace(faces);
  if (face === "none") throw new UserError("Không thấy khuôn mặt nào, hãy đưa mặt vào giữa khung", "bad_photo");
  if (face === "several") throw new UserError("Có nhiều khuôn mặt trong khung, hãy chụp một mình", "bad_photo");
  if (face.quality < MIN_FACE_QUALITY)
    throw new UserError("Ảnh chưa rõ, hãy tìm chỗ sáng hơn và giữ yên máy", "bad_photo");
  return { ...face, modelVersion: model_version };
}
