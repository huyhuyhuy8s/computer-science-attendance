import type { CheckIn, CorrectedStatus, Session } from "@db/schema";

/** flagged: checked in, waiting for the lecturer. pending: nothing decided yet. */
export type AttendanceStatus = CorrectedStatus | "flagged" | "pending";

/**
 * A student's attendance at one session. Always worked out from what happened, never stored, so
 * approving a flag or adding a correction can't leave an old result behind.
 */
export function attendanceStatus(
  session: Pick<Session, "state" | "onTimeUntil">,
  evidence: {
    correction?: CorrectedStatus;
    checkIn?: Pick<CheckIn, "at" | "state">;
    leaveApproved?: boolean;
  },
): AttendanceStatus {
  const { correction, checkIn, leaveApproved } = evidence;
  if (correction) return correction;
  if (checkIn?.state === "flagged") return "flagged";
  // Someone with leave who came anyway was there.
  if (checkIn && checkIn.state !== "rejected") return checkIn.at <= session.onTimeUntil ? "present" : "late";
  if (leaveApproved) return "excused";
  return session.state === "closed" ? "absent" : "pending";
}

/** Share of sessions attended (present or late); excused and undecided ones don't count. */
export function attendanceRate(statuses: AttendanceStatus[]): number | null {
  const attended = statuses.filter((s) => s === "present" || s === "late").length;
  const total = attended + statuses.filter((s) => s === "absent").length;
  return total ? attended / total : null;
}

export function countStatuses(statuses: AttendanceStatus[]): Record<AttendanceStatus, number> {
  const counts = { present: 0, late: 0, absent: 0, excused: 0, flagged: 0, pending: 0 };
  for (const s of statuses) counts[s]++;
  return counts;
}
