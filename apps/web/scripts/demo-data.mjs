// A made-up class of 59 with eight weeks of history, to show the app before real use.
//   DATABASE_URL=... node scripts/demo-data.mjs lecturer@example.com
// The lecturer (or admin) must already have an account. Run it again to start over.
import { createHash } from "node:crypto";
import pg from "pg";

const MINUTE = 60_000;
const DAY = 86_400_000;
const CODE = "DEMO-CV";
let seed = 7;
const random = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
const pick = (list) => list[Math.floor(random() * list.length)];
const id = (...parts) =>
  createHash("sha256")
    .update(["demo", ...parts].join(":"))
    .digest("hex")
    .slice(0, 32);

const FAMILY = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô"];
const MIDDLE = ["Văn", "Thị", "Minh", "Đức", "Ngọc", "Quang", "Thanh", "Gia", "Hoài", "Phương", "Bảo", "Tuấn"];
const GIVEN = [
  "An",
  "Anh",
  "Bình",
  "Châu",
  "Cường",
  "Dũng",
  "Duy",
  "Giang",
  "Hà",
  "Hải",
  "Hân",
  "Hiếu",
  "Hoa",
  "Huy",
  "Khang",
  "Khoa",
  "Lam",
  "Linh",
  "Long",
  "Mai",
  "Nam",
  "Nghĩa",
  "Nhi",
  "Phúc",
  "Quân",
  "Quyên",
  "Sơn",
  "Tâm",
  "Thảo",
  "Trang",
  "Trung",
  "Vy",
];

const email = process.argv[2]?.toLowerCase();
if (!email || !process.env.DATABASE_URL) throw new Error("usage: DATABASE_URL=... node scripts/demo-data.mjs <email>");
const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const insert = (table, row) =>
  db.query(
    `insert into ${table} (${Object.keys(row).join(",")}) values (${Object.keys(row)
      .map((_, i) => `$${i + 1}`)
      .join(",")})`,
    Object.values(row),
  );

await db.query("begin");
const lecturer = (await db.query("select id from users where email = $1 and role <> 'student'", [email])).rows[0]?.id;
if (!lecturer) throw new Error("no lecturer or admin with this email");
await db.query("delete from classes where course_code = $1", [CODE]);
await db.query("delete from users where student_code like 'DEMO%'");

const local = (ms) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
const today = local(Date.now());
const classId = id("class");
await insert("classes", {
  id: classId,
  course_code: CODE,
  name: "Thị giác máy tính (lớp mẫu)",
  semester: "HK01 2026-2027",
  semester_end: local(Date.now() + 45 * DAY),
  lecturer_id: lecturer,
  allow_join_requests: true,
  created_at: new Date(Date.now() - 70 * DAY),
});
const weekday = (new Date(today).getUTCDay() + 6) % 7;
const slot = id("slot");
await insert("schedules", {
  id: slot,
  class_id: classId,
  weekday: (weekday + 2) % 7,
  start_time: "18:00",
  end_time: "20:30",
  room: "A4-302",
  valid_from: local(Date.now() - 63 * DAY),
  valid_to: local(Date.now() + 45 * DAY),
  created_at: new Date(Date.now() - 70 * DAY),
});

const students = [];
for (let i = 1; i <= 59; i++) {
  const code = `DEMO${String(i).padStart(3, "0")}`;
  const s = {
    id: id("student", i),
    punctual: 0.55 + random() * 0.4,
    regular: i % 17 === 0 ? 0.55 : 0.88 + random() * 0.12,
  };
  students.push(s);
  await insert("users", {
    id: s.id,
    name: `${pick(FAMILY)} ${pick(MIDDLE)} ${pick(GIVEN)}`,
    email: `${code.toLowerCase()}@example.com`,
    email_verified: true,
    role: "student",
    student_code: code,
  });
  await insert("enrollments", { class_id: classId, student_id: s.id, created_at: new Date(Date.now() - 69 * DAY) });
}

const FLAGS = ["location_uncertain", "face_borderline", "shared_device"];
async function session(n, startsAt, state, share) {
  const sessionId = id("session", n);
  await insert("sessions", {
    id: sessionId,
    class_id: classId,
    schedule_id: state === "open" ? null : slot,
    occurrence_date: state === "open" ? null : local(startsAt),
    room: "A4-302",
    starts_at: new Date(startsAt),
    on_time_until: new Date(startsAt + 10 * MINUTE),
    closes_at: new Date(startsAt + 30 * MINUTE),
    state,
    created_at: new Date(startsAt - 30 * MINUTE),
  });
  for (const s of students) {
    if (random() > s.regular * share) {
      if (random() < 0.25 && state === "closed")
        await insert("corrections", {
          session_id: sessionId,
          student_id: s.id,
          status: "excused",
          reason: "Có giấy khám bệnh",
          by_id: lecturer,
          at: new Date(startsAt + DAY),
        });
      continue;
    }
    // Most arrive in the quarter hour around the start; the less punctual later.
    const offset = random() < s.punctual ? -22 + 28 * random() : 4 + 24 * random();
    const at = startsAt + offset * MINUTE;
    if (at > Date.now()) continue;
    const flagged = random() < (state === "open" ? 0.07 : 0.03);
    await insert("check_ins", {
      id: id("check-in", n, s.id),
      session_id: sessionId,
      student_id: s.id,
      at: new Date(at),
      state: flagged ? (state === "open" ? "flagged" : "approved") : "accepted",
      flags: JSON.stringify(flagged ? [pick(FLAGS)] : []),
      device_id: s.id,
      face_score: flagged ? 0.42 + random() * 0.1 : 0.6 + random() * 0.3,
      other_score: random() * 0.25,
      ...(flagged && state === "closed" ? { decided_by: lecturer, decided_at: new Date(at + 5 * MINUTE) } : {}),
    });
  }
}
const lastMeeting = Date.parse(`${today}T18:00:00+07:00`) - 5 * DAY;
for (let w = 0; w < 8; w++) await session(w, lastMeeting - w * 7 * DAY, "closed", 1);
await session("now", Date.now() - 12 * MINUTE, "open", 1);
await db.query("commit");
await db.end();
console.log("Demo class ready: 59 students, 8 past sessions, 1 open now.");
