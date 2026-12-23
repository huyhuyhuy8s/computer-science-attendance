import { Field, FieldLabel } from "@cone-labs/design/field";
import { Textarea } from "@cone-labs/design/textarea";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { appealAction, askForLeaveAction, cancelLeaveAction } from "@app/(app)/student/actions";
import { ActionButton, FormDialog } from "@components/action-form";
import { AutoRefresh } from "@components/auto-refresh";
import { CheckInFlow } from "@components/check-in-flow";
import { CheckInResult } from "@components/check-in-result";
import { FaceScan } from "@components/face-scan";
import { BIG_BUTTON, LinkButton } from "@components/link-button";
import { PhoneCode } from "@components/phone-code";
import { PageTitle, Section } from "@components/section";
import { StatusMark } from "@components/status-badge";
import { countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { isPhone } from "@lib/device";
import { FLAG_LABEL, REQUEST_LABEL, STATUS_LABEL } from "@lib/labels";
import { formatClock, formatDay } from "@lib/time";
import { hasConsent } from "@server/faces";
import { myAppeals, myLeaveRequests } from "@server/requests";
import { type HistoryEntry, studentHistory, studentHome, type Upcoming } from "@server/student-home";

export const metadata: Metadata = { title: "Điểm danh" };

const SHOWN = 3;

type Leave = Awaited<ReturnType<typeof myLeaveRequests>>[number]["request"];
type Appeal = Awaited<ReturnType<typeof myAppeals>>[number];

/** Everything a student does, in the order they need it: now, the next meetings, the past ones. */
export default async function StudentPage() {
  const student = await requireRole("student");
  const [home, history, leave, appeals, consented, from] = await Promise.all([
    studentHome(student),
    studentHistory(student),
    myLeaveRequests(student.id),
    myAppeals(student.id),
    hasConsent(student.id),
    headers(),
  ]);
  const { current, classes, scanned, upcoming } = home;
  const phone = isPhone(from.get("user-agent"));
  const now = new Date();
  const several = classes.length > 1;
  const leaves = new Map(leave.map(({ request }) => [request.scheduleId + request.onDate, request]));
  const latestAppeal = new Map(appeals.map((a) => [a.sessionId, a]));
  const past = history.filter((h) => h.session.id !== current?.session.id);
  const { absent } = countStatuses(past.map((h) => h.row.status));
  const meeting = (u: Upcoming) => (
    <Meeting
      key={u.meeting.scheduleId + u.meeting.onDate}
      upcoming={u}
      first={u === upcoming[0] && u.opensAt > now}
      named={several}
      leave={leaves.get(u.meeting.scheduleId + u.meeting.onDate)}
    />
  );
  return (
    <div className="mx-auto max-w-lg space-y-8">
      <AutoRefresh seconds={20} />
      {!scanned ? (
        <section className="space-y-4">
          <PageTitle title="Đăng ký khuôn mặt" detail={phone ? undefined : "Quét mã này bằng camera điện thoại."} />
          {phone ? (
            <FaceScan consented={consented} />
          ) : (
            <>
              <PhoneCode />
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center font-medium text-primary">
                  Dùng camera máy này
                </summary>
                <div className="pt-2">
                  <FaceScan consented={consented} />
                </div>
              </details>
            </>
          )}
        </section>
      ) : current?.row.checkIn || current?.row.correction ? (
        <CheckInResult status={current.row.status} at={current.row.checkIn?.at} className={current.cls.name} />
      ) : current ? (
        <section className="space-y-4">
          <PageTitle
            title={current.cls.name}
            detail={`${now > current.session.onTimeUntil ? "Đang tính đi trễ. " : ""}Đóng lúc ${formatClock(current.session.closesAt)}`}
          />
          {phone ? (
            <CheckInFlow key={current.session.id} sessionId={current.session.id} />
          ) : (
            <p className="text-lg">Mở trang này trên điện thoại để điểm danh.</p>
          )}
        </section>
      ) : (
        <h1 className="sr-only">Điểm danh</h1>
      )}

      {!classes.length ? (
        <LinkButton href="/student/account#classes" size="lg" className={BIG_BUTTON} variant="outline">
          Tìm lớp
        </LinkButton>
      ) : (
        <Section title={several || current ? "Sắp tới" : classes[0].name}>
          {upcoming.length ? (
            <ul className="divide-y border-y">{upcoming.slice(0, SHOWN).map(meeting)}</ul>
          ) : (
            <p className="text-muted-foreground">Chưa có buổi học sắp tới.</p>
          )}
          {upcoming.length > SHOWN && (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center font-medium text-primary">Xem thêm</summary>
              <ul className="divide-y border-y">{upcoming.slice(SHOWN).map(meeting)}</ul>
            </details>
          )}
        </Section>
      )}

      {past.length > 0 && (
        <Section
          title="Đã học"
          action={
            <span className="text-muted-foreground tabular-nums">
              Vắng {absent}/{past.length} buổi
            </span>
          }
        >
          <ul className="divide-y border-y">
            {past.map((h) => (
              <Past key={h.session.id} entry={h} named={several} appeal={latestAppeal.get(h.session.id)} />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function Meeting({
  upcoming: { cls, meeting, opensAt },
  first,
  named,
  leave,
}: {
  upcoming: Upcoming;
  first: boolean;
  named: boolean;
  leave?: Leave;
}) {
  const day = formatDay(meeting.startsAt);
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-medium">
          {day}, {formatClock(meeting.startsAt)}
        </p>
        <p className="text-sm text-muted-foreground">
          {[
            named && cls.name,
            meeting.room && `Phòng ${meeting.room}`,
            meeting.change === "moved" && "đã dời lịch",
            first && `điểm danh từ ${formatClock(opensAt)}`,
          ]
            .filter(Boolean)
            .join(", ")}
        </p>
        {leave && (
          <p className="text-sm">
            Xin nghỉ: {REQUEST_LABEL[leave.status].toLowerCase()}
            {leave.response && `. ${leave.response}`}
          </p>
        )}
      </div>
      {leave?.status === "pending" ? (
        <ActionButton variant="ghost" action={cancelLeaveAction.bind(null, leave.id)}>
          Huỷ đơn
        </ActionButton>
      ) : (
        leave?.status !== "approved" && (
          <ReasonDialog
            label="Xin nghỉ"
            about={`${cls.name}, ${day}`}
            action={askForLeaveAction.bind(null, meeting.scheduleId, meeting.onDate)}
          />
        )
      )}
    </li>
  );
}

function Past({
  entry: { cls, session, row },
  named,
  appeal,
}: {
  entry: HistoryEntry;
  named: boolean;
  appeal?: Appeal;
}) {
  const day = formatDay(session.startsAt);
  const canAppeal = session.state === "closed" && row.status !== "present" && appeal?.status !== "pending";
  return (
    <li className="flex items-center gap-3 py-3">
      <StatusMark status={row.status} />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{day}</p>
        <p className="text-sm text-muted-foreground">
          {named && `${cls.name}, `}
          {STATUS_LABEL[row.status]}
          {row.checkIn && ` ${formatClock(row.checkIn.at)}`}
          {row.status === "flagged" && row.checkIn && `: ${row.checkIn.flags.map((f) => FLAG_LABEL[f]).join(", ")}`}
        </p>
        {row.correction && (
          <p className="text-sm">
            {row.correction.by ?? "Giảng viên"} sửa: {row.correction.reason}
          </p>
        )}
        {appeal && (
          <p className="text-sm">
            Khiếu nại: {REQUEST_LABEL[appeal.status].toLowerCase()}
            {appeal.response && `. ${appeal.response}`}
          </p>
        )}
      </div>
      {canAppeal && (
        <ReasonDialog
          label="Khiếu nại"
          about={`${cls.name}, ${day}`}
          action={appealAction.bind(null, session.id)}
          variant="ghost"
        />
      )}
    </li>
  );
}

function ReasonDialog({
  label,
  about,
  action,
  variant,
}: {
  label: string;
  about: string;
  action: React.ComponentProps<typeof FormDialog>["action"];
  variant?: "ghost";
}) {
  return (
    <FormDialog
      label={label}
      triggerProps={{ "aria-label": `${label} ${about}`, className: "min-h-11 shrink-0", ...(variant && { variant }) }}
      title={label}
      description={about}
      submit="Gửi"
      action={action}
    >
      <Field>
        <FieldLabel htmlFor="reason">Lý do</FieldLabel>
        <Textarea id="reason" name="reason" required minLength={5} maxLength={500} rows={3} />
      </Field>
    </FormDialog>
  );
}
