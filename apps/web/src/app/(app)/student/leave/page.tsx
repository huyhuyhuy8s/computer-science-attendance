import { Field, FieldLabel } from "@cone-labs/design/field";
import { Textarea } from "@cone-labs/design/textarea";
import type { Metadata } from "next";
import { askForLeaveAction, cancelLeaveAction } from "@app/(app)/student/actions";
import { ActionButton, FormDialog } from "@components/action-form";
import { Nothing, PageTitle, Section } from "@components/section";
import { requireRole } from "@lib/current-user";
import { REQUEST_LABEL } from "@lib/labels";
import { addDays, formatClock, formatDate, formatDay, localDate } from "@lib/time";
import { studentClasses } from "@server/classes";
import { myLeaveRequests } from "@server/requests";
import { meetingsBetween } from "@server/timetable";

export const metadata: Metadata = { title: "Xin nghỉ" };

const WEEKS_AHEAD = 4;

export default async function LeavePage() {
  const student = await requireRole("student");
  const classes = await studentClasses(student.id);
  const names = new Map(classes.map((c) => [c.id, c.name]));
  const now = new Date();
  const today = localDate(now);
  const [meetings, requests] = await Promise.all([
    meetingsBetween([...names.keys()], today, addDays(today, WEEKS_AHEAD * 7)),
    myLeaveRequests(student.id),
  ]);
  const asked = new Set(
    requests.filter((r) => r.request.status !== "rejected").map((r) => r.request.scheduleId + r.request.onDate),
  );
  const open = meetings.filter(
    (m) => m.change !== "cancelled" && m.startsAt > now && !asked.has(m.scheduleId + m.onDate),
  );
  return (
    <>
      <PageTitle title="Xin nghỉ" detail="Gửi đơn trước khi buổi học bắt đầu. Giảng viên sẽ duyệt." />
      {requests.length > 0 && (
        <Section title="Đơn của bạn">
          <ul className="divide-y border-y">
            {requests.map(({ request, className }) => (
              <li key={request.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0 text-sm">
                  <p className="text-base font-medium">{className}</p>
                  <p className="text-muted-foreground">
                    Buổi ngày {formatDate(request.onDate)} · {request.reason}
                  </p>
                  {request.response && <p className="mt-1">Giảng viên: {request.response}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span className="text-sm font-medium">{REQUEST_LABEL[request.status]}</span>
                  {request.status === "pending" && (
                    <ActionButton action={cancelLeaveAction.bind(null, request.id)}>Huỷ đơn</ActionButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Buổi học sắp tới">
        {open.length ? (
          <ul className="divide-y border-y">
            {open.map((m) => (
              <li key={m.scheduleId + m.onDate} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{names.get(m.classId)}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDay(m.startsAt)}, {formatClock(m.startsAt)}
                  </p>
                </div>
                <FormDialog
                  label="Xin nghỉ"
                  title="Xin nghỉ học"
                  description={`${names.get(m.classId)}, ${formatDay(m.startsAt)}`}
                  submit="Gửi đơn"
                  action={askForLeaveAction.bind(null, m.scheduleId, m.onDate)}
                >
                  <Field>
                    <FieldLabel htmlFor={`leave-${m.scheduleId}-${m.onDate}`}>Lý do</FieldLabel>
                    <Textarea
                      id={`leave-${m.scheduleId}-${m.onDate}`}
                      name="reason"
                      required
                      minLength={5}
                      maxLength={500}
                      rows={4}
                    />
                  </Field>
                </FormDialog>
              </li>
            ))}
          </ul>
        ) : (
          <Nothing>Không có buổi học nào trong {WEEKS_AHEAD} tuần tới.</Nothing>
        )}
      </Section>
    </>
  );
}
