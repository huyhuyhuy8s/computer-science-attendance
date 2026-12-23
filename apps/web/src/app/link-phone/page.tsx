import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Brand } from "@components/brand";
import { InAppNotice } from "@components/in-app-notice";
import { LinkPhoneForm } from "@components/link-phone-form";
import { currentUser, HOME } from "@lib/current-user";
import { isInAppBrowser } from "@lib/device";

export const metadata: Metadata = { title: "Kết nối điện thoại" };

export default async function LinkPhonePage() {
  const user = await currentUser();
  if (user) redirect(HOME[user.role]);
  return (
    <main className="mx-auto max-w-md space-y-8 p-6 sm:py-12">
      <Brand />
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">Kết nối điện thoại này</h1>
        <p className="text-muted-foreground">
          Bạn sẽ đăng nhập bằng tài khoản sinh viên đang mở trên máy tính. Điện thoại không cần thêm tài khoản Google
          nào.
        </p>
      </div>
      {isInAppBrowser((await headers()).get("user-agent")) && <InAppNotice />}
      <LinkPhoneForm
        help={
          <section className="space-y-3 border-t pt-6">
            <h2 className="text-xl font-semibold">Lấy mã ở đâu?</h2>
            <ol className="list-decimal space-y-2 pl-5">
              <li>Trên máy tính, đăng nhập trang này bằng email sinh viên.</li>
              <li>Mở menu tài khoản ở góc phải, chọn “Kết nối điện thoại”.</li>
              <li>Quét mã QR bằng camera điện thoại, hoặc nhập mã vào ô trên.</li>
            </ol>
            <p className="text-muted-foreground">
              Không có máy tính? Mở trang này trong tab ẩn danh của điện thoại, đăng nhập và lấy mã ở đó, rồi quay lại
              đây.
            </p>
          </section>
        }
      />
    </main>
  );
}
