import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@db";
import {
  classes,
  enrollments,
  faceConsents,
  faceEmbeddings,
  facePhotos,
  faceScans,
  type User,
  users,
} from "@db/schema";
import { bestSimilarity, poseMatches, SCAN_STEPS, type ScanStep, similarity } from "@lib/face";
import { thresholds } from "@lib/thresholds";
import { UserError } from "@lib/user-error";
import { audit } from "@server/audit";
import { analyzeSelfie } from "@server/face-service";

const CONSENT_VERSION = "2026-12";
/** The photo for the lecturer to compare is deleted once verified, or after this long. */
const PHOTO_DAYS = 14;

export async function hasConsent(studentId: string): Promise<boolean> {
  return (
    (await db().$count(faceConsents, and(eq(faceConsents.studentId, studentId), isNull(faceConsents.revokedAt)))) > 0
  );
}

export async function giveConsent(student: User): Promise<void> {
  if (!(await hasConsent(student.id)))
    await db().insert(faceConsents).values({ studentId: student.id, version: CONSENT_VERSION });
}

/** Deletes every face record of the student. */
export async function withdrawConsent(student: User): Promise<void> {
  await db().transaction(async (tx) => {
    await tx
      .update(faceConsents)
      .set({ revokedAt: new Date() })
      .where(and(eq(faceConsents.studentId, student.id), isNull(faceConsents.revokedAt)));
    for (const table of [faceEmbeddings, facePhotos, faceScans])
      await tx.delete(table).where(eq(table.studentId, student.id));
    await audit(tx, { actor: student, action: "withdraw_consent", entity: "user", entityId: student.id });
  });
}

export async function faceScanOf(studentId: string) {
  return db().query.faceScans.findFirst({ where: eq(faceScans.studentId, studentId) });
}

/** Embeddings by student, for one model. */
export async function embeddingsOf(studentIds: string[], modelVersion: string): Promise<Map<string, number[][]>> {
  const out = new Map<string, number[][]>();
  if (!studentIds.length) return out;
  const rows = await db()
    .select()
    .from(faceEmbeddings)
    .where(and(inArray(faceEmbeddings.studentId, studentIds), eq(faceEmbeddings.modelVersion, modelVersion)));
  for (const r of rows) out.set(r.studentId, [...(out.get(r.studentId) ?? []), r.embedding]);
  return out;
}

export async function classmatesOf(studentId: string): Promise<string[]> {
  const mine = alias(enrollments, "mine");
  const rows = await db()
    .selectDistinct({ id: enrollments.studentId })
    .from(enrollments)
    .innerJoin(mine, eq(mine.classId, enrollments.classId))
    .where(and(eq(mine.studentId, studentId), ne(enrollments.studentId, studentId)));
  return rows.map((r) => r.id);
}

/** For the camera screen: is this frame good enough for the step? */
export async function checkPose(step: ScanStep, image: Blob, frontPitch: number) {
  const face = await analyzeSelfie(image);
  return { ok: poseMatches(step, face, frontPitch), pitch: face.pitch };
}

/** Everything the camera screen checked is checked again here, on the photos themselves. */
export async function saveFaceScan(student: User, images: Record<ScanStep, Blob>): Promise<void> {
  if (!(await hasConsent(student.id))) throw new UserError("Bạn cần đồng ý trước khi quét khuôn mặt");
  const faces: Awaited<ReturnType<typeof analyzeSelfie>>[] = [];
  for (const step of SCAN_STEPS) faces.push(await analyzeSelfie(images[step]));
  const [front] = faces;
  const { high, low } = thresholds();
  SCAN_STEPS.forEach((step, i) => {
    if (!poseMatches(step, faces[i], front.pitch)) throw new UserError("Ảnh chưa đúng hướng, hãy quét lại");
    if (similarity(front.embedding, faces[i].embedding) < low)
      throw new UserError("Các ảnh không giống cùng một người, hãy quét lại");
  });
  const classmates = await embeddingsOf(await classmatesOf(student.id), front.modelVersion);
  for (const known of classmates.values())
    if (bestSimilarity(front.embedding, known) >= high)
      throw new UserError("Khuôn mặt này đã được một bạn cùng lớp đăng ký. Hãy báo giảng viên nếu có nhầm lẫn.");

  const jpeg = Buffer.from(await images.front.arrayBuffer());
  const scannedAt = new Date();
  const expiresAt = new Date(scannedAt.getTime() + PHOTO_DAYS * 86_400_000);
  await db().transaction(async (tx) => {
    // Locks the student, so two scans at once can't mix their embeddings.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, student.id)).for("update");
    const before = await tx.delete(faceScans).where(eq(faceScans.studentId, student.id)).returning();
    await tx.delete(faceEmbeddings).where(eq(faceEmbeddings.studentId, student.id));
    await tx.delete(facePhotos).where(eq(facePhotos.studentId, student.id));
    await tx.insert(faceScans).values({ studentId: student.id, scannedAt, replaced: before.length > 0 });
    await tx
      .insert(faceEmbeddings)
      .values(faces.map((f) => ({ studentId: student.id, embedding: f.embedding, modelVersion: f.modelVersion })));
    await tx.insert(facePhotos).values({ studentId: student.id, jpeg, expiresAt });
    await audit(tx, {
      actor: student,
      action: before.length ? "replace_face_scan" : "face_scan",
      entity: "user",
      entityId: student.id,
    });
  });
}

/** Does this lecturer teach the student? */
async function teaches(user: User, studentId: string): Promise<boolean> {
  if (user.role === "admin") return true;
  const rows = await db()
    .select({ id: classes.id })
    .from(enrollments)
    .innerJoin(classes, eq(classes.id, enrollments.classId))
    .where(and(eq(enrollments.studentId, studentId), eq(classes.lecturerId, user.id)))
    .limit(1);
  return user.role === "lecturer" && rows.length > 0;
}

export async function facePhotoFor(user: User, studentId: string): Promise<Buffer | null> {
  if (!(await teaches(user, studentId))) return null;
  const photo = await db().query.facePhotos.findFirst({ where: eq(facePhotos.studentId, studentId) });
  return photo?.jpeg ?? null;
}

/** right: it is this student. wrong: the scan is deleted and the student has to scan again. */
export async function decideFaceScan(user: User, studentId: string, right: boolean): Promise<void> {
  if (!(await teaches(user, studentId))) throw new UserError("Không tìm thấy sinh viên");
  await db().transaction(async (tx) => {
    await tx.delete(facePhotos).where(eq(facePhotos.studentId, studentId));
    if (right) {
      await tx
        .update(faceScans)
        .set({ verifiedAt: new Date(), verifiedBy: user.id })
        .where(eq(faceScans.studentId, studentId));
    } else {
      await tx.delete(faceEmbeddings).where(eq(faceEmbeddings.studentId, studentId));
      await tx.delete(faceScans).where(eq(faceScans.studentId, studentId));
    }
    await audit(tx, {
      actor: user,
      action: right ? "verify_face_scan" : "reject_face_scan",
      entity: "user",
      entityId: studentId,
    });
  });
}
