import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@components/brand";
import { LinkPhoneForm } from "@components/link-phone-form";
import { currentUser, HOME } from "@lib/current-user";

export const metadata: Metadata = { title: "Nhập mã kết nối" };

export default async function LinkPhonePage() {
  const user = await currentUser();
  if (user) redirect(HOME[user.role]);
  return (
    <main className="mx-auto max-w-md space-y-8 p-6 sm:py-12">
      <Brand />
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">Nhập mã kết nối</h1>
        <p className="text-muted-foreground">
          Dành cho sinh viên. Điện thoại này không cần tài khoản Google của trường.
        </p>
      </div>
      <LinkPhoneForm />
      <section className="space-y-3 border-t pt-6">
        <h2 className="text-xl font-semibold">Lấy mã ở đâu?</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Trên máy tính, đăng nhập trang này bằng email sinh viên.</li>
          <li>Mở menu tài khoản ở góc phải, chọn “Kết nối điện thoại”.</li>
        </ol>
        <p className="text-muted-foreground">
          Không có máy tính? Mở trang này trong tab ẩn danh của điện thoại, đăng nhập và lấy mã ở đó, rồi quay lại đây.
        </p>
      </section>
      <Link href="/login" className="block py-2 font-medium text-primary underline underline-offset-4">
        Đăng nhập với Google
      </Link>
    </main>
  );
}
