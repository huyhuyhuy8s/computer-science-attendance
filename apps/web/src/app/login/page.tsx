import { Alert, AlertDescription } from "@cone-labs/design/alert";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@components/brand";
import { GoogleButton } from "@components/google-button";
import { InAppNotice } from "@components/in-app-notice";
import { LinkButton } from "@components/link-button";
import { schoolDomains } from "@lib/auth";
import { currentUser, HOME } from "@lib/current-user";
import { isInAppBrowser } from "@lib/device";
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
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="flex flex-col justify-between gap-10 bg-stage p-6 text-stage-foreground sm:p-12">
        <Brand onStage />
        <div className="max-w-xl space-y-4">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Đến lớp, nhìn vào điện thoại, xong điểm danh
          </h1>
          <p className="max-w-prose text-lg text-stage-muted">
            Nhận diện khuôn mặt và vị trí để ghi nhận người có mặt tại lớp học HCMUTE.
          </p>
        </div>
        <Link href="/evaluation" className="w-fit py-2 font-medium underline underline-offset-4 max-lg:hidden">
          Hệ thống chính xác đến đâu? Xem đánh giá kỹ thuật
        </Link>
      </section>
      <section className="flex flex-col justify-center gap-8 p-6 sm:p-12">
        <div className="w-full max-w-sm space-y-6 lg:mx-auto">
          <h2 className="text-2xl font-semibold">Đăng nhập</h2>
          {isInAppBrowser((await headers()).get("user-agent")) && <InAppNotice />}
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
          <div className="space-y-2 rounded-2xl bg-card p-4">
            <p className="font-medium">Chỉ cần điểm danh?</p>
            <p className="text-muted-foreground">Đã đăng ký khuôn mặt thì không cần đăng nhập.</p>
            <LinkButton href="/check-in" size="lg" className="h-12 w-full">
              Điểm danh bằng khuôn mặt
            </LinkButton>
          </div>
          <p className="text-muted-foreground">
            Điện thoại đang dùng tài khoản Google công ty?{" "}
            <Link href="/link-phone" className="font-medium text-primary underline underline-offset-4">
              Kết nối qua máy tính
            </Link>
          </p>
          <dl className="space-y-4">
            <div>
              <dt className="font-medium">Sinh viên</dt>
              <dd className="break-words text-muted-foreground">Dùng email MSSV@{domains.student}</dd>
            </div>
            <div>
              <dt className="font-medium">Giảng viên</dt>
              <dd className="break-words text-muted-foreground">
                Dùng email @{domains.lecturer} đã được quản trị viên thêm
              </dd>
            </div>
          </dl>
          <Link
            href="/evaluation"
            className="block py-2 font-medium text-primary underline underline-offset-4 lg:hidden"
          >
            Xem đánh giá kỹ thuật
          </Link>
        </div>
      </section>
    </main>
  );
}
