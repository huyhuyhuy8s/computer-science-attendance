import { and, asc, count, desc, eq, gte, ilike, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@db";
import { type Class, classes, enrollments, joinRequests, type User, users } from "@db/schema";
import { schoolDomains } from "@lib/auth";
import type { RosterRow } from "@lib/roster";
import { hasDomain, studentEmail } from "@lib/school-accounts";
import { isDate, localDate } from "@lib/time";
import { UserError } from "@lib/user-error";
import { audit, type Tx } from "@server/audit";

/** Lecturers see the classes they teach, admins every class. */
export async function findClass(user: User, classId: string): Promise<Class | null> {
  const cls = await db().query.classes.findFirst({ where: eq(classes.id, classId) });
  return cls && (user.role === "admin" || (user.role === "lecturer" && cls.lecturerId === user.id)) ? cls : null;
}

export async function requireClass(user: User, classId: string): Promise<Class> {
  const cls = await findClass(user, classId);
  if (!cls) throw new UserError("Không tìm thấy lớp");
  return cls;
}

export async function taughtClasses(user: User) {
  return db()
    .select({ cls: classes, students: count(enrollments.studentId) })
    .from(classes)
    .leftJoin(enrollments, eq(enrollments.classId, classes.id))
    .where(user.role === "admin" ? undefined : eq(classes.lecturerId, user.id))
    .groupBy(classes.id)
    .orderBy(desc(classes.semesterEnd), asc(classes.name));
}

const text = (max: number, message: string) => z.string(message).trim().min(1, message).max(max, message);
const minutes = z.coerce.number("Số phút không hợp lệ").int().min(0).max(240, "Tối đa 240 phút");

const newClass = z.object({
  courseCode: text(50, "Nhập mã học phần"),
  name: text(255, "Nhập tên lớp"),
  semester: text(50, "Nhập học kỳ"),
  semesterEnd: z.string("Chọn ngày kết thúc học kỳ").refine(isDate, "Chọn ngày kết thúc học kỳ"),
});

export async function createClass(
  user: User,
  input: Partial<z.input<typeof newClass>>,
  roster: RosterRow[],
): Promise<Class> {
  const parsed = newClass.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  if (parsed.data.semesterEnd < localDate(new Date())) throw new UserError("Ngày kết thúc học kỳ đã qua");
  return db().transaction(async (tx) => {
    const [cls] = await tx
      .insert(classes)
      .values({ ...parsed.data, lecturerId: user.id })
      .returning();
    const added = await enrollRows(tx, cls.id, roster);
    await audit(tx, { actor: user, action: "create", entity: "class", entityId: cls.id, after: { students: added } });
    return cls;
  });
}

/** Creates missing accounts, then puts everybody on the roster. Returns how many were new to it. */
async function enrollRows(tx: Tx, classId: string, rows: RosterRow[]): Promise<number> {
  if (!rows.length) return 0;
  const domains = schoolDomains();
  // A personal address in the list can't sign in, so it is ignored.
  const listed = rows.map((r) => (r.email && hasDomain(r.email, domains.student) ? r.email : undefined));
  await tx
    .insert(users)
    .values(
      rows.map((r, i) => ({
        name: r.name,
        role: "student" as const,
        studentCode: r.studentCode,
        email: listed[i] ?? studentEmail(r.studentCode, domains),
        emailVerified: true,
      })),
    )
    .onConflictDoNothing();
  const known = await tx
    .select({ id: users.id, code: users.studentCode, email: users.email })
    .from(users)
    .where(
      and(
        eq(users.role, "student"),
        or(
          inArray(
            users.studentCode,
            rows.map((r) => r.studentCode),
          ),
          inArray(
            users.email,
            listed.filter((e) => e !== undefined),
          ),
        ),
      ),
    );
  const byCode = new Map(known.map((s) => [s.code, s.id]));
  // Someone who signed in before being listed has a code made from the address.
  const byEmail = new Map(known.map((s) => [s.email, s.id]));
  const found = rows.map((r, i) => byCode.get(r.studentCode) ?? (listed[i] && byEmail.get(listed[i])));
  // The insert skips an address held by another account, e.g. an admin using their student one.
  const taken = rows.filter((_, i) => !found[i]).map((r) => r.studentCode);
  if (taken.length) throw new UserError(`Email trường của MSSV ${taken.join(", ")} đang thuộc về tài khoản khác`);
  const students = [...new Set(found.filter((id) => id !== undefined))];
  const added = await tx
    .insert(enrollments)
    .values(students.map((studentId) => ({ classId, studentId })))
    .onConflictDoNothing()
    .returning();
  // Someone on the roster no longer needs to ask.
  await tx
    .delete(joinRequests)
    .where(and(eq(joinRequests.classId, classId), inArray(joinRequests.studentId, students)));
  return added.length;
}

export const MAX_ROSTER = 500;

export async function addStudents(user: User, classId: string, rows: RosterRow[]): Promise<number> {
  const cls = await requireClass(user, classId);
  if (!rows.length) throw new UserError("Chưa có sinh viên nào để thêm");
  if (rows.length > MAX_ROSTER) throw new UserError(`Tối đa ${MAX_ROSTER} sinh viên mỗi lần`);
  return db().transaction(async (tx) => {
    const added = await enrollRows(tx, cls.id, rows);
    await audit(tx, { actor: user, action: "enroll", entity: "class", entityId: cls.id, after: { students: added } });
    return added;
  });
}

export async function removeStudent(user: User, classId: string, studentId: string): Promise<void> {
  const cls = await requireClass(user, classId);
  await db().transaction(async (tx) => {
    const gone = await tx
      .delete(enrollments)
      .where(and(eq(enrollments.classId, cls.id), eq(enrollments.studentId, studentId)))
      .returning();
    if (gone.length)
      await audit(tx, { actor: user, action: "unenroll", entity: "class", entityId: cls.id, before: { studentId } });
  });
}

const settings = z
  .object({ onTimeMinutes: minutes, closeMinutes: minutes, allowJoinRequests: z.boolean() })
  .refine((s) => s.closeMinutes >= s.onTimeMinutes, "Giờ đóng điểm danh phải sau mốc đi trễ");

export async function updateSettings(user: User, classId: string, input: z.input<typeof settings>): Promise<void> {
  const cls = await requireClass(user, classId);
  const parsed = settings.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  await db().transaction(async (tx) => {
    await tx.update(classes).set(parsed.data).where(eq(classes.id, cls.id));
    await audit(tx, { actor: user, action: "update", entity: "class", entityId: cls.id, after: parsed.data });
  });
}

export async function studentClasses(studentId: string): Promise<Class[]> {
  const rows = await db()
    .select({ cls: classes })
    .from(enrollments)
    .innerJoin(classes, eq(classes.id, enrollments.classId))
    .where(eq(enrollments.studentId, studentId))
    .orderBy(asc(classes.name));
  return rows.map((r) => r.cls);
}

/** Classes that take join requests, with where this student stands. */
export async function openClasses(studentId: string, search: string) {
  const like = `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await db()
    .select({
      id: classes.id,
      courseCode: classes.courseCode,
      name: classes.name,
      semester: classes.semester,
      lecturer: users.name,
      request: joinRequests.status,
      enrolled: enrollments.studentId,
    })
    .from(classes)
    .innerJoin(users, eq(users.id, classes.lecturerId))
    .leftJoin(joinRequests, and(eq(joinRequests.classId, classes.id), eq(joinRequests.studentId, studentId)))
    .leftJoin(enrollments, and(eq(enrollments.classId, classes.id), eq(enrollments.studentId, studentId)))
    .where(
      and(
        eq(classes.allowJoinRequests, true),
        gte(classes.semesterEnd, localDate(new Date())),
        search.trim()
          ? or(ilike(classes.name, like), ilike(classes.courseCode, like), ilike(users.name, like))
          : undefined,
      ),
    )
    .orderBy(asc(classes.name))
    .limit(50);
  return rows.filter((r) => !r.enrolled);
}

/** Asking again after a refusal reopens the request. */
export async function requestToJoin(student: User, classId: string): Promise<void> {
  if (!(await openClasses(student.id, "")).some((c) => c.id === classId))
    throw new UserError("Lớp này không nhận yêu cầu tham gia");
  await db()
    .insert(joinRequests)
    .values({ classId, studentId: student.id })
    .onConflictDoUpdate({
      target: [joinRequests.classId, joinRequests.studentId],
      set: { status: "pending", decidedAt: null, decidedBy: null, createdAt: new Date() },
    });
}

export async function decideJoinRequest(user: User, requestId: string, approve: boolean): Promise<void> {
  await db().transaction(async (tx) => {
    const [request] = await tx.select().from(joinRequests).where(eq(joinRequests.id, requestId)).for("update");
    if (!request) throw new UserError("Yêu cầu không còn nữa");
    await requireClass(user, request.classId);
    if (request.status !== "pending") throw new UserError("Yêu cầu đã được xử lý");
    const { classId, studentId } = request;
    if (approve) {
      await tx.insert(enrollments).values({ classId, studentId }).onConflictDoNothing();
      await tx.delete(joinRequests).where(eq(joinRequests.id, requestId));
    } else {
      await tx
        .update(joinRequests)
        .set({ status: "rejected", decidedBy: user.id, decidedAt: new Date() })
        .where(eq(joinRequests.id, requestId));
    }
    await audit(tx, {
      actor: user,
      action: approve ? "approve" : "reject",
      entity: "join_request",
      entityId: requestId,
      after: { classId, studentId },
    });
  });
}
