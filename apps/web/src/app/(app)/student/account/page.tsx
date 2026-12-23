import { Input } from "@cone-labs/design/input";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Form from "next/form";
import { joinAction, withdrawConsentAction } from "@app/(app)/student/actions";
import { ActionButton } from "@components/action-form";
import { FaceScan } from "@components/face-scan";
import { PhoneCode } from "@components/phone-code";
import { PageTitle, Section } from "@components/section";
import { requireRole } from "@lib/current-user";
import { isPhone } from "@lib/device";
import { formatDay } from "@lib/time";
import { openClasses, studentClasses } from "@server/classes";
import { faceScanOf, hasConsent } from "@server/faces";

export const metadata: Metadata = { title: "Tài khoản" };

/** What is set up once and rarely needed again. */
export default async function AccountPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const student = await requireRole("student");
  const { q = "" } = await searchParams;
  const [scan, consented, mine, open, from] = await Promise.all([
    faceScanOf(student.id),
    hasConsent(student.id),
    studentClasses(student.id),
    openClasses(student.id, q),
    headers(),
  ]);
  return (
    <div className="mx-auto max-w-lg space-y-8">
      <PageTitle title="Tài khoản" back={{ href: "/student", label: "Điểm danh" }} />
      <Section title="Khuôn mặt">
        {scan && (
          <p className="text-muted-foreground">
            Đã quét {formatDay(scan.scannedAt)}, {scan.verifiedAt ? "đã xác minh" : "chờ giảng viên xác minh"}
          </p>
        )}
        <FaceScan consented={consented} again={Boolean(scan)} />
        {consented && (
          <ActionButton
            variant="ghost"
            className="text-destructive"
            action={withdrawConsentAction}
            confirm="Rút đồng ý và xoá toàn bộ dữ liệu khuôn mặt của bạn?"
          >
            Rút đồng ý và xoá dữ liệu
          </ActionButton>
        )}
      </Section>
      {scan && !isPhone(from.get("user-agent")) && (
        <Section title="Đăng nhập trên điện thoại">
          <PhoneCode />
        </Section>
      )}
      <Section id="classes" title="Lớp học">
        <ul className="divide-y border-y empty:hidden">
          {mine.map((c) => (
            <li key={c.id} className="py-3 font-medium">
              {c.name}
            </li>
          ))}
          {open.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium">{c.name}</p>
                <p className="text-sm text-muted-foreground">
                  {c.courseCode}, {c.lecturer}
                  {c.request === "rejected" && ". Lần trước bị từ chối"}
                </p>
              </div>
              {c.request === "pending" ? (
                <span className="shrink-0 text-sm text-muted-foreground">Chờ duyệt</span>
              ) : (
                <ActionButton action={joinAction.bind(null, c.id)}>Xin vào lớp</ActionButton>
              )}
            </li>
          ))}
        </ul>
        {(open.length > 0 || q) && (
          <Form action="/student/account">
            <Input key={q} type="search" name="q" defaultValue={q} placeholder="Tìm lớp" aria-label="Tìm lớp" />
          </Form>
        )}
        {!open.length && (q || !mine.length) && (
          <p className="text-muted-foreground">{q ? "Không tìm thấy lớp nào." : "Chưa có lớp nào nhận yêu cầu."}</p>
        )}
      </Section>
    </div>
  );
}
