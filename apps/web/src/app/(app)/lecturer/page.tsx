import type { Metadata } from "next";
import Link from "next/link";
import { openSessionAction } from "@app/(app)/lecturer/actions";
import { ActionButton } from "@components/action-form";
import { AutoRefresh } from "@components/auto-refresh";
import { LinkButton } from "@components/link-button";
import { NewClass } from "@components/new-class";
import { ReviewList } from "@components/review-list";
import { Nothing, PageTitle } from "@components/section";
import { countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { addDays, formatClock, formatDay, localDate } from "@lib/time";
import { attendance, currentSessions } from "@server/sessions";
import { taughtClasses } from "@server/classes";
import { needsReview, reviewCount } from "@server/requests";
import { meetingsBetween } from "@server/timetable";

export const metadata: Metadata = { title: "Lớp học" };

export default async function LecturerHome() {
  const user = await requireRole("lecturer", "admin");
  const classes = await taughtClasses(user);
  const ids = classes.map(({ cls }) => cls.id);
  const now = new Date();
  const today = localDate(now);
  const [sessions, meetings, review] = await Promise.all([
    currentSessions(ids),
    meetingsBetween(ids, today, addDays(today, 28)),
    needsReview(user),
  ]);
  const open = sessions.filter((s) => s.state === "open");
  const rows = await attendance(open);
  const isOpen = (id: string) => Number(open.some((s) => s.classId === id));
  const sorted = classes.toSorted((a, b) => isOpen(b.cls.id) - isOpen(a.cls.id));
  const waiting = reviewCount(review) > 0;
  return (
    <>
      <AutoRefresh seconds={15} />
      <PageTitle title="Lớp học">
        <NewClass />
      </PageTitle>
      <div className={waiting ? "grid items-start gap-8 lg:grid-cols-2 lg:gap-10" : ""}>
        {!classes.length && <Nothing>Chưa có lớp nào.</Nothing>}
        <ul className={`grid gap-4 ${waiting ? "" : "md:grid-cols-2"}`}>
          {sorted.map(({ cls, students }) => {
            const session = open.find((s) => s.classId === cls.id);
            const all = (session && rows.get(session.id)) ?? [];
            const { present, late, flagged } = countStatuses(all.map((r) => r.status));
            const next = meetings.find((m) => m.classId === cls.id && m.change !== "cancelled" && m.startsAt > now);
            const over = cls.semesterEnd < today;
            return (
              <li key={cls.id} className="flex flex-col justify-between gap-4 rounded-2xl border p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold break-words">
                      <Link href={`/lecturer/classes/${cls.id}`} className="underline-offset-4 hover:underline">
                        {cls.name}
                      </Link>
                    </h2>
                    <p className="text-muted-foreground">
                      {students} sinh viên
                      {next && `. Buổi tới: ${formatDay(next.startsAt)}, ${formatClock(next.startsAt)}`}
                      {over && ". Đã kết thúc"}
                      {!next && !over && ". Chưa có lịch sắp tới"}
                    </p>
                  </div>
                  {session && (
                    <p className="shrink-0 text-end">
                      <span className="block text-2xl font-semibold tabular-nums">
                        {present + late + flagged}/{all.length}
                      </span>
                      <span className="text-sm text-muted-foreground">đã điểm danh</span>
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-3">
                  {session ? (
                    <LinkButton href={`/lecturer/sessions/${session.id}`} size="lg" className="min-h-11">
                      Xem điểm danh
                    </LinkButton>
                  ) : (
                    !over && (
                      <ActionButton
                        className="min-h-11"
                        action={openSessionAction.bind(null, cls.id)}
                        confirm={`Mở điểm danh ngay bây giờ cho lớp ${cls.name}?`}
                      >
                        Mở điểm danh
                      </ActionButton>
                    )
                  )}
                  {!next && !over && (
                    <LinkButton
                      href={`/lecturer/classes/${cls.id}?tab=timetable`}
                      size="lg"
                      variant="outline"
                      className="min-h-11"
                    >
                      Thêm lịch học
                    </LinkButton>
                  )}
                  <LinkButton
                    href={`/lecturer/classes/${cls.id}`}
                    size="lg"
                    variant="outline"
                    className="min-h-11"
                    aria-label={`Sổ điểm danh ${cls.name}`}
                  >
                    Sổ điểm danh
                  </LinkButton>
                </div>
              </li>
            );
          })}
        </ul>
        <ReviewList review={review} />
      </div>
    </>
  );
}
