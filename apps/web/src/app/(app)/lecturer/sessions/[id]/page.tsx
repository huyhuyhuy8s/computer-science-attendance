import { Field, FieldDescription, FieldLabel } from "@cone-labs/design/field";
import { Input } from "@cone-labs/design/input";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  approveCheckInsAction,
  classPhotoAction,
  decideCheckInAction,
  decideSessionAction,
} from "@app/(app)/lecturer/actions";
import { ActionButton, FormDialog } from "@components/action-form";
import { AutoRefresh } from "@components/auto-refresh";
import { Roll } from "@components/roll";
import { CheckInWindow, ON_STAGE, Stage } from "@components/stage";
import { type AttendanceStatus, countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { FLAG_LABEL, SESSION_LABEL } from "@lib/labels";
import { formatClock, formatDay } from "@lib/time";
import { seenWithoutCheckIn } from "@server/check-in";
import { attendance, findSession } from "@server/sessions";

export const metadata: Metadata = { title: "Buổi học" };

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("lecturer", "admin");
  const found = await findSession(user, (await params).id);
  if (!found) notFound();
  const { session, cls } = found;
  const [all, inPhoto] = await Promise.all([attendance([session]), seenWithoutCheckIn(session.id)]);
  const rows = all.get(session.id)!;
  const counts = countStatuses(rows.map((r) => r.status));
  const flagged = rows.filter((r) => r.status === "flagged");
  const arrivals = rows.flatMap((r) => (r.checkIn && r.checkIn.state !== "rejected" ? [r.checkIn.at] : []));
  const open = session.state === "open";
  const shown: AttendanceStatus[] = [
    "present",
    "late",
    "flagged",
    ...(open ? (["pending"] as const) : (["absent"] as const)),
    ...(counts.excused ? (["excused"] as const) : []),
  ];
  return (
    <>
      {open && <AutoRefresh seconds={5} />}
      <Stage>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link
              href={`/lecturer/classes/${cls.id}`}
              className="inline-block py-1 font-medium text-stage-muted underline underline-offset-4"
            >
              {cls.name}
            </Link>
            <h1 className="mt-1 text-2xl font-semibold text-balance">
              {formatDay(session.startsAt)}, {formatClock(session.startsAt)}
            </h1>
            <p className="text-stage-muted">
              {session.room ? `Phòng ${session.room}. ` : ""}
              {SESSION_LABEL[session.state]}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {open && (
              <ActionButton
                size="lg"
                className={ON_STAGE.quiet}
                action={decideSessionAction.bind(null, session.id, "close")}
                confirm={`Đóng điểm danh ngay? ${counts.pending} sinh viên chưa điểm danh sẽ tính vắng.`}
              >
                Đóng điểm danh
              </ActionButton>
            )}
            {session.state === "not_held" && (
              <ActionButton
                size="lg"
                className={ON_STAGE.primary}
                action={decideSessionAction.bind(null, session.id, "held")}
              >
                Buổi này có diễn ra
              </ActionButton>
            )}
          </div>
        </div>
        {(open || session.state === "closed") && (
          <div className="mt-6 grid items-end gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:gap-12">
            <p>
              <span className="text-6xl font-semibold tracking-tight tabular-nums sm:text-7xl">
                {counts.present + counts.late + counts.flagged}
              </span>
              <span className="text-2xl text-stage-muted tabular-nums"> / {rows.length}</span>
              <span className="block text-stage-muted">đã điểm danh</span>
            </p>
            <CheckInWindow session={session} now={new Date()} arrivals={arrivals} />
          </div>
        )}
        {session.state === "unconfirmed" && (
          <div className="mt-6 space-y-4">
            <p className="text-lg">Không có ai điểm danh. Buổi học này có diễn ra không?</p>
            <div className="flex flex-wrap gap-3">
              <ActionButton
                size="lg"
                className={ON_STAGE.primary}
                action={decideSessionAction.bind(null, session.id, "not_held")}
              >
                Không diễn ra
              </ActionButton>
              <ActionButton
                size="lg"
                className={ON_STAGE.quiet}
                action={decideSessionAction.bind(null, session.id, "held")}
                confirm="Xác nhận buổi học có diễn ra? Cả lớp sẽ bị tính vắng, trừ người có phép."
              >
                Có, tính vắng cả lớp
              </ActionButton>
            </div>
          </div>
        )}
      </Stage>

      {session.state !== "not_held" && (
        <div className="grid items-start gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
          {flagged.length > 0 && (
            <section className="space-y-3 lg:col-start-1" aria-labelledby="attention">
              <div className="flex items-center justify-between gap-2">
                <h2 id="attention" className="text-lg font-semibold">
                  Cần bạn xem
                </h2>
                {flagged.length > 1 && (
                  <ActionButton
                    variant="ghost"
                    action={approveCheckInsAction.bind(
                      null,
                      flagged.map((r) => r.checkIn!.id),
                    )}
                    confirm={`Duyệt cả ${flagged.length} lượt điểm danh đang chờ?`}
                  >
                    Duyệt cả {flagged.length}
                  </ActionButton>
                )}
              </div>
              <ul className="space-y-2">
                {flagged.map((r) => (
                  <li key={r.student.id} className="space-y-2 rounded-xl bg-review/10 p-3">
                    <p className="font-medium">{r.student.name}</p>
                    <p className="text-sm">{r.checkIn!.flags.map((f) => FLAG_LABEL[f]).join(", ")}</p>
                    <div className="flex gap-2">
                      <ActionButton
                        variant="default"
                        size="lg"
                        className="min-h-11 flex-1"
                        aria-label={`Duyệt ${r.student.name}`}
                        action={decideCheckInAction.bind(null, r.checkIn!.id, true)}
                      >
                        Duyệt
                      </ActionButton>
                      <ActionButton
                        size="lg"
                        className="min-h-11 flex-1 bg-background"
                        aria-label={`Từ chối ${r.student.name}`}
                        action={decideCheckInAction.bind(null, r.checkIn!.id, false)}
                      >
                        Từ chối
                      </ActionButton>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <Roll
              sessionId={session.id}
              shown={shown}
              students={rows.map(({ student, status, checkIn, correction }) => ({
                id: student.id,
                name: student.name,
                code: student.studentCode ?? "",
                status,
                checkIn: checkIn && {
                  id: checkIn.id,
                  at: checkIn.at,
                  flags: checkIn.flags,
                  faceScore: checkIn.faceScore,
                },
                correction: correction && { reason: correction.reason, by: correction.by },
                inPhoto: inPhoto.has(student.id),
              }))}
            />
          </div>
          <aside className="space-y-4 lg:col-start-1">
            <section className="space-y-3 rounded-xl bg-card p-4">
              <h2 className="font-semibold">Đối chiếu ảnh lớp</h2>
              <p className="text-sm text-muted-foreground">
                Tìm người đã điểm danh nhưng không có trong phòng. Không ai bị tính vắng tự động.
              </p>
              <FormDialog
                label="Chọn ảnh lớp"
                triggerProps={{ size: "lg", className: "w-full bg-background" }}
                title="Đối chiếu ảnh lớp"
                description="Ai không thấy trong ảnh sẽ được đánh dấu để bạn xem lại. Ảnh không được lưu."
                submit="Đối chiếu"
                action={classPhotoAction.bind(null, session.id)}
              >
                <Field>
                  <FieldLabel htmlFor="photos">Ảnh lớp (tối đa 5)</FieldLabel>
                  <Input id="photos" name="photos" type="file" accept="image/*" multiple required />
                  <FieldDescription>Chụp mỗi ảnh một khu vực để thấy rõ mặt mọi người.</FieldDescription>
                </Field>
              </FormDialog>
            </section>
            {(open || session.state === "closed") && (
              <ActionButton
                variant="ghost"
                className="text-muted-foreground"
                action={decideSessionAction.bind(null, session.id, "not_held")}
                confirm="Đánh dấu buổi này không diễn ra? Buổi học sẽ không được tính cho ai."
              >
                Buổi này không diễn ra
              </ActionButton>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
