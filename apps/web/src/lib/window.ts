import type { Session } from "@db/schema";
import { MINUTE } from "@lib/time";

type Times = Pick<Session, "scheduleId" | "startsAt" | "onTimeUntil" | "closesAt">;

/** Where a moment falls in the check-in window, 0 to 100. Sessions opened by hand open at their start. */
export function windowOf(session: Times, arrivals: Date[] = []) {
  const planned = session.startsAt.getTime() - (session.scheduleId ? 30 * MINUTE : 0);
  const from = Math.min(planned, ...arrivals.map((a) => a.getTime()));
  const length = Math.max(MINUTE, session.closesAt.getTime() - from);
  return {
    opensAt: new Date(from),
    at: (t: Date) => Math.min(100, Math.max(0, ((t.getTime() - from) / length) * 100)),
  };
}

const BINS = 30;

export function arrivalBins(session: Times, arrivals: Date[]): { from: Date; count: number; late: boolean }[] {
  const { opensAt, at } = windowOf(session, arrivals);
  const width = (session.closesAt.getTime() - opensAt.getTime()) / BINS;
  const counts = Array.from({ length: BINS }, () => 0);
  for (const a of arrivals) counts[Math.min(BINS - 1, Math.floor((at(a) / 100) * BINS))]++;
  return counts.map((count, i) => {
    const from = new Date(opensAt.getTime() + i * width);
    return { from, count, late: from >= session.onTimeUntil };
  });
}
