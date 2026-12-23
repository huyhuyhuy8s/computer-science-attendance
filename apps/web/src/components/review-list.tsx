import { Field, FieldLabel } from "@cone-labs/design/field";
import { Input } from "@cone-labs/design/input";
import { NativeSelect, NativeSelectOption } from "@cone-labs/design/native-select";
import Link from "next/link";
import {
  decideAppealAction,
  decideCheckInAction,
  decideJoinAction,
  decideLeaveAction,
  decideScanAction,
} from "@app/(app)/lecturer/actions";
import { ActionButton, FormDialog } from "@components/action-form";
import { Section } from "@components/section";
import { SessionLine } from "@components/session-line";
import { StatusBadge } from "@components/status-badge";
import { CORRECTED_STATUSES } from "@db/schema";
import { FLAG_LABEL, STATUS_LABEL } from "@lib/labels";
import { formatClock, formatDay } from "@lib/time";
import { meetingOn } from "@lib/timetable";
import { type Review, reviewCount } from "@server/requests";

function Row({
  student,
  detail,
  children,
  extra,
}: {
  student: { name: string; studentCode: string | null };
  detail: React.ReactNode;
  children: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl bg-card p-4">
      {extra}
      <div className="min-w-0 flex-1 basis-56 space-y-1">
        <p className="font-medium">
          {student.name} <span className="font-normal text-muted-foreground tabular-nums">{student.studentCode}</span>
        </p>
        <div className="space-y-1 text-muted-foreground">{detail}</div>
      </div>
      <div className="flex gap-2 *:min-h-11 *:px-4 max-sm:w-full max-sm:*:flex-1">{children}</div>
    </li>
  );
}

function Response({ id }: { id: string }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>Phản hồi cho sinh viên (không bắt buộc)</FieldLabel>
      <Input id={id} name="response" maxLength={500} />
    </Field>
  );
}

/** More new faces than this start folded: after registration day there can be a whole class. */
const FEW = 3;

/** Everything waiting for the lecturer in one list, most urgent first. */
export function ReviewList({ review }: { review: Review }) {
  const { flagged, leave, appeals, joins, scans, unconfirmed } = review;
  if (!reviewCount(review)) return null;
  return (
    <Section title="Cần duyệt">
      <ul className="space-y-3">
        {unconfirmed.map(({ session, className }) => (
          <li key={session.id} className="rounded-2xl bg-card px-4">
            <SessionLine session={session} rows={[]} title={`${className}, ${formatDay(session.startsAt)}`} />
          </li>
        ))}
        {flagged.map(({ checkIn, session, className, student }) => (
          <Row
            key={checkIn.id}
            student={student}
            detail={
              <>
                <p className="text-foreground">{checkIn.flags.map((f) => FLAG_LABEL[f]).join(", ")}</p>
                <p>
                  <Link href={`/lecturer/sessions/${session.id}`} className="underline">
                    {className}, {formatDay(session.startsAt)}
                  </Link>{" "}
                  · {formatClock(checkIn.at)}
                </p>
              </>
            }
          >
            <ActionButton variant="default" action={decideCheckInAction.bind(null, checkIn.id, true)}>
              Duyệt
            </ActionButton>
            <ActionButton action={decideCheckInAction.bind(null, checkIn.id, false)}>Từ chối</ActionButton>
          </Row>
        ))}
        {leave.map(({ request, slot, exception, className, student }) => {
          const meeting = meetingOn(slot, request.onDate, exception ?? undefined);
          return (
            <Row
              key={request.id}
              student={student}
              detail={
                <>
                  <p className="text-foreground">Xin nghỉ: {request.reason}</p>
                  <p>
                    {className}
                    {meeting && `, ${formatDay(meeting.startsAt)} ${formatClock(meeting.startsAt)}`}
                  </p>
                </>
              }
            >
              <ActionButton variant="default" action={decideLeaveAction.bind(null, request.id, true, undefined)}>
                Cho phép
              </ActionButton>
              <FormDialog
                label="Từ chối"
                title="Từ chối đơn xin nghỉ"
                description={student.name}
                submit="Từ chối"
                action={decideLeaveAction.bind(null, request.id, false)}
              >
                <Response id={`leave-${request.id}`} />
              </FormDialog>
            </Row>
          );
        })}
        {appeals.map(({ appeal, session, className, student, current }) => (
          <Row
            key={appeal.id}
            student={student}
            detail={
              <>
                <p className="text-foreground">Khiếu nại: {appeal.reason}</p>
                <p>
                  <Link href={`/lecturer/sessions/${session.id}`} className="underline">
                    {className}, {formatDay(session.startsAt)}
                  </Link>{" "}
                  <StatusBadge status={current} />
                </p>
              </>
            }
          >
            <FormDialog
              label="Chấp nhận"
              triggerProps={{ variant: "default" }}
              title="Chấp nhận khiếu nại"
              description={student.name}
              submit="Sửa điểm danh"
              action={decideAppealAction.bind(null, appeal.id, true)}
            >
              <Field>
                <FieldLabel htmlFor={`status-${appeal.id}`}>Trạng thái mới</FieldLabel>
                <NativeSelect id={`status-${appeal.id}`} name="status" defaultValue="present">
                  {CORRECTED_STATUSES.filter((s) => s !== current).map((s) => (
                    <NativeSelectOption key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
              <Response id={`accept-${appeal.id}`} />
            </FormDialog>
            <FormDialog
              label="Từ chối"
              title="Từ chối khiếu nại"
              description={student.name}
              submit="Từ chối"
              action={decideAppealAction.bind(null, appeal.id, false)}
            >
              <Response id={`reject-${appeal.id}`} />
            </FormDialog>
          </Row>
        ))}
        {joins.map(({ request, className, student }) => (
          <Row key={request.id} student={student} detail={<p>Xin vào lớp {className}</p>}>
            <ActionButton variant="default" action={decideJoinAction.bind(null, request.id, true)}>
              Thêm vào lớp
            </ActionButton>
            <ActionButton action={decideJoinAction.bind(null, request.id, false)}>Từ chối</ActionButton>
          </Row>
        ))}
      </ul>
      {scans.length > 0 && (
        <details open={scans.length <= FEW}>
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-primary">
            Khuôn mặt mới quét ({scans.length})
          </summary>
          <ul className="space-y-3 pt-2">
            {scans.map(({ scan, student, hasPhoto }) => (
              <Row
                key={student.id}
                student={student}
                extra={
                  hasPhoto && (
                    // oxlint-disable-next-line nextjs/no-img-element -- private photo, must not go through the image cache
                    <img
                      src={`/api/face/photo/${student.id}?v=${scan.scannedAt.getTime()}`}
                      alt={`Khuôn mặt ${student.name} đã quét`}
                      width={120}
                      height={160}
                      loading="lazy"
                      className="h-40 w-30 rounded-lg bg-muted object-cover outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                    />
                  )
                }
                detail={
                  <>
                    <p>Quét {formatDay(scan.scannedAt)}</p>
                    {scan.replaced && <p className="font-medium text-warning">Thay cho khuôn mặt đã quét trước đó</p>}
                    {!hasPhoto && <p>Ảnh đã hết hạn. Hãy nhờ sinh viên quét lại nếu cần đối chiếu.</p>}
                  </>
                }
              >
                <ActionButton variant="default" action={decideScanAction.bind(null, student.id, true)}>
                  Đúng người
                </ActionButton>
                <ActionButton
                  action={decideScanAction.bind(null, student.id, false)}
                  confirm={`Xoá khuôn mặt đã quét của ${student.name}? Sinh viên sẽ phải quét lại.`}
                >
                  Không đúng
                </ActionButton>
              </Row>
            ))}
          </ul>
        </details>
      )}
    </Section>
  );
}
