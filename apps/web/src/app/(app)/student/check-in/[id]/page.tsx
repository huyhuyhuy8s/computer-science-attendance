import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CheckInFlow } from "@components/check-in-flow";
import { Nothing, PageTitle } from "@components/section";
import { requireRole } from "@lib/current-user";
import { isPhone } from "@lib/device";
import { formatClock } from "@lib/time";
import { studentHome } from "@server/student-home";

export const metadata: Metadata = { title: "Điểm danh" };

export default async function CheckInPage({ params }: { params: Promise<{ id: string }> }) {
  const student = await requireRole("student");
  const { id } = await params;
  const { current, scanned } = await studentHome(student);
  if (!scanned) redirect("/student/face");
  if (current?.session.id !== id) redirect("/student");
  const phone = isPhone((await headers()).get("user-agent"));
  return (
    <div className="mx-auto max-w-sm space-y-6">
      <PageTitle title="Điểm danh" detail={`${current.cls.name}, ${formatClock(current.session.startsAt)}`} />
      {phone ? <CheckInFlow sessionId={id} /> : <Nothing>Hãy mở trang này trên điện thoại để điểm danh.</Nothing>}
    </div>
  );
}
