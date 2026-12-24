/**
 * Reads a class list: a table with "Mã SV" and either "Họ và tên lót" + "Tên" or one "Họ và tên"
 * column, optionally "Email", and optionally lines above it with the semester and course.
 */

/** `email` only where the list gives one; otherwise it follows from the code. */
export type RosterRow = { studentCode: string; name: string; email?: string };
export type ParsedRoster = {
  courseCode: string;
  name: string;
  semester: string;
  semesterEnd: string | null;
  students: RosterRow[];
};

export class RosterError extends Error {}

const clean = (v: unknown) =>
  (typeof v === "string" || typeof v === "number" ? String(v) : "").normalize("NFC").replace(/\s+/g, " ").trim();

const CODE_COLUMNS = ["mã sv", "mssv", "mã sinh viên", "mã số sinh viên"];
const EMAIL_COLUMNS = ["email", "e-mail", "email sinh viên", "email trường"];
export const STUDENT_CODE = /^[A-Z0-9._-]{3,50}$/;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

const row = (studentCode: string, name: string, email = ""): RosterRow =>
  EMAIL.test(email) ? { studentCode, name, email: email.toLowerCase() } : { studentCode, name };

/** HK01 2026-2027 -> 2027-01-31, HK02 -> 2027-06-30, HK03 -> 2027-08-31 */
export function estimateSemesterEnd(semester: string): string | null {
  const m = /HK\s*0?([123]).*?\d{4}\s*-\s*(\d{4})/i.exec(semester);
  return m ? `${m[2]}-${{ 1: "01-31", 2: "06-30", 3: "08-31" }[m[1]]}` : null;
}

export function parseRoster(cells: unknown[][]): ParsedRoster {
  const rows = cells.map((row) => Array.from(row, clean));
  const headerAt = rows.findIndex((row) => row.some((c) => CODE_COLUMNS.includes(c.toLowerCase())));
  if (headerAt < 0) throw new RosterError("Không tìm thấy dòng tiêu đề có cột “Mã SV”");

  let courseCode = "";
  let name = "";
  let semester = "";
  for (const above of rows.slice(0, headerAt)) {
    const line = above.filter(Boolean).join(" ");
    const term = /học kỳ\s*:\s*(\S+).*?năm học\s*:\s*(\d{4}\s*-\s*\d{4})/i.exec(line);
    if (term) semester = `${term[1]} ${term[2].replaceAll(" ", "")}`;
    if (/^môn học.*:/i.test(line)) {
      const course = line.slice(line.indexOf(":") + 1).trim();
      const m = /^(.+?)\s*\(([^)]+)\)\s*(?:-\s*(.+))?$/.exec(course);
      courseCode = m ? m[2].trim() : "";
      name = m ? [m[1], m[3]].filter(Boolean).join(" - ") : course;
    }
  }

  const header = rows[headerAt].map((c) => c.toLowerCase());
  const column = (...names: string[]) => header.findIndex((c) => names.includes(c));
  const code = column(...CODE_COLUMNS);
  const full = column("họ và tên", "họ tên");
  const last = column("họ và tên lót", "họ lót", "họ và chữ lót", "họ");
  const first = column("tên");
  const email = column(...EMAIL_COLUMNS);
  if (full < 0 && first < 0) throw new RosterError("Không tìm thấy cột họ tên");

  const students = new Map<string, RosterRow>();
  for (const line of rows.slice(headerAt + 1)) {
    const studentCode = (line[code] ?? "").toUpperCase();
    const studentName = full >= 0 ? line[full] : clean(`${line[last] ?? ""} ${line[first] ?? ""}`);
    if (!STUDENT_CODE.test(studentCode) || !studentName || students.has(studentCode)) continue;
    students.set(studentCode, row(studentCode, studentName, line[email]));
  }
  if (!students.size) throw new RosterError("File không có sinh viên nào");
  return { courseCode, name, semester, semesterEnd: estimateSemesterEnd(semester), students: [...students.values()] };
}

/** Pasted lines: "MSSV, họ tên[, email]" with commas, semicolons or tabs. A leading row number is skipped. */
export function parsePastedStudents(text: string): { students: RosterRow[]; unreadable: string[] } {
  const students = new Map<string, RosterRow>();
  const unreadable: string[] = [];
  for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
    if (!line || /^(mssv|mã|stt|tt)\b/i.test(line)) continue;
    const all = line.split(line.includes("\t") ? "\t" : /[;,]/).map(clean);
    const cells = all.filter((c) => c && !c.includes("@"));
    if (cells.length >= 3 && /^\d{1,3}$/.test(cells[0])) cells.shift();
    const [first = "", ...rest] = cells;
    const studentCode = first.toUpperCase();
    if (!STUDENT_CODE.test(studentCode) || !rest.length) unreadable.push(line);
    else
      students.set(
        studentCode,
        row(
          studentCode,
          rest.join(" "),
          all.find((c) => c.includes("@")),
        ),
      );
  }
  return { students: [...students.values()], unreadable };
}
