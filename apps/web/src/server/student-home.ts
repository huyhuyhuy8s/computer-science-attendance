import type { Class, Session, User } from "@db/schema";
import { addDays, localDate, MINUTE } from "@lib/time";
import type { Meeting } from "@lib/timetable";
import { studentClasses } from "@server/classes";
import { faceScanOf } from "@server/faces";
import { attendance, type AttendanceRow, classSessions, currentSessions, OPENS_EARLY } from "@server/sessions";
import { meetingsBetween } from "@server/timetable";

export type Current = { cls: Class; session: Session; row: AttendanceRow };
export type Upcoming = { cls: Class; meeting: Meeting; opensAt: Date };

/** What the student should do now: the open session if there is one, else the next meeting. */
export async function studentHome(student: User, now = new Date()) {
  const classes = await studentClasses(student.id);
  const byId = new Map(classes.map((c) => [c.id, c]));
  const [scan, sessions, meetings] = await Promise.all([
    faceScanOf(student.id),
    currentSessions([...byId.keys()], now),
    meetingsBetween([...byId.keys()], localDate(now), addDays(localDate(now), 14)),
  ]);
  const rows = await attendance(sessions, student.id);
  const open = sessions
    .filter((s) => s.state === "open")
    .flatMap((session): Current[] => {
      const row = rows.get(session.id)?.[0];
      return row ? [{ cls: byId.get(session.classId)!, session, row }] : [];
    });
  // One that still needs a check-in comes before one that is done.
  const current = open.find((o) => !o.row.checkIn) ?? open[0] ?? null;
  const upcoming: Upcoming[] = meetings
    .filter((m) => m.change !== "cancelled" && m.startsAt.getTime() - OPENS_EARLY > now.getTime() - MINUTE)
    .map((meeting) => ({
      cls: byId.get(meeting.classId)!,
      meeting,
      opensAt: new Date(meeting.startsAt.getTime() - OPENS_EARLY),
    }));
  return { classes, scanned: Boolean(scan), current, upcoming };
}

export type HistoryEntry = { cls: Class; session: Session; row: AttendanceRow };

/** Sessions that are over, and open ones the student already checked in to. Newest first. */
export async function studentHistory(student: User): Promise<HistoryEntry[]> {
  const classes = await studentClasses(student.id);
  const lists = await Promise.all(classes.map((c) => classSessions(c.id)));
  const rows = await attendance(lists.flat(), student.id);
  return classes
    .flatMap((cls, i) =>
      lists[i].flatMap((session): HistoryEntry[] => {
        const row = rows.get(session.id)?.[0];
        const over = session.state === "closed" || (session.state === "open" && row?.checkIn);
        return row && over ? [{ cls, session, row }] : [];
      }),
    )
    .toSorted((a, b) => b.session.startsAt.getTime() - a.session.startsAt.getTime());
}
