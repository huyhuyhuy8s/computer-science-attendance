/** Dates are "YYYY-MM-DD" and times "HH:MM", local to Vietnam (UTC+7, no daylight saving). */

const TZ = "Asia/Ho_Chi_Minh";
const DAY = 86_400_000;
export const MINUTE = 60_000;

export function instant(date: string, time: string): Date {
  return new Date(`${date}T${time.slice(0, 5)}:00+07:00`);
}

export function localDate(at: Date): string {
  return new Date(at.getTime() + 7 * 60 * MINUTE).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}

/** 0 = Monday ... 6 = Sunday */
export function weekdayOf(date: string): number {
  return (new Date(date).getUTCDay() + 6) % 7;
}

export function isDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && addDays(value, 0) === value;
}

export const WEEKDAYS = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];

const clock = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });

export const formatClock = (at: Date) => clock.format(at);
export const formatDay = (at: Date) => `${WEEKDAYS[weekdayOf(localDate(at))]}, ${day.format(at)}`;
export const formatDateTime = (at: Date) => `${clock.format(at)} ${day.format(at)}`;
/** "2026-12-22" -> "22/12/2026" */
export const formatDate = (date: string) => date.split("-").reverse().join("/");
