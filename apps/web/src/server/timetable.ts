import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@db";
import { classes, scheduleExceptions, schedules, sessions, type User } from "@db/schema";
import { addDays, instant, isDate, localDate } from "@lib/time";
import { type Meeting, meetingOn, meetings, overlaps } from "@lib/timetable";
import { UserError } from "@lib/user-error";
import { audit } from "@server/audit";
import { requireClass } from "@server/classes";

export async function classSchedules(classId: string) {
  return db().query.schedules.findMany({
    where: eq(schedules.classId, classId),
    orderBy: [asc(schedules.weekday), asc(schedules.startTime)],
  });
}

export async function meetingsBetween(classIds: string[], first: string, last: string): Promise<Meeting[]> {
  if (!classIds.length) return [];
  const slots = await db().query.schedules.findMany({ where: inArray(schedules.classId, classIds) });
  if (!slots.length) return [];
  const exceptions = await db().query.scheduleExceptions.findMany({
    where: inArray(
      scheduleExceptions.scheduleId,
      slots.map((s) => s.id),
    ),
  });
  return meetings(slots, exceptions, first, last);
}

const clock = z.string("Nhập giờ học").regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Nhập giờ học");
const day = (message: string) => z.string(message).refine(isDate, message);
const room = z
  .string()
  .trim()
  .max(50)
  .optional()
  .transform((r) => r || null);

const newSlot = z
  .object({
    weekday: z.coerce.number().int().min(0).max(6),
    startTime: clock,
    endTime: clock,
    room,
    validFrom: day("Chọn ngày bắt đầu"),
  })
  .refine((s) => s.endTime > s.startTime, "Giờ kết thúc phải sau giờ bắt đầu");

export async function addSlot(user: User, classId: string, input: Record<string, unknown>): Promise<void> {
  const cls = await requireClass(user, classId);
  const parsed = newSlot.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  const slot = { ...parsed.data, classId: cls.id, validTo: cls.semesterEnd };
  if (slot.validFrom > slot.validTo) throw new UserError("Ngày bắt đầu phải trước khi học kỳ kết thúc");
  await db().transaction(async (tx) => {
    // One slot at a time per class, so two can't be checked against each other's absence.
    await tx.select().from(classes).where(eq(classes.id, cls.id)).for("update");
    const existing = await tx.query.schedules.findMany({ where: eq(schedules.classId, cls.id) });
    if (
      existing.some((s) => overlaps(s, { ...slot, startTime: `${slot.startTime}:00`, endTime: `${slot.endTime}:00` }))
    )
      throw new UserError("Trùng giờ với một khung giờ khác của lớp");
    const [added] = await tx.insert(schedules).values(slot).returning();
    await audit(tx, { actor: user, action: "create", entity: "schedule", entityId: added.id, after: slot });
  });
}

/** A slot that already had sessions stops from today on, so their history keeps its place. */
export async function removeSlot(user: User, scheduleId: string): Promise<void> {
  const slot = await db().query.schedules.findFirst({ where: eq(schedules.id, scheduleId) });
  if (!slot) throw new UserError("Không tìm thấy khung giờ");
  await requireClass(user, slot.classId);
  await db().transaction(async (tx) => {
    if (await tx.$count(sessions, eq(sessions.scheduleId, slot.id))) {
      const yesterday = addDays(localDate(new Date()), -1);
      await tx.update(schedules).set({ validTo: yesterday }).where(eq(schedules.id, slot.id));
    } else await tx.delete(schedules).where(eq(schedules.id, slot.id));
    await audit(tx, { actor: user, action: "delete", entity: "schedule", entityId: slot.id });
  });
}

const change = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("regular") }),
  z.object({ kind: z.literal("cancelled") }),
  z
    .object({
      kind: z.literal("moved"),
      newDate: day("Chọn ngày học mới"),
      newStart: clock,
      newEnd: clock,
      newRoom: room,
    })
    .refine((c) => c.newEnd > c.newStart, "Giờ kết thúc phải sau giờ bắt đầu"),
]);

/** Cancel or move one upcoming meeting, or put it back to normal. */
export async function changeMeeting(
  user: User,
  scheduleId: string,
  onDate: string,
  input: Record<string, unknown>,
): Promise<void> {
  const slot = await db().query.schedules.findFirst({ where: eq(schedules.id, scheduleId) });
  if (!slot || !isDate(onDate) || !meetingOn(slot, onDate)) throw new UserError("Không tìm thấy buổi học");
  await requireClass(user, slot.classId);
  const parsed = change.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  if (parsed.data.kind === "moved" && instant(parsed.data.newDate, parsed.data.newStart) <= new Date())
    throw new UserError("Giờ học mới phải ở tương lai");
  await db().transaction(async (tx) => {
    const opened = await tx.$count(
      sessions,
      and(eq(sessions.scheduleId, scheduleId), eq(sessions.occurrenceDate, onDate)),
    );
    if (opened) throw new UserError("Buổi này đã mở điểm danh. Hãy đánh dấu ở trang của buổi học.");
    await tx
      .delete(scheduleExceptions)
      .where(and(eq(scheduleExceptions.scheduleId, scheduleId), eq(scheduleExceptions.onDate, onDate)));
    if (parsed.data.kind !== "regular")
      await tx.insert(scheduleExceptions).values({ ...parsed.data, scheduleId, onDate });
    await audit(tx, {
      actor: user,
      action: "change_meeting",
      entity: "schedule",
      entityId: scheduleId,
      after: { onDate, ...parsed.data },
    });
  });
}
