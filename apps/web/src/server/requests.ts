import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@db";
import {
  appeals,
  checkIns,
  classes,
  CORRECTED_STATUSES,
  enrollments,
  facePhotos,
  faceScans,
  joinRequests,
  leaveRequests,
  scheduleExceptions,
  schedules,
  sessions,
  type User,
  users,
} from "@db/schema";
import { isDate } from "@lib/time";
import { meetingOn } from "@lib/timetable";
import { UserError } from "@lib/user-error";
import { audit } from "@server/audit";
import { requireClass } from "@server/classes";
import { attendance, insertCorrection, requireSession } from "@server/sessions";

const reasonText = z.string("Nhập lý do").trim().min(5, "Hãy viết lý do rõ hơn").max(500, "Lý do quá dài");
const responseText = z
  .string()
  .trim()
  .max(500, "Phản hồi quá dài")
  .optional()
  .transform((r) => r || null);

function read<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  return parsed.data;
}

const enrolledIn = async (studentId: string, classId: string) =>
  (await db().$count(enrollments, and(eq(enrollments.studentId, studentId), eq(enrollments.classId, classId)))) > 0;

// ---------------------------------------------------------------- leave

/** Asking again after a refusal replaces the refused request. */
export async function askForLeave(student: User, scheduleId: string, onDate: string, reason: unknown): Promise<void> {
  const text = read(reasonText, reason);
  const slot = await db().query.schedules.findFirst({ where: eq(schedules.id, scheduleId) });
  const exception = await db().query.scheduleExceptions.findFirst({
    where: and(eq(scheduleExceptions.scheduleId, scheduleId), eq(scheduleExceptions.onDate, onDate)),
  });
  const meeting = slot && isDate(onDate) ? meetingOn(slot, onDate, exception) : null;
  if (!slot || !meeting || !(await enrolledIn(student.id, slot.classId)))
    throw new UserError("Không tìm thấy buổi học");
  if (meeting.change === "cancelled") throw new UserError("Buổi học này đã được nghỉ");
  if (meeting.startsAt <= new Date())
    throw new UserError("Buổi học đã bắt đầu, hãy gửi khiếu nại sau khi buổi kết thúc");
  const saved = await db()
    .insert(leaveRequests)
    .values({ classId: slot.classId, scheduleId, onDate, studentId: student.id, reason: text })
    .onConflictDoUpdate({
      target: [leaveRequests.scheduleId, leaveRequests.onDate, leaveRequests.studentId],
      set: { reason: text, status: "pending", response: null, decidedAt: null, decidedBy: null, createdAt: new Date() },
      setWhere: eq(leaveRequests.status, "rejected"),
    })
    .returning();
  if (!saved.length) throw new UserError("Bạn đã xin nghỉ buổi này rồi");
}

export async function cancelLeave(student: User, requestId: string): Promise<void> {
  const gone = await db()
    .delete(leaveRequests)
    .where(
      and(
        eq(leaveRequests.id, requestId),
        eq(leaveRequests.studentId, student.id),
        eq(leaveRequests.status, "pending"),
      ),
    )
    .returning();
  if (!gone.length) throw new UserError("Đơn đã được xử lý, không huỷ được nữa");
}

export async function myLeaveRequests(studentId: string) {
  return db()
    .select({ request: leaveRequests, className: classes.name })
    .from(leaveRequests)
    .innerJoin(classes, eq(classes.id, leaveRequests.classId))
    .where(eq(leaveRequests.studentId, studentId))
    .orderBy(desc(leaveRequests.onDate));
}

export async function decideLeave(user: User, requestId: string, approve: boolean, response?: unknown): Promise<void> {
  const text = read(responseText, response);
  const request = await db().query.leaveRequests.findFirst({ where: eq(leaveRequests.id, requestId) });
  if (!request) throw new UserError("Đơn không còn nữa");
  await requireClass(user, request.classId);
  await db().transaction(async (tx) => {
    const changed = await tx
      .update(leaveRequests)
      .set({ status: approve ? "approved" : "rejected", response: text, decidedBy: user.id, decidedAt: new Date() })
      .where(and(eq(leaveRequests.id, requestId), eq(leaveRequests.status, "pending")))
      .returning();
    if (!changed.length) throw new UserError("Đơn đã được xử lý");
    await audit(tx, {
      actor: user,
      action: approve ? "approve" : "reject",
      entity: "leave_request",
      entityId: requestId,
    });
  });
}

// ---------------------------------------------------------------- appeals

export async function appeal(student: User, sessionId: string, reason: unknown): Promise<void> {
  const text = read(reasonText, reason);
  const session = await db().query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
  if (!session || !(await enrolledIn(student.id, session.classId))) throw new UserError("Không tìm thấy buổi học");
  if (session.state !== "closed") throw new UserError("Chỉ khiếu nại được sau khi buổi học đã đóng điểm danh");
  await db().transaction(async (tx) => {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, student.id)).for("update"); // two taps, one appeal
    const waiting = await tx.$count(
      appeals,
      and(eq(appeals.sessionId, sessionId), eq(appeals.studentId, student.id), eq(appeals.status, "pending")),
    );
    if (waiting) throw new UserError("Khiếu nại của bạn đang chờ giảng viên xử lý");
    await tx.insert(appeals).values({ sessionId, studentId: student.id, reason: text });
  });
}

const accepted = z.object({ status: z.enum(CORRECTED_STATUSES, "Chọn trạng thái mới"), response: responseText });

/** Accepting an appeal corrects the attendance, which the student sees like any correction. */
export async function decideAppeal(
  user: User,
  appealId: string,
  approve: boolean,
  input: Record<string, unknown>,
): Promise<void> {
  const found = await db().query.appeals.findFirst({ where: eq(appeals.id, appealId) });
  if (!found) throw new UserError("Không tìm thấy khiếu nại");
  await requireSession(user, found.sessionId);
  const status = approve ? read(accepted, input).status : null;
  const response = read(responseText, input.response);
  await db().transaction(async (tx) => {
    const changed = await tx
      .update(appeals)
      .set({ status: approve ? "approved" : "rejected", response, decidedBy: user.id, decidedAt: new Date() })
      .where(and(eq(appeals.id, appealId), eq(appeals.status, "pending")))
      .returning();
    if (!changed.length) throw new UserError("Khiếu nại đã được xử lý");
    if (status)
      await insertCorrection(tx, user, found.sessionId, found.studentId, {
        status,
        reason: response ?? "Khiếu nại được chấp nhận",
      });
    await audit(tx, { actor: user, action: approve ? "approve" : "reject", entity: "appeal", entityId: appealId });
  });
}

export async function myAppeals(studentId: string) {
  return db().query.appeals.findMany({ where: eq(appeals.studentId, studentId), orderBy: appeals.createdAt });
}

// ---------------------------------------------------------------- what waits for the lecturer

export async function needsReview(user: User) {
  const mine = user.role === "admin" ? undefined : eq(classes.lecturerId, user.id);
  const student = { id: users.id, name: users.name, studentCode: users.studentCode };
  const [flagged, leave, appealed, joins, scans, unconfirmed] = await Promise.all([
    db()
      .select({ checkIn: checkIns, session: sessions, className: classes.name, student })
      .from(checkIns)
      .innerJoin(sessions, eq(sessions.id, checkIns.sessionId))
      .innerJoin(classes, eq(classes.id, sessions.classId))
      .innerJoin(users, eq(users.id, checkIns.studentId))
      .where(and(eq(checkIns.state, "flagged"), mine))
      .orderBy(desc(sessions.startsAt), users.studentCode),
    db()
      .select({
        request: leaveRequests,
        slot: schedules,
        exception: scheduleExceptions,
        className: classes.name,
        student,
      })
      .from(leaveRequests)
      .innerJoin(classes, eq(classes.id, leaveRequests.classId))
      .innerJoin(schedules, eq(schedules.id, leaveRequests.scheduleId))
      .leftJoin(
        scheduleExceptions,
        and(
          eq(scheduleExceptions.scheduleId, leaveRequests.scheduleId),
          eq(scheduleExceptions.onDate, leaveRequests.onDate),
        ),
      )
      .innerJoin(users, eq(users.id, leaveRequests.studentId))
      .where(and(eq(leaveRequests.status, "pending"), mine))
      .orderBy(leaveRequests.onDate),
    db()
      .select({ appeal: appeals, session: sessions, className: classes.name, student })
      .from(appeals)
      .innerJoin(sessions, eq(sessions.id, appeals.sessionId))
      .innerJoin(classes, eq(classes.id, sessions.classId))
      .innerJoin(users, eq(users.id, appeals.studentId))
      .where(and(eq(appeals.status, "pending"), mine))
      .orderBy(appeals.createdAt),
    db()
      .select({ request: joinRequests, className: classes.name, student })
      .from(joinRequests)
      .innerJoin(classes, eq(classes.id, joinRequests.classId))
      .innerJoin(users, eq(users.id, joinRequests.studentId))
      .where(and(eq(joinRequests.status, "pending"), mine))
      .orderBy(joinRequests.createdAt),
    db()
      .selectDistinctOn([users.studentCode], { scan: faceScans, student, hasPhoto: facePhotos.studentId })
      .from(faceScans)
      .innerJoin(users, eq(users.id, faceScans.studentId))
      .innerJoin(enrollments, eq(enrollments.studentId, faceScans.studentId))
      .innerJoin(classes, eq(classes.id, enrollments.classId))
      .leftJoin(facePhotos, eq(facePhotos.studentId, faceScans.studentId))
      .where(and(isNull(faceScans.verifiedAt), mine))
      .orderBy(users.studentCode),
    db()
      .select({ session: sessions, className: classes.name })
      .from(sessions)
      .innerJoin(classes, eq(classes.id, sessions.classId))
      .where(and(eq(sessions.state, "unconfirmed"), mine))
      .orderBy(desc(sessions.startsAt)),
  ]);
  // Show the appeal next to what the record says now.
  const rows = await attendance([...new Map(appealed.map((a) => [a.session.id, a.session])).values()]);
  const appealsNow = appealed.map((a) => ({
    ...a,
    current: rows.get(a.session.id)?.find((r) => r.student.id === a.student.id)?.status ?? "pending",
  }));
  return { flagged, leave, appeals: appealsNow, joins, scans, unconfirmed };
}

export type Review = Awaited<ReturnType<typeof needsReview>>;
export const reviewCount = (r: Review) => Object.values(r).reduce((n, list) => n + list.length, 0);

/** Verified or not, by student: the roster marks who still has to be looked at in person. */
export async function scanStates(studentIds: string[]): Promise<Map<string, boolean>> {
  if (!studentIds.length) return new Map();
  const rows = await db().select().from(faceScans).where(inArray(faceScans.studentId, studentIds));
  return new Map(rows.map((r) => [r.studentId, r.verifiedAt !== null]));
}
