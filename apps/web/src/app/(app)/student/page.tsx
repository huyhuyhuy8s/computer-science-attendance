import { Field, FieldLabel } from "@cone-labs/design/field";
import { Input } from "@cone-labs/design/input";
import { Textarea } from "@cone-labs/design/textarea";
import type { Metadata } from "next";
import Form from "next/form";
import { headers } from "next/headers";
import {
  appealAction,
  askForLeaveAction,
  cancelLeaveAction,
  joinAction,
  withdrawConsentAction,
} from "@app/(app)/student/actions";
import { ActionButton, FormDialog } from "@components/action-form";
import { AutoRefresh } from "@components/auto-refresh";
import { CheckInFlow } from "@components/check-in-flow";
import { CheckInResult } from "@components/check-in-result";
import { FaceScan } from "@components/face-scan";
import { PhoneCode } from "@components/phone-code";
import { Section } from "@components/section";
import { StatusMark } from "@components/status-badge";
import type { Class } from "@db/schema";
import { attendanceRate, countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { isPhone } from "@lib/device";
import { FLAG_LABEL, REQUEST_LABEL, STATUS_LABEL } from "@lib/labels";
import { formatClock, formatDay } from "@lib/time";
import { openClasses } from "@server/classes";
import { hasConsent } from "@server/faces";
import { myAppeals, myLeaveRequests } from "@server/requests";
import { type Current, type HistoryEntry, studentHistory, studentHome, type Upcoming } from "@server/student-home";

export const metadata: Metadata = { title: "Điểm danh" };

const MEETINGS_SHOWN = 4;
const SESSIONS_SHOWN = 4;
const MORE = "flex min-h-11 cursor-pointer items-center font-medium text-primary";

type Leave = Awaited<ReturnType<typeof myLeaveRequests>>[number]["request"];
type Appeal = Awaited<ReturnType<typeof myAppeals>>[number];

/** Everything a student does, over all their classes: now, what comes next, results, then set-up. */
export default async function StudentPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const student = await requireRole("student");
  const { q = "" } = await searchParams;
  const [{ classes, scan, open, upcoming }, history, leave, appeals, consented, joinable, from] = await Promise.all([
    studentHome(student),
    studentHistory(student),
    myLeaveRequests(student.id),
    myAppeals(student.id),
    hasConsent(student.id),
    openClasses(student.id, q),
    headers(),
  ]);
  const phone = isPhone(from.get("user-agent"));
  const now = new Date();
  const several = classes.length > 1;
  const leaves = new Map(leave.map(({ request }) => [request.scheduleId + request.onDate, request]));
  const latestAppeal = new Map(appeals.map((a) => [a.sessionId, a]));
  const byClass = Map.groupBy(history, (h) => h.cls.id);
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
    <>
      <AutoRefresh seconds={20} />
      <h1 className="sr-only">Điểm danh</h1>
      {!scan && (
        <Section title="Đăng ký khuôn mặt">
          {phone ? (
            <FaceScan consented={consented} />
          ) : (
            <div className="grid items-start gap-8 md:grid-cols-2">
              <div className="space-y-3">
                <p className="text-muted-foreground">Quét mã này bằng camera điện thoại.</p>
                <PhoneCode />
              </div>
              <div className="space-y-3">
                <p className="text-muted-foreground">Hoặc dùng camera máy này.</p>
                <FaceScan consented={consented} />
              </div>
            </div>
          )}
        </Section>
      )}
      {scan && open.length > 0 && (
        <ul className={`grid gap-4 ${open.length > 1 ? "md:grid-cols-2" : ""}`}>
          {open.map((o) => (
            <li key={o.session.id} className="rounded-2xl bg-card p-5">
              <Open current={o} phone={phone} late={now > o.session.onTimeUntil} />
            </li>
          ))}
        </ul>
      )}
      <div className="grid items-start gap-8 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-10">
        <Section title="Sắp tới">
          {upcoming.length ? (
            <ul className="divide-y border-y">{upcoming.slice(0, MEETINGS_SHOWN).map(meeting)}</ul>
          ) : (
            <p className="text-muted-foreground">
              Chưa có buổi học sắp tới. Khi có lịch, bạn xin nghỉ từng buổi ở đây.
            </p>
          )}
          {upcoming.length > MEETINGS_SHOWN && (
            <details>
              <summary className={MORE}>Xem thêm {upcoming.length - MEETINGS_SHOWN} buổi</summary>
              <ul className="divide-y border-y">{upcoming.slice(MEETINGS_SHOWN).map(meeting)}</ul>
            </details>
          )}
        </Section>

        <Section title="Lớp học">
          {!classes.length && <p className="text-muted-foreground">Bạn chưa có trong lớp nào.</p>}
          <ul className={`grid items-start gap-4 ${several ? "xl:grid-cols-2" : ""}`}>
            {classes.map((cls) => (
              <li key={cls.id}>
                <ClassResults cls={cls} entries={byClass.get(cls.id) ?? []} appeals={latestAppeal} />
              </li>
            ))}
          </ul>
          {(joinable.length > 0 || q) && (
            <details open={Boolean(q) || !classes.length}>
              <summary className={MORE}>Xin vào lớp</summary>
              <Form action="/student">
                <Input key={q} type="search" name="q" defaultValue={q} placeholder="Tìm lớp" aria-label="Tìm lớp" />
              </Form>
              <ul className="divide-y">
                {joinable.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">{c.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {c.courseCode}, {c.lecturer}
                        {c.request === "rejected" && ". Lần trước bị từ chối"}
                      </p>
                    </div>
                    {c.request === "pending" ? (
                      <span className="shrink-0 text-sm text-muted-foreground">Chờ duyệt</span>
                    ) : (
                      <ActionButton action={joinAction.bind(null, c.id)}>Xin vào</ActionButton>
                    )}
                  </li>
                ))}
              </ul>
              {!joinable.length && <p className="py-3 text-muted-foreground">Không tìm thấy lớp nào.</p>}
            </details>
          )}
        </Section>
      </div>

      {(scan || consented) && (
        <div className="grid items-start gap-8 border-t pt-6 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-10">
          <Section title="Khuôn mặt">
            {scan && (
              <p className="text-muted-foreground">{scan.verifiedAt ? "Đã xác minh" : "Chờ giảng viên xác minh"}</p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              {scan && <FaceScan consented={consented} again />}
              <ActionButton
                variant="ghost"
                className="min-h-11 text-destructive"
                action={withdrawConsentAction}
                confirm="Rút đồng ý và xoá toàn bộ dữ liệu khuôn mặt của bạn?"
              >
                Xoá dữ liệu khuôn mặt
              </ActionButton>
            </div>
          </Section>
          {scan && !phone && (
            <Section title="Đăng nhập trên điện thoại">
              <PhoneCode onRequest />
            </Section>
          )}
        </div>
      )}
    </>
  );
}

function Open({ current: { cls, session, row }, phone, late }: { current: Current; phone: boolean; late: boolean }) {
  if (row.checkIn || row.correction)
    return <CheckInResult status={row.status} at={row.checkIn?.at} className={cls.name} />;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold text-balance">{cls.name}</h2>
        <p className="text-muted-foreground">
          {late && "Đang tính đi trễ. "}Đóng lúc {formatClock(session.closesAt)}
        </p>
      </div>
      {phone ? <CheckInFlow sessionId={session.id} /> : <p>Mở trang này trên điện thoại để điểm danh.</p>}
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
        {named && <p className="font-medium">{cls.name}</p>}
        <p className={named ? "" : "font-medium"}>
          {day}, {formatClock(meeting.startsAt)}
        </p>
        <p className="text-sm text-muted-foreground">
          {[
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

/** One class: how it is going, then each session with a way to dispute it. */
function ClassResults({
  cls,
  entries,
  appeals,
}: {
  cls: Class;
  entries: HistoryEntry[];
  appeals: Map<string, Appeal>;
}) {
  const statuses = entries.map((e) => e.row.status);
  const rate = attendanceRate(statuses);
  const counts = countStatuses(statuses);
  const parts = (["present", "late", "absent", "excused", "flagged"] as const)
    .filter((s) => counts[s])
    .map((s) => `${counts[s]} ${STATUS_LABEL[s].toLowerCase()}`);
  const session = (e: HistoryEntry) => <Past key={e.session.id} entry={e} appeal={appeals.get(e.session.id)} />;
  return (
    <article className="rounded-2xl border p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold break-words">{cls.name}</h3>
          <p className="text-muted-foreground">{parts.length ? parts.join(", ") : "Chưa học buổi nào"}</p>
        </div>
        {rate !== null && (
          <p className="shrink-0 text-end">
            <span className="block text-2xl font-semibold tabular-nums">{Math.round(rate * 100)}%</span>
            <span className="text-sm text-muted-foreground">đi học</span>
          </p>
        )}
      </div>
      {entries.length > 0 && (
        <ul className="mt-3 divide-y border-t">{entries.slice(0, SESSIONS_SHOWN).map(session)}</ul>
      )}
      {entries.length > SESSIONS_SHOWN && (
        <details className="border-t">
          <summary className={MORE}>Xem thêm {entries.length - SESSIONS_SHOWN} buổi</summary>
          <ul className="divide-y">{entries.slice(SESSIONS_SHOWN).map(session)}</ul>
        </details>
      )}
    </article>
  );
}

function Past({ entry: { cls, session, row }, appeal }: { entry: HistoryEntry; appeal?: Appeal }) {
  const day = formatDay(session.startsAt);
  const canAppeal = session.state === "closed" && row.status !== "present" && appeal?.status !== "pending";
  return (
    <li className="flex items-center gap-3 py-2.5">
      <StatusMark status={row.status} />
      <div className="min-w-0 flex-1">
        <p>
          <span className="font-medium">{day}</span>{" "}
          <span className="inline-block text-muted-foreground">
            {STATUS_LABEL[row.status]}
            {row.checkIn && ` ${formatClock(row.checkIn.at)}`}
          </span>
        </p>
        {row.status === "flagged" && row.checkIn && (
          <p className="text-sm text-muted-foreground">{row.checkIn.flags.map((f) => FLAG_LABEL[f]).join(", ")}</p>
        )}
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
        <ReasonDialog label="Khiếu nại" about={`${cls.name}, ${day}`} action={appealAction.bind(null, session.id)} />
      )}
    </li>
  );
}

function ReasonDialog({
  label,
  about,
  action,
}: {
  label: string;
  about: string;
  action: React.ComponentProps<typeof FormDialog>["action"];
}) {
  return (
    <FormDialog
      label={label}
      triggerProps={{ "aria-label": `${label} ${about}`, className: "min-h-11 shrink-0" }}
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
