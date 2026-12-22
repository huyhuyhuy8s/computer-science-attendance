import { Button } from "@cone-labs/design/button";
import type { Metadata } from "next";
import { giveConsentAction, withdrawConsentAction } from "@app/(app)/student/actions";
import { ActionButton } from "@components/action-form";
import { FaceScan } from "@components/face-scan";
import { PageTitle } from "@components/section";
import { requireRole } from "@lib/current-user";
import { formatDay } from "@lib/time";
import { faceScanOf, hasConsent } from "@server/faces";

export const metadata: Metadata = { title: "Khuôn mặt" };

export default async function FacePage() {
  const student = await requireRole("student");
  const [consent, scan] = await Promise.all([hasConsent(student.id), faceScanOf(student.id)]);
  if (!consent)
    return (
      <div className="max-w-xl space-y-6">
        <PageTitle title="Đăng ký khuôn mặt" detail="Hệ thống cần sự đồng ý của bạn trước khi quét." />
        <ul className="list-disc space-y-2 pl-5">
          <li>Khuôn mặt chỉ dùng để điểm danh các lớp bạn học.</li>
          <li>Hệ thống lưu dạng số của khuôn mặt, không dùng để dựng lại ảnh của bạn.</li>
          <li>Một ảnh được giữ tối đa 14 ngày để giảng viên đối chiếu tại lớp, sau đó bị xoá.</li>
          <li>Khi điểm danh, vị trí chỉ dùng để biết bạn có ở trường không. Toạ độ không được lưu.</li>
          <li>Bạn có thể rút đồng ý bất cứ lúc nào. Mọi dữ liệu khuôn mặt sẽ bị xoá ngay.</li>
        </ul>
        <p className="text-muted-foreground">Nếu không đồng ý, hãy báo giảng viên để được điểm danh tay.</p>
        <form action={giveConsentAction}>
          <Button type="submit" size="lg" className="h-14 w-full text-base sm:w-auto">
            Tôi đồng ý
          </Button>
        </form>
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
      <FaceScan again={Boolean(scan)} />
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
