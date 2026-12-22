import { BookOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@components/empty-state";
import { requireRole } from "@lib/current-user";

export const metadata: Metadata = { title: "Lớp học" };

export default async function LecturerHome() {
  await requireRole("lecturer", "admin");
  return (
    <>
      <h1 className="text-32 font-semibold">Lớp học</h1>
      <EmptyState
        icon={<BookOpenIcon />}
        title="Chưa có lớp nào"
        description="Phần tạo lớp và nhập danh sách từ Excel đang được chuyển sang phiên bản mới."
      />
    </>
  );
}
