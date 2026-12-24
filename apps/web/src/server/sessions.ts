import { and, desc, eq, exists, gt, inArray, lte, notExists, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@db";
import {
  type CheckIn,
  checkInRefusals,
  checkIns,
  type Class,
  classes,
  CORRECTED_STATUSES,
  type CorrectedStatus,
  corrections,
  enrollments,
  facePhotos,
  leaveRequests,
  type Session,
  sessions,
  type User,
  users,
} from "@db/schema";
import { type AttendanceStatus, attendanceStatus } from "@lib/attendance";
import { addDays, localDate, MINUTE } from "@lib/time";
import { UserError } from "@lib/user-error";
import { audit, type Tx } from "@server/audit";
import { requireClass } from "@server/classes";
import { meetingsBetween } from "@server/timetable";

/** Check-in opens this long before a meeting starts. */
export const OPENS_EARLY = 30 * MINUTE;
const REFUSALS_KEPT = 90 * 24 * 60 * MINUTE;

/** When check-in opens and closes for a meeting of this class (ADR 0009). */
export function checkInWindow(cls: Pick<Class, "onTimeMinutes" | "closeMinutes">, startsAt: Date) {
  const start = startsAt.getTime();
  return {
    opensAt: new Date(start - OPENS_EARLY),
    onTimeUntil: new Date(start + cls.onTimeMinutes * MINUTE),
    closesAt: new Date(start + cls.closeMinutes * MINUTE),
  };
}

/**
 * Opens the timetable's meetings and closes those whose time is up. Runs twice a minute; catches up
 * on a week after downtime. Safe to run at any moment, also twice at once.
 */
export async function syncSessions(now = new Date()): Promise<void> {
  const today = localDate(now);
  const all = await db().query.classes.findMany();
  const byId = new Map(all.map((c) => [c.id, c]));
  const due = (await meetingsBetween([...byId.keys()], addDays(today, -7), addDays(today, 1))).filter(
    (m) => m.change !== "cancelled",
  );
  const created = new Map((await db().query.schedules.findMany()).map((s) => [s.id, s.createdAt]));
  for (const m of due) {
    const window = checkInWindow(byId.get(m.classId)!, m.startsAt);
    // A slot added today doesn't invent sessions for the days before it.
    if (window.opensAt > now || window.closesAt <= created.get(m.scheduleId)!) continue;
    await db()
      .insert(sessions)
      .values({
        classId: m.classId,
        scheduleId: m.scheduleId,
        occurrenceDate: m.onDate,
        room: m.room,
        startsAt: m.startsAt,
        onTimeUntil: window.onTimeUntil,
        closesAt: window.closesAt,
      })
      .onConflictDoNothing();
  }
  const over = and(eq(sessions.state, "open"), lte(sessions.closesAt, now));
  const someone = db()
    .select({ one: sql`1` })
    .from(checkIns)
    .where(eq(checkIns.sessionId, sessions.id));
  await db()
    .update(sessions)
    .set({ state: "closed" })
    .where(and(over, exists(someone)));
  await db()
    .update(sessions)
    .set({ state: "unconfirmed" })
    .where(and(over, notExists(someone)));
  await db().delete(facePhotos).where(lte(facePhotos.expiresAt, now));
  await db()
    .delete(checkInRefusals)
    .where(lte(checkInRefusals.at, new Date(now.getTime() - REFUSALS_KEPT)));
}

/** A session outside the timetable, starting now: a make-up class, or a demo. */
export async function openSessionNow(user: User, classId: string): Promise<Session> {
  const cls = await requireClass(user, classId);
  const startsAt = new Date();
  const { onTimeUntil, closesAt } = checkInWindow(cls, startsAt);
  return db().transaction(async (tx) => {
    await tx.select().from(classes).where(eq(classes.id, cls.id)).for("update");
    if (await tx.$count(sessions, and(eq(sessions.classId, cls.id), eq(sessions.state, "open"))))
      throw new UserError("Lớp đang có một buổi mở điểm danh");
    const [session] = await tx
      .insert(sessions)
      .values({ classId: cls.id, startsAt, onTimeUntil, closesAt })
      .returning();
    await audit(tx, { actor: user, action: "open", entity: "session", entityId: session.id });
    return session;
  });
}

export async function findSession(user: User, sessionId: string): Promise<{ session: Session; cls: Class } | null> {
  const [row] = await db()
    .select({ session: sessions, cls: classes })
    .from(sessions)
    .innerJoin(classes, eq(classes.id, sessions.classId))
    .where(eq(sessions.id, sessionId));
  return row && (user.role === "admin" || (user.role === "lecturer" && row.cls.lecturerId === user.id)) ? row : null;
}

export async function requireSession(user: User, sessionId: string) {
  const found = await findSession(user, sessionId);
  if (!found) throw new UserError("Không tìm thấy buổi học");
  return found;
}

/** close: stop taking check-ins now. held / not_held: did class take place? */
export async function decideSession(
  user: User,
  sessionId: string,
  decision: "close" | "held" | "not_held",
): Promise<void> {
  const { session } = await requireSession(user, sessionId);
  const now = new Date();
  await db().transaction(async (tx) => {
    const set =
      decision === "close"
        ? { state: "closed" as const, closesAt: now < session.closesAt ? now : session.closesAt }
        : { state: decision === "held" ? ("closed" as const) : ("not_held" as const) };
    const allowed: Session["state"][] =
      decision === "close"
        ? ["open"]
        : decision === "held"
          ? ["unconfirmed", "not_held"]
          : ["open", "closed", "unconfirmed"];
    const changed = await tx
      .update(sessions)
      .set(set)
      .where(and(eq(sessions.id, sessionId), inArray(sessions.state, allowed)))
      .returning();
    if (!changed.length) throw new UserError("Buổi học vừa đổi trạng thái, hãy tải lại trang");
    await audit(tx, {
      actor: user,
      action: decision,
      entity: "session",
      entityId: sessionId,
      before: { state: session.state },
    });
  });
}

export type Correction = { status: CorrectedStatus; reason: string; at: Date; by: string | null };
export type AttendanceRow = {
  student: Pick<User, "id" | "name" | "studentCode">;
  status: AttendanceStatus;
  checkIn?: CheckIn;
  correction?: Correction;
};

/** Everybody's attendance (or one student's) at each of these sessions, by student code. */
export async function attendance(of: Session[], studentId?: string): Promise<Map<string, AttendanceRow[]>> {
  if (!of.length) return new Map();
  const ids = of.map((s) => s.id);
  const classIds = [...new Set(of.map((s) => s.classId))];
  const [roster, allCheckIns, allCorrections, leaves] = await Promise.all([
    db()
      .select({
        classId: enrollments.classId,
        since: enrollments.createdAt,
        id: users.id,
        name: users.name,
        studentCode: users.studentCode,
      })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.studentId))
      .where(and(inArray(enrollments.classId, classIds), studentId ? eq(users.id, studentId) : undefined))
      .orderBy(users.studentCode),
    db()
      .select()
      .from(checkIns)
      .where(and(inArray(checkIns.sessionId, ids), studentId ? eq(checkIns.studentId, studentId) : undefined)),
    db()
      .select({
        sessionId: corrections.sessionId,
        studentId: corrections.studentId,
        status: corrections.status,
        reason: corrections.reason,
        at: corrections.at,
        by: users.name,
      })
      .from(corrections)
      .leftJoin(users, eq(users.id, corrections.byId))
      .where(and(inArray(corrections.sessionId, ids), studentId ? eq(corrections.studentId, studentId) : undefined))
      .orderBy(corrections.id),
    db()
      .select()
      .from(leaveRequests)
      .where(and(inArray(leaveRequests.classId, classIds), eq(leaveRequests.status, "approved"))),
  ]);
  const key = (...parts: (string | null)[]) => parts.join(" ");
  const checkInOf = new Map(allCheckIns.map((c) => [key(c.sessionId, c.studentId), c]));
  const correctionOf = new Map(allCorrections.map((c) => [key(c.sessionId, c.studentId), c])); // the newest wins
  const onLeave = new Set(leaves.map((l) => key(l.scheduleId, l.onDate, l.studentId)));
  return new Map(
    of.map((session) => [
      session.id,
      roster
        .map(({ classId, since, ...student }) => {
          const checkIn = checkInOf.get(key(session.id, student.id));
          const correction = correctionOf.get(key(session.id, student.id));
          const status = attendanceStatus(session, {
            checkIn,
            correction: correction?.status,
            leaveApproved: onLeave.has(key(session.scheduleId, session.occurrenceDate, student.id)),
          });
          return { row: { student, status, checkIn, correction }, classId, since };
        })
        // Someone who joined the class after a session wasn't absent from it.
        .filter(
          (r) => r.classId === session.classId && (r.since <= session.closesAt || r.row.checkIn || r.row.correction),
        )
        .map((r) => r.row),
    ]),
  );
}

export async function classSessions(classId: string): Promise<Session[]> {
  return db().query.sessions.findMany({ where: eq(sessions.classId, classId), orderBy: desc(sessions.startsAt) });
}

/** Sessions that are open, or started today, in these classes. */
export async function currentSessions(classIds: string[], now = new Date()): Promise<Session[]> {
  if (!classIds.length) return [];
  const rows = await db().query.sessions.findMany({
    where: and(inArray(sessions.classId, classIds), gt(sessions.startsAt, new Date(now.getTime() - 86_400_000))),
    orderBy: sessions.startsAt,
  });
  return rows.filter((s) => s.state === "open" || localDate(s.startsAt) === localDate(now));
}

const correction = z.object({
  status: z.enum(CORRECTED_STATUSES, "Chọn trạng thái"),
  reason: z.string("Nhập lý do").trim().min(3, "Nhập lý do").max(500, "Lý do quá dài"),
});

export async function insertCorrection(
  tx: Tx,
  user: User,
  sessionId: string,
  studentId: string,
  input: { status: CorrectedStatus; reason: string },
): Promise<void> {
  await tx.insert(corrections).values({ sessionId, studentId, byId: user.id, ...input });
  await audit(tx, {
    actor: user,
    action: "correct",
    entity: "attendance",
    entityId: sessionId,
    after: { studentId, status: input.status },
  });
}

/** The student sees the new status, the reason and who changed it. Works on closed sessions too. */
export async function correctAttendance(
  user: User,
  sessionId: string,
  studentId: string,
  input: Record<string, unknown>,
): Promise<void> {
  const { session } = await requireSession(user, sessionId);
  const parsed = correction.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  const enrolled = await db().$count(
    enrollments,
    and(eq(enrollments.classId, session.classId), eq(enrollments.studentId, studentId)),
  );
  if (!enrolled) throw new UserError("Sinh viên không có trong lớp");
  await db().transaction((tx) => insertCorrection(tx, user, sessionId, studentId, parsed.data));
}
