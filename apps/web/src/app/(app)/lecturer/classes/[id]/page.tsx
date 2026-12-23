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
  updateSettingsAction,
} from "@app/(app)/lecturer/actions";
import { ActionButton, ActionForm, FormDialog } from "@components/action-form";
import { Nothing, PageTitle, Section } from "@components/section";
import { Register } from "@components/register";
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

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

export default async function ClassPage({ params, searchParams }: Props) {
  const user = await requireRole("lecturer", "admin");
  const cls = await findClass(user, (await params).id);
  if (!cls) notFound();
  const sessions = await classSessions(cls.id);
  const rows = await attendance(sessions);
  return (
    <>
      <PageTitle title={cls.name} back={{ href: "/lecturer", label: "Lớp học" }}>
        <Button
          variant="outline"
          size="lg"
          nativeButton={false}
          render={<a href={`/lecturer/classes/${cls.id}/report`} download />}
        >
          Xuất Excel
        </Button>
        <ActionButton
          variant="default"
          action={openSessionAction.bind(null, cls.id)}
          confirm="Mở điểm danh ngay bây giờ cho lớp này?"
        >
          Mở điểm danh
        </ActionButton>
      </PageTitle>
      <Tabs defaultValue={(await searchParams).tab === "timetable" ? "timetable" : "sessions"}>
        <TabsList>
          <TabsTrigger value="sessions">Sổ điểm danh</TabsTrigger>
          <TabsTrigger value="timetable">Lịch và cài đặt</TabsTrigger>
        </TabsList>
        <TabsContent value="sessions" className="pt-6">
          <Students cls={cls} sessions={sessions} rows={rows} />
        </TabsContent>
        <TabsContent
          value="timetable"
          className="grid items-start gap-8 pt-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12"
        >
          <div className="min-w-0 space-y-8">
            <Timetable cls={cls} />
          </div>
          <Section title="Cài đặt">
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
          </Section>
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
  const unscanned = roster.filter((s) => !scans.has(s.id)).length;
  const held = sessions.filter((s) => s.state === "closed").flatMap((s) => rows.get(s.id) ?? []);
  const statuses = Map.groupBy(held, (r) => r.student.id);
  const cells = new Map(
    sessions.map((s) => [s.id, new Map((rows.get(s.id) ?? []).map((r) => [r.student.id, r.status]))]),
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          <span className="font-semibold">{roster.length} sinh viên</span>
          {unscanned > 0 && <span className="text-muted-foreground">, {unscanned} chưa đăng ký khuôn mặt</span>}
        </p>
        <FormDialog
          label="Thêm sinh viên"
          triggerProps={{ size: "lg" }}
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
      </div>
      {roster.length ? (
        <Register
          classId={cls.id}
          sessions={sessions.map(({ id, startsAt, state }) => ({
            id,
            startsAt,
            state,
            rate: attendanceRate((rows.get(id) ?? []).map((r) => r.status)),
          }))}
          students={roster.map((s) => {
            const mine = (statuses.get(s.id) ?? []).map((r) => r.status);
            return {
              id: s.id,
              name: s.name,
              code: s.studentCode ?? "",
              face: scans.has(s.id) ? (scans.get(s.id) ? "verified" : "scanned") : "none",
              rate: attendanceRate(mine),
              absent: countStatuses(mine).absent,
              cells: sessions.map((x) => cells.get(x.id)!.get(s.id) ?? null),
            };
          })}
        />
      ) : (
        <Nothing>Lớp chưa có sinh viên. Thêm danh sách để bắt đầu.</Nothing>
      )}
    </div>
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
