import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { AutoRefresh } from "@components/auto-refresh";
import { Brand } from "@components/brand";
import { CheckInFlow } from "@components/check-in-flow";
import { InAppNotice } from "@components/in-app-notice";
import { isInAppBrowser, isPhone } from "@lib/device";
import { anyClassOpen } from "@server/check-in";

export const metadata: Metadata = { title: "Điểm danh" };
/** The page is dark to the very top; so is the phone's status bar. */
export const viewport: Viewport = { themeColor: "#083344" };

/** For anyone, signed in or not: the face says who it is (ADR 0013). */
export default async function WalkUpPage() {
  const agent = (await headers()).get("user-agent");
  const open = await anyClassOpen();
  const title = (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight text-balance">Điểm danh bằng khuôn mặt</h1>
      <p className="mt-2 text-stage-muted">Không cần đăng nhập. Hệ thống tự nhận ra bạn và lớp đang học.</p>
    </div>
  );
  return (
    <main className="min-h-dvh bg-stage p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-stage-foreground sm:p-8">
      <AutoRefresh seconds={20} />
      <div className="mx-auto max-w-sm space-y-8">
        <div className="flex items-center justify-between gap-4">
          <Brand onStage />
          <Link href="/login" className="py-3 font-medium underline underline-offset-4">
            Đăng nhập
          </Link>
        </div>
        {isInAppBrowser(agent) && <InAppNotice />}
        {isPhone(agent) ? (
          <CheckInFlow
            noClass={!open}
            before={title}
            after={
              <div className="space-y-2 border-t border-stage-line pt-6 text-stage-muted">
                <p className="font-medium text-stage-foreground">Lần đầu dùng?</p>
                <p>
                  Đăng nhập bằng email trường trên máy tính, chọn “Quét bằng điện thoại” rồi quét mã QR. Điện thoại này
                  không cần thêm tài khoản trường.
                </p>
                <p>Ảnh điểm danh dùng xong là bỏ, không lưu.</p>
              </div>
            }
          />
        ) : (
          <>
            {title}
            <p className="text-lg">Hãy mở trang này trên điện thoại để điểm danh.</p>
          </>
        )}
      </div>
    </main>
  );
}
