import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AutoRefresh } from "@components/auto-refresh";
import { Brand } from "@components/brand";
import { CheckInFlow } from "@components/check-in-flow";
import { GoogleButton } from "@components/google-button";
import { InAppNotice } from "@components/in-app-notice";
import { LinkPhone } from "@components/link-phone";
import { QrCode } from "@components/qr-code";
import { schoolDomains } from "@lib/auth";
import { currentUser, HOME } from "@lib/current-user";
import { isInAppBrowser, isPhone } from "@lib/device";
import { env, googleConfigured } from "@lib/env";
import type { SignInError } from "@lib/school-accounts";
import { anyClassOpen } from "@server/check-in";

type Props = { searchParams: Promise<{ error?: string; admin?: string }> };

/** Signed out: check in by face on a phone (ADR 0013), or sign in. `?admin` offers personal accounts too. */
export default async function Entry({ searchParams }: Props) {
  const user = await currentUser();
  if (user) redirect(HOME[user.role]);

  const [{ error, admin }, from] = await Promise.all([searchParams, headers()]);
  const agent = from.get("user-agent");
  const domains = schoolDomains();
  const messages: Record<SignInError | "access_denied", string> = {
    not_a_school_account: `Hãy chọn tài khoản ${[...new Set([domains.student, domains.lecturer])].map((d) => `@${d}`).join(" hoặc ")}.`,
    not_added: "Email này chưa được thêm vào hệ thống. Hãy liên hệ quản trị viên.",
    account_locked: "Tài khoản này đã bị khoá. Hãy liên hệ quản trị viên.",
    access_denied: "Bạn đã huỷ đăng nhập.",
  };
  const signIn = (
    <div className="w-full space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            {messages[error as keyof typeof messages] ?? "Đăng nhập không thành công, hãy thử lại."}
          </AlertDescription>
        </Alert>
      )}
      {googleConfigured() ? (
        <GoogleButton anyAccount={admin !== undefined} />
      ) : (
        <p>Đăng nhập Google chưa được cấu hình trên máy chủ.</p>
      )}
    </div>
  );

  if (!isPhone(agent))
    return (
      <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-12 p-8">
        <h1 className="mx-auto text-xl">
          <Brand />
        </h1>
        <div className="grid items-center gap-12 md:grid-cols-2">
          <section className="space-y-4 text-center">
            <div className="mx-auto max-w-64">
              <QrCode text={new URL(env().APP_URL).origin} label="Mã QR mở trang điểm danh" />
            </div>
            <h2 className="text-lg font-semibold">Điểm danh bằng điện thoại</h2>
          </section>
          {signIn}
        </div>
      </main>
    );

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <AutoRefresh seconds={20} />
      <h1 className="mx-auto text-xl">
        <Brand />
      </h1>
      {isInAppBrowser(agent) && <InAppNotice />}
      <LinkPhone>
        {(await anyClassOpen()) ? (
          <CheckInFlow />
        ) : (
          <p className="rounded-2xl bg-card p-5 text-center text-lg">Chưa có lớp nào mở điểm danh</p>
        )}
        <hr />
        {signIn}
      </LinkPhone>
    </main>
  );
}
