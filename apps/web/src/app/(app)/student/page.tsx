import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@cone-labs/design/card";
import { CalendarClockIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@components/empty-state";
import { requireRole } from "@lib/current-user";

export const metadata: Metadata = { title: "Trang sinh viên" };

export default async function StudentHome() {
  const user = await requireRole("student");
  return (
    <>
      <EmptyState
        icon={<CalendarClockIcon />}
        title="Bạn chưa có lớp nào"
        description="Lớp sẽ hiện ở đây khi giảng viên thêm bạn vào danh sách lớp."
      />
      <Card>
        <CardHeader>
          <CardTitle render={<h2 />}>{user.name}</CardTitle>
          <CardDescription>Thông tin lấy từ tài khoản trường</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Mã số sinh viên</dt>
              <dd className="font-medium tabular-nums">{user.studentCode}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="font-medium break-all">{user.email}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
