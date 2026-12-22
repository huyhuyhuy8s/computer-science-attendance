import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { AutoRefresh } from "@components/auto-refresh";
import { LinkButton } from "@components/link-button";
import { PageTitle, Section } from "@components/section";
import { SessionLine } from "@components/session-line";
import { CheckInWindow, ON_STAGE, Stage } from "@components/stage";
import { attendanceRate, countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { addDays, formatClock, formatDay, localDate } from "@lib/time";
import { classSessions, currentSessions, attendance } from "@server/sessions";
import { taughtClasses } from "@server/classes";
import { needsReview } from "@server/requests";
import { meetingsBetween } from "@server/timetable";

export const metadata: Metadata = { title: "Lớp học" };

const TREND = 8;

export default async function LecturerHome() {
  const user = await requireRole("lecturer", "admin");
  const classes = await taughtClasses(user);
  const names = new Map(classes.map(({ cls }) => [cls.id, cls.name]));
  const now = new Date();
  const today = localDate(now);
  const ids = [...names.keys()];
  const [sessions, meetings, review, histories] = await Promise.all([
    currentSessions(ids),
    meetingsBetween(ids, today, addDays(today, 7)),
    needsReview(user),
    Promise.all(ids.map((id) => classSessions(id))),
  ]);
  const past = histories.map((h) =>
    h
      .filter((s) => s.state === "closed")
      .slice(0, TREND)
      .toReversed(),
  );
  const rows = await attendance([...sessions, ...past.flat()]);
  const open = sessions.filter((s) => s.state === "open");
  const over = sessions.filter((s) => s.state !== "open");
  const next = meetings.find((m) => m.change !== "cancelled" && m.startsAt > now);
  const waiting = [
    { count: review.flagged.length, label: "lượt điểm danh đáng ngờ" },
    { count: review.leave.length, label: "đơn xin nghỉ" },
    { count: review.appeals.length, label: "khiếu nại" },
    { count: review.joins.length, label: "yêu cầu vào lớp" },
    { count: review.scans.length, label: "khuôn mặt mới quét" },
    { count: review.unconfirmed.length, label: "buổi học cần xác nhận" },
  ].filter((w) => w.count > 0);
  return (
    <>
      <AutoRefresh seconds={15} />
      {open.map((s) => {
        const all = rows.get(s.id) ?? [];
        const counts = countStatuses(all.map((r) => r.status));
        return (
          <Stage key={s.id}>
            <div className="grid items-end gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:gap-12">
              <div className="space-y-4">
                <div>
                  <p className="text-stage-muted">Đang điểm danh{s.room && `, phòng ${s.room}`}</p>
                  <h1 className="text-2xl font-semibold text-balance">{names.get(s.classId)}</h1>
                </div>
                <p className="text-5xl font-semibold tracking-tight tabular-nums">
                  {counts.present + counts.late + counts.flagged}
                  <span className="text-2xl font-normal text-stage-muted"> / {all.length}</span>
                </p>
                <LinkButton
                  href={`/lecturer/sessions/${s.id}`}
                  size="lg"
                  className={`h-12 px-6 text-base ${ON_STAGE.primary}`}
                >
                  Xem lớp
                </LinkButton>
              </div>
              <CheckInWindow
                session={s}
                now={now}
                arrivals={all.flatMap((r) => (r.checkIn && r.checkIn.state !== "rejected" ? [r.checkIn.at] : []))}
              />
            </div>
          </Stage>
        );
      })}
      {!open.length && next && (
        <Stage>
          <p className="text-stage-muted">Buổi học tiếp theo</p>
          <h1 className="text-2xl font-semibold text-balance">{names.get(next.classId)}</h1>
          <p className="mt-1 text-lg">
            {formatDay(next.startsAt)}, {formatClock(next.startsAt)}
            {next.room && `, phòng ${next.room}`}
          </p>
          <p className="mt-3 text-stage-muted">Điểm danh tự mở trước giờ học 30 phút.</p>
        </Stage>
      )}
      {waiting.length > 0 && (
        <Link
          href="/lecturer/review"
          className="flex min-h-14 items-center justify-between gap-3 rounded-xl bg-review/10 px-4 py-3 hover:bg-review/15"
        >
          <span>
            <span className="font-semibold">Cần duyệt: </span>
            {waiting.map((w) => `${w.count} ${w.label}`).join(", ")}
          </span>
          <ChevronRightIcon className="size-5 shrink-0" aria-hidden />
        </Link>
      )}
      <section className="space-y-4">
        <PageTitle title="Lớp của bạn" level={2}>
          <LinkButton href="/lecturer/classes/new" variant="outline" size="lg">
            Tạo lớp
          </LinkButton>
        </PageTitle>
        {classes.length ? (
          <ul className="grid gap-4 sm:grid-cols-2">
            {classes.map(({ cls, students }, i) => {
              const rates = past[i].map((s) => ({
                s,
                rate: attendanceRate((rows.get(s.id) ?? []).map((r) => r.status)) ?? 0,
              }));
              const average = rates.length ? rates.reduce((sum, r) => sum + r.rate, 0) / rates.length : null;
              const coming = meetings.find((m) => m.classId === cls.id && m.change !== "cancelled" && m.startsAt > now);
              return (
                <li key={cls.id}>
                  <Link
                    href={`/lecturer/classes/${cls.id}`}
                    className="flex h-full flex-col justify-between gap-6 rounded-2xl bg-card p-5 hover:bg-secondary"
                  >
                    <span>
                      <span className="block text-lg font-semibold">{cls.name}</span>
                      <span className="block text-muted-foreground">
                        {cls.courseCode}, {students} sinh viên
                      </span>
                    </span>
                    {average !== null && (
                      <span className="flex items-end justify-between gap-4">
                        <span>
                          <span className="block text-2xl font-semibold tabular-nums">
                            {Math.round(average * 100)}%
                          </span>
                          <span className="block text-sm text-muted-foreground">
                            đi học, {rates.length} buổi gần nhất
                          </span>
                        </span>
                        <span className="flex h-10 items-end gap-1" aria-hidden>
                          {rates.map(({ s, rate }) => (
                            <span
                              key={s.id}
                              className="w-2.5 rounded-t-sm bg-primary"
                              style={{ height: `${rate * 100}%` }}
                            />
                          ))}
                        </span>
                      </span>
                    )}
                    <span className="text-sm">
                      {coming
                        ? `Buổi tới: ${formatDay(coming.startsAt)}, ${formatClock(coming.startsAt)}`
                        : "Chưa có buổi nào trong 7 ngày tới"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="space-y-3 rounded-2xl bg-card p-6">
            <p className="font-medium">Chưa có lớp nào</p>
            <p className="text-muted-foreground">Chọn file Excel của phòng đào tạo, danh sách lớp được đọc tự động.</p>
            <LinkButton href="/lecturer/classes/new" size="lg">
              Tạo lớp
            </LinkButton>
          </div>
        )}
      </section>
      {over.length > 0 && (
        <Section title="Đã học hôm nay">
          <ul className="divide-y border-y">
            {over.map((s) => (
              <li key={s.id}>
                <SessionLine session={s} rows={rows.get(s.id) ?? []} title={names.get(s.classId)} />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
