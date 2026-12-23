import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Brand } from "@components/brand";
import { CheckInFlow } from "@components/check-in-flow";
import { isPhone } from "@lib/device";

export const metadata: Metadata = { title: "Điểm danh" };

/** For anyone, signed in or not: the face says who it is (ADR 0013). */
export default async function WalkUpPage() {
  const phone = isPhone((await headers()).get("user-agent"));
  return (
    <main className="min-h-dvh bg-stage p-5 text-stage-foreground sm:p-8">
      <div className="mx-auto max-w-sm space-y-8">
        <div className="flex items-center justify-between gap-4">
          <Brand onStage />
          <Link href="/login" className="py-3 font-medium underline underline-offset-4">
            Đăng nhập
          </Link>
        </div>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-balance">Điểm danh bằng khuôn mặt</h1>
          <p className="mt-2 text-stage-muted">
            Không cần đăng nhập. Hệ thống tự nhận ra bạn và lớp đang học. Ảnh dùng xong là bỏ, không lưu.
          </p>
        </div>
        {phone ? <CheckInFlow /> : <p className="text-lg">Hãy mở trang này trên điện thoại để điểm danh.</p>}
        <p className="border-t border-stage-line pt-6 text-stage-muted">
          Lần đầu dùng?{" "}
          <Link href="/login" className="font-medium text-stage-foreground underline underline-offset-4">
            Đăng nhập và đăng ký khuôn mặt
          </Link>
          , chỉ cần làm một lần.
        </p>
      </div>
    </main>
  );
}
