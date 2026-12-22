import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@cone-labs/design/card";
import { CheckIcon, ClockIcon, ScanFaceIcon } from "lucide-react";
import { LinkButton } from "@components/link-button";
import { StatusBadge } from "@components/status-badge";
import { formatClock, formatDay, localDate } from "@lib/time";
import type { studentHome } from "@server/student-home";

type Home = Awaited<ReturnType<typeof studentHome>>;

/** The one thing to do now: check in, or why that isn't possible yet. */
export function CheckInCard({ home, now }: { home: Home; now: Date }) {
  const { current, scanned } = home;
  const next = home.upcoming[0];

  if (!scanned)
    return (
      <Frame title="Đăng ký khuôn mặt" detail="Quét một lần để điểm danh ở mọi buổi học.">
        <LinkButton href="/student/face" size="lg" className="h-14 w-full text-base">
          <ScanFaceIcon /> Quét khuôn mặt
        </LinkButton>
      </Frame>
    );

  if (current) {
    const { cls, session, row } = current;
    const detail = `${formatClock(session.startsAt)}${session.room ? ` · Phòng ${session.room}` : ""}`;
    if (row.checkIn || row.correction)
      return (
        <Frame title={cls.name} detail={detail}>
          <p className="flex items-center gap-2 font-medium">
            <CheckIcon className="size-5 text-success" aria-hidden />
            {row.checkIn ? `Đã điểm danh lúc ${formatClock(row.checkIn.at)}` : "Giảng viên đã ghi nhận"}
            <StatusBadge status={row.status} />
          </p>
          {row.status === "flagged" && (
            <p className="mt-2 text-sm text-muted-foreground">Giảng viên cần xem lại trước khi được tính.</p>
          )}
        </Frame>
      );
    const late = now > session.onTimeUntil;
    return (
      <Frame title={cls.name} detail={detail}>
        <LinkButton href={`/student/check-in/${session.id}`} size="lg" className="h-16 w-full text-lg md:hidden">
          <ScanFaceIcon /> Điểm danh
        </LinkButton>
        <p className="font-medium max-md:hidden">Đang mở điểm danh. Hãy mở trang này trên điện thoại.</p>
        <p className="mt-3 text-sm text-muted-foreground">
          {late
            ? `Đã quá giờ, sẽ tính đi trễ. Đóng lúc ${formatClock(session.closesAt)}.`
            : `Có mặt nếu điểm danh trước ${formatClock(session.onTimeUntil)}. Đóng lúc ${formatClock(session.closesAt)}.`}
        </p>
      </Frame>
    );
  }

  if (next) {
    const today = localDate(next.meeting.startsAt) === localDate(now);
    return (
      <Frame
        title={next.cls.name}
        detail={`${today ? "Hôm nay" : formatDay(next.meeting.startsAt)}, ${formatClock(next.meeting.startsAt)}${next.meeting.room ? ` · Phòng ${next.meeting.room}` : ""}`}
      >
        <p className="flex items-center gap-2 font-medium">
          <ClockIcon className="size-5 text-muted-foreground" aria-hidden />
          Mở điểm danh lúc {formatClock(next.opensAt)}
          {!today && ` ${formatDay(next.opensAt)}`}
        </p>
      </Frame>
    );
  }

  return home.classes.length ? (
    <Frame title="Chưa có buổi học sắp tới" detail="Lịch học trong hai tuần tới sẽ hiện ở đây." />
  ) : (
    <Frame title="Bạn chưa có lớp nào" detail="Giảng viên sẽ thêm bạn vào lớp, hoặc bạn tự xin tham gia.">
      <LinkButton href="/student/join" variant="outline" className="w-full sm:w-auto">
        Tìm lớp
      </LinkButton>
    </Frame>
  );
}

function Frame({ title, detail, children }: { title: string; detail: string; children?: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl" render={<h1 />}>
          {title}
        </CardTitle>
        <CardDescription>{detail}</CardDescription>
      </CardHeader>
      {children && <CardContent>{children}</CardContent>}
    </Card>
  );
}
