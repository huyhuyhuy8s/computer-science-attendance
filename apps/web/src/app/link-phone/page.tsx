import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { InAppNotice } from "@components/in-app-notice";
import { LinkPhoneForm } from "@components/link-phone-form";
import { currentUser, HOME } from "@lib/current-user";
import { isInAppBrowser } from "@lib/device";

export const metadata: Metadata = { title: "Kết nối điện thoại" };

export default async function LinkPhonePage() {
  const user = await currentUser();
  if (user) redirect(HOME[user.role]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-semibold tracking-tight text-balance">Đăng nhập trên điện thoại này?</h1>
      {isInAppBrowser((await headers()).get("user-agent")) && <InAppNotice />}
      <LinkPhoneForm />
    </main>
  );
}
