import type { Metadata } from "next";
import { PhoneCode } from "@components/phone-code";
import { PageTitle } from "@components/section";
import { requireRole } from "@lib/current-user";
import { env } from "@lib/env";

export const metadata: Metadata = { title: "Kết nối điện thoại" };

export default async function PhonePage() {
  await requireRole("student");
  return (
    <div className="max-w-xl space-y-8">
      <PageTitle
        title="Kết nối điện thoại"
        detail="Đăng nhập trên điện thoại bằng mã, không cần thêm tài khoản Google của trường vào máy. Làm một lần, dùng cả học kỳ."
      />
      <PhoneCode address={`${new URL(env().APP_URL).host}/link-phone`} />
    </div>
  );
}
