import type { Schedule, ScheduleException } from "@db/schema";
import { addDays, instant, localDate, weekdayOf } from "@lib/time";

/** Weekly timetable -> the meetings in a range (ADR 0004). Pure. */

type Slot = Pick<Schedule, "id" | "classId" | "weekday" | "startTime" | "endTime" | "room" | "validFrom" | "validTo">;
type Exception = Omit<ScheduleException, "id">;

export type Meeting = {
  scheduleId: string;
  classId: string;
  /** The regular date: names the meeting even when it is moved. */
  onDate: string;
  startsAt: Date;
  endsAt: Date;
  room: string | null;
  change: "cancelled" | "moved" | null;
};

export function meetingOn(slot: Slot, onDate: string, exception?: Exception): Meeting | null {
  if (weekdayOf(onDate) !== slot.weekday || onDate < slot.validFrom || onDate > slot.validTo) return null;
  const moved = exception?.kind === "moved" ? exception : undefined;
  const held = moved?.newDate ?? onDate;
  return {
    scheduleId: slot.id,
    classId: slot.classId,
    onDate,
    startsAt: instant(held, moved?.newStart ?? slot.startTime),
    endsAt: instant(held, moved?.newEnd ?? slot.endTime),
    room: moved?.newRoom ?? slot.room,
    change: exception?.kind ?? null,
  };
}

/** Meetings held on local dates first..last, by start time. Cancelled ones keep their place. */
export function meetings(slots: Slot[], exceptions: Exception[], first: string, last: string): Meeting[] {
  const out: Meeting[] = [];
  for (const slot of slots) {
    const own = new Map(exceptions.filter((e) => e.scheduleId === slot.id).map((e) => [e.onDate, e]));
    // Regular dates in range, plus those outside it whose meeting may have moved into it.
    const dates = new Set(own.keys());
    const from = first > slot.validFrom ? first : slot.validFrom;
    const to = last < slot.validTo ? last : slot.validTo;
    for (let d = addDays(from, (slot.weekday - weekdayOf(from) + 7) % 7); d <= to; d = addDays(d, 7)) dates.add(d);
    for (const date of dates) {
      const meeting = meetingOn(slot, date, own.get(date));
      if (!meeting) continue;
      const held = localDate(meeting.startsAt);
      if (held >= first && held <= last) out.push(meeting);
    }
  }
  return out.toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

export function overlaps(a: Omit<Slot, "id">, b: Omit<Slot, "id">): boolean {
  return (
    a.weekday === b.weekday &&
    a.startTime < b.endTime &&
    b.startTime < a.endTime &&
    a.validFrom <= b.validTo &&
    b.validFrom <= a.validTo
  );
}
