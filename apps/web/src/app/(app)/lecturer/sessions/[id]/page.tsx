import { Field, FieldDescription, FieldLabel } from "@cone-labs/design/field";
import { Input } from "@cone-labs/design/input";
import { NativeSelect, NativeSelectOption } from "@cone-labs/design/native-select";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  approveCheckInsAction,
  classPhotoAction,
  correctAction,
  decideCheckInAction,
  decideSessionAction,
} from "@app/(app)/lecturer/actions";
import { ActionButton, FormDialog } from "@components/action-form";
import { AutoRefresh } from "@components/auto-refresh";
import { PageTitle, Section } from "@components/section";
import { StatusBadge } from "@components/status-badge";
import { CORRECTED_STATUSES } from "@db/schema";
import { type AttendanceStatus, countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { FLAG_LABEL, SESSION_LABEL, STATUS_LABEL } from "@lib/labels";
import { formatClock, formatDay } from "@lib/time";
import { seenWithoutCheckIn } from "@server/check-in";
import { attendance, findSession } from "@server/sessions";

export const metadata: Metadata = { title: "Buổi học" };

// What needs the lecturer first, then who is missing, then everybody who is fine.
const ORDER: AttendanceStatus[] = ["flagged", "pending", "absent", "late", "excused", "present"];

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("lecturer", "admin");
  const found = await findSession(user, (await params).id);
  if (!found) notFound();
  const { session, cls } = found;
  const [all, inPhoto] = await Promise.all([attendance([session]), seenWithoutCheckIn(session.id)]);
  const rows = all.get(session.id)!;
  const counts = countStatuses(rows.map((r) => r.status));
  const flagged = rows.filter((r) => r.status === "flagged");
  const sorted = rows.toSorted((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const shown: AttendanceStatus[] = ["present", "late", "flagged", session.state === "open" ? "pending" : "absent"];
  return (
    <>
      {session.state === "open" && <AutoRefresh seconds={5} />}
      <PageTitle
        title={formatDay(session.startsAt)}
        detail={`${formatClock(session.startsAt)}${session.room ? ` · Phòng ${session.room}` : ""} · ${SESSION_LABEL[session.state]}${session.state === "open" ? ` đến ${formatClock(session.closesAt)}` : ""}`}
      >
        {session.state === "open" && (
          <ActionButton
            action={decideSessionAction.bind(null, session.id, "close")}
            confirm="Đóng điểm danh ngay? Ai chưa điểm danh sẽ tính vắng."
          >
            Đóng điểm danh
          </ActionButton>
        )}
        {session.state === "not_held" && (
          <ActionButton action={decideSessionAction.bind(null, session.id, "held")}>Buổi này có diễn ra</ActionButton>
        )}
        {(session.state === "open" || session.state === "closed") && (
          <ActionButton
            variant="ghost"
            action={decideSessionAction.bind(null, session.id, "not_held")}
            confirm="Đánh dấu buổi này không diễn ra? Buổi học sẽ không được tính cho ai."
          >
            Buổi không diễn ra
          </ActionButton>
        )}
      </PageTitle>
      <Link href={`/lecturer/classes/${cls.id}`} className="text-sm font-medium text-primary hover:underline">
        {cls.name}
      </Link>

      {session.state === "unconfirmed" && (
        <div className="space-y-3 rounded-lg bg-accent p-4">
          <p className="font-medium">Không có ai điểm danh. Buổi học này có diễn ra không?</p>
          <div className="flex flex-wrap gap-2">
            <ActionButton action={decideSessionAction.bind(null, session.id, "not_held")}>Không diễn ra</ActionButton>
            <ActionButton
              action={decideSessionAction.bind(null, session.id, "held")}
              confirm="Xác nhận buổi học có diễn ra? Cả lớp sẽ bị tính vắng, trừ người có phép."
            >
              Có, tính vắng cả lớp
            </ActionButton>
          </div>
        </div>
      )}

      {session.state !== "not_held" && (
        <>
          <dl className="grid grid-cols-4 divide-x border-y py-4">
            {shown.map((s) => (
              <div key={s} className="px-2 text-center sm:px-4 sm:text-left sm:first:pl-0">
                <dd className="text-3xl font-semibold tabular-nums">{counts[s]}</dd>
                <dt className="text-xs text-muted-foreground sm:text-sm">{STATUS_LABEL[s]}</dt>
              </div>
            ))}
          </dl>
          <Section
            title="Sinh viên"
            action={
              <div className="flex flex-wrap gap-2">
                {flagged.length > 1 && (
                  <ActionButton
                    action={approveCheckInsAction.bind(
                      null,
                      flagged.map((r) => r.checkIn!.id),
                    )}
                    confirm={`Duyệt cả ${flagged.length} lượt điểm danh đang chờ?`}
                  >
                    Duyệt tất cả
                  </ActionButton>
                )}
                <FormDialog
                  label="Đối chiếu ảnh lớp"
                  title="Đối chiếu ảnh lớp"
                  description="Ai đã điểm danh nhưng không thấy trong ảnh sẽ được đánh dấu để bạn xem lại, không bị tính vắng. Ảnh không được lưu."
                  submit="Đối chiếu"
                  action={classPhotoAction.bind(null, session.id)}
                >
                  <Field>
                    <FieldLabel htmlFor="photos">Ảnh lớp (tối đa 5)</FieldLabel>
                    <Input id="photos" name="photos" type="file" accept="image/*" multiple required />
                    <FieldDescription>Chụp mỗi ảnh một khu vực để thấy rõ mặt mọi người.</FieldDescription>
                  </Field>
                </FormDialog>
              </div>
            }
          >
            <ul className="divide-y border-y">
              {sorted.map((r) => (
                <li key={r.student.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                      {r.student.name} <StatusBadge status={r.status} />
                    </p>
                    <p className="text-sm text-muted-foreground">
                      <span className="tabular-nums">{r.student.studentCode}</span>
                      {r.checkIn && ` · ${formatClock(r.checkIn.at)}`}
                      {inPhoto.has(r.student.id) && " · Có trong ảnh lớp"}
                    </p>
                    {r.status === "flagged" && (
                      <p className="text-sm">{r.checkIn!.flags.map((f) => FLAG_LABEL[f]).join(", ")}</p>
                    )}
                    {r.correction && (
                      <p className="text-sm">
                        {r.correction.by ?? "Đã sửa"}: {r.correction.reason}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {r.status === "flagged" && (
                      <>
                        <ActionButton variant="default" action={decideCheckInAction.bind(null, r.checkIn!.id, true)}>
                          Duyệt
                        </ActionButton>
                        <ActionButton action={decideCheckInAction.bind(null, r.checkIn!.id, false)}>
                          Từ chối
                        </ActionButton>
                      </>
                    )}
                    <FormDialog
                      label="Sửa"
                      triggerProps={{ variant: "ghost", "aria-label": `Sửa điểm danh của ${r.student.name}` }}
                      title={`Sửa điểm danh: ${r.student.name}`}
                      description="Sinh viên sẽ thấy ai sửa và lý do."
                      submit="Lưu"
                      action={correctAction.bind(null, session.id, r.student.id)}
                    >
                      <Field>
                        <FieldLabel htmlFor={`status-${r.student.id}`}>Trạng thái</FieldLabel>
                        <NativeSelect id={`status-${r.student.id}`} name="status" defaultValue="present">
                          {CORRECTED_STATUSES.map((s) => (
                            <NativeSelectOption key={s} value={s}>
                              {STATUS_LABEL[s]}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor={`reason-${r.student.id}`}>Lý do</FieldLabel>
                        <Input id={`reason-${r.student.id}`} name="reason" required minLength={3} maxLength={500} />
                      </Field>
                    </FormDialog>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}
    </>
  );
}
