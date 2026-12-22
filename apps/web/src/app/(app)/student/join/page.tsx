import { Input } from "@cone-labs/design/input";
import type { Metadata } from "next";
import Form from "next/form";
import { joinAction } from "@app/(app)/student/actions";
import { ActionButton } from "@components/action-form";
import { Nothing, PageTitle, Section } from "@components/section";
import { requireRole } from "@lib/current-user";
import { openClasses, studentClasses } from "@server/classes";

export const metadata: Metadata = { title: "Lớp học" };

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const student = await requireRole("student");
  const { q = "" } = await searchParams;
  const [mine, open] = await Promise.all([studentClasses(student.id), openClasses(student.id, q)]);
  return (
    <>
      <PageTitle title="Lớp học" />
      <Section title="Lớp của bạn">
        {mine.length ? (
          <ul className="divide-y border-y">
            {mine.map((c) => (
              <li key={c.id} className="py-3">
                <p className="font-medium">{c.name}</p>
                <p className="text-sm text-muted-foreground">
                  {c.courseCode} · {c.semester}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <Nothing>Bạn chưa có trong lớp nào.</Nothing>
        )}
      </Section>
      <Section title="Xin tham gia lớp khác">
        <Form action="/student/join">
          <Input
            key={q}
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Tìm theo tên lớp, mã học phần, giảng viên"
            aria-label="Tìm lớp"
          />
        </Form>
        {open.length ? (
          <ul className="divide-y border-y">
            {open.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {c.courseCode} · {c.lecturer}
                    {c.request === "rejected" && " · Lần trước bị từ chối"}
                  </p>
                </div>
                {c.request === "pending" ? (
                  <span className="shrink-0 text-sm text-muted-foreground">Chờ duyệt</span>
                ) : (
                  <ActionButton action={joinAction.bind(null, c.id)}>Xin tham gia</ActionButton>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Nothing>{q ? "Không tìm thấy lớp nào." : "Hiện không có lớp nào nhận yêu cầu."}</Nothing>
        )}
      </Section>
    </>
  );
}
