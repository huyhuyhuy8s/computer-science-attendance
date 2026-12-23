import { Alert, AlertDescription } from "@cone-labs/design/alert";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Brand } from "@components/brand";
import { GoogleButton } from "@components/google-button";
import { InAppNotice } from "@components/in-app-notice";
import { LinkButton } from "@components/link-button";
import { schoolDomains } from "@lib/auth";
import { currentUser, HOME } from "@lib/current-user";
import { isInAppBrowser, isPhone } from "@lib/device";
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

  const agent = (await headers()).get("user-agent");
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="mx-auto mb-4 text-xl">
        <Brand />
      </h1>
      {isInAppBrowser(agent) && <InAppNotice />}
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
      <p className="text-center text-muted-foreground">Dùng email trường</p>
      {isPhone(agent) && (
        <div className="mt-4 grid gap-2 border-t pt-4">
          <LinkButton href="/link-phone" variant="ghost" size="lg" className="h-12 text-base">
            Đăng nhập bằng máy tính
          </LinkButton>
          <LinkButton href="/check-in" variant="ghost" size="lg" className="h-12 text-base">
            Điểm danh không cần đăng nhập
          </LinkButton>
        </div>
      )}
    </main>
  );
}
