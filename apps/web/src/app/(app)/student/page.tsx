import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AutoRefresh } from "@components/auto-refresh";
import { CheckInFlow } from "@components/check-in-flow";
import { CheckInResult } from "@components/check-in-result";
import { BIG_BUTTON, LinkButton } from "@components/link-button";
import { PhoneCode } from "@components/phone-code";
import { requireRole } from "@lib/current-user";
import { isPhone } from "@lib/device";
import { formatClock, formatDay } from "@lib/time";
import { studentHome } from "@server/student-home";

export const metadata: Metadata = { title: "Hôm nay" };

/** The one thing to do now, and nothing else. */
export default async function StudentHome() {
  const student = await requireRole("student");
  const [home, from] = await Promise.all([studentHome(student), headers()]);
  const phone = isPhone(from.get("user-agent"));
  if (!home.scanned && phone) redirect("/student/face");
  return (
    <div className="mx-auto max-w-sm space-y-6 sm:py-8">
      <AutoRefresh seconds={20} />
      <Now home={home} phone={phone} now={new Date()} />
    </div>
  );
}

type Props = { home: Awaited<ReturnType<typeof studentHome>>; phone: boolean; now: Date };

function Now({ home, phone, now }: Props) {
  const { current, scanned, classes } = home;
  const next = home.upcoming[0];

  if (!scanned)
    return (
      <>
        <Title title="Đăng ký khuôn mặt">Quét mã này bằng camera điện thoại.</Title>
        <PhoneCode />
        <LinkButton href="/student/face" size="lg" variant="outline">
          Dùng camera máy này
        </LinkButton>
      </>
    );

  if (current) {
    const { cls, session, row } = current;
    if (row.checkIn || row.correction)
      return <CheckInResult status={row.status} at={row.checkIn?.at} className={cls.name} />;
    return (
      <>
        <Title title={cls.name}>
          {now > session.onTimeUntil ? "Đang tính đi trễ. " : ""}Đóng lúc {formatClock(session.closesAt)}
        </Title>
        {phone ? (
          <CheckInFlow key={session.id} sessionId={session.id} />
        ) : (
          <p className="text-lg">Mở trang này trên điện thoại để điểm danh.</p>
        )}
      </>
    );
  }

  if (next)
    return (
      <Title title={next.cls.name}>
        {formatDay(next.meeting.startsAt)}, {formatClock(next.meeting.startsAt)}
        {next.meeting.room && `, phòng ${next.meeting.room}`}
        <span className="mt-4 block text-foreground">Điểm danh mở lúc {formatClock(next.opensAt)}</span>
      </Title>
    );

  if (classes.length) return <Title title="Chưa có buổi học sắp tới" />;
  return (
    <>
      <Title title="Bạn chưa có lớp nào" />
      <LinkButton href="/student/join" size="lg" className={BIG_BUTTON}>
        Tìm lớp
      </LinkButton>
    </>
  );
}

function Title({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
      {children && <p className="mt-1 text-lg text-muted-foreground">{children}</p>}
    </div>
  );
}
