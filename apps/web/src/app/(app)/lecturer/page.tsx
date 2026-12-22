import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@components/auto-refresh";
import { LinkButton } from "@components/link-button";
import { Nothing, PageTitle, Section } from "@components/section";
import { SessionLine } from "@components/session-line";
import { requireRole } from "@lib/current-user";
import { formatClock, localDate } from "@lib/time";
import { taughtClasses } from "@server/classes";
import { needsReview, reviewCount } from "@server/requests";
import { attendance, currentSessions } from "@server/sessions";
import { meetingsBetween } from "@server/timetable";

export const metadata: Metadata = { title: "Lớp học" };

export default async function LecturerHome() {
  const user = await requireRole("lecturer", "admin");
  const classes = await taughtClasses(user);
  const names = new Map(classes.map(({ cls }) => [cls.id, cls.name]));
  const today = localDate(new Date());
  const [sessions, meetings, review] = await Promise.all([
    currentSessions([...names.keys()]),
    meetingsBetween([...names.keys()], today, today),
    needsReview(user),
  ]);
  const rows = await attendance(sessions);
  const opened = new Set(sessions.map((s) => `${s.scheduleId} ${s.occurrenceDate}`));
  const later = meetings.filter((m) => m.change !== "cancelled" && !opened.has(`${m.scheduleId} ${m.onDate}`));
  const waiting = reviewCount(review);
  return (
    <>
      <AutoRefresh seconds={15} />
      <PageTitle title="Lớp học">
        <LinkButton href="/lecturer/classes/new">Tạo lớp</LinkButton>
      </PageTitle>
      {waiting > 0 && (
        <Link
          href="/lecturer/review"
          className="flex items-center justify-between gap-3 rounded-lg bg-accent px-4 py-3 font-medium"
        >
          {waiting} việc đang chờ bạn duyệt
          <span className="text-sm text-primary">Xem</span>
        </Link>
      )}
      <Section title="Hôm nay">
        {sessions.length + later.length ? (
          <ul className="divide-y border-y">
            {sessions.map((s) => (
              <li key={s.id}>
                <SessionLine session={s} rows={rows.get(s.id) ?? []} title={names.get(s.classId)} />
              </li>
            ))}
            {later.map((m) => (
              <li key={m.scheduleId + m.onDate} className="py-3">
                <p className="font-medium">{names.get(m.classId)}</p>
                <p className="text-sm text-muted-foreground">
                  {formatClock(m.startsAt)}–{formatClock(m.endsAt)}
                  {m.room && ` · Phòng ${m.room}`} · Tự mở điểm danh trước giờ học 30 phút
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <Nothing>Hôm nay không có buổi học nào.</Nothing>
        )}
      </Section>
      <Section title="Tất cả lớp">
        {classes.length ? (
          <ul className="divide-y border-y">
            {classes.map(({ cls, students }) => (
              <li key={cls.id}>
                <Link href={`/lecturer/classes/${cls.id}`} className="block py-3 hover:bg-accent">
                  <span className="block font-medium">{cls.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {cls.courseCode} · {cls.semester} · {students} sinh viên
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Nothing>Chưa có lớp nào. Hãy tạo lớp từ file Excel của phòng đào tạo.</Nothing>
        )}
      </Section>
    </>
  );
}
