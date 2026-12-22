import { Alert, AlertDescription } from "@cone-labs/design/alert";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@components/brand";
import { GoogleButton } from "@components/google-button";
import { schoolDomains } from "@lib/auth";
import { currentUser, HOME } from "@lib/current-user";
import { googleConfigured } from "@lib/env";
import type { SignInError } from "@lib/school-accounts";

export const metadata: Metadata = { title: "Đăng nhập" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await currentUser();
  if (user) redirect(HOME[user.role]);

  const { error } = await searchParams;
  const domains = schoolDomains();
  const messages: Record<SignInError | "access_denied", string> = {
    not_a_school_account: `Hãy chọn tài khoản trường: @${domains.student} hoặc @${domains.lecturer}.`,
    lecturer_not_added: "Email giảng viên này chưa được thêm vào hệ thống. Vui lòng liên hệ quản trị viên.",
    account_locked: "Tài khoản này đã bị khoá. Vui lòng liên hệ quản trị viên.",
    access_denied: "Bạn đã huỷ đăng nhập.",
  };
  const message =
    error && (messages[error as keyof typeof messages] ?? "Đăng nhập không thành công, vui lòng thử lại.");

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-sm space-y-8">
        <Brand />
        <div className="space-y-2">
          <h1 className="text-32 font-semibold">Đăng nhập</h1>
          <p className="text-muted-foreground">Dùng tài khoản Google do nhà trường cấp.</p>
        </div>
        {message && (
          <Alert variant="destructive">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        {googleConfigured() ? (
          <GoogleButton />
        ) : (
          <Alert>
            <AlertDescription>Đăng nhập Google chưa được cấu hình trên máy chủ.</AlertDescription>
          </Alert>
        )}
        <dl className="space-y-3 border-t pt-6 text-sm">
          <div>
            <dt className="font-medium">Sinh viên</dt>
            <dd className="text-muted-foreground">MSSV@{domains.student}</dd>
          </div>
          <div>
            <dt className="font-medium">Giảng viên</dt>
            <dd className="text-muted-foreground">Email @{domains.lecturer} đã được quản trị viên thêm</dd>
          </div>
        </dl>
      </div>
    </main>
  );
}
