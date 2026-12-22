import type { Metadata } from "next";
import { AutoRefresh } from "@components/auto-refresh";
import { CheckInCard } from "@components/check-in-card";
import { LinkButton } from "@components/link-button";
import { Nothing, Section } from "@components/section";
import { StatusBadge } from "@components/status-badge";
import { attendanceRate, countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { formatClock, formatDay } from "@lib/time";
import { studentHistory, studentHome } from "@server/student-home";

export const metadata: Metadata = { title: "Trang chính" };

/** Phones get the check-in card alone; larger screens add the overview. */
export default async function StudentHome() {
  const student = await requireRole("student");
  const [home, history] = await Promise.all([studentHome(student), studentHistory(student)]);
  const statuses = history.map((h) => h.row.status);
  const counts = countStatuses(statuses);
  const rate = attendanceRate(statuses);
  return (
    <>
      <AutoRefresh seconds={20} />
      <CheckInCard home={home} now={new Date()} />
      <div className="space-y-8 max-md:hidden">
        <dl className="grid grid-cols-4 divide-x border-y py-4">
          {[
            ["Chuyên cần", rate === null ? "–" : `${Math.round(rate * 100)}%`],
            ["Có mặt", counts.present],
            ["Đi trễ", counts.late],
            ["Vắng", counts.absent],
          ].map(([label, value]) => (
            <div key={label} className="px-4 first:pl-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-8 lg:grid-cols-2">
          <Section
            title="Sắp tới"
            action={
              <LinkButton href="/student/leave" size="sm" variant="outline">
                Xin nghỉ
              </LinkButton>
            }
          >
            {home.upcoming.length ? (
              <ul className="divide-y border-y">
                {home.upcoming.slice(0, 5).map(({ cls, meeting }) => (
                  <li key={meeting.scheduleId + meeting.onDate} className="py-3">
                    <p className="font-medium">{cls.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDay(meeting.startsAt)}, {formatClock(meeting.startsAt)}–{formatClock(meeting.endsAt)}
                      {meeting.room && ` · Phòng ${meeting.room}`}
                      {meeting.change === "moved" && " · Đã dời lịch"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <Nothing>Không có buổi học nào trong hai tuần tới.</Nothing>
            )}
          </Section>
          <Section
            title="Gần đây"
            action={
              <LinkButton href="/student/history" size="sm" variant="outline">
                Xem tất cả
              </LinkButton>
            }
          >
            {history.length ? (
              <ul className="divide-y border-y">
                {history.slice(0, 5).map(({ cls, session, row }) => (
                  <li key={session.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">{cls.name}</p>
                      <p className="text-sm text-muted-foreground">{formatDay(session.startsAt)}</p>
                    </div>
                    <StatusBadge status={row.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <Nothing>Kết quả sẽ hiện ở đây sau buổi học đầu tiên.</Nothing>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
