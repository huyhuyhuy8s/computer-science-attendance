import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, count, eq, isNotNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@db";
import {
  type CheckIn,
  checkIns,
  classes,
  enrollments,
  type Flag,
  photoSightings,
  sessions,
  type User,
} from "@db/schema";
import { locationVerdict } from "@lib/campus";
import { env } from "@lib/env";
import { matchFaces, poseMatches, similarity, type Turn } from "@lib/face";
import { MINUTE } from "@lib/time";
import { MIN_FACE_QUALITY, thresholds } from "@lib/thresholds";
import { UserError } from "@lib/user-error";
import { audit } from "@server/audit";
import { analyze, analyzeSelfie } from "@server/face-service";
import { classmatesOf, templatesOf, faceScanOf } from "@server/faces";
import { requireSession } from "@server/sessions";

/* Which way to turn is chosen here, signed, and good for a few minutes, so a prepared photo of the
 * wrong side doesn't pass and the browser can't pick its own side. */

const CHALLENGE_LIFETIME = 5 * MINUTE;

const sign = (payload: string) =>
  createHmac("sha256", env().AUTH_SECRET).update(`check-in:${payload}`).digest("base64url");

export function newChallenge(studentId: string, sessionId: string, now = Date.now()): { token: string; turn: Turn } {
  const turn: Turn = randomInt(2) ? "left" : "right";
  const payload = [turn, now + CHALLENGE_LIFETIME, studentId, sessionId].join(".");
  return { token: `${payload}.${sign(payload)}`, turn };
}

function readChallenge(token: string, studentId: string, sessionId: string): Turn {
  const cut = token.lastIndexOf(".");
  const given = Buffer.from(token.slice(cut + 1));
  const expected = Buffer.from(sign(token.slice(0, cut)));
  const [turn, expires, student, session] = token.slice(0, cut).split(".");
  if (
    given.length !== expected.length ||
    !timingSafeEqual(given, expected) ||
    Number(expires) < Date.now() ||
    student !== studentId ||
    session !== sessionId ||
    (turn !== "left" && turn !== "right")
  )
    throw new UserError("Phiên quét mặt đã hết hạn, hãy bắt đầu lại");
  return turn;
}

/** The session, if this student can check in to it right now. */
async function checkInSession(student: User, sessionId: string, now: Date) {
  const [row] = await db()
    .select({ session: sessions, cls: classes })
    .from(sessions)
    .innerJoin(classes, eq(classes.id, sessions.classId))
    .innerJoin(enrollments, and(eq(enrollments.classId, classes.id), eq(enrollments.studentId, student.id)))
    .where(eq(sessions.id, sessionId));
  if (!row) throw new UserError("Bạn không có trong lớp này");
  if (row.session.state !== "open" || now >= row.session.closesAt) throw new UserError("Buổi học đã đóng điểm danh");
  const done = await db().$count(checkIns, and(eq(checkIns.sessionId, sessionId), eq(checkIns.studentId, student.id)));
  if (done) throw new UserError("Bạn đã điểm danh buổi này rồi");
  return row;
}

export async function startCheckIn(student: User, sessionId: string) {
  const { cls } = await checkInSession(student, sessionId, new Date());
  if (!(await faceScanOf(student.id))) throw new UserError("Bạn cần đăng ký khuôn mặt trước");
  return { ...newChallenge(student.id, sessionId), className: cls.name };
}

/** From form fields. A missing one must not become 0, a real coordinate. */
const coordinate = (min: number, max: number) => z.string().min(1).transform(Number).pipe(z.number().min(min).max(max));
export const position = z.object({
  latitude: coordinate(-90, 90),
  longitude: coordinate(-180, 180),
  accuracy: coordinate(0, Number.MAX_VALUE),
});

export async function checkIn(
  student: User,
  sessionId: string,
  input: { token: string; position: z.infer<typeof position>; front: Blob; turned: Blob; deviceId: string },
): Promise<CheckIn> {
  const at = new Date(); // before the face check: waiting for it must not make anyone late
  const turn = readChallenge(input.token, student.id, sessionId);
  await checkInSession(student, sessionId, at);
  const flags: Flag[] = [];

  const where = locationVerdict(env().CAMPUS_BOUNDS, input.position);
  if (where === "off_campus") throw new UserError("Bạn đang ở ngoài trường. Hãy điểm danh khi đã đến lớp.");
  if (where === "uncertain") flags.push("location_uncertain");

  const [front, turned] = await Promise.all([analyzeSelfie(input.front), analyzeSelfie(input.turned)]);
  const { high, low } = thresholds();
  if (!poseMatches("front", front, front.pitch) || !poseMatches(turn, turned, front.pitch))
    throw new UserError("Ảnh chưa đúng hướng, hãy quét lại");
  if (similarity(front.embedding, turned.embedding) < low)
    throw new UserError("Hai ảnh không giống cùng một người, hãy quét lại");

  const known = await templatesOf([student.id, ...(await classmatesOf(student.id))], front.modelVersion);
  const own = known.get(student.id);
  if (!own) throw new UserError("Bạn cần đăng ký khuôn mặt trước");
  known.delete(student.id);
  const score = similarity(front.embedding, own);
  if (score < low) throw new UserError("Khuôn mặt không khớp với khuôn mặt đã đăng ký của bạn");
  if (score < high) flags.push("face_borderline");
  const otherScore = Math.max(-1, ...[...known.values()].map((k) => similarity(front.embedding, k)));
  if (otherScore >= high) flags.push("resembles_classmate");

  return db().transaction(async (tx) => {
    // Locks the session: two students on one phone at the same moment still see each other.
    const [session] = await tx.select().from(sessions).where(eq(sessions.id, sessionId)).for("update");
    if (session.state === "not_held") throw new UserError("Buổi học đã đóng điểm danh");
    const others = await tx
      .select()
      .from(checkIns)
      .where(
        and(
          eq(checkIns.sessionId, sessionId),
          eq(checkIns.deviceId, input.deviceId),
          ne(checkIns.studentId, student.id),
        ),
      );
    if (others.length) flags.push("shared_device");
    // Whoever used the phone first is just as suspicious, unless the lecturer already decided.
    for (const other of others)
      if (!other.decidedAt && !other.flags.includes("shared_device"))
        await tx
          .update(checkIns)
          .set({ state: "flagged", flags: [...other.flags, "shared_device"] })
          .where(eq(checkIns.id, other.id));
    const [saved] = await tx
      .insert(checkIns)
      .values({
        sessionId,
        studentId: student.id,
        at,
        flags,
        state: flags.length ? "flagged" : "accepted",
        deviceId: input.deviceId,
        faceScore: score,
        otherScore: known.size ? otherScore : null,
        checkMs: Date.now() - at.getTime(),
      })
      .onConflictDoNothing()
      .returning();
    if (!saved) throw new UserError("Bạn đã điểm danh buổi này rồi");
    // The session may have closed as empty while the face check ran.
    if (session.state === "unconfirmed")
      await tx.update(sessions).set({ state: "closed" }).where(eq(sessions.id, sessionId));
    return saved;
  });
}

export async function decideCheckIn(user: User, checkInId: string, approve: boolean): Promise<void> {
  const found = await db().query.checkIns.findFirst({ where: eq(checkIns.id, checkInId) });
  if (!found) throw new UserError("Không tìm thấy lượt điểm danh");
  await requireSession(user, found.sessionId);
  await db().transaction(async (tx) => {
    const changed = await tx
      .update(checkIns)
      .set({ state: approve ? "approved" : "rejected", decidedBy: user.id, decidedAt: new Date() })
      .where(and(eq(checkIns.id, checkInId), eq(checkIns.state, "flagged")))
      .returning();
    if (!changed.length) throw new UserError("Lượt điểm danh này đã được xử lý");
    await audit(tx, {
      actor: user,
      action: approve ? "approve" : "reject",
      entity: "check_in",
      entityId: checkInId,
      before: { flags: found.flags },
    });
  });
}

/**
 * Compares photos of the room with the check-ins. Someone who checked in but isn't in any photo so
 * far is flagged, never marked absent: people get hidden behind others. A later photo that shows
 * them clears that flag. Returns who is in the photos without having checked in.
 */
export async function crossCheckPhotos(user: User, sessionId: string, photos: Blob[]) {
  const { session } = await requireSession(user, sessionId);
  if (session.state === "not_held") throw new UserError("Buổi học này không diễn ra");
  const roster = await db()
    .select({ id: enrollments.studentId })
    .from(enrollments)
    .where(eq(enrollments.classId, session.classId));
  const { low } = thresholds();
  const seen = new Map<string, number>();
  let faces = 0;
  for (const photo of photos) {
    const result = await analyze(photo, false);
    const usable = result.faces.filter((f) => f.quality >= MIN_FACE_QUALITY);
    faces += usable.length;
    const gallery = await templatesOf(
      roster.map((r) => r.id),
      result.model_version,
    );
    const found = matchFaces(
      usable.map((f) => f.embedding),
      gallery,
      low,
    );
    for (const [id, score] of found) seen.set(id, Math.max(score, seen.get(id) ?? 0));
  }
  if (!faces) throw new UserError("Không thấy khuôn mặt nào đủ rõ trong ảnh, hãy chụp gần hơn");

  return db().transaction(async (tx) => {
    await tx.select().from(sessions).where(eq(sessions.id, sessionId)).for("update");
    if (seen.size)
      await tx
        .insert(photoSightings)
        .values([...seen].map(([studentId, score]) => ({ sessionId, studentId, score })))
        .onConflictDoNothing();
    const sighted = new Set(
      (await tx.select().from(photoSightings).where(eq(photoSightings.sessionId, sessionId))).map((s) => s.studentId),
    );
    const all = await tx.select().from(checkIns).where(eq(checkIns.sessionId, sessionId));
    let missing = 0;
    for (const c of all) {
      if (c.decidedAt) continue;
      const flags: Flag[] = c.flags.filter((f) => f !== "not_in_photo");
      if (!sighted.has(c.studentId)) {
        flags.push("not_in_photo");
        missing++;
      }
      await tx
        .update(checkIns)
        .set({ flags, state: flags.length ? "flagged" : "accepted" })
        .where(eq(checkIns.id, c.id));
    }
    await audit(tx, {
      actor: user,
      action: "class_photo",
      entity: "session",
      entityId: sessionId,
      after: { faces, seen: sighted.size, missing },
    });
    return { faces, seen: sighted.size, missing };
  });
}

/** Seen in a class photo, but without a check-in: probably needs help from the lecturer. */
export async function seenWithoutCheckIn(sessionId: string): Promise<Set<string>> {
  const rows = await db()
    .select({ id: photoSightings.studentId, checkIn: checkIns.id })
    .from(photoSightings)
    .leftJoin(
      checkIns,
      and(eq(checkIns.sessionId, photoSightings.sessionId), eq(checkIns.studentId, photoSightings.studentId)),
    )
    .where(eq(photoSightings.sessionId, sessionId));
  return new Set(rows.filter((r) => !r.checkIn).map((r) => r.id));
}

/** Aggregates over every check-in, for the public evaluation page. Nothing until there are enough to hide anyone. */
export async function liveScores(): Promise<{ count: number; median: number; p5: number; ms: number } | null> {
  const [row] = await db()
    .select({
      count: count(checkIns.faceScore),
      median: sql<number>`percentile_cont(0.5) within group (order by ${checkIns.faceScore})`,
      p5: sql<number>`percentile_cont(0.05) within group (order by ${checkIns.faceScore})`,
      ms: sql<number>`percentile_cont(0.5) within group (order by ${checkIns.checkMs})`,
    })
    .from(checkIns)
    .where(isNotNull(checkIns.checkMs));
  return row.count >= 30 ? row : null;
}
