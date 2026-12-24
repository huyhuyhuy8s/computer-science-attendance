import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, asc, count, eq, gt, isNotNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@db";
import {
  type CheckIn,
  checkInRefusals,
  checkIns,
  classes,
  enrollments,
  type Flag,
  photoSightings,
  sessions,
  type User,
  users,
} from "@db/schema";
import { withinLimit } from "@lib/api";
import { locationVerdict } from "@lib/campus";
import { env } from "@lib/env";
import { identify, matchFaces, poseMatches, similarity, type Turn } from "@lib/face";
import { formatClock, MINUTE } from "@lib/time";
import { MIN_FACE_QUALITY, thresholds } from "@lib/thresholds";
import { UserError } from "@lib/user-error";
import { audit } from "@server/audit";
import { analyze, analyzeSelfie } from "@server/face-service";
import { classmatesOf, templatesOf, faceScanOf } from "@server/faces";
import { requireSession } from "@server/sessions";

/** Counts refused check-ins by reason. Capped, because anybody can cause them without signing in. */
const refusalsLogged =
  <A extends unknown[], T>(work: (...args: A) => Promise<T>) =>
  async (...args: A): Promise<T> => {
    try {
      return await work(...args);
    } catch (error) {
      if (error instanceof UserError && error.refusal && withinLimit("refusal log", 120))
        await db().insert(checkInRefusals).values({ reason: error.refusal });
      throw error;
    }
  };

/* Which way to turn is chosen here, signed, and good for a few minutes, so a prepared photo of the
 * wrong side doesn't pass and the browser can't pick its own side. */

const CHALLENGE_LIFETIME = 5 * MINUTE;
const EXPIRED = "Phiên quét mặt đã hết hạn, hãy bắt đầu lại";
const OFF_CAMPUS = "Bạn đang ở ngoài trường. Hãy điểm danh khi đã đến lớp.";

const sign = (payload: string) =>
  createHmac("sha256", env().AUTH_SECRET).update(`check-in:${payload}`).digest("base64url");

export function newChallenge(studentId: string, sessionId: string, now = Date.now()): { token: string; turn: Turn } {
  const turn: Turn = randomInt(2) ? "left" : "right";
  const payload = [turn, now + CHALLENGE_LIFETIME, studentId, sessionId].join(".");
  return { token: `${payload}.${sign(payload)}`, turn };
}

function readChallenge(token: string): { turn: Turn; student: string; session: string } {
  const cut = token.lastIndexOf(".");
  const given = Buffer.from(token.slice(cut + 1));
  const expected = Buffer.from(sign(token.slice(0, cut)));
  const [turn, expires, student, session] = token.slice(0, cut).split(".");
  if (
    given.length !== expected.length ||
    !timingSafeEqual(given, expected) ||
    Number(expires) < Date.now() ||
    (turn !== "left" && turn !== "right")
  )
    throw new UserError(EXPIRED);
  return { turn, student, session };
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
  if (done) throw new UserError("Bạn đã điểm danh buổi này rồi", "already_checked_in");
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

/** The front face, once the second photo shows the same person turned the way they were asked to. */
async function liveFace(frontPhoto: Blob, turnedPhoto: Blob, turn: Turn) {
  const [front, turned] = await Promise.all([analyzeSelfie(frontPhoto), analyzeSelfie(turnedPhoto)]);
  if (!poseMatches("front", front, front.pitch) || !poseMatches(turn, turned, front.pitch))
    throw new UserError("Ảnh chưa đúng hướng, hãy quét lại", "wrong_pose");
  if (similarity(front.embedding, turned.embedding) < thresholds().low)
    throw new UserError("Hai ảnh không giống cùng một người, hãy quét lại", "photos_differ");
  return front;
}

type Photos = { token: string; front: Blob; turned: Blob; deviceId: string };

export const checkIn = refusalsLogged(async function (
  student: User,
  sessionId: string,
  input: Photos & { position: z.infer<typeof position> },
): Promise<CheckIn> {
  const at = new Date(); // before the face check: waiting for it must not make anyone late
  const { turn, ...of } = readChallenge(input.token);
  if (of.student !== student.id || of.session !== sessionId) throw new UserError(EXPIRED);
  await checkInSession(student, sessionId, at);
  const flags: Flag[] = [];

  const where = locationVerdict(env().CAMPUS_BOUNDS, input.position);
  if (where === "off_campus") throw new UserError(OFF_CAMPUS, "off_campus");
  if (where === "uncertain") flags.push("location_uncertain");

  const front = await liveFace(input.front, input.turned, turn);
  const { high, low } = thresholds();

  const known = await templatesOf([student.id, ...(await classmatesOf(student.id))], front.modelVersion);
  const own = known.get(student.id);
  if (!own) throw new UserError("Bạn cần đăng ký khuôn mặt trước");
  known.delete(student.id);
  const score = similarity(front.embedding, own);
  if (score < low) throw new UserError("Khuôn mặt không khớp với khuôn mặt đã đăng ký của bạn", "wrong_face");
  if (score < high) flags.push("face_borderline");
  const otherScore = Math.max(-1, ...[...known.values()].map((k) => similarity(front.embedding, k)));
  if (otherScore >= high) flags.push("resembles_classmate");
  return record(student.id, sessionId, {
    at,
    flags,
    deviceId: input.deviceId,
    faceScore: score,
    otherScore: known.size ? otherScore : null,
  });
});

/** Saves a check-in that passed every check. */
async function record(
  studentId: string,
  sessionId: string,
  found: Pick<CheckIn, "at" | "deviceId" | "faceScore" | "otherScore"> & { flags: Flag[] },
): Promise<CheckIn> {
  const flags = [...found.flags];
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
          eq(checkIns.deviceId, found.deviceId),
          ne(checkIns.studentId, studentId),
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
        ...found,
        sessionId,
        studentId,
        flags,
        state: flags.length ? "flagged" : "accepted",
        checkMs: Date.now() - found.at.getTime(),
      })
      .onConflictDoNothing()
      .returning();
    if (!saved) throw new UserError("Bạn đã điểm danh buổi này rồi", "already_checked_in");
    // The session may have closed as empty while the face check ran.
    if (session.state === "unconfirmed")
      await tx.update(sessions).set({ state: "closed" }).where(eq(sessions.id, sessionId));
    return saved;
  });
}

/* Check-in without an account (ADR 0013): the face alone says who it is, searched only among the
 * students of classes that are open right now. */

const ANYONE = "anyone";

const openSessions = (at: Date) =>
  db()
    .select({ session: sessions, cls: classes })
    .from(sessions)
    .innerJoin(classes, eq(classes.id, sessions.classId))
    .where(and(eq(sessions.state, "open"), gt(sessions.closesAt, at)))
    .orderBy(asc(sessions.startsAt));

export const anyClassOpen = async () => (await openSessions(new Date())).length > 0;

/** Location is checked before the camera opens; the signed token carries the outcome. */
export const startWalkUp = refusalsLogged(async function (where: z.infer<typeof position>) {
  const verdict = locationVerdict(env().CAMPUS_BOUNDS, where);
  if (verdict === "off_campus") throw new UserError(OFF_CAMPUS, "off_campus");
  if (!(await openSessions(new Date())).length)
    throw new UserError("Hiện không có lớp nào đang mở điểm danh.", "no_open_class");
  return newChallenge(ANYONE, verdict);
});

export function readWalkUp(token: string) {
  const { turn, student, session } = readChallenge(token);
  if (student !== ANYONE) throw new UserError(EXPIRED);
  return { turn, uncertain: session !== "on_campus" };
}

export const walkUpCheckIn = refusalsLogged(async function (input: Photos) {
  const at = new Date();
  const { turn, uncertain } = readWalkUp(input.token);
  const front = await liveFace(input.front, input.turned, turn);

  const open = await openSessions(at);
  const roster = await db()
    .selectDistinct({ sessionId: sessions.id, student: users })
    .from(sessions)
    .innerJoin(enrollments, eq(enrollments.classId, sessions.classId))
    .innerJoin(users, and(eq(users.id, enrollments.studentId), eq(users.isActive, true)))
    .where(and(eq(sessions.state, "open"), gt(sessions.closesAt, at)));
  const gallery = await templatesOf([...new Set(roster.map((r) => r.student.id))], front.modelVersion);
  const { high, margin } = thresholds();
  const match = identify(front.embedding, gallery, high, margin);
  // The same answer for a stranger, an unclear photo and a student without class now: it tells nobody who is enrolled.
  if (!match)
    throw new UserError(
      "Không nhận ra bạn trong các lớp đang mở điểm danh. Hãy quét lại ở chỗ sáng hơn. Nếu chưa đăng ký khuôn mặt, hãy đăng ký một lần bằng email trường, trên máy tính cũng được.",
      "not_recognised",
    );

  const mine = roster.filter((r) => r.student.id === match.id);
  const done = await db().select().from(checkIns).where(eq(checkIns.studentId, match.id));
  const sessionsOfMatch = open.filter((o) => mine.some((m) => m.sessionId === o.session.id));
  const next = sessionsOfMatch.find((o) => !done.some((d) => d.sessionId === o.session.id));
  const { name } = mine[0].student;
  if (!next) {
    const last = done.find((d) => d.sessionId === sessionsOfMatch[0]?.session.id);
    throw new UserError(`${name} đã điểm danh${last ? ` lúc ${formatClock(last.at)}` : ""} rồi.`, "already_checked_in");
  }
  const saved = await record(match.id, next.session.id, {
    at,
    flags: uncertain ? ["location_uncertain"] : [],
    deviceId: input.deviceId,
    faceScore: match.score,
    otherScore: match.second,
  });
  return { saved, session: next.session, name, className: next.cls.name };
});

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
