import { Button } from "@cone-labs/design/button";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { giveConsentAction, withdrawConsentAction } from "@app/(app)/student/actions";
import { ActionButton } from "@components/action-form";
import { FaceScan } from "@components/face-scan";
import { PageTitle } from "@components/section";
import { requireRole } from "@lib/current-user";
import { isPhone } from "@lib/device";
import { formatDay } from "@lib/time";
import { faceScanOf, hasConsent } from "@server/faces";
import { studentHome } from "@server/student-home";

export const metadata: Metadata = { title: "Khuôn mặt" };

export default async function FacePage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const student = await requireRole("student");
  const [consent, scan, { current }, { start }, from] = await Promise.all([
    hasConsent(student.id),
    faceScanOf(student.id),
    studentHome(student),
    searchParams,
    headers(),
  ]);
  const canCheckIn = current && !current.row.checkIn && isPhone(from.get("user-agent"));
  if (!consent)
    return (
      <div className="max-w-xl space-y-6">
        <PageTitle title="Đăng ký khuôn mặt" detail="Làm một lần, khoảng nửa phút. Đọc nhanh rồi đồng ý để bắt đầu." />
        <dl className="space-y-4">
          {[
            ["Dùng để làm gì", "Chỉ để điểm danh các lớp bạn học, kể cả khi bạn không đăng nhập."],
            [
              "Lưu những gì",
              "Dãy số mô tả khuôn mặt, và một ảnh giữ tối đa 14 ngày để giảng viên đối chiếu tại lớp rồi xoá.",
            ],
            ["Vị trí", "Chỉ kiểm tra bạn có ở trường khi điểm danh. Toạ độ không được lưu."],
            ["Đổi ý", "Rút đồng ý bất cứ lúc nào, mọi dữ liệu khuôn mặt bị xoá ngay."],
          ].map(([term, text]) => (
            <div key={term}>
              <dt className="font-semibold">{term}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <form action={giveConsentAction}>
          <Button type="submit" size="lg" className="h-16 w-full rounded-2xl text-xl font-semibold sm:w-auto sm:px-8">
            Đồng ý và quét
          </Button>
        </form>
        <p className="text-muted-foreground">Bỏ khẩu trang và kính râm, tìm chỗ đủ sáng trước khi quét.</p>
        <p className="text-muted-foreground">Không đồng ý? Hãy báo giảng viên để được điểm danh tay.</p>
      </div>
    );
  return (
    <div className="max-w-xl space-y-6">
      <PageTitle
        title="Khuôn mặt"
        detail={
          scan
            ? `Đã quét ${formatDay(scan.scannedAt)}. ${scan.verifiedAt ? "Giảng viên đã xác minh." : "Giảng viên sẽ xác minh khi gặp bạn ở lớp."}`
            : "Quét một lần, khoảng nửa phút. Bỏ khẩu trang và kính râm, tìm chỗ đủ sáng."
        }
      />
      <FaceScan
        again={Boolean(scan)}
        startNow={Boolean(start) && !scan}
        openSession={canCheckIn ? current.session.id : null}
      />
      <div className="space-y-3 border-t pt-6">
        {scan && <p className="text-sm text-muted-foreground">Nếu quét lại, giảng viên sẽ được báo để xác minh lại.</p>}
        <ActionButton
          variant="ghost"
          className="text-destructive"
          action={withdrawConsentAction}
          confirm="Rút đồng ý và xoá toàn bộ dữ liệu khuôn mặt của bạn?"
        >
          Rút đồng ý và xoá dữ liệu
        </ActionButton>
      </div>
    </div>
  );
}
