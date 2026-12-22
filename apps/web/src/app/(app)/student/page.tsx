import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@components/auto-refresh";
import { CheckInCard } from "@components/check-in-card";
import { LinkButton } from "@components/link-button";
import { Nothing, Section } from "@components/section";
import { StatusMark } from "@components/status-badge";
import { attendanceRate, countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { STATUS_LABEL } from "@lib/labels";
import { formatClock, formatDay } from "@lib/time";
import { studentHistory, studentHome } from "@server/student-home";

export const metadata: Metadata = { title: "Hôm nay" };

export default async function StudentHome() {
  const student = await requireRole("student");
  const [home, history] = await Promise.all([studentHome(student), studentHistory(student)]);
  const byClass = Map.groupBy(history, (h) => h.cls.id);
  return (
    <>
      <AutoRefresh seconds={20} />
      <CheckInCard home={home} now={new Date()} />
      <div className="grid gap-8 lg:grid-cols-2">
        <Section
          title="Chuyên cần"
          action={
            history.length > 0 && (
              <LinkButton href="/student/history" variant="ghost" size="lg" className="text-primary">
                Xem từng buổi
              </LinkButton>
            )
          }
        >
          {history.length ? (
            <ul className="space-y-3">
              {[...byClass.values()].map((list) => {
                const statuses = list.map((h) => h.row.status);
                const rate = attendanceRate(statuses);
                const counts = countStatuses(statuses);
                return (
                  <li key={list[0].cls.id}>
                    <Link
                      href="/student/history"
                      className="block space-y-3 rounded-2xl bg-card p-4 hover:bg-secondary"
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="font-medium">{list[0].cls.name}</span>
                        <span className="text-xl font-semibold tabular-nums">
                          {rate === null ? "–" : `${Math.round(rate * 100)}%`}
                        </span>
                      </span>
                      <span className="flex flex-wrap gap-1">
                        {list.toReversed().map(({ session, row }) => (
                          <StatusMark
                            key={session.id}
                            status={row.status}
                            label={`${formatDay(session.startsAt)}: ${STATUS_LABEL[row.status]}`}
                          />
                        ))}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {counts.absent ? `Vắng ${counts.absent} buổi` : "Chưa vắng buổi nào"}
                        {counts.late > 0 && `, đi trễ ${counts.late} buổi`}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Nothing>Kết quả sẽ hiện ở đây sau buổi học đầu tiên.</Nothing>
          )}
        </Section>
        <Section
          title="Sắp tới"
          action={
            <LinkButton href="/student/leave" variant="ghost" size="lg" className="text-primary">
              Xin nghỉ
            </LinkButton>
          }
        >
          {home.upcoming.length ? (
            <ul className="space-y-1">
              {home.upcoming.slice(0, 4).map(({ cls, meeting }) => {
                const [weekday, date] = formatDay(meeting.startsAt).split(", ");
                return (
                  <li key={meeting.scheduleId + meeting.onDate} className="flex items-center gap-4 py-2">
                    <span className="w-16 shrink-0 rounded-lg bg-card py-2 text-center leading-tight">
                      <span className="block font-semibold tabular-nums">{date.slice(0, 5)}</span>
                      <span className="block text-xs text-muted-foreground">{weekday}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium">{cls.name}</span>
                      <span className="block text-sm text-muted-foreground">
                        {formatClock(meeting.startsAt)}–{formatClock(meeting.endsAt)}
                        {meeting.room && `, phòng ${meeting.room}`}
                        {meeting.change === "moved" && ", đã dời lịch"}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Nothing>Không có buổi học nào trong hai tuần tới.</Nothing>
          )}
        </Section>
      </div>
    </>
  );
}
