import Link from "next/link";
import type { Session } from "@db/schema";
import { countStatuses } from "@lib/attendance";
import { SESSION_LABEL } from "@lib/labels";
import { formatClock, formatDay } from "@lib/time";
import type { AttendanceRow } from "@server/sessions";

/** A session in a list, with its numbers. */
export function SessionLine({ session, rows, title }: { session: Session; rows: AttendanceRow[]; title?: string }) {
  const counts = countStatuses(rows.map((r) => r.status));
  const parts = [
    `${counts.present} có mặt`,
    counts.late && `${counts.late} trễ`,
    counts.absent && `${counts.absent} vắng`,
    counts.excused && `${counts.excused} có phép`,
    counts.flagged && `${counts.flagged} chờ duyệt`,
    session.state === "open" && `${counts.pending} chưa điểm danh`,
  ].filter(Boolean);
  return (
    <Link
      href={`/lecturer/sessions/${session.id}`}
      className="flex items-center justify-between gap-3 py-3 hover:bg-accent"
    >
      <span className="min-w-0">
        <span className="block font-medium">{title ?? formatDay(session.startsAt)}</span>
        <span className="block text-sm text-muted-foreground">
          {formatClock(session.startsAt)}
          {session.room && ` · Phòng ${session.room}`}
          {session.state !== "not_held" && session.state !== "unconfirmed" && ` · ${parts.join(", ")}`}
        </span>
      </span>
      <span
        className={`shrink-0 text-sm font-medium ${session.state === "open" ? "text-primary" : "text-muted-foreground"}`}
      >
        {SESSION_LABEL[session.state]}
      </span>
    </Link>
  );
}
