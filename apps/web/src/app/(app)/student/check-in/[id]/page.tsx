import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CheckInFlow } from "@components/check-in-flow";
import { Stage } from "@components/stage";
import { requireRole } from "@lib/current-user";
import { isPhone } from "@lib/device";
import { formatClock } from "@lib/time";
import { studentHome } from "@server/student-home";

export const metadata: Metadata = { title: "Điểm danh" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ start?: string }> };

export default async function CheckInPage({ params, searchParams }: Props) {
  const student = await requireRole("student");
  const { id } = await params;
  const { current, scanned } = await studentHome(student);
  if (!scanned) redirect("/student/face");
  if (current?.session.id !== id) redirect("/student");
  const phone = isPhone((await headers()).get("user-agent"));
  return (
    <Stage className="max-sm:min-h-[calc(100dvh-8.5rem)]">
      <div className="mx-auto max-w-sm space-y-8">
        <div>
          <h1 className="text-2xl font-semibold text-balance">{current.cls.name}</h1>
          <p className="text-stage-muted">
            Điểm danh buổi {formatClock(current.session.startsAt)}, đóng lúc {formatClock(current.session.closesAt)}
          </p>
        </div>
        {phone ? (
          <CheckInFlow sessionId={id} startNow={Boolean((await searchParams).start)} />
        ) : (
          <p className="text-lg">Hãy mở trang này trên điện thoại để điểm danh.</p>
        )}
      </div>
    </Stage>
  );
}
