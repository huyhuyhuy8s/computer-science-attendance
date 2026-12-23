import type { Metadata } from "next";
import { PhoneCode } from "@components/phone-code";
import { PageTitle } from "@components/section";
import { requireRole } from "@lib/current-user";

export const metadata: Metadata = { title: "Kết nối điện thoại" };

export default async function PhonePage() {
  await requireRole("student");
  return (
    <>
      <PageTitle title="Kết nối điện thoại" detail="Quét mã này bằng camera điện thoại." />
      <PhoneCode />
    </>
  );
}
