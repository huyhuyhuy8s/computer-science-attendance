"use client";

import { Button } from "@cone-labs/design/button";
import { Dialog, DialogDescription, DialogHeader, DialogPopup, DialogTitle } from "@cone-labs/design/dialog";
import { Input } from "@cone-labs/design/input";
import { useRef, useState } from "react";
import { correctAction, decideCheckInAction } from "@app/(app)/lecturer/actions";
import { ActionButton, ActionForm } from "@components/action-form";
import { STATUS_STYLE, StatusBadge } from "@components/status-badge";
import { CORRECTED_STATUSES, type Flag } from "@db/schema";
import type { AttendanceStatus } from "@lib/attendance";
import { FLAG_HELP, FLAG_LABEL, STATUS_LABEL } from "@lib/labels";
import { matches, shortName } from "@lib/names";
import { formatClock } from "@lib/time";

export type RollStudent = {
  id: string;
  name: string;
  code: string;
  status: AttendanceStatus;
  checkIn?: { id: string; at: Date; flags: Flag[]; faceScore: number | null };
  correction?: { reason: string; by: string | null };
  inPhoto: boolean;
};

const REASONS = ["Điện thoại hết pin", "Không có điện thoại", "Đến sau khi đóng", "Không có mặt tại lớp"];

/** The whole class at once. Places never move while people check in, so changes are easy to spot. */
export function Roll({
  sessionId,
  students,
  shown,
}: {
  sessionId: string;
  students: RollStudent[];
  shown: AttendanceStatus[];
}) {
  const [filter, setFilter] = useState<AttendanceStatus | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const visible = students.filter((s) => (!filter || s.status === filter) && matches(query, s.name, s.code));
  const student = students.find((s) => s.id === selected);
  // Two people called Hoài Nam: only the family name tells them apart.
  const short = Map.groupBy(students, (s) => shortName(s.name));
  const label = (name: string) => (short.get(shortName(name))!.length > 1 ? name : shortName(name));
  return (
    <section className="space-y-4" aria-label="Danh sách lớp">
      <div className="flex flex-wrap items-center gap-2">
        {shown.map((status) => {
          const { Icon, text } = STATUS_STYLE[status];
          return (
            <button
              key={status}
              type="button"
              aria-pressed={filter === status}
              onClick={() => setFilter(filter === status ? null : status)}
              className="flex min-h-11 items-center gap-1.5 rounded-full border border-input px-3 text-sm hover:bg-accent aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              <Icon className={`size-4 ${filter === status ? "" : text}`} aria-hidden />
              {STATUS_LABEL[status]}
              <span className="font-semibold tabular-nums">{students.filter((s) => s.status === status).length}</span>
            </button>
          );
        })}
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tên hoặc MSSV"
          aria-label="Tìm sinh viên"
          className="h-11 min-w-40 flex-1 text-base sm:max-w-56"
        />
      </div>
      {visible.length ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))]">
          {visible.map((s) => {
            const { Icon, text, soft } = STATUS_STYLE[s.status];
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setSelected(s.id)}
                  title={s.name}
                  aria-label={`${s.name}, ${s.code}, ${STATUS_LABEL[s.status]}`}
                  className={`flex min-h-16 w-full flex-col justify-between rounded-lg border p-2 text-left hover:border-primary ${s.status === "pending" ? "border-dashed border-input bg-background" : `border-transparent ${soft}`} ${s.status === "flagged" ? "border-review" : ""}`}
                >
                  <span className="text-sm leading-tight font-medium">{label(s.name)}</span>
                  <span className="flex items-center justify-between gap-1 text-xs text-muted-foreground tabular-nums">
                    {s.checkIn ? formatClock(s.checkIn.at) : s.code.slice(-4)}
                    <Icon className={`size-4 ${text}`} aria-hidden />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-8 text-center text-muted-foreground">
          Không có sinh viên nào phù hợp.{" "}
          <button
            type="button"
            className="font-medium text-primary underline"
            onClick={() => {
              setFilter(null);
              setQuery("");
            }}
          >
            Bỏ lọc
          </button>
        </p>
      )}
      <Dialog open={Boolean(student)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogPopup>
          {student && (
            <Detail key={student.id} sessionId={sessionId} student={student} close={() => setSelected(null)} />
          )}
        </DialogPopup>
      </Dialog>
    </section>
  );
}

function Detail({ sessionId, student, close }: { sessionId: string; student: RollStudent; close: () => void }) {
  const reason = useRef<HTMLInputElement>(null);
  const { checkIn, correction } = student;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{student.name}</DialogTitle>
        <DialogDescription>MSSV {student.code}</DialogDescription>
      </DialogHeader>
      <div className="space-y-6 pb-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={student.status} />
            {checkIn && <span className="text-sm tabular-nums">Điểm danh lúc {formatClock(checkIn.at)}</span>}
          </div>
          {correction && (
            <p className="text-sm">
              {correction.by ?? "Giảng viên"} đã sửa: {correction.reason}
            </p>
          )}
          {student.inPhoto && <p className="text-sm">Có trong ảnh lớp nhưng chưa điểm danh.</p>}
          {checkIn?.faceScore != null && (
            <p className="text-sm text-muted-foreground tabular-nums">
              Độ giống khuôn mặt đã đăng ký: {checkIn.faceScore.toFixed(2).replace(".", ",")}
            </p>
          )}
        </div>
        {checkIn && student.status === "flagged" && (
          <div className="space-y-3 rounded-xl bg-review/10 p-4">
            <ul className="space-y-2 text-sm">
              {checkIn.flags.map((f) => (
                <li key={f}>
                  <span className="block font-medium">{FLAG_LABEL[f]}</span>
                  {FLAG_HELP[f]}
                </li>
              ))}
            </ul>
            <div className="flex gap-3">
              <ActionButton size="lg" variant="default" action={decideCheckInAction.bind(null, checkIn.id, true)}>
                Duyệt
              </ActionButton>
              <ActionButton size="lg" action={decideCheckInAction.bind(null, checkIn.id, false)}>
                Từ chối
              </ActionButton>
            </div>
          </div>
        )}
        <ActionForm action={correctAction.bind(null, sessionId, student.id)} submit="Lưu kết quả" onDone={close}>
          <fieldset>
            <legend className="mb-2 font-medium">Sửa kết quả thành</legend>
            <div className="grid grid-cols-2 gap-2">
              {CORRECTED_STATUSES.map((s) => (
                <label
                  key={s}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-input px-3 has-checked:border-primary has-checked:bg-accent has-checked:font-medium"
                >
                  <input type="radio" name="status" value={s} required className="size-4 accent-primary" />
                  {STATUS_LABEL[s]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="space-y-2">
            <label htmlFor="correction-reason" className="font-medium">
              Lý do, sinh viên sẽ đọc được
            </label>
            <Input
              ref={reason}
              id="correction-reason"
              name="reason"
              required
              minLength={3}
              maxLength={500}
              className="h-11 text-base"
            />
            <div className="flex flex-wrap gap-2">
              {REASONS.map((r) => (
                <Button
                  key={r}
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (reason.current) reason.current.value = r;
                  }}
                >
                  {r}
                </Button>
              ))}
            </div>
          </div>
        </ActionForm>
      </div>
    </>
  );
}
