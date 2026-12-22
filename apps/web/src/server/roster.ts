import { asc, eq } from "drizzle-orm";
import { db } from "@db";
import { enrollments, users } from "@db/schema";

export async function rosterOf(classId: string) {
  return db()
    .select({ id: users.id, name: users.name, studentCode: users.studentCode })
    .from(enrollments)
    .innerJoin(users, eq(users.id, enrollments.studentId))
    .where(eq(enrollments.classId, classId))
    .orderBy(asc(users.studentCode));
}
