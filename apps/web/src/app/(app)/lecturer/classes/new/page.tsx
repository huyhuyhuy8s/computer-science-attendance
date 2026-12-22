import { Field, FieldDescription, FieldLabel } from "@cone-labs/design/field";
import { Input } from "@cone-labs/design/input";
import { Textarea } from "@cone-labs/design/textarea";
import type { Metadata } from "next";
import { createClassAction } from "@app/(app)/lecturer/actions";
import { ActionForm } from "@components/action-form";
import { PageTitle } from "@components/section";
import { requireRole } from "@lib/current-user";

export const metadata: Metadata = { title: "Tạo lớp" };

export default async function NewClassPage() {
  await requireRole("lecturer", "admin");
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section className="space-y-6">
        <PageTitle title="Tạo lớp từ Excel" detail="Tên lớp, học kỳ và sinh viên được đọc từ file." />
        <ActionForm action={createClassAction} submit="Tạo lớp">
          <Field>
            <FieldLabel htmlFor="file">Danh sách điểm danh (.xls, .xlsx)</FieldLabel>
            <Input id="file" name="file" type="file" accept=".xls,.xlsx" required />
            <FieldDescription>File “DANH SÁCH ĐIỂM DANH” xuất từ phòng đào tạo</FieldDescription>
          </Field>
        </ActionForm>
      </section>
      <section className="space-y-6">
        <h2 className="text-24 font-semibold">Hoặc nhập tay</h2>
        <ActionForm action={createClassAction} submit="Tạo lớp" variant="outline">
          <Field>
            <FieldLabel htmlFor="name">Tên lớp</FieldLabel>
            <Input id="name" name="name" required maxLength={255} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="courseCode">Mã học phần</FieldLabel>
              <Input id="courseCode" name="courseCode" required maxLength={50} />
            </Field>
            <Field>
              <FieldLabel htmlFor="semester">Học kỳ</FieldLabel>
              <Input id="semester" name="semester" required maxLength={50} placeholder="HK01 2026-2027" />
            </Field>
            <Field>
              <FieldLabel htmlFor="semesterEnd">Kết thúc</FieldLabel>
              <Input id="semesterEnd" name="semesterEnd" type="date" required />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="students">Sinh viên (có thể thêm sau)</FieldLabel>
            <Textarea
              id="students"
              name="students"
              rows={6}
              placeholder={"2600001, Nguyễn Văn An\n2600002, Trần Thị Bình"}
            />
            <FieldDescription>Mỗi dòng một sinh viên: MSSV, họ tên. Có thể dán từ Excel.</FieldDescription>
          </Field>
        </ActionForm>
      </section>
    </div>
  );
}
