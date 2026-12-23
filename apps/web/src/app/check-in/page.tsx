import type { Metadata } from "next";
import { headers } from "next/headers";
import { AutoRefresh } from "@components/auto-refresh";
import { Brand } from "@components/brand";
import { CheckInFlow } from "@components/check-in-flow";
import { InAppNotice } from "@components/in-app-notice";
import { LinkButton } from "@components/link-button";
import { isInAppBrowser, isPhone } from "@lib/device";
import { anyClassOpen } from "@server/check-in";

export const metadata: Metadata = { title: "Điểm danh" };

/** For anyone, signed in or not: the face says who it is (ADR 0013). */
export default async function WalkUpPage() {
  const agent = (await headers()).get("user-agent");
  const open = await anyClassOpen();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <AutoRefresh seconds={20} />
      <h1>
        <Brand />
      </h1>
      <div className="my-auto space-y-6 py-8">
        {isInAppBrowser(agent) && <InAppNotice />}
        {!isPhone(agent) ? (
          <p className="text-center text-xl">Mở trang này trên điện thoại để điểm danh.</p>
        ) : open ? (
          <CheckInFlow />
        ) : (
          <p className="text-center text-xl">Chưa có lớp nào mở điểm danh.</p>
        )}
      </div>
      <LinkButton href="/login" variant="ghost" size="lg" className="h-12 text-base">
        Lần đầu dùng? Đăng nhập
      </LinkButton>
    </main>
  );
}
