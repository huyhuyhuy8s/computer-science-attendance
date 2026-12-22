import { read, utils, write } from "xlsx";
import type { Class, Session } from "@db/schema";
import { attendanceRate, type AttendanceStatus } from "@lib/attendance";
import { STATUS_LABEL } from "@lib/labels";
import { type ParsedRoster, parseRoster, RosterError } from "@lib/roster";
import { formatClock, formatDate, localDate } from "@lib/time";
import { UserError } from "@lib/user-error";
import { attendance, classSessions } from "@server/sessions";

const MAX_BYTES = 5 * 1024 * 1024;

export async function readRosterFile(file: File): Promise<ParsedRoster> {
  if (file.size > MAX_BYTES) throw new UserError("File quá lớn (tối đa 5 MB)");
  const data = Buffer.from(await file.arrayBuffer());
  const isExcel = data.subarray(0, 2).toString() === "PK" || data.subarray(0, 4).toString("hex") === "d0cf11e0";
  if (!isExcel) throw new UserError("Chỉ hỗ trợ file Excel (.xls hoặc .xlsx)");
  let cells: unknown[][];
  try {
    const book = read(data, { sheetRows: 2000 });
    cells = utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, defval: "", blankrows: false });
  } catch {
    throw new UserError("Không đọc được file Excel này");
  }
  try {
    return parseRoster(cells);
  } catch (error) {
    if (error instanceof RosterError) throw new UserError(error.message);
    throw error;
  }
}

const COUNTED = ["present", "late", "absent", "excused"] as const satisfies AttendanceStatus[];

/** One row per student, one column per session that took place, then the totals. */
export async function classReport(cls: Class): Promise<Buffer> {
  const held: Session[] = (await classSessions(cls.id)).filter((s) => s.state === "closed").toReversed();
  const rows = await attendance(held);
  const students = new Map([...rows.values()].flat().map((r) => [r.student.id, r.student] as const));
  const table: (string | number)[][] = [
    [cls.courseCode, cls.name, cls.semester],
    [
      "Mã SV",
      "Họ tên",
      ...held.map((s) => `${formatDate(localDate(s.startsAt))} ${formatClock(s.startsAt)}`),
      ...COUNTED.map((s) => STATUS_LABEL[s]),
      "Chuyên cần (%)",
    ],
  ];
  const bySession = held.map((s) => new Map(rows.get(s.id)!.map((r) => [r.student.id, r.status])));
  for (const student of [...students.values()].toSorted((a, b) => (a.studentCode! < b.studentCode! ? -1 : 1))) {
    const statuses = bySession.map((session) => session.get(student.id));
    const known = statuses.filter((s) => s !== undefined);
    const rate = attendanceRate(known);
    table.push([
      student.studentCode!,
      student.name,
      ...statuses.map((s) => (s ? STATUS_LABEL[s] : "")),
      ...COUNTED.map((s) => known.filter((k) => k === s).length),
      rate === null ? "" : Math.round(rate * 100),
    ]);
  }
  // Cells are written as text, never as formulas, whatever a name starts with.
  const sheet = utils.aoa_to_sheet(table);
  sheet["!cols"] = [{ wch: 12 }, { wch: 28 }, ...held.map(() => ({ wch: 17 }))];
  const book = utils.book_new();
  utils.book_append_sheet(book, sheet, "Chuyên cần");
  return write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
