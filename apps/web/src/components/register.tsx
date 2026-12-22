"use client";

import { Dialog, DialogDescription, DialogHeader, DialogPopup, DialogTitle } from "@cone-labs/design/dialog";
import { Input } from "@cone-labs/design/input";
import { NativeSelect, NativeSelectOption } from "@cone-labs/design/native-select";
import { ScanFaceIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { removeStudentAction } from "@app/(app)/lecturer/actions";
import { ActionButton } from "@components/action-form";
import { StatusMark } from "@components/status-badge";
import type { Session } from "@db/schema";
import type { AttendanceStatus } from "@lib/attendance";
import { SESSION_LABEL, STATUS_LABEL } from "@lib/labels";
import { matches } from "@lib/names";
import { formatDay } from "@lib/time";

type Column = Pick<Session, "id" | "startsAt" | "state"> & { rate: number | null };
export type RegisterStudent = {
  id: string;
  name: string;
  code: string;
  face: "none" | "scanned" | "verified";
  rate: number | null;
  absent: number;
  cells: (AttendanceStatus | null)[];
};

const FACE = { none: "Chưa đăng ký khuôn mặt", scanned: "Khuôn mặt chưa xác minh", verified: "Khuôn mặt đã xác minh" };
const percent = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);

/** The paper register, on screen: a row per student, a column per session, newest first. */
export function Register({
  classId,
  sessions,
  students,
}: {
  classId: string;
  sessions: Column[];
  students: RegisterStudent[];
}) {
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("code");
  const [selected, setSelected] = useState<string | null>(null);
  const found = students.filter((s) => matches(query, s.name, s.code));
  const list = order === "absent" ? found.toSorted((a, b) => b.absent - a.absent) : found;
  const student = students.find((s) => s.id === selected);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tên hoặc MSSV"
          aria-label="Tìm sinh viên"
          className="h-11 min-w-40 flex-1 text-base sm:max-w-64"
        />
        <NativeSelect value={order} onChange={(e) => setOrder(e.target.value)} aria-label="Sắp xếp" className="h-11">
          <NativeSelectOption value="code">Theo MSSV</NativeSelectOption>
          <NativeSelectOption value="absent">Vắng nhiều nhất</NativeSelectOption>
        </NativeSelect>
      </div>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- so the keyboard can scroll it */}
      <section className="max-h-[70dvh] overflow-auto rounded-xl border" tabIndex={0} aria-label="Sổ điểm danh">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky top-0 left-0 z-20 w-40 min-w-40 border-r border-b bg-card px-3 py-2 text-left font-medium sm:w-64"
              >
                Sinh viên
              </th>
              <th scope="col" className="sticky top-0 z-10 border-b bg-card px-3 py-2 text-right font-medium">
                Đi học
              </th>
              {sessions.map((s) => {
                const [weekday, date] = formatDay(s.startsAt).split(", ");
                return (
                  <th key={s.id} scope="col" className="sticky top-0 z-10 border-b bg-card p-1 font-medium">
                    <Link
                      href={`/lecturer/sessions/${s.id}`}
                      className="block min-w-14 rounded-md px-1 py-1 text-center text-primary hover:bg-accent"
                      title={`${formatDay(s.startsAt)}, ${SESSION_LABEL[s.state]}`}
                    >
                      <span className="block tabular-nums">{date.slice(0, 5)}</span>
                      <span className="block text-xs font-normal text-muted-foreground tabular-nums">
                        {s.state === "closed" ? percent(s.rate) : s.state === "open" ? "Đang mở" : weekday}
                      </span>
                    </Link>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id} className="group">
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-r border-b bg-background p-0 text-left font-normal group-hover:bg-card"
                >
                  <button
                    type="button"
                    onClick={() => setSelected(s.id)}
                    className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-1.5 text-left"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">{s.name}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">{s.code}</span>
                    </span>
                    {s.face === "none" && (
                      <span title={FACE.none} className="shrink-0 text-warning">
                        <ScanFaceIcon className="size-4" aria-hidden />
                        <span className="sr-only">{FACE.none}</span>
                      </span>
                    )}
                  </button>
                </th>
                <td className="border-b px-3 text-right tabular-nums group-hover:bg-card">
                  <span className="block font-medium">{percent(s.rate)}</span>
                  {s.absent > 0 && <span className="block text-xs text-destructive">vắng {s.absent}</span>}
                </td>
                {s.cells.map((status, i) => (
                  <td key={sessions[i].id} className="border-b p-1 text-center group-hover:bg-card">
                    {status ? (
                      <StatusMark
                        status={status}
                        label={`${formatDay(sessions[i].startsAt)}: ${STATUS_LABEL[status]}`}
                      />
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="p-6 text-center text-muted-foreground">Không tìm thấy sinh viên nào.</p>}
      </section>
      <Legend />
      <Dialog open={Boolean(student)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogPopup>
          {student && (
            <>
              <DialogHeader>
                <DialogTitle>{student.name}</DialogTitle>
                <DialogDescription>MSSV {student.code}</DialogDescription>
              </DialogHeader>
              <div className="space-y-5 pb-6">
                <p>
                  Đi học {percent(student.rate)}, vắng {student.absent} buổi.
                  <span className="block text-muted-foreground">{FACE[student.face]}</span>
                </p>
                <ul className="space-y-1">
                  {student.cells.map(
                    (status, i) =>
                      status && (
                        <li key={sessions[i].id}>
                          <Link
                            href={`/lecturer/sessions/${sessions[i].id}`}
                            className="flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-accent"
                          >
                            <StatusMark status={status} />
                            {formatDay(sessions[i].startsAt)}
                            <span className="ml-auto text-muted-foreground">{STATUS_LABEL[status]}</span>
                          </Link>
                        </li>
                      ),
                  )}
                </ul>
                <ActionButton
                  size="lg"
                  className="text-destructive"
                  action={removeStudentAction.bind(null, classId, student.id)}
                  confirm={`Xoá ${student.name} khỏi lớp? Kết quả điểm danh của bạn này sẽ không còn hiện trong lớp.`}
                >
                  Xoá khỏi lớp
                </ActionButton>
              </div>
            </>
          )}
        </DialogPopup>
      </Dialog>
    </div>
  );
}

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground">
      {(["present", "late", "absent", "excused", "flagged"] as const).map((s) => (
        <li key={s} className="flex items-center gap-1.5" aria-hidden>
          <StatusMark status={s} /> {STATUS_LABEL[s]}
        </li>
      ))}
    </ul>
  );
}
