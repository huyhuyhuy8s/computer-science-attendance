import { Field, FieldLabel } from "@cone-labs/design/field";
import { Textarea } from "@cone-labs/design/textarea";
import type { Metadata } from "next";
import { appealAction } from "@app/(app)/student/actions";
import { FormDialog } from "@components/action-form";
import { Nothing, PageTitle } from "@components/section";
import { StatusMark } from "@components/status-badge";
import { attendanceRate, countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { FLAG_LABEL, REQUEST_LABEL, STATUS_LABEL } from "@lib/labels";
import { formatClock, formatDay } from "@lib/time";
import { myAppeals } from "@server/requests";
import { studentHistory } from "@server/student-home";

export const metadata: Metadata = { title: "Lịch sử điểm danh" };

export default async function HistoryPage() {
  const student = await requireRole("student");
  const [history, appeals] = await Promise.all([studentHistory(student), myAppeals(student.id)]);
  const latestAppeal = new Map(appeals.map((a) => [a.sessionId, a]));
  const byClass = Map.groupBy(history, (h) => h.cls.id);
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageTitle title="Lịch sử điểm danh" />
      {!history.length && <Nothing>Kết quả sẽ hiện ở đây sau buổi học đầu tiên.</Nothing>}
      {[...byClass.values()].map((list) => {
        const { cls } = list[0];
        const statuses = list.map((h) => h.row.status);
        const counts = countStatuses(statuses);
        const rate = attendanceRate(statuses);
        return (
          <section key={cls.id} className="space-y-4" aria-labelledby={`class-${cls.id}`}>
            <div className="flex items-end justify-between gap-4 rounded-2xl bg-card p-4">
              <div className="min-w-0">
                <h2 id={`class-${cls.id}`} className="text-lg font-semibold text-balance">
                  {cls.name}
                </h2>
                <p className="text-muted-foreground">
                  {counts.present} có mặt, {counts.late} đi trễ, {counts.absent} vắng
                  {counts.excused > 0 && `, ${counts.excused} có phép`}
                </p>
              </div>
              {rate !== null && (
                <p className="text-3xl font-semibold tabular-nums">
                  {Math.round(rate * 100)}%<span className="sr-only"> chuyên cần</span>
                </p>
              )}
            </div>
            <ul>
              {list.map(({ session, row }) => {
                const appeal = latestAppeal.get(session.id);
                const canAppeal =
                  session.state === "closed" && row.status !== "present" && appeal?.status !== "pending";
                return (
                  <li key={session.id} className="flex items-start gap-3 border-b py-3 last:border-0">
                    <StatusMark status={row.status} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="flex flex-wrap justify-between gap-x-3">
                        <span className="font-medium">{formatDay(session.startsAt)}</span>
                        <span className="text-muted-foreground tabular-nums">
                          {STATUS_LABEL[row.status]}
                          {row.checkIn && ` lúc ${formatClock(row.checkIn.at)}`}
                        </span>
                      </p>
                      {row.status === "flagged" && row.checkIn && (
                        <p className="text-sm">
                          Giảng viên sẽ xem lại: {row.checkIn.flags.map((f) => FLAG_LABEL[f].toLowerCase()).join(", ")}
                        </p>
                      )}
                      {row.correction && (
                        <p className="text-sm">
                          {row.correction.by ?? "Giảng viên"} đã sửa ngày {formatDay(row.correction.at).split(", ")[1]}:{" "}
                          {row.correction.reason}
                        </p>
                      )}
                      {appeal && (
                        <p className="text-sm text-muted-foreground">
                          Khiếu nại: {REQUEST_LABEL[appeal.status].toLowerCase()}
                          {appeal.response && `. ${appeal.response}`}
                        </p>
                      )}
                      {canAppeal && (
                        <FormDialog
                          label="Khiếu nại"
                          triggerProps={{
                            variant: "ghost",
                            className: "-ml-3 min-h-10 text-primary",
                            "aria-label": `Khiếu nại ${formatDay(session.startsAt)}`,
                          }}
                          title="Khiếu nại kết quả"
                          description={`${cls.name}, ${formatDay(session.startsAt)}`}
                          submit="Gửi khiếu nại"
                          action={appealAction.bind(null, session.id)}
                        >
                          <Field>
                            <FieldLabel htmlFor={`reason-${session.id}`}>Vì sao kết quả này chưa đúng?</FieldLabel>
                            <Textarea
                              id={`reason-${session.id}`}
                              name="reason"
                              required
                              minLength={5}
                              maxLength={500}
                              rows={4}
                              className="text-base"
                            />
                          </Field>
                        </FormDialog>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
