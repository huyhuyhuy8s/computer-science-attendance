import { Field, FieldLabel } from "@cone-labs/design/field";
import { Input } from "@cone-labs/design/input";
import { Textarea } from "@cone-labs/design/textarea";
import { createClassAction } from "@app/(app)/lecturer/actions";
import { FormDialog } from "@components/action-form";

/** The Excel file has everything; what is typed fills in or replaces it. */
export function NewClass() {
  return (
    <FormDialog label="Tạo lớp" title="Tạo lớp" submit="Tạo lớp" action={createClassAction}>
      <Field>
        <FieldLabel htmlFor="file">File Excel “Danh sách điểm danh” của phòng đào tạo</FieldLabel>
        <Input id="file" name="file" type="file" accept=".xls,.xlsx" />
      </Field>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-medium text-primary">
          Không có file? Nhập tay
        </summary>
        <div className="space-y-4 pt-2">
          <Field>
            <FieldLabel htmlFor="name">Tên lớp</FieldLabel>
            <Input id="name" name="name" maxLength={255} />
          </Field>
          <Field>
            <FieldLabel htmlFor="courseCode">Mã học phần</FieldLabel>
            <Input id="courseCode" name="courseCode" maxLength={50} />
          </Field>
          <Field>
            <FieldLabel htmlFor="semester">Học kỳ</FieldLabel>
            <Input id="semester" name="semester" maxLength={50} placeholder="HK01 2026-2027" />
          </Field>
          <Field>
            <FieldLabel htmlFor="semesterEnd">Ngày kết thúc học kỳ</FieldLabel>
            <Input id="semesterEnd" name="semesterEnd" type="date" />
          </Field>
          <Field>
            <FieldLabel htmlFor="students">Sinh viên, mỗi dòng: MSSV, họ tên</FieldLabel>
            <Textarea
              id="students"
              name="students"
              rows={5}
              placeholder={"2600001, Nguyễn Văn An\n2600002, Trần Thị Bình"}
            />
          </Field>
        </div>
      </details>
    </FormDialog>
  );
}
