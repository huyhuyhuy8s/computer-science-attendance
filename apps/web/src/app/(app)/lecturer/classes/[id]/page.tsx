import { Field, FieldDescription, FieldLabel } from "@cone-labs/design/field";
import { Input } from "@cone-labs/design/input";
import { NativeSelect, NativeSelectOption } from "@cone-labs/design/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@cone-labs/design/tabs";
import { Textarea } from "@cone-labs/design/textarea";
import { Button } from "@cone-labs/design/button";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  addSlotAction,
  addStudentsAction,
  changeMeetingAction,
  openSessionAction,
  removeSlotAction,
  removeStudentAction,
  updateSettingsAction,
} from "@app/(app)/lecturer/actions";
import { ActionButton, ActionForm, FormDialog } from "@components/action-form";
import { Nothing, PageTitle, Section } from "@components/section";
import { SessionLine } from "@components/session-line";
import type { Class, Session } from "@db/schema";
import { attendanceRate, countStatuses } from "@lib/attendance";
import { requireRole } from "@lib/current-user";
import { addDays, formatClock, formatDate, formatDay, localDate, WEEKDAYS } from "@lib/time";
import { findClass } from "@server/classes";
import { rosterOf } from "@server/roster";
import { scanStates } from "@server/requests";
import { attendance, type AttendanceRow, classSessions } from "@server/sessions";
import { classSchedules, meetingsBetween } from "@server/timetable";

export const metadata: Metadata = { title: "Lớp" };

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("lecturer", "admin");
  const cls = await findClass(user, (await params).id);
  if (!cls) notFound();
  const sessions = await classSessions(cls.id);
  const rows = await attendance(sessions);
  return (
    <>
      <PageTitle title={cls.name} detail={`${cls.courseCode} · ${cls.semester} · đến ${formatDate(cls.semesterEnd)}`}>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<a href={`/lecturer/classes/${cls.id}/report`} download />}
        >
          Xuất Excel
        </Button>
        <ActionButton
          variant="default"
          action={openSessionAction.bind(null, cls.id)}
          confirm="Mở điểm danh ngay bây giờ cho lớp này? Dùng cho buổi học ngoài lịch."
        >
          Mở buổi ngoài lịch
        </ActionButton>
      </PageTitle>
      <Tabs defaultValue="sessions">
        <TabsList>
          <TabsTrigger value="sessions">Buổi học</TabsTrigger>
          <TabsTrigger value="students">Sinh viên</TabsTrigger>
          <TabsTrigger value="timetable">Lịch</TabsTrigger>
          <TabsTrigger value="settings">Cài đặt</TabsTrigger>
        </TabsList>
        <TabsContent value="sessions" className="pt-6">
          {sessions.length ? (
            <ul className="divide-y border-y">
              {sessions.map((s) => (
                <li key={s.id}>
                  <SessionLine session={s} rows={rows.get(s.id) ?? []} />
                </li>
              ))}
            </ul>
          ) : (
            <Nothing>Chưa có buổi nào. Buổi học tự mở theo lịch của lớp.</Nothing>
          )}
        </TabsContent>
        <TabsContent value="students" className="pt-6">
          <Students cls={cls} sessions={sessions} rows={rows} />
        </TabsContent>
        <TabsContent value="timetable" className="space-y-8 pt-6">
          <Timetable cls={cls} />
        </TabsContent>
        <TabsContent value="settings" className="max-w-md pt-6">
          <ActionForm
            key={`${cls.onTimeMinutes} ${cls.closeMinutes} ${cls.allowJoinRequests}`}
            action={updateSettingsAction.bind(null, cls.id)}
            submit="Lưu cài đặt"
          >
            <Field>
              <FieldLabel htmlFor="onTimeMinutes">Tính đi trễ sau (phút)</FieldLabel>
              <Input
                id="onTimeMinutes"
                name="onTimeMinutes"
                type="number"
                min={0}
                max={240}
                required
                defaultValue={cls.onTimeMinutes}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="closeMinutes">Đóng điểm danh sau (phút)</FieldLabel>
              <Input
                id="closeMinutes"
                name="closeMinutes"
                type="number"
                min={0}
                max={240}
                required
                defaultValue={cls.closeMinutes}
              />
              <FieldDescription>Tính từ giờ bắt đầu. Áp dụng cho các buổi mở sau khi lưu.</FieldDescription>
            </Field>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                name="allowJoinRequests"
                defaultChecked={cls.allowJoinRequests}
                className="size-5 accent-primary"
              />
              Cho sinh viên ngoài danh sách xin tham gia
            </label>
          </ActionForm>
        </TabsContent>
      </Tabs>
    </>
  );
}

async function Students({
  cls,
  sessions,
  rows,
}: {
  cls: Class;
  sessions: Session[];
  rows: Map<string, AttendanceRow[]>;
}) {
  const roster = await rosterOf(cls.id);
  const scans = await scanStates(roster.map((s) => s.id));
  const held = sessions.filter((s) => s.state === "closed").flatMap((s) => rows.get(s.id) ?? []);
  const statuses = Map.groupBy(held, (r) => r.student.id);
  const face = (id: string) => (scans.has(id) ? (scans.get(id) ? "Đã xác minh" : "Chưa xác minh") : "Chưa quét mặt");
  return (
    <Section
      title={`${roster.length} sinh viên`}
      action={
        <FormDialog
          label="Thêm sinh viên"
          title="Thêm sinh viên"
          description="Dán danh sách hoặc chọn file Excel. Ai đã có trong lớp thì được bỏ qua."
          submit="Thêm vào lớp"
          action={addStudentsAction.bind(null, cls.id)}
        >
          <Field>
            <FieldLabel htmlFor="students">Mỗi dòng: MSSV, họ tên</FieldLabel>
            <Textarea
              id="students"
              name="students"
              rows={6}
              placeholder={"2600001, Nguyễn Văn An\n2600002, Trần Thị Bình"}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="file">Hoặc file Excel</FieldLabel>
            <Input id="file" name="file" type="file" accept=".xls,.xlsx" />
          </Field>
        </FormDialog>
      }
    >
      {!roster.length && <Nothing>Lớp chưa có sinh viên.</Nothing>}
      <ul className="divide-y border-y empty:hidden">
        {roster.map((s) => {
          const mine = (statuses.get(s.id) ?? []).map((r) => r.status);
          const rate = attendanceRate(mine);
          return (
            <li key={s.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium">{s.name}</p>
                <p className="text-sm text-muted-foreground">
                  <span className="tabular-nums">{s.studentCode}</span> · {face(s.id)}
                  {rate !== null && ` · Chuyên cần ${Math.round(rate * 100)}%, vắng ${countStatuses(mine).absent}`}
                </p>
              </div>
              <ActionButton
                variant="ghost"
                aria-label={`Xoá ${s.name} khỏi lớp`}
                action={removeStudentAction.bind(null, cls.id, s.id)}
                confirm={`Xoá ${s.name} khỏi lớp? Kết quả điểm danh của bạn này sẽ không còn hiện trong lớp.`}
              >
                Xoá
              </ActionButton>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

async function Timetable({ cls }: { cls: Class }) {
  const today = localDate(new Date());
  const [slots, upcoming] = await Promise.all([
    classSchedules(cls.id),
    meetingsBetween([cls.id], today, addDays(today, 28)),
  ]);
  const active = slots.filter((s) => s.validTo >= today);
  const now = new Date();
  return (
    <>
      <Section
        title="Khung giờ hằng tuần"
        action={
          <FormDialog
            label="Thêm khung giờ"
            title="Thêm khung giờ"
            description={`Lặp lại mỗi tuần đến ${formatDate(cls.semesterEnd)}.`}
            submit="Thêm khung giờ"
            action={addSlotAction.bind(null, cls.id)}
          >
            <Field>
              <FieldLabel htmlFor="weekday">Thứ</FieldLabel>
              <NativeSelect id="weekday" name="weekday">
                {WEEKDAYS.map((w, i) => (
                  <NativeSelectOption key={w} value={i}>
                    {w}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="startTime">Bắt đầu</FieldLabel>
                <Input id="startTime" name="startTime" type="time" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="endTime">Kết thúc</FieldLabel>
                <Input id="endTime" name="endTime" type="time" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="room">Phòng</FieldLabel>
                <Input id="room" name="room" maxLength={50} />
              </Field>
              <Field>
                <FieldLabel htmlFor="validFrom">Từ ngày</FieldLabel>
                <Input id="validFrom" name="validFrom" type="date" required defaultValue={today} />
              </Field>
            </div>
          </FormDialog>
        }
      >
        {active.length ? (
          <ul className="divide-y border-y">
            {active.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                <p>
                  <span className="font-medium">
                    {WEEKDAYS[s.weekday]}, {s.startTime.slice(0, 5)}–{s.endTime.slice(0, 5)}
                  </span>
                  {s.room && <span className="text-muted-foreground"> · Phòng {s.room}</span>}
                </p>
                <ActionButton
                  variant="ghost"
                  action={removeSlotAction.bind(null, s.id)}
                  confirm="Xoá khung giờ này? Các buổi đã học vẫn được giữ."
                >
                  Xoá
                </ActionButton>
              </li>
            ))}
          </ul>
        ) : (
          <Nothing>Thêm khung giờ để buổi học tự mở điểm danh.</Nothing>
        )}
      </Section>
      <Section title="Bốn tuần tới">
        {upcoming.length ? (
          <ul className="divide-y border-y">
            {upcoming.map((m) => (
              <li key={m.scheduleId + m.onDate} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <p className={m.change === "cancelled" ? "text-muted-foreground line-through" : ""}>
                  {formatDay(m.startsAt)}, {formatClock(m.startsAt)}–{formatClock(m.endsAt)}
                  {m.room && ` · Phòng ${m.room}`}
                  {m.change === "moved" && ` (dời từ ${formatDate(m.onDate)})`}
                </p>
                {m.startsAt > now && (
                  <div className="flex gap-2">
                    {m.change ? (
                      <ActionButton
                        action={changeMeetingAction.bind(null, m.scheduleId, m.onDate, "regular", undefined)}
                      >
                        Về lịch cũ
                      </ActionButton>
                    ) : (
                      <>
                        <ActionButton
                          action={changeMeetingAction.bind(null, m.scheduleId, m.onDate, "cancelled", undefined)}
                        >
                          Cho nghỉ
                        </ActionButton>
                        <FormDialog
                          label="Dời"
                          title="Dời buổi học"
                          description={formatDay(m.startsAt)}
                          submit="Dời buổi học"
                          action={changeMeetingAction.bind(null, m.scheduleId, m.onDate, "moved")}
                        >
                          <Field>
                            <FieldLabel htmlFor={`date-${m.onDate}`}>Ngày mới</FieldLabel>
                            <Input
                              id={`date-${m.onDate}`}
                              name="newDate"
                              type="date"
                              required
                              defaultValue={localDate(m.startsAt)}
                            />
                          </Field>
                          <div className="grid grid-cols-3 gap-4">
                            <Field>
                              <FieldLabel htmlFor={`start-${m.onDate}`}>Bắt đầu</FieldLabel>
                              <Input
                                id={`start-${m.onDate}`}
                                name="newStart"
                                type="time"
                                required
                                defaultValue={formatClock(m.startsAt)}
                              />
                            </Field>
                            <Field>
                              <FieldLabel htmlFor={`end-${m.onDate}`}>Kết thúc</FieldLabel>
                              <Input
                                id={`end-${m.onDate}`}
                                name="newEnd"
                                type="time"
                                required
                                defaultValue={formatClock(m.endsAt)}
                              />
                            </Field>
                            <Field>
                              <FieldLabel htmlFor={`room-${m.onDate}`}>Phòng</FieldLabel>
                              <Input
                                id={`room-${m.onDate}`}
                                name="newRoom"
                                maxLength={50}
                                defaultValue={m.room ?? ""}
                              />
                            </Field>
                          </div>
                        </FormDialog>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Nothing>Không có buổi học nào.</Nothing>
        )}
      </Section>
    </>
  );
}
