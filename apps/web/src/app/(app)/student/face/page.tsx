import { Button } from "@cone-labs/design/button";
import type { Metadata } from "next";
import { giveConsentAction, withdrawConsentAction } from "@app/(app)/student/actions";
import { ActionButton } from "@components/action-form";
import { FaceScan } from "@components/face-scan";
import { BIG_BUTTON } from "@components/link-button";
import { PageTitle } from "@components/section";
import { requireRole } from "@lib/current-user";
import { formatDay } from "@lib/time";
import { faceScanOf, hasConsent } from "@server/faces";

export const metadata: Metadata = { title: "Khuôn mặt" };

export default async function FacePage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const student = await requireRole("student");
  const [consent, scan, { start }] = await Promise.all([hasConsent(student.id), faceScanOf(student.id), searchParams]);
  if (!consent)
    return (
      <div className="mx-auto max-w-sm space-y-6">
        <PageTitle title="Đăng ký khuôn mặt" />
        <ul className="list-disc space-y-2 pl-5">
          <li>Khuôn mặt chỉ dùng để điểm danh, kể cả khi bạn không đăng nhập.</li>
          <li>Lưu dãy số mô tả khuôn mặt, và một ảnh tối đa 14 ngày để giảng viên đối chiếu.</li>
          <li>Vị trí chỉ để kiểm tra bạn ở trường. Toạ độ không được lưu.</li>
          <li>Xoá được bất cứ lúc nào.</li>
        </ul>
        <form action={giveConsentAction}>
          <Button type="submit" size="lg" className={BIG_BUTTON}>
            Đồng ý và quét
          </Button>
        </form>
        <p className="text-muted-foreground">Không đồng ý? Báo giảng viên điểm danh tay.</p>
      </div>
    );
  return (
    <div className="mx-auto max-w-sm space-y-6">
      <PageTitle
        title={scan ? "Khuôn mặt" : "Đăng ký khuôn mặt"}
        detail={
          scan
            ? `Đã quét ${formatDay(scan.scannedAt)}. ${scan.verifiedAt ? "Giảng viên đã xác minh." : "Chờ giảng viên xác minh."}`
            : "Bỏ khẩu trang và kính râm."
        }
      />
      <FaceScan again={Boolean(scan)} startNow={Boolean(start) && !scan} />
      <ActionButton
        variant="ghost"
        className="w-full text-destructive"
        action={withdrawConsentAction}
        confirm="Rút đồng ý và xoá toàn bộ dữ liệu khuôn mặt của bạn?"
      >
        Rút đồng ý và xoá dữ liệu
      </ActionButton>
    </div>
  );
}
