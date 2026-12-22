import type { Session } from "@db/schema";
import { formatClock } from "@lib/time";
import { arrivalBins, windowOf } from "@lib/window";

/** The dark panel for what is happening now. Edge to edge on phones. */
export function Stage({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section
      className={`bg-stage p-5 text-stage-foreground max-sm:-mx-4 max-sm:-mt-6 max-sm:rounded-b-3xl sm:rounded-3xl sm:p-8 ${className}`}
    >
      {children}
    </section>
  );
}

export const ON_STAGE = {
  primary: "bg-signal text-signal-foreground hover:bg-signal/85 focus-visible:ring-white",
  quiet:
    "border border-stage-muted/60 bg-transparent text-stage-foreground hover:bg-white/10 hover:text-stage-foreground focus-visible:ring-white",
};

type Times = Pick<Session, "scheduleId" | "startsAt" | "onTimeUntil" | "closesAt">;

/**
 * The check-in window as a timeline: on time, then late, then closed, with a marker for now.
 * With arrivals, a column per few minutes shows when people came.
 */
export function CheckInWindow({ session, now, arrivals }: { session: Times; now: Date; arrivals?: Date[] }) {
  const { opensAt, at } = windowOf(session, arrivals);
  const bins = arrivals && arrivalBins(session, arrivals);
  const top = Math.max(1, ...(bins ?? []).map((b) => b.count));
  const late = at(session.onTimeUntil);
  const nowAt = at(now);
  const marks = [
    { at: 0, time: opensAt, label: "Mở" },
    { at: late, time: session.onTimeUntil, label: "Tính trễ" },
    { at: 100, time: session.closesAt, label: "Đóng" },
  ].filter((m, i, all) => i === 0 || i === all.length - 1 || (m.at > 18 && m.at < 82));
  return (
    <div>
      {bins && (
        <figure className="flex h-16 items-end gap-0.5 sm:h-20">
          <figcaption className="sr-only">
            Số lượt điểm danh theo thời gian:{" "}
            {bins
              .filter((b) => b.count)
              .map((b) => `${formatClock(b.from)} ${b.count}`)
              .join(", ")}
          </figcaption>
          {bins.map((b) => (
            <div
              key={b.from.getTime()}
              className={`min-w-0 flex-1 rounded-t-sm ${b.late ? "bg-stage-late" : "bg-signal"}`}
              style={{ height: `${(b.count / top) * 100}%` }}
            />
          ))}
        </figure>
      )}
      <div className="relative h-2 rounded-full bg-stage-line" aria-hidden>
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-signal"
          style={{ width: `${Math.min(nowAt, late)}%` }}
        />
        {nowAt > late && (
          <div
            className="absolute inset-y-0 rounded-r-full bg-stage-late"
            style={{ left: `${late}%`, width: `${nowAt - late}%` }}
          />
        )}
        {nowAt > 0 && nowAt < 100 && (
          <div
            className="absolute -top-1 -bottom-1 w-1 -translate-x-1/2 rounded-full bg-white"
            style={{ left: `${nowAt}%` }}
          />
        )}
      </div>
      <div className="relative mt-2 h-10 text-xs text-stage-muted">
        {marks.map((m) => (
          <p
            key={m.label}
            className={`absolute whitespace-nowrap ${m.at === 0 ? "" : m.at === 100 ? "right-0 text-right" : "-translate-x-1/2 text-center"}`}
            style={m.at > 0 && m.at < 100 ? { left: `${m.at}%` } : undefined}
          >
            <span className="block text-sm font-medium text-stage-foreground tabular-nums">{formatClock(m.time)}</span>
            {m.label}
          </p>
        ))}
      </div>
    </div>
  );
}
