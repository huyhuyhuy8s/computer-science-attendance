import { expect, test } from "vite-plus/test";
import { attendanceRate, attendanceStatus } from "@lib/attendance";
import { locationVerdict } from "@lib/campus";
import { matchFaces, poseMatches, selfieFace, similarity, template } from "@lib/face";
import { parsePastedStudents, parseRoster } from "@lib/roster";
import { signInError } from "@lib/school-accounts";
import { addDays, instant, localDate, weekdayOf } from "@lib/time";
import { meetings, overlaps } from "@lib/timetable";

const onTimeUntil = new Date("2026-12-22T11:10:00Z");
const at = (iso: string) => new Date(iso);

test("attendance: the lecturer wins, then the check-in, then leave, then the clock", () => {
  const closed = { state: "closed" as const, onTimeUntil };
  const open = { state: "open" as const, onTimeUntil };
  const inTime = { at: onTimeUntil, state: "accepted" as const };
  const tooLate = { at: at("2026-12-22T11:10:01Z"), state: "accepted" as const };
  expect(attendanceStatus(closed, { checkIn: inTime })).toBe("present");
  expect(attendanceStatus(closed, { checkIn: tooLate })).toBe("late");
  expect(attendanceStatus(closed, { checkIn: { ...inTime, state: "flagged" } })).toBe("flagged");
  expect(attendanceStatus(closed, { checkIn: { ...tooLate, state: "approved" } })).toBe("late");
  expect(attendanceStatus(closed, { checkIn: { ...inTime, state: "rejected" } })).toBe("absent");
  expect(attendanceStatus(closed, {})).toBe("absent");
  expect(attendanceStatus(open, {})).toBe("pending");
  expect(attendanceStatus({ state: "unconfirmed", onTimeUntil }, {})).toBe("pending");
  expect(attendanceStatus(closed, { leaveApproved: true })).toBe("excused");
  expect(attendanceStatus(closed, { leaveApproved: true, checkIn: inTime })).toBe("present");
  expect(attendanceStatus(closed, { checkIn: inTime, correction: "absent" })).toBe("absent");
});

test("the rate leaves out excused and undecided sessions", () => {
  expect(attendanceRate(["present", "late", "absent", "excused", "pending", "flagged"])).toBeCloseTo(2 / 3);
  expect(attendanceRate(["excused"])).toBeNull();
});

test("Vietnamese dates and times", () => {
  expect(instant("2026-12-22", "18:00:00").toISOString()).toBe("2026-12-22T11:00:00.000Z");
  expect(localDate(at("2026-12-22T17:30:00Z"))).toBe("2026-12-23"); // past midnight in Vietnam
  expect(weekdayOf("2026-12-22")).toBe(1);
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
});

const slot = {
  id: "s",
  classId: "c",
  weekday: 1,
  startTime: "18:00:00",
  endTime: "20:30:00",
  room: "A1",
  validFrom: "2026-12-01",
  validTo: "2026-12-29",
};
const moved = { scheduleId: "s", kind: "moved" as const, newStart: "08:00:00", newEnd: "10:00:00", newRoom: null };

test("weekly meetings, cancelled and moved", () => {
  const exceptions = [
    { ...moved, onDate: "2026-12-15", newDate: "2026-12-17" },
    { ...moved, onDate: "2026-12-08", kind: "cancelled" as const, newDate: null, newStart: null, newEnd: null },
  ];
  const list = meetings([slot], exceptions, "2026-12-01", "2027-01-31");
  expect(list.map((m) => [m.onDate, localDate(m.startsAt), m.change])).toEqual([
    ["2026-12-01", "2026-12-01", null],
    ["2026-12-08", "2026-12-08", "cancelled"],
    ["2026-12-15", "2026-12-17", "moved"],
    ["2026-12-22", "2026-12-22", null],
    ["2026-12-29", "2026-12-29", null],
  ]);
  // Found by the day it is held, not by its regular day.
  expect(meetings([slot], exceptions, "2026-12-17", "2026-12-17")).toHaveLength(1);
  expect(meetings([slot], exceptions, "2026-12-15", "2026-12-15")).toHaveLength(0);
});

test("overlapping slots", () => {
  expect(overlaps(slot, { ...slot, startTime: "20:00:00", endTime: "21:00:00" })).toBe(true);
  expect(overlaps(slot, { ...slot, startTime: "20:30:00", endTime: "21:00:00" })).toBe(false);
  expect(overlaps(slot, { ...slot, validFrom: "2026-12-30", validTo: "2027-01-30" })).toBe(false);
});

const campuses = [
  { south: 10.84979, west: 106.76911, north: 10.85436, east: 106.77432 },
  { south: 16.07, west: 108.14, north: 16.08, east: 108.16 },
];
test.each([
  ["inside", 10.852, 106.772, 20, "on_campus"],
  ["just outside the gate", 10.8493, 106.772, 20, "on_campus"],
  ["inside, but the fix is a guess", 10.852, 106.772, 800, "uncertain"],
  ["1 km away, imprecise", 10.841, 106.772, 1500, "uncertain"],
  ["1 km away", 10.841, 106.772, 30, "off_campus"],
  ["at home across town", 10.776, 106.7, 60, "off_campus"],
  ["at the second campus", 16.075, 108.15, 20, "on_campus"],
  ["between the two", 13, 107.5, 60, "off_campus"],
])("location: %s", (_, latitude, longitude, accuracy, verdict) => {
  expect(locationVerdict(campuses, { latitude, longitude, accuracy })).toBe(verdict);
});

test("head poses", () => {
  const front = { yaw: -0.001, pitch: 0.577 };
  const measured = {
    front,
    left: { yaw: 0.31, pitch: 0.551 },
    right: { yaw: -0.29, pitch: 0.542 },
    up: { yaw: -0.011, pitch: 0.439 },
    down: { yaw: -0.006, pitch: 0.678 },
  };
  for (const [step, face] of Object.entries(measured) as [keyof typeof measured, typeof front][])
    expect(poseMatches(step, face, front.pitch), step).toBe(true);
  expect(poseMatches("left", measured.right, front.pitch)).toBe(false);
  expect(poseMatches("right", front, front.pitch)).toBe(false);
  // What a flat print can reach when tilted is not a turned head.
  expect(poseMatches("left", { yaw: 0.2, pitch: 0.55 }, front.pitch)).toBe(false);
  expect(poseMatches("up", front, front.pitch)).toBe(false);
});

const face = (size: number) => ({
  bbox: [0, 0, size, size] as [number, number, number, number],
  quality: 1,
  yaw: 0,
  pitch: 0.5,
  embedding: [],
});
test("a selfie shows one person; small faces behind are fine", () => {
  expect(selfieFace([])).toBe("none");
  expect(selfieFace([face(30), face(200)])).toMatchObject({ bbox: [0, 0, 200, 200] });
  expect(selfieFace([face(150), face(200)])).toBe("several");
});

test("each face and each student is matched once, best score first", () => {
  const gallery = new Map([
    ["a", [1, 0, 0]],
    ["b", [0.8, 0.6, 0]],
  ]);
  const found = matchFaces(
    [
      [0.95, 0.3122, 0],
      [0, 0, 1],
    ],
    gallery,
    0.4,
  );
  expect([...found.keys()]).toEqual(["a"]);
});

test("a template is as long as an embedding, and closer to a new photo than either scan", () => {
  const scans = [
    [0.6, 0.8, 0],
    [0.6, 0, 0.8],
  ];
  const own = template(scans);
  expect(Math.hypot(...own)).toBeCloseTo(1);
  const photo = [1, 0, 0];
  expect(similarity(photo, own)).toBeGreaterThan(Math.max(...scans.map((s) => similarity(photo, s))));
});

const ROWS = [
  ["TRƯỜNG ĐẠI HỌC X"],
  ["", "", "Học kỳ: HK01 - Năm học: 2026-2027"],
  ["Môn học/Nhóm: Thị giác máy tính (CV101) - Nhóm 01"],
  ["TT", "Mã SV", "", "Họ và tên lót", "Tên", "Ngày sinh"],
  [1, "2600001", "", "Trần Thị ", "Bình", "01/02/2004"],
  [2, 2600002, "", "Lê  Văn", "Cường", ""],
  [3, "", "", "Dòng", "Trống"],
  [4, "2600001", "", "Trùng", "Mã"],
];

test("reads the university's roster export", () => {
  expect(parseRoster(ROWS)).toEqual({
    courseCode: "CV101",
    name: "Thị giác máy tính - Nhóm 01",
    semester: "HK01 2026-2027",
    semesterEnd: "2027-01-31",
    students: [
      { studentCode: "2600001", name: "Trần Thị Bình" },
      { studentCode: "2600002", name: "Lê Văn Cường" },
    ],
  });
  expect(() => parseRoster([["a", "b"]])).toThrow("Mã SV");
});

test("a shared domain gives nobody an account by itself", () => {
  const shared = { student: "school.edu", lecturer: "school.edu" };
  const who = { email: "an.nguyen@school.edu", emailVerified: true, hostedDomain: "school.edu" };
  expect(signInError(who, null, shared)).toBe("not_added");
  expect(signInError(who, { role: "student", isActive: true }, shared)).toBeNull();
  expect(signInError(who, { role: "lecturer", isActive: true }, shared)).toBeNull();
});

test("reads pasted students", () => {
  const { students, unreadable } = parsePastedStudents(
    "MSSV, Họ tên\n2600001, Trần Thị Bình\n2\t2600002\tLê Văn Cường\tc@x.vn\nkhông có mã\n",
  );
  expect(students.map((s) => s.studentCode)).toEqual(["2600001", "2600002"]);
  expect(students[0]).not.toHaveProperty("email");
  expect(students[1]).toMatchObject({ name: "Lê Văn Cường", email: "c@x.vn" });
  expect(unreadable).toEqual(["không có mã"]);
});
