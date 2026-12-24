import { eq } from "drizzle-orm";
import { utils, read, write } from "xlsx";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { db } from "@db";
import {
  checkInRefusals,
  checkIns,
  type Class,
  classes,
  faceEmbeddings,
  facePhotos,
  sessions,
  type User,
  users,
} from "@db/schema";
import { SCAN_STEPS, type ScanStep } from "@lib/face";
import { addDays, instant, localDate, MINUTE, weekdayOf } from "@lib/time";
import { createAccount, ensureAdmin } from "@server/accounts";
import {
  checkIn,
  crossCheckPhotos,
  decideCheckIn,
  position,
  startCheckIn,
  startWalkUp,
  walkUpCheckIn,
} from "@server/check-in";
import {
  addStudents,
  createClass,
  decideJoinRequest,
  findClass,
  openClasses,
  requestToJoin,
  updateSettings,
} from "@server/classes";
import { decideFaceScan, facePhotoFor, giveConsent, saveFaceScan, withdrawConsent } from "@server/faces";
import { appeal, askForLeave, decideAppeal, decideLeave, needsReview } from "@server/requests";
import { attendance, correctAttendance, decideSession, openSessionNow, syncSessions } from "@server/sessions";
import { classReport, readRosterFile } from "@server/spreadsheet";
import { addSlot, changeMeeting, meetingsBetween } from "@server/timetable";

/* The face service is replaced by one that reads the "photo" as text: "who:pose who:pose ...".
 * Each person is one axis; "an~binh" is a face between two people. Everything else is real. */

const PEOPLE = ["an", "binh", "chi", "stranger", "dung", "em"];
const POSE: Record<ScanStep, [number, number]> = {
  front: [0, 0.57],
  left: [0.3, 0.55],
  right: [-0.3, 0.55],
  up: [0, 0.44],
  down: [0, 0.68],
};
function embedding(who: string): number[] {
  const v = Array.from({ length: 512 }, () => 0);
  const names = who.split("~");
  for (const n of names) v[PEOPLE.indexOf(n)] = 1 / Math.sqrt(names.length);
  return v;
}
beforeEach(() => {
  vi.stubGlobal("fetch", async (_: string, init: { body: ArrayBuffer }) => {
    const photo = Buffer.from(init.body).toString();
    const faces = photo
      .split(" ")
      .filter(Boolean)
      .map((f, i) => {
        const [who, pose] = f.split(":") as [string, ScanStep];
        const [yaw, pitch] = POSE[pose];
        return { bbox: [i * 100, 0, i * 100 + 90, 90], quality: 1, yaw, pitch, embedding: embedding(who) };
      });
    return Response.json({ model_version: "test-1", faces });
  });
});
afterEach(() => vi.unstubAllGlobals());

const photo = (text: string) => new Blob([text]);
const HERE = { latitude: 10.852, longitude: 106.772, accuracy: 15 };

let teacher: User;
let other: User;
let cls: Class;
let an: User;
let binh: User;

beforeEach(async () => {
  await ensureAdmin("boss@gmail.com");
  const boss = (await db().query.users.findFirst())!;
  teacher = await createAccount(boss, { role: "lecturer", name: "Thầy A", email: "a@school.edu" });
  other = await createAccount(boss, { role: "lecturer", name: "Cô B", email: "b@school.edu" });
  cls = await createClass(
    teacher,
    { courseCode: "CV", name: "Thị giác máy tính", semester: "HK01", semesterEnd: addDays(localDate(new Date()), 60) },
    [
      { studentCode: "SV01", name: "An" },
      { studentCode: "SV02", name: "Bình" },
    ],
  );
  const find = async (code: string) => (await db().query.users.findFirst({ where: eq(users.studentCode, code) }))!;
  an = await find("SV01");
  binh = await find("SV02");
});

async function scan(student: User, who: string, over: Partial<Record<ScanStep, string>> = {}) {
  await giveConsent(student);
  const images = Object.fromEntries(SCAN_STEPS.map((s) => [s, photo(over[s] ?? `${who}:${s}`)]));
  await saveFaceScan(student, images as Record<ScanStep, Blob>);
}

async function goCheckIn(student: User, sessionId: string, who: string, over: object = {}) {
  const { token, turn } = await startCheckIn(student, sessionId);
  return checkIn(student, sessionId, {
    token,
    position: HERE,
    front: photo(`${who}:front`),
    turned: photo(`${who}:${turn}`),
    deviceId: student.id,
    ...over,
  });
}

const statusOf = async (sessionId: string, student: User) => {
  const session = (await db().query.sessions.findFirst({ where: eq(sessions.id, sessionId) }))!;
  return (await attendance([session])).get(sessionId)!.find((r) => r.student.id === student.id)?.status;
};
const refusals = async () =>
  (await db().select().from(checkInRefusals).orderBy(checkInRefusals.id)).map((r) => r.reason);
const shift = (sessionId: string, set: Partial<typeof sessions.$inferInsert>) =>
  db().update(sessions).set(set).where(eq(sessions.id, sessionId));

test("a check-in counts at once: present in time, late after the limit", async () => {
  await scan(an, "an");
  await scan(binh, "binh");
  const session = await openSessionNow(teacher, cls.id);
  expect((await goCheckIn(an, session.id, "an")).state).toBe("accepted");
  await shift(session.id, { onTimeUntil: new Date(Date.now() - MINUTE) });
  await db()
    .update(checkIns)
    .set({ at: new Date(Date.now() - 2 * MINUTE) });
  await goCheckIn(binh, session.id, "binh");
  expect(await statusOf(session.id, an)).toBe("present");
  expect(await statusOf(session.id, binh)).toBe("late");
  await expect(goCheckIn(an, session.id, "an")).rejects.toThrow("đã điểm danh");
});

test("blocked: wrong face, off campus, no scan, wrong turn, someone else's challenge, closed", async () => {
  const session = await openSessionNow(teacher, cls.id);
  await expect(startCheckIn(an, session.id)).rejects.toThrow("đăng ký khuôn mặt");
  await scan(an, "an");
  await scan(binh, "binh");
  const away = { ...HERE, latitude: 10.776 };
  await expect(goCheckIn(an, session.id, "stranger")).rejects.toThrow("không khớp");
  await expect(goCheckIn(an, session.id, "an", { position: away })).rejects.toThrow("ngoài trường");
  await expect(goCheckIn(an, session.id, "an", { turned: photo("an:front") })).rejects.toThrow("đúng hướng");
  await expect(goCheckIn(an, session.id, "an", { front: photo("an:front binh:front") })).rejects.toThrow("nhiều");
  const { token, turn } = await startCheckIn(binh, session.id);
  await expect(goCheckIn(an, session.id, "an", { token })).rejects.toThrow("hết hạn");
  // Turning the challenge around breaks its signature.
  const flipped = token.replace(turn, turn === "left" ? "right" : "left");
  await expect(goCheckIn(binh, session.id, "binh", { token: flipped })).rejects.toThrow("hết hạn");
  await shift(session.id, { closesAt: new Date(Date.now() - 1) });
  await expect(startCheckIn(an, session.id)).rejects.toThrow("đã đóng");
  expect(await db().$count(checkIns)).toBe(0);
  expect(await refusals()).toEqual(["wrong_face", "off_campus", "wrong_pose", "bad_photo"]);
});

test("the refusal log holds a time and a reason, never who, and forgets after 90 days", async () => {
  await scan(an, "an");
  await expect(walkUp("an")).rejects.toThrow("không có lớp nào");
  await openSessionNow(teacher, cls.id);
  await walkUp("an");
  await expect(walkUp("an")).rejects.toThrow("đã điểm danh");
  await expect(walkUp("stranger")).rejects.toThrow("Không nhận ra");
  await expect(walkUp("an", { turned: "stranger:left stranger:right" })).rejects.toThrow();
  const rows = await db().select().from(checkInRefusals).orderBy(checkInRefusals.id);
  expect(rows.map((r) => r.reason).slice(0, 3)).toEqual(["no_open_class", "already_checked_in", "not_recognised"]);
  expect(Object.keys(rows[0]).toSorted()).toEqual(["at", "id", "reason"]);
  await db()
    .update(checkInRefusals)
    .set({ at: new Date(Date.now() - 91 * 24 * 60 * MINUTE) })
    .where(eq(checkInRefusals.reason, "no_open_class"));
  await syncSessions();
  expect(await refusals()).not.toContain("no_open_class");
  expect(await refusals()).toContain("not_recognised");
});

test("a missing or broken location is no location", () => {
  const ok = { latitude: "10.852", longitude: "106.772", accuracy: "15" };
  expect(position.parse(ok)).toEqual(HERE);
  for (const bad of [
    { ...ok, accuracy: "" },
    { ...ok, latitude: null },
    { ...ok, longitude: "abc" },
  ])
    expect(position.safeParse(bad).success).toBe(false);
});

test("a student outside the class can't check in", async () => {
  const session = await openSessionNow(teacher, cls.id);
  const boss = (await db().query.users.findFirst({ where: eq(users.role, "admin") }))!;
  const chi = await createAccount(boss, { role: "student", name: "Chi", studentCode: "SV03" });
  await scan(chi, "chi");
  await expect(startCheckIn(chi, session.id)).rejects.toThrow("không có trong lớp");
});

test("suspicious check-ins wait for the lecturer", async () => {
  await scan(an, "an");
  const session = await openSessionNow(teacher, cls.id);
  const saved = await goCheckIn(an, session.id, "an~stranger~chi~binh~dung~em", {
    position: { ...HERE, accuracy: 900 },
  });
  expect(saved).toMatchObject({ state: "flagged", flags: ["location_uncertain", "face_borderline"] });
  expect(await statusOf(session.id, an)).toBe("flagged");
  await expect(decideCheckIn(other, saved.id, true)).rejects.toThrow();
  await decideCheckIn(teacher, saved.id, true);
  expect(await statusOf(session.id, an)).toBe("present");
  await expect(decideCheckIn(teacher, saved.id, false)).rejects.toThrow("đã được xử lý");
});

test("one phone for two students flags both", async () => {
  await scan(an, "an");
  await scan(binh, "binh");
  const session = await openSessionNow(teacher, cls.id);
  await goCheckIn(an, session.id, "an", { deviceId: "same" });
  await goCheckIn(binh, session.id, "binh", { deviceId: "same" });
  expect((await db().query.checkIns.findMany()).map((c) => [c.state, c.flags])).toEqual([
    ["flagged", ["shared_device"]],
    ["flagged", ["shared_device"]],
  ]);
});

test("the class photo flags who isn't in it, and a later photo clears the flag", async () => {
  await scan(an, "an");
  await scan(binh, "binh");
  const session = await openSessionNow(teacher, cls.id);
  await goCheckIn(an, session.id, "an");
  await goCheckIn(binh, session.id, "binh");
  await expect(crossCheckPhotos(other, session.id, [photo("an:front")])).rejects.toThrow();
  expect(await crossCheckPhotos(teacher, session.id, [photo("an:front stranger:front")])).toMatchObject({ missing: 1 });
  expect(await statusOf(session.id, an)).toBe("present");
  expect(await statusOf(session.id, binh)).toBe("flagged");
  expect(await crossCheckPhotos(teacher, session.id, [photo("binh:front")])).toMatchObject({ missing: 0, seen: 2 });
  expect(await statusOf(session.id, binh)).toBe("present");
});

test("face scan: consent first, right poses, one person, not a classmate's face", async () => {
  await expect(saveFaceScan(an, {} as Record<ScanStep, Blob>)).rejects.toThrow("đồng ý");
  await expect(scan(an, "an", { left: "an:front" })).rejects.toThrow("đúng hướng");
  await expect(scan(an, "an", { down: "stranger:down" })).rejects.toThrow("cùng một người");
  await scan(an, "an");
  await expect(scan(binh, "an")).rejects.toThrow("cùng lớp");
  expect(await db().$count(faceEmbeddings)).toBe(5);
});

test("face scan: the lecturer compares one photo, which is then deleted; a new scan is flagged again", async () => {
  await scan(an, "an");
  expect(await facePhotoFor(other, an.id)).toBeNull();
  expect(await facePhotoFor(binh, an.id)).toBeNull();
  expect((await facePhotoFor(teacher, an.id))?.toString()).toBe("an:front");
  expect((await needsReview(teacher)).scans).toHaveLength(1);
  await decideFaceScan(teacher, an.id, true);
  expect(await db().$count(facePhotos)).toBe(0);
  expect((await needsReview(teacher)).scans).toHaveLength(0);
  await scan(an, "an");
  expect((await needsReview(teacher)).scans[0].scan.replaced).toBe(true);
  await decideFaceScan(teacher, an.id, false);
  expect(await db().$count(faceEmbeddings)).toBe(0);
});

test("withdrawing consent deletes every face record", async () => {
  await scan(an, "an");
  await withdrawConsent(an);
  expect(await db().$count(faceEmbeddings)).toBe(0);
  expect(await db().$count(facePhotos)).toBe(0);
  await expect(saveFaceScan(an, {} as Record<ScanStep, Blob>)).rejects.toThrow("đồng ý");
});

/** A weekly slot whose next meeting starts tomorrow at 18:00; returns that date and start. */
async function tomorrowSlot() {
  const date = addDays(localDate(new Date()), 1);
  await addSlot(teacher, cls.id, {
    weekday: weekdayOf(date),
    startTime: "18:00",
    endTime: "20:30",
    room: "A1",
    validFrom: localDate(new Date()),
  });
  const [meeting] = await meetingsBetween([cls.id], date, date);
  return { date, start: instant(date, "18:00"), scheduleId: meeting.scheduleId };
}
const after = (d: Date, minutes: number) => new Date(d.getTime() + minutes * MINUTE);
const allSessions = () => db().query.sessions.findMany();

test("timetable sessions open 30 minutes early, once, and ask when nobody came", async () => {
  const { start } = await tomorrowSlot();
  await syncSessions(after(start, -31));
  expect(await allSessions()).toHaveLength(0);
  await Promise.all([syncSessions(after(start, -30)), syncSessions(after(start, -30))]);
  const [session] = await allSessions();
  expect(session).toMatchObject({ state: "open", onTimeUntil: after(start, 10), closesAt: after(start, 30) });
  await syncSessions(after(start, 30));
  expect((await allSessions()).map((s) => s.state)).toEqual(["unconfirmed"]);
  expect(await statusOf(session.id, an)).toBe("pending");
  await expect(decideSession(other, session.id, "held")).rejects.toThrow();
  await decideSession(teacher, session.id, "held");
  // Enrolled before it closed, so absent. (The meeting is tomorrow; the roster is from today.)
  expect(await statusOf(session.id, an)).toBe("absent");
});

test("with one check-in, everybody else is absent once it closes", async () => {
  await scan(an, "an");
  const { start } = await tomorrowSlot();
  await syncSessions(start);
  const [session] = await allSessions();
  await goCheckIn(an, session.id, "an");
  await syncSessions(after(start, 30));
  expect(await statusOf(session.id, an)).toBe("present");
  expect(await statusOf(session.id, binh)).toBe("absent");
});

test("a cancelled meeting never opens; a moved one opens at its new time", async () => {
  const { date, start, scheduleId } = await tomorrowSlot();
  await changeMeeting(teacher, scheduleId, date, { kind: "cancelled" });
  await syncSessions(start);
  expect(await allSessions()).toHaveLength(0);
  const newDate = addDays(date, 1);
  await changeMeeting(teacher, scheduleId, date, { kind: "moved", newDate, newStart: "08:00", newEnd: "10:00" });
  await syncSessions(start);
  expect(await allSessions()).toHaveLength(0);
  await syncSessions(instant(newDate, "08:00"));
  expect(await allSessions()).toHaveLength(1);
  await expect(changeMeeting(teacher, scheduleId, date, { kind: "regular" })).rejects.toThrow("đã mở");
});

test("leave: asked before class, approved, excused; coming anyway counts as present", async () => {
  await scan(an, "an");
  const { date, start, scheduleId } = await tomorrowSlot();
  await askForLeave(an, scheduleId, date, "Em đi công tác");
  await askForLeave(binh, scheduleId, date, "Em bị ốm ạ");
  await expect(askForLeave(an, scheduleId, date, "Em đi công tác")).rejects.toThrow("đã xin nghỉ");
  const { leave } = await needsReview(teacher);
  expect((await needsReview(other)).leave).toHaveLength(0);
  for (const { request } of leave) await decideLeave(teacher, request.id, true);
  await syncSessions(start);
  const [session] = await allSessions();
  await goCheckIn(an, session.id, "an");
  await syncSessions(after(start, 30));
  expect(await statusOf(session.id, an)).toBe("present");
  expect(await statusOf(session.id, binh)).toBe("excused");
});

test("corrections after closing carry a reason and an author; appeals end in one", async () => {
  const session = await openSessionNow(teacher, cls.id);
  await expect(appeal(an, session.id, "Em có mặt mà")).rejects.toThrow("đã đóng");
  await decideSession(teacher, session.id, "close");
  expect(await statusOf(session.id, an)).toBe("absent");
  await expect(correctAttendance(teacher, session.id, an.id, { status: "present", reason: "" })).rejects.toThrow(
    "lý do",
  );
  await expect(correctAttendance(other, session.id, an.id, { status: "present", reason: "Có mặt" })).rejects.toThrow();
  await correctAttendance(teacher, session.id, an.id, { status: "late", reason: "Điện thoại hỏng" });
  const closed = (await allSessions())[0];
  const [mine] = (await attendance([closed], an.id)).get(session.id)!;
  expect(mine).toMatchObject({ status: "late", correction: { reason: "Điện thoại hỏng", by: "Thầy A" } });

  await appeal(binh, session.id, "Em có mặt từ đầu giờ");
  await expect(appeal(binh, session.id, "Em có mặt từ đầu giờ")).rejects.toThrow("đang chờ");
  const [waiting] = (await needsReview(teacher)).appeals;
  expect(waiting.current).toBe("absent");
  await decideAppeal(teacher, waiting.appeal.id, true, { status: "present" });
  expect(await statusOf(session.id, binh)).toBe("present");
});

test("joining a class needs the lecturer, and earlier sessions don't count against the student", async () => {
  const boss = (await db().query.users.findFirst({ where: eq(users.role, "admin") }))!;
  const chi = await createAccount(boss, { role: "student", name: "Chi", studentCode: "SV03" });
  const session = await openSessionNow(teacher, cls.id);
  await decideSession(teacher, session.id, "close");
  await expect(requestToJoin(chi, cls.id)).rejects.toThrow("không nhận");
  await updateSettings(teacher, cls.id, { onTimeMinutes: 10, closeMinutes: 30, allowJoinRequests: true });
  await requestToJoin(chi, cls.id);
  const [{ request }] = (await needsReview(teacher)).joins;
  await expect(decideJoinRequest(other, request.id, true)).rejects.toThrow();
  await decideJoinRequest(teacher, request.id, false);
  expect((await openClasses(chi.id, ""))[0].request).toBe("rejected");
  await requestToJoin(chi, cls.id);
  await decideJoinRequest(teacher, (await needsReview(teacher)).joins[0].request.id, true);
  expect(await openClasses(chi.id, "")).toHaveLength(0);
  expect(await statusOf(session.id, chi)).toBeUndefined();
});

test("lecturers only reach their own classes", async () => {
  expect(await findClass(teacher, cls.id)).not.toBeNull();
  expect(await findClass(other, cls.id)).toBeNull();
  expect(await findClass(an, cls.id)).toBeNull();
  await expect(addStudents(other, cls.id, [{ studentCode: "SV09", name: "X" }])).rejects.toThrow();
});

test("an address held by an admin is reported, and nothing is half imported", async () => {
  const boss = (await db().query.users.findFirst({ where: eq(users.role, "admin") }))!;
  await createAccount(boss, { role: "admin", name: "Admin 2", email: "sv08@student.school.edu" });
  const rows = [
    { studentCode: "SV07", name: "Mới" },
    { studentCode: "SV08", name: "Trùng" },
  ];
  await expect(createClass(teacher, { ...cls, name: "Khác" }, rows)).rejects.toThrow("SV08");
  expect(await db().$count(classes)).toBe(1);
  expect(await db().$count(users, eq(users.studentCode, "SV07"))).toBe(0);
});

test("a list with addresses, for schools whose addresses don't contain the code", async () => {
  // Signed in before being listed, so the code came from the address.
  const early = await createAccount((await db().query.users.findFirst({ where: eq(users.role, "admin") }))!, {
    role: "student",
    name: "Dũng",
    studentCode: "dung.le",
  });
  const added = await addStudents(teacher, cls.id, [
    { studentCode: "SV11", name: "Chi", email: "chi.pham@student.school.edu" },
    { studentCode: "SV12", name: "Dũng", email: early.email },
    { studentCode: "SV13", name: "Em", email: "em@gmail.com" },
  ]);
  expect(added).toBe(3);
  const emailOf = async (code: string) =>
    (await db().query.users.findFirst({ where: eq(users.studentCode, code) }))?.email;
  expect(await emailOf("SV11")).toBe("chi.pham@student.school.edu");
  expect(await emailOf("SV12")).toBeUndefined(); // no second account for the same person
  expect(await emailOf("SV13")).toBe("sv13@student.school.edu"); // a personal address can't sign in
});

test("reads real .xls and .xlsx files, and writes the report", async () => {
  const book = utils.book_new();
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([
      ["Mã SV", "Họ và tên"],
      [2600001, "Trần Thị Bình"],
    ]),
    "S",
  );
  for (const type of ["biff8", "xlsx"] as const) {
    const file = new File([new Uint8Array(write(book, { type: "buffer", bookType: type }) as Buffer)], "ds");
    expect((await readRosterFile(file)).students).toEqual([{ studentCode: "2600001", name: "Trần Thị Bình" }]);
  }
  await expect(readRosterFile(new File(["a,b"], "ds.xlsx"))).rejects.toThrow("Excel");

  await db().update(users).set({ name: "=HYPERLINK(1)" }).where(eq(users.id, an.id));
  const session = await openSessionNow(teacher, cls.id);
  await decideSession(teacher, session.id, "close");
  await correctAttendance(teacher, session.id, binh.id, { status: "present", reason: "Có mặt" });
  const sheet = read(await classReport(cls)).Sheets["Chuyên cần"];
  const rows = utils.sheet_to_json<string[]>(sheet, { header: 1 });
  expect(rows[2].slice(0, 3)).toEqual(["SV01", "=HYPERLINK(1)", "Vắng"]);
  expect(rows[3].slice(2)).toEqual(["Có mặt", 1, 0, 0, 0, 100]);
  expect(sheet.B3.f).toBeUndefined(); // text, not a formula
});

async function walkUp(who: string, over: { where?: object; turned?: string; deviceId?: string } = {}) {
  const { token, turn } = await startWalkUp({ ...HERE, ...over.where });
  return walkUpCheckIn({
    token,
    front: photo(`${who}:front`),
    turned: photo(over.turned ?? `${who}:${turn}`),
    deviceId: over.deviceId ?? who,
  });
}

test("without an account: the face finds the student and the class that is open", async () => {
  await scan(an, "an");
  await scan(binh, "binh");
  await expect(walkUp("an")).rejects.toThrow("không có lớp nào");
  const session = await openSessionNow(teacher, cls.id);
  expect(await walkUp("an")).toMatchObject({
    name: "An",
    className: cls.name,
    saved: { state: "accepted", flags: [] },
  });
  expect(await statusOf(session.id, an)).toBe("present");
  await expect(walkUp("an")).rejects.toThrow("An đã điểm danh");
  // Not precise enough to tell campus from next door: waits for the lecturer.
  expect((await walkUp("binh", { where: { accuracy: 900 } })).saved.flags).toEqual(["location_uncertain"]);
});

test("without an account: strangers, unclear faces, wrong places and other classes are refused", async () => {
  await scan(an, "an");
  await scan(binh, "binh");
  const elsewhere = await createClass(
    teacher,
    { courseCode: "X", name: "Lớp khác", semester: "HK01", semesterEnd: addDays(localDate(new Date()), 60) },
    [{ studentCode: "SV03", name: "Chi" }],
  );
  const chi = (await db().query.users.findFirst({ where: eq(users.studentCode, "SV03") }))!;
  await scan(chi, "chi");
  const session = await openSessionNow(teacher, cls.id);
  await expect(walkUp("stranger")).rejects.toThrow("Không nhận ra");
  await expect(walkUp("an~binh")).rejects.toThrow("Không nhận ra"); // fits two people equally
  await expect(walkUp("chi")).rejects.toThrow("Không nhận ra"); // enrolled, but that class isn't open
  await expect(walkUp("an", { where: { latitude: 10.776 } })).rejects.toThrow("ngoài trường");
  await expect(walkUp("an", { turned: "an:front" })).rejects.toThrow("đúng hướng");
  await expect(walkUp("an", { turned: "binh:left binh:right" })).rejects.toThrow();
  // A signed-in student's challenge skips the location check here, so it isn't accepted.
  const { token, turn } = await startCheckIn(an, session.id);
  const own = { token, front: photo("an:front"), turned: photo(`an:${turn}`), deviceId: "d" };
  await expect(walkUpCheckIn(own)).rejects.toThrow("hết hạn");
  expect(await db().$count(checkIns)).toBe(0);
  await openSessionNow(teacher, elsewhere.id);
  expect((await walkUp("chi")).className).toBe("Lớp khác");
});

test("without an account: one phone for two students is flagged, a locked or withdrawn student isn't found", async () => {
  await scan(an, "an");
  await scan(binh, "binh");
  const session = await openSessionNow(teacher, cls.id);
  await walkUp("an", { deviceId: "one" });
  expect((await walkUp("binh", { deviceId: "one" })).saved.flags).toEqual(["shared_device"]);
  expect(await statusOf(session.id, an)).toBe("flagged");
  await db().delete(checkIns);
  await withdrawConsent(an);
  await expect(walkUp("an")).rejects.toThrow("Không nhận ra");
  await db().update(users).set({ isActive: false }).where(eq(users.id, binh.id));
  await expect(walkUp("binh")).rejects.toThrow("Không nhận ra");
});
