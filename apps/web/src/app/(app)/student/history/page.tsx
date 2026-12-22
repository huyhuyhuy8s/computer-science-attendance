import { Field, FieldLabel } from "@cone-labs/design/field";
import { Textarea } from "@cone-labs/design/textarea";
import type { Metadata } from "next";
import { appealAction } from "@app/(app)/student/actions";
import { FormDialog } from "@components/action-form";
import { Nothing, PageTitle } from "@components/section";
import { StatusBadge } from "@components/status-badge";
import { attendanceRate, countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { FLAG_LABEL, REQUEST_LABEL } from "@lib/labels";
import { formatClock, formatDay } from "@lib/time";
import { myAppeals } from "@server/requests";
import { studentHistory } from "@server/student-home";

export const metadata: Metadata = { title: "Lịch sử điểm danh" };

export default async function HistoryPage() {
  const student = await requireRole("student");
  const [history, appeals] = await Promise.all([studentHistory(student), myAppeals(student.id)]);
  const latestAppeal = new Map(appeals.map((a) => [a.sessionId, a]));
  const statuses = history.map((h) => h.row.status);
  const counts = countStatuses(statuses);
  const rate = attendanceRate(statuses);
  return (
    <>
      <PageTitle
        title="Lịch sử điểm danh"
        detail={
          rate === null
            ? undefined
            : `Chuyên cần ${Math.round(rate * 100)}%: ${counts.present} có mặt, ${counts.late} đi trễ, ${counts.absent} vắng, ${counts.excused} có phép`
        }
      />
      {!history.length && <Nothing>Kết quả sẽ hiện ở đây sau buổi học đầu tiên.</Nothing>}
      <ul className="divide-y border-y empty:hidden">
        {history.map(({ cls, session, row }) => {
          const appeal = latestAppeal.get(session.id);
          return (
            <li key={session.id} className="space-y-2 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{cls.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDay(session.startsAt)}, {formatClock(session.startsAt)}
                    {row.checkIn && ` · Điểm danh lúc ${formatClock(row.checkIn.at)}`}
                  </p>
                </div>
                <StatusBadge status={row.status} />
              </div>
              {row.status === "flagged" && row.checkIn && (
                <p className="text-sm">
                  Chờ giảng viên duyệt: {row.checkIn.flags.map((f) => FLAG_LABEL[f]).join(", ")}
                </p>
              )}
              {row.correction && (
                <p className="text-sm">
                  {row.correction.by ?? "Giảng viên"} đã sửa lúc {formatClock(row.correction.at)},{" "}
                  {formatDay(row.correction.at)}: {row.correction.reason}
                </p>
              )}
              {appeal && (
                <p className="text-sm text-muted-foreground">
                  Khiếu nại: {REQUEST_LABEL[appeal.status]}
                  {appeal.response && `. ${appeal.response}`}
                </p>
              )}
              {session.state === "closed" && row.status !== "present" && appeal?.status !== "pending" && (
                <FormDialog
                  label="Khiếu nại"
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
                    />
                  </Field>
                </FormDialog>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
