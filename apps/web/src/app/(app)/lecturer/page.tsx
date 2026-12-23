import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { AutoRefresh } from "@components/auto-refresh";
import { NewClass } from "@components/new-class";
import { ReviewList } from "@components/review-list";
import { Nothing, PageTitle } from "@components/section";
import { countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { addDays, formatClock, formatDay, localDate } from "@lib/time";
import { attendance, currentSessions } from "@server/sessions";
import { taughtClasses } from "@server/classes";
import { needsReview } from "@server/requests";
import { meetingsBetween } from "@server/timetable";

export const metadata: Metadata = { title: "Lớp học" };

const ROW = "flex min-h-16 items-center justify-between gap-4 rounded-xl px-4 py-3";

export default async function LecturerHome() {
  const user = await requireRole("lecturer", "admin");
  const classes = await taughtClasses(user);
  const ids = classes.map(({ cls }) => cls.id);
  const now = new Date();
  const today = localDate(now);
  const [sessions, meetings, review] = await Promise.all([
    currentSessions(ids),
    meetingsBetween(ids, today, addDays(today, 7)),
    needsReview(user),
  ]);
  const open = sessions.filter((s) => s.state === "open");
  const rows = await attendance(open);
  return (
    <>
      <AutoRefresh seconds={15} />
      <PageTitle title="Lớp học">
        <NewClass />
      </PageTitle>
      {!classes.length && <Nothing>Chưa có lớp nào.</Nothing>}
      <ul className="space-y-3">
        {classes.map(({ cls }) => {
          const session = open.find((s) => s.classId === cls.id);
          if (session) {
            const all = rows.get(session.id) ?? [];
            const { present, late, flagged } = countStatuses(all.map((r) => r.status));
            return (
              <li key={cls.id}>
                <Link
                  href={`/lecturer/sessions/${session.id}`}
                  className={`${ROW} bg-primary text-primary-foreground hover:bg-primary/90`}
                >
                  <span>
                    <span className="block text-lg font-semibold">{cls.name}</span>
                    Đang điểm danh
                  </span>
                  <span className="shrink-0 text-2xl font-semibold tabular-nums">
                    {present + late + flagged}/{all.length}
                  </span>
                </Link>
              </li>
            );
          }
          const next = meetings.find((m) => m.classId === cls.id && m.change !== "cancelled" && m.startsAt > now);
          return (
            <li key={cls.id}>
              <Link href={`/lecturer/classes/${cls.id}`} className={`${ROW} border hover:bg-accent`}>
                <span>
                  <span className="block text-lg font-medium">{cls.name}</span>
                  {next && (
                    <span className="text-muted-foreground">
                      {formatDay(next.startsAt)}, {formatClock(next.startsAt)}
                    </span>
                  )}
                </span>
                <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
      <ReviewList review={review} />
    </>
  );
}
